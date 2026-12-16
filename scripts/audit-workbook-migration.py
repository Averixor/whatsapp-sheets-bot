"""Print a structural migration baseline for an Excel export of the WASB book."""

import argparse
from calendar import monthrange
from collections import Counter
from datetime import date, timedelta
import json
import posixpath
import re
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile


MONTH_TAB = re.compile(r"(0[1-9]|1[0-2])(?:\.\d{2})?")
SHEET_REFERENCE = re.compile(r"'((?:[^']|'')+)'!|([\w.]+)!")
EXCEL_EPOCH = date(1899, 12, 30)
RETAINED_TITLES = {
    "PERSONNEL": "Особовий склад",
    "S/N_AIRCRAFT": "Облік БпЛА",
    "SN_AIRCRAFT": "Облік БпЛА",
    "CAR": "Автотранспорт",
    "VACATION_SCHEDULE": "Графік відпусток",
    "DICT_SUM": "Довідник",
    "WEAPON": "Озброєння",
    "JOURNAL": "Журнал",
}


# Only known header labels are translated; dynamic fields and model names are
# untouched. No column is moved, so existing formula coordinates are preserved.
HEADER_TRANSLATIONS = {
    "cells": "Комірки",
    "id v/s": "Ідентифікатор військовослужбовця",
    "id army+": "Ідентифікатор Армія+",
    "last name": "Прізвище",
    "first name": "Ім’я",
    "patronymic": "По батькові",
    "birthday": "День народження",
    "age": "Вік",
    "days until birthday": "Днів до дня народження",
    "phone": "Телефон",
    "phone 2": "Телефон 2",
    "rntrc": "РНОКПП",
    "driver's license": "Посвідчення водія",
    "driver's licenseґ": "Посвідчення водія",
    "email": "Електронна пошта",
    "weapon": "Озброєння",
    "callsign": "Позивний",
    "rank": "Звання",
    "position": "Посада",
    "osh 4": "ОШС 4",
    "status": "Статус",
    "name of military property": "Найменування майна",
    "year of manufacture": "Рік виготовлення",
    "nomenclature code": "Код номенклатури",
    "serial number": "Серійний номер",
    "unit price": "Ціна за одиницю",
    "date of assignment": "Дата закріплення",
    "location": "Місце",
    "military registration number": "Військовий реєстраційний номер",
    "chassis number": "Номер шасі",
    "value": "Вартість",
    "condition": "Стан",
    "code": "Код",
    "type of service": "Вид служби",
    "order": "Порядок",
}


def header_translation(value):
    normalized = " ".join(value.strip().lower().split())
    return HEADER_TRANSLATIONS.get(normalized)


def native_rename_requests(plan, metadata, test_id, original_id):
    """Generate rename-only native requests; never execute or delete a tab.

    Re-check live date headers and formulas before applying this plan.
    """
    if not test_id or not original_id or test_id == original_id:
        raise ValueError("Separate test and source spreadsheet IDs are required")
    if metadata.get("spreadsheetId") != test_id:
        raise ValueError("Metadata is not from the specified test spreadsheet")
    if plan["issues"] or plan["formulaDependenciesOnArchiveCandidates"]:
        raise ValueError("Resolve migration blockers first")
    tabs = {sheet["properties"]["title"]: sheet["properties"]["sheetId"]
            for sheet in metadata["sheets"]}
    if len(tabs) != len(metadata["sheets"]):
        raise ValueError("Duplicate live tab titles")
    changes = {}
    for old, new in plan["renames"].items():
        # Excel export cannot represent the slash in the native tab title.
        live = "S/N_AIRCRAFT" if old == "SN_AIRCRAFT" and "S/N_AIRCRAFT" in tabs else old
        if live not in tabs or new in tabs or new in changes.values():
            raise ValueError("Missing source or title collision: " + live)
        changes[live] = new
    if len(set(tabs.values())) != len(tabs):
        raise ValueError("Duplicate live sheet IDs")
    return [{"updateSheetProperties": {
        "properties": {"sheetId": tabs[old], "title": new},
        "fields": "title",
    }} for old, new in changes.items()]


