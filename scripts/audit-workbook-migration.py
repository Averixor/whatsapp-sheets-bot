"""Print a structural migration baseline for an Excel export of the WASB book."""

import argparse
from calendar import monthrange
from collections import Counter
from datetime import date, timedelta
import json
import posixpath
import re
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
        return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("xlsx", help="Path to a read-only reference workbook")
    args = parser.parse_args()
    print(json.dumps(inventory(args.xlsx), ensure_ascii=True, indent=2, sort_keys=True))