def dictionary_merge_audit(source_rows, retained_rows):
    """Compare code and label only; never emit worksheet content."""
    def index(rows, kind):
        result = {}
        for row in rows:
            code = str(row.get("A", "")).strip()
            if not code:
                if any(str(value).strip() for value in row.values()):
                    raise ValueError(kind + ": non-empty row without code")
                continue
            if code in result:
                raise ValueError(kind + ": duplicate code")
            result[code] = row
        return result
    old = index(source_rows, "DICT")
    kept = index(retained_rows, "DICT_SUM")
    shared = old.keys() & kept.keys()
    conflicts = sum(str(old[k].get("B", "")).strip() != str(kept[k].get("B", "")).strip()
                    for k in shared)
    metadata_conflicts = sum(
        bool(str(kept[k].get(new, "")).strip())
        and str(kept[k].get(new, "")).strip() != str(old[k].get(previous, "")).strip()
        for k in shared for previous, new in [("C", "D"), ("D", "E")]
    )
    return {
        "sourceCodes": len(old), "retainedCodes": len(kept),
        "sharedCodes": len(shared), "sourceOnly": len(old.keys() - kept.keys()),
        "retainedOnly": len(kept.keys() - old.keys()), "labelConflicts": conflicts,
        "metadataConflicts": metadata_conflicts,
        "sameRowOrder": list(old) == list(kept),
        "ready": old.keys() == kept.keys() and not conflicts and not metadata_conflicts,
    }


def cell_value(cell, strings):
    value = cell.findtext("{*}v", "")
    if cell.get("t") == "s" and value:
        return strings[int(value)]
    if cell.get("t") == "inlineStr":
        return "".join(node.text or "" for node in cell.findall(".//{*}t"))
    return value


def full_date(value, cell_type, epoch):
    try:
        if cell_type == "n":
            return epoch + timedelta(days=int(float(value)))
        match = re.fullmatch(r"(\d{1,2})\.(\d{1,2})\.(\d{4})", value)
        if match:
            day, month, year = map(int, match.groups())
            return date(year, month, day)
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
            return date.fromisoformat(value)
    except (OverflowError, ValueError):
        pass
    return None


def journal_periods(sheet, strings, epoch):
    counts = Counter()
    unresolved = []
    for row in sheet.findall("{*}sheetData/{*}row"):
        number = int(row.get("r"))
        if number == 1:
            continue
        cells = {re.sub(r"\d+$", "", cell.get("r")): cell for cell in row}
        if not any(cell_value(cell, strings) for cell in cells.values()):
            continue
        month_cell, date_cell = cells.get("A"), cells.get("B")
        if month_cell is None or date_cell is None:
            unresolved.append(number)
            continue
        month = cell_value(month_cell, strings)
        day = full_date(cell_value(date_cell, strings), date_cell.get("t", "n"), epoch)
        legacy_month = re.fullmatch(r"(0?[1-9]|1[0-2])(?:\.0+)?", month)
        if day and (
            (legacy_month and int(legacy_month[1]) == day.month)
            or month == day.strftime("%Y-%m")
        ):
            counts[day.strftime("%Y-%m")] += 1
        else:
            unresolved.append(number)
    return {"counts": dict(counts), "unresolvedRows": unresolved}


def migration_plan(tabs):
    existing = {tab["title"] for tab in tabs}
    titles = {}
    issues = []
    for tab in tabs:
        title = tab["title"]
        if title in RETAINED_TITLES.values():
            titles[title] = title
        elif title in RETAINED_TITLES:
            titles[title] = RETAINED_TITLES[title]
        elif MONTH_TAB.fullmatch(title):
            layout = tab["calendar"]
            if not layout["complete"]:
                issues.append(f"Incomplete or inconsistent date header: {title}")
                continue
            first = date.fromisoformat(layout["firstDate"])
            expected = first.strftime("%m.%y")
            if "." in title and title != expected:
                issues.append(f"Date header does not match tab title: {title}")
                continue
            titles[title] = expected

    conflicts = Counter(titles.values())
    issues.extend(f"Conflicting target title: {title}" for title, n in conflicts.items() if n > 1)
    removed = existing - set(titles)
    dependencies = [
        {"from": tab["title"], "to": name, "references": count}
        for tab in tabs
        if tab["title"] in titles
        for name, count in tab["sheetReferences"].items()
        if name in removed
    ]
    return {
        "renames": {old: new for old, new in titles.items() if old != new},
        "archiveCandidates": sorted(removed),
        "formulaDependenciesOnArchiveCandidates": dependencies,
        "issues": issues,
    }


def inventory(path):
    with ZipFile(path) as archive:
        def read(part):
            return ElementTree.fromstring(archive.read(part))

        workbook = read("xl/workbook.xml")
        properties = workbook.find("{*}workbookPr")
        epoch = (
            date(1904, 1, 1)
            if properties is not None and properties.get("date1904") in {"1", "true"}
            else EXCEL_EPOCH
        )
        relations = {}
        for rel in read("xl/_rels/workbook.xml.rels"):
            target = rel.get("Target")
            relations[rel.get("Id")] = (
                target[1:] if target.startswith("/") else posixpath.normpath("xl/" + target)
            )
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            strings = [
                "".join(node.text or "" for node in item.findall(".//{*}t"))
                for item in read("xl/sharedStrings.xml")
            ]
        result = {"tabs": [], "journal": None}
        dictionaries = {}
        for tab in workbook.find("{*}sheets"):
            title = tab.get("name")
            relation = next(value for key, value in tab.attrib.items() if key.endswith("}id"))
            sheet = read(relations[relation])
            formulas = sheet.findall(".//{*}f")
            validations = sheet.findall(".//{*}dataValidation")
            rules = sheet.findall(".//{*}cfRule")
            references = Counter()
            for node in formulas + sheet.findall(".//{*}formula") + sheet.findall(".//{*}formula1"):
                for quoted, plain in SHEET_REFERENCE.findall(node.text or ""):
                    references[quoted.replace("''", "'") if quoted else plain] += 1
            summary = {
                "title": title,
                "state": tab.get("state", "visible"),
                "formulas": len(formulas),
                "cachedErrors": len(sheet.findall(".//{*}c[@t='e']")),
                "validationRules": len(validations),
                "formatRules": len(rules),
                "sheetReferences": dict(references),
            }
            if title in RETAINED_TITLES or title in RETAINED_TITLES.values():
                header_row = 4 if title in {"VACATION_SCHEDULE", "Графік відпусток"} else 1
                summary["headerRenames"] = [
                    {"cell": cell.get("r"), "from": cell_value(cell, strings),
                     "to": header_translation(cell_value(cell, strings))}
                    for cell in sheet.findall(f"{{*}}sheetData/{{*}}row[@r='{header_row}']/{{*}}c")
                    if cell.find("{*}f") is None and header_translation(cell_value(cell, strings))
                ]
            if title in {"DICT", "DICT_SUM", "Довідник"}:
                dictionaries[title] = [
                    {re.sub(r"\d+$", "", cell.get("r")): cell_value(cell, strings)
                     for cell in row.findall("{*}c")}
                    for row in sheet.findall("{*}sheetData/{*}row")
                    if row.get("r") != "1"
                ]
            if MONTH_TAB.fullmatch(title):
                dates = []
                for cell in sheet.findall("{*}sheetData/{*}row[@r='1']/{*}c"):
                    day = full_date(cell_value(cell, strings), cell.get("t", "n"), epoch)
                    if day and day.year >= 2000 and day.month == int(title[:2]):
                        dates.append((cell.get("r"), day))
                first_day = dates[0][1] if dates else None
                complete = bool(
                    first_day
                    and first_day.day == 1
                    and len(dates) == monthrange(first_day.year, first_day.month)[1]
                    and all(day == first_day + timedelta(days=index)
                            for index, (_, day) in enumerate(dates))
                )
                summary["calendar"] = {
                    "firstColumnCell": dates[0][0] if dates else None,
                    "firstDate": dates[0][1].isoformat() if dates else None,
                    "lastDate": dates[-1][1].isoformat() if dates else None,
                    "dayColumns": len(dates),
                    "complete": complete,
                }
            if title in {"JOURNAL", "Журнал"}:
                result["journal"] = journal_periods(sheet, strings, epoch)
            result["tabs"].append(summary)
        result["migration"] = migration_plan(result["tabs"])
        retained = dictionaries.get("Довідник", dictionaries.get("DICT_SUM"))
        if "DICT" in dictionaries and retained is not None:
            try:
                result["dictionaryMerge"] = dictionary_merge_audit(dictionaries["DICT"], retained)
            except ValueError as error:
                result["dictionaryMerge"] = {"ready": False, "issue": str(error)}
        return result


class MigrationTests(unittest.TestCase):
    def test_dictionary_join(self):
        a = [{"A": "one", "B": "One", "D": "Example"}]
        b = [{"A": "one", "B": "One", "C": "1"}]
        self.assertTrue(dictionary_merge_audit(a, b)["ready"])
        self.assertFalse(dictionary_merge_audit(a, b + [{"A": "two", "B": "Two"}])["ready"])
        self.assertFalse(dictionary_merge_audit(a, [{"A": "one", "B": "Other"}])["ready"])
        self.assertFalse(dictionary_merge_audit(a, [{"A": "one", "B": "One", "E": "Different"}])["ready"])
        with self.assertRaises(ValueError):
            dictionary_merge_audit(a + a, b)

    def test_header_translations(self):
        self.assertEqual(header_translation(" Driver's \nlicenseґ "), "Посвідчення водія")
        self.assertIsNone(header_translation("Custom field"))

    def test_native_titles(self):
        plan = {"renames": {"12": "12.26", "SN_AIRCRAFT": "Облік БпЛА"},
                "issues": [], "formulaDependenciesOnArchiveCandidates": []}
        metadata = {"spreadsheetId": "test", "sheets": [
            {"properties": {"title": "12", "sheetId": 0}},
            {"properties": {"title": "S/N_AIRCRAFT", "sheetId": 2}}]}
        result = native_rename_requests(plan, metadata, "test", "original")
        self.assertEqual(result[0]["updateSheetProperties"]["properties"]["sheetId"], 0)
        self.assertEqual(result[1]["updateSheetProperties"]["properties"]["title"], "Облік БпЛА")
        with self.assertRaises(ValueError):
            native_rename_requests(plan, metadata, "original", "original")
        with self.assertRaises(ValueError):
            native_rename_requests(plan, metadata, "different", "original")
        metadata["sheets"].append({"properties": {"title": "12.26", "sheetId": 3}})
        with self.assertRaises(ValueError):
            native_rename_requests(plan, metadata, "test", "original")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("xlsx", nargs="?", help="Path to a read-only reference workbook")
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--native-metadata", help="Private JSON metadata of the test spreadsheet")
    parser.add_argument("--test-id")
    parser.add_argument("--original-id")
    args = parser.parse_args()
    if args.self_test:
        unittest.main(argv=["migration-tests"])
    else:
        if not args.xlsx:
            parser.error("xlsx is required unless --self-test is used")
        report = inventory(args.xlsx)
        if args.native_metadata:
            with open(args.native_metadata, encoding="utf-8") as handle:
                report["nativeRenameRequests"] = native_rename_requests(
                    report["migration"], json.load(handle), args.test_id, args.original_id)
        print(json.dumps(report, ensure_ascii=True, indent=2, sort_keys=True))
