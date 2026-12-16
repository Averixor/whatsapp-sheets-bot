#!/usr/bin/env node
/**
 * Monthly callsign sync — PERSONNEL Callsign → Last name → First name → monthly «Позивні».
 */
import assert from "node:assert/strict";
import vm from "node:vm";
import { repoRoot } from "./lib/load-contract.mjs";
import { readRepoFileByBasename } from "./lib/gas-files.mjs";

function monthlyCallsignValueFromPersonnelRow(
  callsignRaw,
  lastNameRaw,
  firstNameRaw,
) {
  const callsign = String(callsignRaw ?? "").trim();
  if (callsign) return callsign;
  const lastName = String(lastNameRaw ?? "").trim();
  if (lastName) return lastName;
  return String(firstNameRaw ?? "").trim();
}

assert.equal(
  monthlyCallsignValueFromPersonnelRow("Беркут", "Іванов", "Іван"),
  "Беркут",
);
assert.equal(
  monthlyCallsignValueFromPersonnelRow("", "Петренко", "Іван"),
  "Петренко",
);
assert.equal(
  monthlyCallsignValueFromPersonnelRow("Сидор", "Сидоренко", "Сидір"),
  "Сидор",
);
assert.equal(
  monthlyCallsignValueFromPersonnelRow("   ", "Петренко", "Іван"),
  "Петренко",
);
assert.equal(monthlyCallsignValueFromPersonnelRow("", "", "Олена"), "Олена");
assert.equal(monthlyCallsignValueFromPersonnelRow("", "", ""), "");
assert.equal(monthlyCallsignValueFromPersonnelRow(null, null, null), "");

const orderInput = [
  ["A1", "Ln1", "Fn1"],
  ["", "Ln2", "Fn2"],
  ["C3", "", "Fn3"],
  ["", "", "Fn4"],
];
const orderOutput = orderInput.map(([c, l, f]) =>
  monthlyCallsignValueFromPersonnelRow(c, l, f),
);
assert.deepEqual(orderOutput, ["A1", "Ln2", "C3", "Fn4"]);

const syncModule = readRepoFileByBasename(
  repoRoot,
  "MonthlyCallsignSync.gs",
  { errorPrefix: "verify-monthly-callsign-sync" },
);
const personnelMaterialize = readRepoFileByBasename(
  repoRoot,
  "PersonnelMaterialize.gs",
  { errorPrefix: "verify-monthly-callsign-sync" },
);
const monthOps = readRepoFileByBasename(repoRoot, "UseCases.MonthOps.gs", {
  errorPrefix: "verify-monthly-callsign-sync",
});
const sheetSchemas = readRepoFileByBasename(repoRoot, "SheetSchemas.gs", {
  errorPrefix: "verify-monthly-callsign-sync",
});
const summaryData = readRepoFileByBasename(repoRoot, "Report_SummaryData.gs", {
  errorPrefix: "verify-monthly-callsign-sync",
});

{
  const tabs = new Map();
  const touched = [];
  const copied = {
    setName(name) { tabs.set(name, this); return this; },
    getRange(...args) { return { clearContent() { touched.push(args); } }; },
  };
  const template = { getName: () => "12.26", copyTo: () => copied };
  tabs.set("12.26", template);
  const spreadsheet = { getSheetByName: (name) => tabs.get(name) || null };
  const context = vm.createContext({
    getWasbSpreadsheet_: () => spreadsheet,
    isMonthSheetName_: () => true,
    _stage7Assert_: (condition, _context, _data, message) => { assert.ok(condition, message); },
    findMonthlyNotesCol_: () => 34,
    detectMonthlyLayoutFromSheet_: () => ({ matrix: { startRow: 2, endRow: 34, endCol: 31 } }),
    syncMonthlyCallsignsFromPersonnel_: (sheet) => {
      assert.equal(sheet, copied);
      return { ok: true };
    },
    rewriteMonthlyScheduleFormulasToCodeRange_: () => ({ ok: true }),
    _assertCreateNextMonthSyncSucceeded_: ({callsignSync, formulaSync}) => {
      assert.equal(callsignSync.ok && formulaSync.ok, true);
    },
    replaceConditionalFormatRulesFromSheet_: () => ({ ok: true }),
    setBotMonthSheetName_: (name) => assert.equal(name, "02.28"),
  });
  vm.runInContext(readRepoFileByBasename(repoRoot, "MonthSheets.gs") + "\n" + monthOps, context);
  context._inferMonthYearFromSheet_ = () => ({ year: 2026, month: 12 });
  context._setMonthDatesRow_ = (sheet, month, year) => {
    assert.equal(sheet, copied);
    assert.deepEqual([month, year], [2, 2028]);
    return { clearRangeA1: "C2:AG34" };
  };
  context._copyMonthSheetDataValidationsFromSource_ = () => ({ok: true});
  assert.equal(context._stage7CreateNextMonthCore_({period: "2028-02"}).createdMonth, "02.28");
  assert.deepEqual(touched, [["C2:AG34"], [2, 34, 33, 1]]);
  assert.throws(() => context._stage7CreateNextMonthCore_({period: "2028-02"}), /вже існує/);
  assert.equal(tabs.get("12.26"), template);
  assert.equal(touched.length, 2);
}

{
  const source = readRepoFileByBasename(repoRoot, "MonthSheets.gs");
  const legacy = {
    getRange: () => ({
      getValue: () => "01.02.2028",
      getDisplayValue: () => "01.02.2028",
    }),
  };
  const named = {};
  const context = vm.createContext({
    CONFIG: { DATE_ROW: 1 },
    detectMonthlyLayoutFromSheet_: () => ({ matrix: { startCol: 3 } }),
    DateUtils_: { parseDateAny: () => new Date(2028, 1, 1, 12) },
  });
  vm.runInContext(source, context);
  const leap = context.parseMonthPeriod_("2028-02");
  assert.equal(leap.days, 29);
  assert.equal(leap.sheetName, "02.28");
  assert.equal(context.parseMonthPeriod_("2027-02").days, 28);
  assert.equal(context.parseMonthPeriod_("2027-04").days, 30);
  assert.equal(context.parseMonthPeriod_("2026-12").days, 31);
  assert.equal(context.parseMonthPeriod_("2027-01").sheetName, "01.27");
  assert.equal(context.parseMonthPeriod_("2027-13"), null);
  const spreadsheet = { getSheetByName: (name) => name === "02" ? legacy : null };
  assert.equal(context.findSheetForMonthPeriod_(spreadsheet, leap), legacy);
  assert.equal(context.findSheetForMonthPeriod_(spreadsheet, context.parseMonthPeriod_("2027-02")), null);
  assert.equal(context.findSheetForMonthPeriod_({ getSheetByName: () => named }, leap), named);
}

assert.match(syncModule, /function syncMonthlyCallsignsFromPersonnel_/);
assert.match(syncModule, /function findMonthlyCallsignColumn_/);
assert.match(syncModule, /monthlyCallsignValueFromPersonnelRow_/);
assert.match(syncModule, /function _monthlyRemapPersonRowsByCallsign_/);
assert.match(syncModule, /_monthlyRemapPersonRowsByCallsign_/);
assert.match(syncModule, /personRemap/);
assert.match(syncModule, /remapped:\s*true/);
assert.doesNotMatch(
  syncModule,
  /if \(callsignChanged\) \{\s*targetRange\.setValues\(output\);\s*\}/,
  "callsign-only write must not replace full-row remap when order changes",
);
assert.match(syncModule, /skippedWrite/);
assert.match(syncModule, /insertRowsBefore\(summaryBlock\.startRow - separatorRows, rowsInserted\)/);
assert.match(syncModule, /SpreadsheetApp\.CopyPasteType\.PASTE_FORMAT/);
assert.match(syncModule, /SpreadsheetApp\.CopyPasteType\.PASTE_DATA_VALIDATION/);
assert.match(syncModule, /extendConditionalFormatRulesThroughRow_/);
assert.doesNotMatch(
  syncModule,
  /CopyPasteType\.PASTE_CONDITIONAL_FORMATTING/,
  "PASTE_CONDITIONAL_FORMATTING corrupts sheet-level CF rules on real workbooks",
);
assert.match(syncModule, /SpreadsheetApp\.CopyPasteType\.PASTE_FORMULA/);
assert.doesNotMatch(
  syncModule,
  /values\.slice\(0\s*,/,
  "monthly callsigns must never be truncated to the old fixed capacity",
);
assert.match(
  syncModule,
  /function _monthlyBoundsWithEndRow_/,
  "capacity end row must force schedule bounds after expand",
);
assert.match(
  syncModule,
  /activeRowsCount/,
  "sync must report activeRowsCount for off-by-one regression checks",
);
assert.match(
  syncModule,
  /personnelLastRow - startRow \+ 1/,
  "PERSONNEL numRows must be inclusive of the final data row",
);
assert.match(
  sheetSchemas,
  /_monthlyDataEndRowFromSheet_\(\s*\n\s*sheet,\s*\n\s*30,\s*\n\s*\[2\],\s*\n\s*false,/,
  "compact schedule end must key off Callsign only (not BR+Callsign)",
);
assert.match(
  monthOps,
  /callsignSync\.scheduleBounds/,
  "createNextMonth must remap formulas using capacity end bounds",
);
assert.match(
  monthOps,
  /callsignSync\.capacityEndRow/,
  "createNextMonth must keep capacityEndRow when remapping formulas",
);
assert.match(sheetSchemas, /function findMonthlySummaryBlockLocation_/);
assert.match(
  summaryData,
  /findMonthlySummaryBlockLocation_\(sheet\)/,
  "reports must delegate to the shared monthly summary-block locator",
);
assert.match(syncModule, /Не знайдено аркуш «Особовий склад» \(PERSONNEL \/ Персонал\)/);
assert.match(
  syncModule,
  /Не знайдено колонку позивного \(callsign\) на аркуші особового складу/,
);
assert.match(
  syncModule,
  /Не знайдено колонку "Last name" \/ "Прізвище" на аркуші особового складу/,
);

assert.match(syncModule, /function syncAllMonthlyCallsignsFromPersonnel_/);
assert.match(syncModule, /function syncMonthlyCallsignsForPersonnelUpdate_/);
assert.match(syncModule, /monthlySyncMode === "all"/);
assert.match(syncModule, /return syncActiveMonthlyCallsignsFromPersonnel_/);
assert.match(syncModule, /resolvePersonnelDisplayCallsign_/);
assert.doesNotMatch(
  syncModule,
  /TEMPLATE/,
  "monthly callsign display must never read TEMPLATE",
);
assert.match(personnelMaterialize, /syncMonthlyCallsignsForPersonnelUpdate_/);
assert.doesNotMatch(
  personnelMaterialize,
  /syncAllMonthlyCallsignsFromPersonnel_\(\)/,
  "default personnel materialize must not sync all months",
);
assert.match(
  syncModule,
  /function rewriteMonthlyScheduleFormulasToCodeRange_/,
);
assert.match(syncModule, /function _monthlyRemapScheduleFormulaText_/);
assert.match(
  syncModule,
  /\.setFormula\(formulaUpdates\[u\]\.formula\)/,
  "formula remap must write only changed formula cells",
);
assert.doesNotMatch(
  syncModule,
  /range\.setFormulas\(formulas\)/,
  "mixed-range setFormulas wipes callsigns/dates on createNextMonth",
);
assert.match(syncModule, /allowShrink/);
assert.match(
  monthOps,
  /syncMonthlyCallsignsFromPersonnel_\(\s*newSheet,\s*\{[\s\S]*allowShrink:\s*true/,
);
assert.match(
  monthOps,
  /rewriteMonthlyScheduleFormulasToCodeRange_\(\s*newSheet,\s*sourceFormulaBounds/,
);
assert.match(monthOps, /syncVacationsWithMonthlySheet_/);
assert.match(
  monthOps,
  /replaceConditionalFormatRulesFromSheet_\(\s*src,\s*newSheet,?\s*\)/,
  "stage-7 month creation must restore source conditional formatting after sync",
);
assert.match(
  monthOps,
  /conditionalFormatSync:\s*conditionalFormatSync/,
  "stage-7 month creation must return conditionalFormatSync",
);
assert.match(
  monthOps,
  /Не вдалося перенести умовне форматування до нового місячного аркуша/,
  "stage-7 month creation must fail loudly if CF restore fails",
);
assert.match(
  syncModule,
  /function _assertCreateNextMonthSyncSucceeded_/,
  "createNextMonth must share a hard sync success gate",
);
assert.match(
  syncModule,
  /function _markIncompleteMonthSheet_/,
  "partial month sheets must be rename-marked incomplete",
);
assert.match(
  syncModule,
  /_НЕЗАВЕРШЕНО_/,
  "incomplete month marker suffix must be explicit",
);
assert.match(
  monthOps,
  /_assertCreateNextMonthSyncSucceeded_/,
  "stage-7 createNextMonth must assert callsign+formula sync",
);
assert.match(
  monthOps,
  /callsignSync\s*=\s*\{\s*ok:\s*false/,
  "callsign sync errors must be recorded, not swallowed",
);
assert.match(
  monthOps,
  /_assertCreateNextMonthSyncSucceeded_[\s\S]*setBotMonthSheetName_/,
  "must not switch active month before callsign/formula sync assert",
);
assert.match(
  syncModule,
  /останній рядок PERSONNEL/,
  "assert must fail when capacityEndRow is beyond formula range",
);

const legacyMonthOps = readRepoFileByBasename(repoRoot, "MonthSheets.gs", {
  errorPrefix: "verify-monthly-callsign-sync",
});
assert.match(legacyMonthOps, /syncVacationsWithMonthlySheet_/);
assert.match(
  legacyMonthOps,
  /function _copyMonthSheetDataValidationsFromSource_/,
);
assert.match(legacyMonthOps, /getDataValidations\(\)/);
assert.match(legacyMonthOps, /setDataValidations\(/);
assert.match(
  legacyMonthOps,
  /replaceConditionalFormatRulesFromSheet_\(src, newSheet\)/,
  "legacy month creation must restore source conditional formatting after sync",
);
assert.match(
  legacyMonthOps,
  /syncMonthlyCallsignsFromPersonnel_\(\s*newSheet,\s*\{[\s\S]*allowShrink:\s*true/,
);
assert.match(
  legacyMonthOps,
  /rewriteMonthlyScheduleFormulasToCodeRange_\(\s*newSheet,\s*sourceFormulaBounds/,
);
assert.match(
  legacyMonthOps,
  /Не вдалося перенести умовне форматування до нового місячного аркуша/,
  "legacy month creation must fail loudly if CF restore fails",
);
assert.match(
  legacyMonthOps,
  /_assertCreateNextMonthSyncSucceeded_/,
  "legacy createNextMonthSheet must assert callsign+formula sync",
);
assert.match(
  legacyMonthOps,
  /_assertCreateNextMonthSyncSucceeded_[\s\S]*newSheet\.activate\(/,
  "legacy create must not activate before callsign/formula sync assert",
);
assert.match(
  legacyMonthOps,
  /callsignSync\s*=\s*\{\s*ok:\s*false/,
  "legacy callsign sync errors must be recorded, not swallowed",
);

const formatGovernance = readRepoFileByBasename(
  repoRoot,
  "ConditionalFormatGovernance.gs",
  { errorPrefix: "verify-monthly-callsign-sync" },
);
assert.match(
  formatGovernance,
  /function replaceConditionalFormatRulesFromSheet_/,
);
assert.match(formatGovernance, /sourceSheet\.getConditionalFormatRules\(\)/);
assert.match(
  formatGovernance,
  /targetSheet\.setConditionalFormatRules\(dedupedRules\)/,
);
assert.match(
  formatGovernance,
  /function extendConditionalFormatRulesThroughRow_/,
);
assert.doesNotMatch(
  formatGovernance,
  /CopyPasteType\.PASTE_CONDITIONAL_FORMATTING/,
  "governance helpers must not rely on PASTE_CONDITIONAL_FORMATTING",
);

const personnelRepo = readRepoFileByBasename(
  repoRoot,
  "PersonnelRepository.gs",
  { errorPrefix: "verify-monthly-callsign-sync" },
);
assert.match(personnelRepo, /function resolvePersonnelDisplayCallsign_/);
assert.match(
  personnelRepo,
  /"\\u043f\\u043e\\u0437\\u044b\\u0432\\u043d\\u043e\\u0439": "Callsign"/,
);
assert.match(personnelRepo, /фамилия: "LastName"/);
assert.match(personnelRepo, /імя: "FirstName"/);
assert.match(personnelRepo, /имя: "FirstName"/);
assert.match(
  personnelRepo,
  /function resolvePersonnelDisplayCallsign_\(\s*callsignRaw,\s*lastNameRaw,\s*firstNameRaw\s*\)/,
);

function colLetters(colNumber) {
  let n = Number(colNumber) || 0;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "A";
}

function parseA1(value) {
  const match = String(value).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
  if (!match) throw new Error(`Unsupported test A1 range: ${value}`);
  const col = (letters) =>
    String(letters)
      .toUpperCase()
      .split("")
      .reduce((total, char) => total * 26 + char.charCodeAt(0) - 64, 0);
  return {
    row: Number(match[2]),
    col: col(match[1]),
    numRows: Number(match[4]) - Number(match[2]) + 1,
    numCols: col(match[3]) - col(match[1]) + 1,
  };
}

function blankCell() {
  return {
    value: "",
    formula: "",
    formulaR1C1: "",
    format: "",
    validation: "",
    conditionalFormat: "",
  };
}

class FakeRange {
  constructor(sheet, row, col, numRows = 1, numCols = 1) {
    this.sheet = sheet;
    this.row = Number(row);
    this.col = Number(col);
    this.numRows = Number(numRows ?? 1);
    this.numCols = Number(numCols ?? 1);
  }

  getRow() {
    return this.row;
  }

  getLastRow() {
    return this.row + this.numRows - 1;
  }

  getColumn() {
    return this.col;
  }

  getLastColumn() {
    return this.col + this.numCols - 1;
  }

  getA1Notation() {
    return `R${this.row}C${this.col}:R${this.getLastRow()}C${this.getLastColumn()}`;
  }

  getNumRows() {
    return this.numRows;
  }

  getNumColumns() {
    return this.numCols;
  }

  getDisplayValues() {
    const out = [];
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      const row = [];
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        row.push(this.sheet.displayAt(this.row + rowOffset, this.col + colOffset));
      }
      out.push(row);
    }
    return out;
  }

  getValues() {
    const out = [];
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      const row = [];
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        row.push(this.sheet.valueAt(this.row + rowOffset, this.col + colOffset));
      }
      out.push(row);
    }
    return out;
  }

  getFormulaR1C1() {
    return this.sheet.cell(this.row, this.col).formulaR1C1;
  }

  getFormulas() {
    const out = [];
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      const row = [];
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        row.push(this.sheet.cell(this.row + rowOffset, this.col + colOffset).formula);
      }
      out.push(row);
    }
    return out;
  }

  setFormula(formula) {
    const target = this.sheet.cell(this.row, this.col);
    target.formula = String(formula || "");
    if (target.formula) target.value = "";
    this.sheet.setFormulaCalls++;
    return this;
  }

  setFormulas(values) {
    assert.equal(values.length, this.numRows, "setFormulas row count");
    values.forEach((sourceRow, rowOffset) => {
      assert.equal(sourceRow.length, this.numCols, "setFormulas column count");
      sourceRow.forEach((value, colOffset) => {
        const target = this.sheet.cell(
          this.row + rowOffset,
          this.col + colOffset,
        );
        target.formula = String(value || "");
        target.formulaR1C1 = "";
        // Apps Script Range.setFormulas("") clears values, not only formulas.
        target.value = "";
      });
    });
    this.sheet.setFormulasCalls++;
    return this;
  }

  getDisplayValue() {
    return this.sheet.displayAt(this.row, this.col);
  }

  setValues(values) {
    assert.equal(values.length, this.numRows, "setValues row count");
    values.forEach((sourceRow, rowOffset) => {
      assert.equal(sourceRow.length, this.numCols, "setValues column count");
      sourceRow.forEach((value, colOffset) => {
        const target = this.sheet.cell(
          this.row + rowOffset,
          this.col + colOffset,
        );
        target.value = value;
        target.formula = "";
        target.formulaR1C1 = "";
      });
    });
    this.sheet.setValuesCalls++;
    return this;
  }

  copyTo(targetRange, pasteType) {
    for (let rowOffset = 0; rowOffset < targetRange.numRows; rowOffset++) {
      for (let colOffset = 0; colOffset < targetRange.numCols; colOffset++) {
        const source = this.sheet.cell(
          this.row + (rowOffset % this.numRows),
          this.col + (colOffset % this.numCols),
        );
        const target = this.sheet.cell(
          targetRange.row + rowOffset,
          targetRange.col + colOffset,
        );
        if (pasteType === "PASTE_FORMAT") target.format = source.format;
        if (pasteType === "PASTE_DATA_VALIDATION") {
          target.validation = source.validation;
        }
        if (pasteType === "PASTE_CONDITIONAL_FORMATTING") {
          target.conditionalFormat = source.conditionalFormat;
        }
        if (pasteType === "PASTE_FORMULA") {
          target.formulaR1C1 = source.formulaR1C1;
          target.formula = source.formula;
          target.value = "";
        }
      }
    }
    this.sheet.copyCalls.push({ pasteType, targetRow: targetRange.row });
    return targetRange;
  }
}

class FakeSheet {
  constructor(name, rowCount = 80, colCount = 40) {
    this.name = name;
    this.colCount = colCount;
    this.rows = Array.from({ length: rowCount }, () =>
      Array.from({ length: colCount }, blankCell),
    );
    this.rowHeights = Array(rowCount).fill(21);
    this.insertedRows = 0;
    this.deletedRows = 0;
    this.setValuesCalls = 0;
    this.setFormulasCalls = 0;
    this.setFormulaCalls = 0;
    this.copyCalls = [];
    this.merges = [];
    this.conditionalRules = [];
  }

  cell(row, col) {
    while (this.rows.length < row) {
      this.rows.push(Array.from({ length: this.colCount }, blankCell));
      this.rowHeights.push(21);
    }
    return this.rows[row - 1][col - 1];
  }

  displayAt(row, col) {
    const cell = this.cell(row, col);
    if (cell.value !== "" && cell.value != null) return String(cell.value);
    if (cell.formula === '=IF(TRUE,"","")') return "";
    return cell.formula || cell.formulaR1C1 ? "0" : "";
  }

  getName() {
    return this.name;
  }

  setName(name) {
    this.name = String(name || "");
    return this;
  }

  getParent() {
    return this.parent || null;
  }

  getLastRow() {
    for (let row = this.rows.length; row >= 1; row--) {
      if (
        this.rows[row - 1].some(
          (cell) =>
            cell.value !== "" || cell.formula !== "" || cell.formulaR1C1 !== "",
        )
      ) {
        return row;
      }
    }
    return 0;
  }

  getLastColumn() {
    for (let col = this.colCount; col >= 1; col--) {
      if (
        this.rows.some(
          (row) =>
            row[col - 1].value !== "" ||
            row[col - 1].formula !== "" ||
            row[col - 1].formulaR1C1 !== "",
        )
      ) {
        return col;
      }
    }
    return 0;
  }

  getRange(rowOrA1, col, numRows, numCols) {
    if (typeof rowOrA1 === "string") {
      const parsed = parseA1(rowOrA1);
      return new FakeRange(
        this,
        parsed.row,
        parsed.col,
        parsed.numRows,
        parsed.numCols,
      );
    }
    return new FakeRange(this, rowOrA1, col, numRows, numCols);
  }

  insertRowsBefore(beforeRow, howMany) {
    const rows = Array.from({ length: howMany }, () =>
      Array.from({ length: this.colCount }, blankCell),
    );
    this.rows.splice(beforeRow - 1, 0, ...rows);
    this.rowHeights.splice(beforeRow - 1, 0, ...Array(howMany).fill(21));
    this.insertedRows += howMany;

    const shiftRange = (range) => {
      if (range.startRow >= beforeRow) {
        range.startRow += howMany;
        range.endRow += howMany;
      } else if (range.endRow >= beforeRow) {
        range.endRow += howMany;
      }
    };
    this.merges.forEach(shiftRange);
    this.conditionalRules.forEach(shiftRange);
  }

  deleteRows(startRow, howMany) {
    this.rows.splice(startRow - 1, howMany);
    this.rowHeights.splice(startRow - 1, howMany);
    this.deletedRows += howMany;

    const dropOrShift = (range) => {
      if (range.endRow < startRow) return range;
      if (range.startRow >= startRow + howMany) {
        range.startRow -= howMany;
        range.endRow -= howMany;
        return range;
      }
      if (range.startRow >= startRow && range.endRow < startRow + howMany) {
        return null;
      }
      if (range.startRow < startRow) {
        range.endRow = Math.max(startRow - 1, range.endRow - howMany);
        return range;
      }
      range.startRow = startRow;
      range.endRow -= howMany;
      return range;
    };
    this.merges = this.merges.map(dropOrShift).filter(Boolean);
    this.conditionalRules = this.conditionalRules
      .map(dropOrShift)
      .filter(Boolean);
  }

  getConditionalFormatRules() {
    return this.conditionalRules.map((rule) => ({
      getRanges: () => [
        {
          getRow: () => rule.startRow,
          getLastRow: () => rule.endRow,
          getColumn: () => rule.startCol || 1,
          getLastColumn: () => rule.endCol || this.colCount,
          getA1Notation: () =>
            `R${rule.startRow}C${rule.startCol || 1}:R${rule.endRow}C${
              rule.endCol || this.colCount
            }`,
        },
      ],
      copy: () => ({
        setRanges: (ranges) => ({
          build: () => {
            const range = ranges[0];
            return {
              startRow: range.getRow(),
              endRow: range.getLastRow(),
              startCol: range.getColumn(),
              endCol: range.getLastColumn(),
            };
          },
        }),
      }),
    }));
  }

  setConditionalFormatRules(rules) {
    this.conditionalRules = (rules || []).map((rule) => {
      if (rule && typeof rule.getRanges === "function") {
        const range = rule.getRanges()[0];
        return {
          startRow: range.getRow(),
          endRow: range.getLastRow(),
          startCol: range.getColumn(),
          endCol: range.getLastColumn(),
        };
      }
      return rule;
    });
  }

  getMaxRows() {
    return this.rows.length;
  }

  getMaxColumns() {
    return this.colCount;
  }

  getRowHeight(row) {
    return this.rowHeights[row - 1];
  }

  setRowHeights(startRow, rowCount, height) {
    for (let row = startRow; row < startRow + rowCount; row++) {
      this.rowHeights[row - 1] = height;
    }
  }

  setRowHeight(row, height) {
    this.rowHeights[row - 1] = height;
  }

  valueAt(row, col) {
    return this.cell(row, col).value;
  }
}

function buildMonthSheet(layout, options = {}) {
  const sheet = new FakeSheet(options.name || "07");
  const firstDateCol = layout === "compact" ? 3 : 8;
  const lastDateCol = firstDateCol + 30;
  sheet.cell(1, 1).value = layout === "compact" ? "БР" : "Телефон";
  sheet.cell(1, 2).value = "Позивний";
  for (let col = firstDateCol; col <= lastDateCol; col++) {
    sheet.cell(1, col).value = `${String(col - firstDateCol + 1).padStart(2, "0")}.07.2026`;
  }

  for (let row = 2; row <= 32; row++) {
    sheet.cell(row, 1).value = layout === "compact" ? row - 1 : `38000${row}`;
    if (layout === "compact") {
      sheet.cell(row, 1).formulaR1C1 = "=COUNTA(RC[2]:RC[32])";
    }
    // Same keys as buildPersonnel so remapping keeps schedule cells with the person.
    sheet.cell(row, 2).value = `CALL_${row}`;
    sheet.cell(row, firstDateCol).value = `SCHEDULE_${row}`;
    sheet.rowHeights[row - 1] = 27;
    for (let col = 1; col <= lastDateCol; col++) {
      sheet.cell(row, col).format = `working-${col}`;
      sheet.cell(row, col).validation = `validation-${col}`;
      sheet.cell(row, col).conditionalFormat = `conditional-${col}`;
    }
  }

  if (options.includeSummary !== false) {
    const summaryStart = options.summaryStart || 34;
    sheet.cell(summaryStart, 2).value = "За_штатом";
    sheet.cell(summaryStart, firstDateCol).value = 60;
    sheet.cell(summaryStart, firstDateCol).formulaR1C1 = "=COUNTA(R2C:R[-2]C)";
    const firstDateLetter = colLetters(firstDateCol);
    const lastDateLetter = colLetters(lastDateCol);
    sheet.cell(summaryStart, firstDateCol).formula =
      `=COUNTA($${firstDateLetter}$2:$${lastDateLetter}$32)`;
    sheet.cell(summaryStart, 2).format = "summary-label";
    sheet.cell(summaryStart, 2).validation = "summary-validation";
    sheet.cell(summaryStart, 2).conditionalFormat = "summary-conditional";
    sheet.cell(summaryStart + 1, 2).value = "За_списком";
    sheet.cell(summaryStart + 1, firstDateCol).value = 31;
    sheet.cell(summaryStart + 1, firstDateCol).formulaR1C1 = "=COUNTA(R2C2:R[-3]C2)";
    sheet.cell(summaryStart + 1, firstDateCol).formula =
      `=$${firstDateLetter}$2:INDEX($${firstDateLetter}$2:$${lastDateLetter}$32, ROWS($${firstDateLetter}$2:$${lastDateLetter}$32), COUNT($${firstDateLetter}$1:$${lastDateLetter}$1))`;
    sheet.cell(summaryStart + 2, 2).value = "В_наявності";
    sheet.merges.push({ startRow: summaryStart, endRow: summaryStart });
    sheet.conditionalRules.push({
      startRow: 2,
      endRow: 32,
      startCol: firstDateCol,
      endCol: lastDateCol,
    });
    sheet.conditionalRules.push({
      startRow: summaryStart,
      endRow: summaryStart + 2,
      startCol: 2,
      endCol: 2,
    });
  }

  return sheet;
}

function buildPersonnel(lastRow, rowValues = {}) {
  const sheet = new FakeSheet("PERSONNEL", Math.max(lastRow + 2, 80), 5);
  sheet.cell(1, 1).value = "Callsign";
  sheet.cell(1, 2).value = "Last name";
  sheet.cell(1, 3).value = "First name";
  for (let row = 2; row <= lastRow; row++) {
    const record = rowValues[row] || {
      callsign: `CALL_${row}`,
      lastName: `LAST_${row}`,
      firstName: `FIRST_${row}`,
    };
    sheet.cell(row, 1).value = record.callsign || "";
    sheet.cell(row, 2).value = record.lastName || "";
    sheet.cell(row, 3).value = record.firstName || "";
  }
  return sheet;
}

function scheduleSnapshot(sheet, firstDateCol) {
  return Array.from({ length: 31 }, (_, index) =>
    sheet.valueAt(index + 2, firstDateCol),
  );
}

function loadSyncContext() {
  let spreadsheet = null;
  const context = vm.createContext({
    console,
    CONFIG: {
      CODE_RANGE_A1: "C2:AG32",
      DATE_ROW: 1,
      CALLSIGN_COL: 2,
      LAST_DATA_ROW: 32,
      PERSONNEL_SHEET: "PERSONNEL",
    },
    MONTHLY_CONFIG: { DATE_ROW: 1, LAST_DATA_ROW: 32 },
    VACATION_ENGINE_CONFIG: {},
    SpreadsheetApp: {
      CopyPasteType: {
        PASTE_FORMAT: "PASTE_FORMAT",
        PASTE_DATA_VALIDATION: "PASTE_DATA_VALIDATION",
        PASTE_FORMULA: "PASTE_FORMULA",
      },
    },
    getWasbSpreadsheet_: () => spreadsheet,
    getPersonnelMaterializeStartRow_: () => 2,
    getPersonnelActiveRows_: () => {
      if (!spreadsheet) return [];
      const personnel =
        spreadsheet.getSheetByName("Особовий склад") ||
        spreadsheet.getSheetByName("PERSONNEL") ||
        spreadsheet.getSheetByName("Персонал");
      if (!personnel) return [];
      const lastRow = personnel.getLastRow();
      const active = [];
      for (let row = 2; row <= lastRow; row++) {
        const callsign = String(personnel.displayAt(row, 1) || "").trim();
        const lastName = String(personnel.displayAt(row, 2) || "").trim();
        const firstName = String(personnel.displayAt(row, 3) || "").trim();
        const display = monthlyCallsignValueFromPersonnelRow(
          callsign,
          lastName,
          firstName,
        );
        if (!display) continue;
        active.push({ callsign: display, lastName, firstName, active: true });
      }
      return active;
    },
    _personnelBuildHeaderColIndex_: (headers) => ({
      Callsign: headers.findIndex((header) => ["Callsign", "Позивний"].includes(header)),
      LastName: headers.findIndex((header) => ["Last name", "Прізвище"].includes(header)),
      FirstName: headers.findIndex((header) => ["First name", "Ім’я"].includes(header)),
      Position: headers.findIndex((header) => ["Position", "Посада"].includes(header)),
      FML: headers.indexOf("FML"),
    }),
    resolvePersonnelDisplayCallsign_: monthlyCallsignValueFromPersonnelRow,
    _normCallsignKey_(callsign) {
      return String(callsign || "")
        .trim()
        .toUpperCase();
    },
    getPersonnelReadOnlyStatus_() {
      return { duplicateActiveCallsigns: 0 };
    },
    findMonthlyNotesCol_() {
      return 0;
    },
    _columnNumberToLetter_(col) {
      let n = Number(col) || 0;
      let out = "";
      while (n > 0) {
        const rem = (n - 1) % 26;
        out = String.fromCharCode(65 + rem) + out;
        n = Math.floor((n - 1) / 26);
      }
      return out || "A";
    },
    _columnLetterToNumber_(letters) {
      const text = String(letters || "").toUpperCase();
      let n = 0;
      for (let i = 0; i < text.length; i++) {
        n = n * 26 + (text.charCodeAt(i) - 64);
      }
      return n;
    },
    extendConditionalFormatRulesThroughRow_(sheet, templateRow, throughRow) {
      const fromRow = Number(templateRow) || 0;
      const toRow = Number(throughRow) || 0;
      if (!sheet || toRow <= fromRow) return { extended: 0, total: 0 };
      let extended = 0;
      sheet.conditionalRules = (sheet.conditionalRules || []).map((rule) => {
        if (rule.startRow <= fromRow && rule.endRow >= fromRow && rule.endRow < toRow) {
          extended += 1;
          return { ...rule, endRow: toRow };
        }
        return rule;
      });
      return { extended, total: sheet.conditionalRules.length };
    },
  });

  vm.runInContext(sheetSchemas, context, { filename: "SheetSchemas.gs" });
  vm.runInContext(summaryData, context, { filename: "Report_SummaryData.gs" });
  vm.runInContext(syncModule, context, { filename: "MonthlyCallsignSync.gs" });

  return {
    context,
    use(monthSheet, personnelSheet, ...otherSheets) {
      const sheetsByName = Object.create(null);
      sheetsByName[monthSheet.getName()] = monthSheet;
      sheetsByName[personnelSheet.getName()] = personnelSheet;
      for (const otherSheet of otherSheets) sheetsByName[otherSheet.getName()] = otherSheet;
      const ss = {
        getSheetByName(name) {
          return sheetsByName[name] || null;
        },
        getSheets() {
          return Object.values(sheetsByName);
        },
      };
      monthSheet.parent = ss;
      personnelSheet.parent = ss;
      const monthSetName = monthSheet.setName.bind(monthSheet);
      monthSheet.setName = function (name) {
        delete sheetsByName[monthSheet.getName()];
        monthSetName(name);
        sheetsByName[monthSheet.getName()] = monthSheet;
        return monthSheet;
      };
      spreadsheet = ss;
    },
  };
}

function assertRowTemplateCopied(sheet, row, sourceRow, lastDateCol) {
  assert.equal(sheet.rowHeights[row - 1], sheet.rowHeights[sourceRow - 1]);
  for (let col = 1; col <= lastDateCol; col++) {
    assert.equal(sheet.cell(row, col).format, sheet.cell(sourceRow, col).format);
    assert.equal(
      sheet.cell(row, col).validation,
      sheet.cell(sourceRow, col).validation,
    );
  }
}

{
  // Reproduce the localized workbook: no legacy personnel aliases exist.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { name: "02.27" });
  const personnel = buildPersonnel(32);
  personnel.setName("Особовий склад");
  personnel.cell(1, 1).value = "Позивний";
  personnel.cell(1, 2).value = "Прізвище";
  personnel.cell(1, 3).value = "Ім’я";
  runtime.use(month, personnel);
  assert.equal(runtime.context._personnelResolveSheetForMonthlySync_(), personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
    skipFormulaRewrite: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.personnelSheet, "Особовий склад");
  assert.equal(month.valueAt(2, 2), "CALL_2");
  assert.equal(month.valueAt(32, 2), "CALL_32");

  // The retained Ukrainian sheet wins even if the old English tab remains.
  runtime.use(month, personnel, buildPersonnel(32));
  assert.equal(runtime.context._personnelResolveSheetForMonthlySync_(), personnel);

  // Keep the legacy Ukrainian title compatible for older workbooks.
  const oldPersonnel = buildPersonnel(32);
  oldPersonnel.setName("Персонал");
  runtime.use(month, oldPersonnel);
  assert.equal(runtime.context._personnelResolveSheetForMonthlySync_(), oldPersonnel);
}

{
  const runtime = loadSyncContext();
  const active = buildMonthSheet("compact", { name: "12.26" });
  const legacy = buildMonthSheet("compact", { name: "02" });
  const requested = buildMonthSheet("compact", { name: "02.27" });
  const nextYear = buildMonthSheet("compact", { name: "02.28" });
  const interrupted = buildMonthSheet("compact", { name: "02.27_НЕЗАВЕРШЕНО_140940" });
  const personnel = buildPersonnel(32);
  runtime.use(active, personnel, legacy, requested, nextYear, interrupted);

  const touched = [];
  runtime.context.syncMonthlyCallsignsFromPersonnel_ = (name) => {
    touched.push(name);
    return { ok: true, sheet: name, rowsWritten: 1 };
  };
  assert.equal(runtime.context.syncMonthlyCallsignsForPersonnelUpdate_({ monthSheet: "02.27" }).sheet, "02.27");
  assert.deepEqual(touched.splice(0), ["02.27"]);
  assert.equal(runtime.context.syncMonthlyCallsignsForPersonnelUpdate_({ month: "02" }).sheet, "02");
  assert.deepEqual(touched.splice(0), ["02"]);
  const result = runtime.context.syncMonthlyCallsignsForPersonnelUpdate_({ includeHistory: true });
  assert.deepEqual(touched, ["02", "02.27", "02.28", "12.26"]);
  assert.equal(result.sheetCount, 4);
  assert.equal(result.rowsWritten, 4);
}

{
  // Swap two people in PERSONNEL: schedule cells must move with Callsign.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact");
  // Seed matching callsigns so remap has identity overlap (not a full label replace).
  for (let row = 2; row <= 32; row++) {
    month.cell(row, 2).value = `CALL_${row}`;
    month.cell(row, 3).formula = "";
  }
  month.cell(2, 3).value = "SCHEDULE_2";
  month.cell(3, 3).value = "SCHEDULE_3";
  const personnel = buildPersonnel(32, {
    2: { callsign: "CALL_3", lastName: "LAST_3", firstName: "FIRST_3" },
    3: { callsign: "CALL_2", lastName: "LAST_2", firstName: "FIRST_2" },
  });
  runtime.use(month, personnel);
  const swapped = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(swapped.personRemap && swapped.personRemap.remapped, true);
  assert.ok((swapped.personRemap && swapped.personRemap.moved) >= 2);
  assert.equal(month.valueAt(2, 2), "CALL_3");
  assert.equal(month.valueAt(3, 2), "CALL_2");
  assert.equal(
    month.valueAt(2, 3),
    "SCHEDULE_3",
    "day codes must follow the person after PERSONNEL reorder",
  );
  assert.equal(month.valueAt(3, 3), "SCHEDULE_2");
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact");
  const personnel = buildPersonnel(33, {
    33: { callsign: "", lastName: "Петренко" },
  });
  const scheduleBefore = scheduleSnapshot(month, 3);
  runtime.use(month, personnel);

  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(result.rowsInserted, 1, "row 33 must expand a 2:32 area");
  assert.equal(result.personnelRows, 32);
  assert.equal(result.summaryStartRow, 35);
  assert.equal(month.valueAt(33, 2), "Петренко");
  assert.equal(month.valueAt(34, 2), "", "separator row must remain blank");
  assert.deepEqual(scheduleSnapshot(month, 3), scheduleBefore);
  assert.equal(month.valueAt(33, 3), "", "schedule values must not be copied");
  assertRowTemplateCopied(month, 33, 32, 33);
  assert.equal(month.cell(33, 1).formulaR1C1, "=COUNTA(RC[2]:RC[32])");
  assert.equal(month.valueAt(35, 2), "За_штатом");
  assert.equal(month.cell(35, 3).formulaR1C1, "=COUNTA(R2C:R[-2]C)");
  assert.equal(
    month.cell(35, 3).formula,
    "=COUNTA($C$2:$AG$33)",
    "absolute summary COUNTIF/COUNTA ranges must grow with the schedule",
  );
  assert.match(
    month.cell(36, 3).formula,
    /\$C\$2:\$AG\$33/,
    "INDEX/ROWS schedule spans must remap to the new end row",
  );
  assert.equal(month.cell(35, 2).format, "summary-label");
  assert.equal(month.cell(35, 2).validation, "summary-validation");
  assert.equal(month.cell(35, 2).conditionalFormat, "summary-conditional");
  assert.equal(month.merges[0].startRow, 35);
  assert.equal(month.conditionalRules.length, 2, "sheet-level CF count must survive expand");
  assert.equal(month.conditionalRules[0].startRow, 2);
  assert.equal(month.conditionalRules[0].endRow, 33, "schedule CF must extend onto new row");
  assert.equal(month.conditionalRules[1].startRow, 35);
  assert.equal(
    month.copyCalls.some((call) => call.pasteType === "PASTE_CONDITIONAL_FORMATTING"),
    false,
    "must not paste conditional formatting during capacity expand",
  );
  assert.ok(result.formulaSync && result.formulaSync.rewritten > 0);
  assert.deepEqual(
    JSON.parse(JSON.stringify(runtime.context.findSummaryBlockLocation_(month))),
    JSON.parse(
      JSON.stringify(runtime.context.findMonthlySummaryBlockLocation_(month)),
    ),
  );

  const insertCount = month.insertedRows;
  const writeCount = month.setValuesCalls;
  const second = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(second.rowsInserted, 0);
  assert.equal(second.skippedWrite, true);
  assert.equal(month.insertedRows, insertCount);
  assert.equal(month.setValuesCalls, writeCount);
  assert.equal(second.summaryStartRow, 35);
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact");
  const personnel = buildPersonnel(60, {
    20: { callsign: "", lastName: "" },
    40: { callsign: "", lastName: "" },
    41: { callsign: "ПісляПрогалини", lastName: "" },
    60: { callsign: "", lastName: "Шістдесят" },
  });
  const scheduleExpected = scheduleSnapshot(month, 3);
  // Empty PERSONNEL slots must not keep the previous person's day codes.
  scheduleExpected[18] = "";
  runtime.use(month, personnel);

  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(result.personnelRows, 59);
  assert.equal(result.rowsInserted, 28);
  assert.equal(result.summaryStartRow, 62);
  assert.equal(result.capacityRows, 59);
  assert.equal(month.valueAt(20, 2), "");
  assert.equal(month.valueAt(40, 2), "");
  assert.equal(month.valueAt(41, 2), "ПісляПрогалини");
  assert.equal(month.valueAt(60, 2), "Шістдесят");
  assert.equal(month.valueAt(61, 2), "");
  assert.equal(month.valueAt(62, 2), "За_штатом");
  assert.equal(month.cell(62, 3).formulaR1C1, "=COUNTA(R2C:R[-2]C)");
  assert.equal(month.cell(62, 3).formula, "=COUNTA($C$2:$AG$60)");
  assert.deepEqual(scheduleSnapshot(month, 3), scheduleExpected);

  const second = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(second.rowsInserted, 0);
  assert.equal(second.skippedWrite, true);
  assert.equal(second.summaryStartRow, 62);
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("standard");
  const personnel = buildPersonnel(33, {
    33: { callsign: "", lastName: "Стандарт" },
  });
  const scheduleBefore = scheduleSnapshot(month, 8);
  runtime.use(month, personnel);

  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(result.rowsInserted, 1);
  assert.equal(month.valueAt(33, 2), "Стандарт");
  assert.equal(month.cell(33, 1).formulaR1C1, "");
  assert.equal(month.valueAt(33, 1), "");
  assertRowTemplateCopied(month, 33, 32, 38);
  assert.deepEqual(scheduleSnapshot(month, 8), scheduleBefore);
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 36 });
  const personnel = buildPersonnel(33);
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month);
  assert.equal(result.rowsInserted, 0, "existing free rows must be used first");
  assert.equal(result.summaryStartRow, 36);
  assert.equal(month.valueAt(33, 2), "CALL_33");
  assert.equal(month.valueAt(35, 2), "", "one separator must be retained");
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { includeSummary: false });
  const personnel = buildPersonnel(33);
  const before = JSON.stringify(
    month.rows.map((row) => row.map((cell) => [cell.value, cell.formulaR1C1])),
  );
  runtime.use(month, personnel);

  assert.throws(
    () => runtime.context.syncMonthlyCallsignsFromPersonnel_(month),
    /не знайдено формульний блок зведення.*синхронізацію зупинено без змін/i,
  );
  assert.equal(month.insertedRows, 0);
  assert.equal(month.setValuesCalls, 0);
  assert.equal(
    JSON.stringify(
      month.rows.map((row) => row.map((cell) => [cell.value, cell.formulaR1C1])),
    ),
    before,
  );
}

{
  const runtime = loadSyncContext();
  assert.equal(
    runtime.context._monthlyRemapScheduleFormulaText_(
      '=BYCOL($C$2:INDEX($C$2:$AG$32, ROWS($C$2:$AG$32), COUNT($C$1:$AG$1)))',
      { startRow: 2, endRow: 32, startCol: 3, endCol: 33 },
      { startRow: 2, endRow: 40, startCol: 3, endCol: 34 },
    ),
    '=BYCOL($C$2:INDEX($C$2:$AH$40, ROWS($C$2:$AH$40), COUNT($C$1:$AH$1)))',
  );
  assert.equal(
    runtime.context._monthlyRemapScheduleFormulaText_(
      '=COUNTIF(H2:AL2, "БР")+COUNTIF(PERSONNEL!P2:P31, "<>")',
      { startRow: 2, endRow: 32, startCol: 8, endCol: 38 },
      { startRow: 2, endRow: 32, startCol: 8, endCol: 39 },
    ),
    '=COUNTIF(H2:AM2, "БР")+COUNTIF(PERSONNEL!P2:P31, "<>")',
    "must remap same-row day spans but never sheet-qualified refs",
  );
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 40 });
  // Extra empty capacity rows 33..38 before separator 39 / summary 40.
  const personnel = buildPersonnel(30);
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.rowsDeleted, 8, "create-time shrink drops unused capacity");
  assert.equal(result.capacityRows, 29);
  assert.equal(result.summaryStartRow, 32);
  assert.equal(month.valueAt(32, 2), "За_штатом");
  assert.ok(result.formulaSync && result.formulaSync.rewritten > 0);
  assert.equal(month.cell(32, 3).formula, "=COUNTA($C$2:$AG$30)");
}

{
  // 33 PERSONNEL data rows (sheet rows 2..34). Grid must include the last person
  // even when compact BR formulas are absent on template rows.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 35 });
  for (let row = 2; row <= 32; row++) {
    month.cell(row, 1).formulaR1C1 = "";
  }
  month.cell(33, 2).value = "OLD_33";
  month.cell(35, 3).formula = "=COUNTA($C$2:$AG$33)";
  const personnel = buildPersonnel(34, {
    34: { callsign: "ОСТАННІЙ", lastName: "Коваленко" },
  });
  runtime.use(month, personnel);

  const activeRows = runtime.context.getPersonnelActiveRows_();
  assert.equal(activeRows.length, 33, "fixture must expose 33 active people");

  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.personnelRows, 33, "must read every PERSONNEL data row");
  assert.equal(
    result.capacityRows,
    33,
    "capacity must expand to every PERSONNEL data row",
  );
  assert.equal(
    result.rowsWritten,
    result.personnelRows,
    "sync must write personnelRows callsigns (no off-by-one truncate)",
  );
  assert.equal(
    result.activeRowsCount,
    activeRows.length,
    "sync must report activeRows.length for regression guards",
  );
  assert.ok(
    result.personnelRows >= result.activeRowsCount,
    "positional personnelRows must cover all active people",
  );
  assert.equal(month.valueAt(34, 2), "ОСТАННІЙ", "last callsign must be written");
  assert.equal(result.capacityEndRow, 34);
  assert.equal(result.codeRangeA1, "C2:AG34");
  assert.equal(
    runtime.context._monthlyCodeBoundsFromSheet_(month).endRow,
    34,
    "detected schedule bounds must include the last callsign row",
  );
  assert.equal(
    month.cell(result.summaryStartRow, 3).formula,
    "=COUNTA($C$2:$AG$34)",
    "summary formulas must grow through the last schedule row",
  );
  assert.ok(result.formulaSync && result.formulaSync.rewritten > 0);
}

{
  // Create-path style: skipFormulaRewrite during sync, then remap with capacity bounds.
  const runtime = loadSyncContext();
  const src = buildMonthSheet("compact", { summaryStart: 34, name: "07" });
  for (let row = 2; row <= 32; row++) src.cell(row, 1).formulaR1C1 = "";
  const month = buildMonthSheet("compact", { summaryStart: 34, name: "08" });
  for (let row = 2; row <= 32; row++) month.cell(row, 1).formulaR1C1 = "";
  month.cell(34, 3).formula = "=COUNTA($C$2:$AG$32)";
  const personnel = buildPersonnel(34, {
    34: { callsign: "ОСТАННІЙ", lastName: "Коваленко" },
  });
  runtime.use(month, personnel);

  const sourceBounds = runtime.context._monthlyCodeBoundsFromSheet_(src);
  assert.equal(sourceBounds.endRow, 32);
  const syncResult = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
    skipFormulaRewrite: true,
  });
  const afterBounds = runtime.context._monthlyBoundsWithEndRow_(
    syncResult.scheduleBounds ||
      runtime.context._monthlyCodeBoundsFromSheet_(month),
    syncResult.capacityEndRow,
  );
  const formulaSync = runtime.context.rewriteMonthlyScheduleFormulasToCodeRange_(
    month,
    sourceBounds,
    afterBounds,
  );
  assert.equal(month.valueAt(34, 2), "ОСТАННІЙ");
  assert.equal(month.valueAt(1, 3), "01.07.2026", "date headers must survive formula remap");
  assert.equal(month.valueAt(1, 2), "Позивний");
  assert.equal(month.setFormulasCalls, 0, "must not setFormulas on the mixed grid");
  assert.ok(month.setFormulaCalls > 0);
  assert.equal(syncResult.capacityRows, 33);
  assert.equal(afterBounds.endRow, 34);
  assert.ok(formulaSync.rewritten > 0);
  assert.equal(month.cell(syncResult.summaryStartRow, 3).formula, "=COUNTA($C$2:$AG$34)");
}

{
  // Apps Script Range.setFormulas("") on mixed cells clears VALUES, not only formulas.
  const sheet = buildMonthSheet("compact");
  assert.equal(sheet.valueAt(2, 2), "CALL_2");
  const mixed = sheet.getRange(1, 1, sheet.getLastRow(), sheet.getLastColumn());
  mixed.setFormulas(mixed.getFormulas());
  assert.equal(sheet.valueAt(2, 2), "", "setFormulas on mixed grid wipes callsigns");
  assert.equal(sheet.valueAt(1, 3), "", "setFormulas on mixed grid wipes dates");
}

{
  // createNextMonth 31→30 days (e.g. 08→09): column shrink remaps formulas
  // without touching callsigns/dates. Same personnel row count, no expand/shrink.
  const runtime = loadSyncContext();
  const src = buildMonthSheet("compact", { summaryStart: 34, name: "08" });
  const month = buildMonthSheet("compact", { summaryStart: 34, name: "09" });
  for (let col = 3; col <= 32; col++) {
    month.cell(1, col).value = `${String(col - 2).padStart(2, "0")}.09.2026`;
  }
  month.cell(1, 33).value = "";
  for (let row = 2; row <= 32; row++) {
    month.cell(row, 3).value = "";
  }
  month.cell(34, 3).formula = "=COUNTA($C$2:$AG$32)";
  runtime.use(month, buildPersonnel(32));

  const sourceBounds = runtime.context._monthlyCodeBoundsFromSheet_(src);
  assert.equal(sourceBounds.endCol, 33);
  const afterBounds = runtime.context._monthlyCodeBoundsFromSheet_(month);
  assert.equal(afterBounds.endCol, 32, "September date grid must be 30 days");
  const formulaSync = runtime.context.rewriteMonthlyScheduleFormulasToCodeRange_(
    month,
    sourceBounds,
    afterBounds,
  );
  assert.ok(formulaSync.rewritten > 0);
  assert.equal(month.setFormulasCalls, 0);
  assert.equal(month.valueAt(2, 2), "CALL_2", "copied callsigns must survive 31→30 remap");
  assert.equal(month.valueAt(32, 2), "CALL_32");
  assert.equal(month.valueAt(1, 2), "Позивний");
  assert.equal(month.valueAt(1, 3), "01.09.2026");
  assert.equal(month.valueAt(1, 32), "30.09.2026");
  assert.equal(month.cell(34, 3).formula, "=COUNTA($C$2:$AF$32)");
}

{
  // Hard gate: createNextMonth must not treat failed callsign/formula sync as success.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { name: "08" });
  runtime.use(month, buildPersonnel(32));

  assert.throws(
    () =>
      runtime.context._assertCreateNextMonthSyncSucceeded_({
        sheet: month,
        intendedName: "08",
        callsignSync: { ok: false, message: "тест помилки позивних" },
        formulaSync: { ok: true, after: { endRow: 32 } },
      }),
    /незавершене.*позивн/i,
  );
  assert.match(
    month.getName(),
    /^08_НЕЗАВЕРШЕНО_/,
    "failed create must rename the partial month sheet",
  );

  const monthOk = buildMonthSheet("compact", { name: "09" });
  runtime.use(monthOk, buildPersonnel(32));
  assert.doesNotThrow(() =>
    runtime.context._assertCreateNextMonthSyncSucceeded_({
      sheet: monthOk,
      intendedName: "09",
      callsignSync: { ok: true, capacityEndRow: 32 },
      formulaSync: { ok: true, after: { endRow: 32 } },
    }),
  );
  assert.equal(monthOk.getName(), "09");

  const monthRange = buildMonthSheet("compact", { name: "10" });
  runtime.use(monthRange, buildPersonnel(32));
  assert.throws(
    () =>
      runtime.context._assertCreateNextMonthSyncSucceeded_({
        sheet: monthRange,
        intendedName: "10",
        callsignSync: { ok: true, capacityEndRow: 40 },
        formulaSync: { ok: true, after: { endRow: 32 } },
      }),
    /поза діапазоном формул/,
  );
  assert.match(monthRange.getName(), /^10_НЕЗАВЕРШЕНО_/);
}

{
  // A computed/admin-only tail must not become four extra schedule rows.
  // Preserve interior vacant slots and a real final staffed/established slot.
  for (const layout of ["compact", "standard"]) {
    for (const lastRow of [34, 30, 38, 60]) {
      const runtime = loadSyncContext();
      const month = buildMonthSheet(layout, { summaryStart: 36 });
      const personnel = buildPersonnel(lastRow, {
        12: { callsign: "", lastName: "", firstName: "" },
      });
      personnel.cell(1, 4).value = "Age";
      for (let row = lastRow + 1; row <= lastRow + 4; row++) {
        personnel.cell(row, 4).formula = '=IF(TRUE,"","")';
      }
      assert.equal(personnel.getLastRow(), lastRow + 4);
      runtime.use(month, personnel);
      const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
        allowShrink: true,
      });
      assert.equal(result.personnelRows, lastRow - 1);
      assert.equal(result.capacityEndRow, lastRow);
      assert.equal(result.summaryStartRow, lastRow + 2);
      assert.equal(month.valueAt(lastRow + 2, 2), "За_штатом");
      assert.equal(month.valueAt(lastRow + 1, 2), "");
      assert.equal(month.valueAt(12, 2), "");
      assert.equal(result.scheduleBounds.endRow, lastRow);
      const again = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
        allowShrink: true,
      });
      assert.equal(again.rowsInserted + again.rowsDeleted, 0);
    }
  }
}

{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 40 });
  const personnel = buildPersonnel(34);
  personnel.cell(1, 4).value = "Position";
  personnel.cell(35, 4).value = "Vacant slot";
  personnel.cell(39, 4).formula = '=IF(TRUE,"","")';
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, { allowShrink: true });
  assert.equal(result.capacityEndRow, 35, "explicit vacant slot must survive");
  assert.equal(result.summaryStartRow, 37);
  assert.equal(result.scheduleBounds.endRow, 35);
}
{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 40 });
  const personnel = buildPersonnel(34);
  personnel.cell(1, 4).value = "Position";
  personnel.cell(1, 5).value = "FML";
  personnel.cell(35, 4).value = "Vacant slot";
  personnel.cell(36, 5).value = "Full Name";
  for (let row = 37; row <= 40; row++) personnel.cell(row, 4).value = "—";
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, { allowShrink: true });
  assert.equal(result.capacityEndRow, 36);
  assert.equal(result.summaryStartRow, 38);
  assert.equal(month.valueAt(35, 2), "");
  assert.equal(month.valueAt(36, 2), "Full Name");
  assert.equal(month.valueAt(37, 2), "");
}
{
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 33 });
  const personnel = buildPersonnel(32);
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, { allowShrink: true });
  assert.equal(result.summaryStartRow, 34, "missing separator must be inserted");
  assert.equal(month.valueAt(33, 2), "");
}
{
  // The validation restore must follow schedule geometry, not raw row offsets.
  const calls = [];
  const source = { getRange: (...args) => ({
    getDataValidations: () => Array.from({length: args[2]}, (_, row) =>
      Array.from({length: args[3]}, (_, col) => `r${row}c${col}`)),
  }) };
  const target = { getRange: (...args) => ({
    clearDataValidations: () => calls.push({args, cleared: true}),
    setDataValidations: values => calls.push({args, values}),
  }) };
  const runtime = vm.createContext({
    _monthlyCodeBoundsFromSheet_: sheet => ({startRow: 2, startCol: 3, endRow: 34, endCol: sheet === source ? 33 : 30}),
    findMonthlySummaryBlockLocation_: sheet => ({startRow: sheet === source ? 40 : 36}),
    _monthlySheetRowIsBlank_: () => true,
  });
  vm.runInContext(legacyMonthOps, runtime);
  assert.equal(runtime._copyMonthSheetDataValidationsFromSource_(source, target).ok, true);
  assert.deepEqual(calls[0].args, [2, 3, 33, 28]);
  assert.equal(calls[0].values.length, 33);
  assert.equal(calls[0].values[32][27], "r32c27");
  assert.deepEqual(calls[1], {args: [2, 31, 33, 3], cleared: true});
}
{
  // Fully empty trailing PERSONNEL slots are invisible to getLastRow().
  // Keep this regression visible: if empty slots must transfer, bounds cannot
  // be built from getLastRow() alone.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 36 });
  const personnel = buildPersonnel(33);
  personnel.cell(34, 1).value = "";
  personnel.cell(34, 2).value = "";
  personnel.cell(34, 3).value = "";
  personnel.cell(35, 1).value = "";
  assert.equal(personnel.getLastRow(), 33, "fixture: trailing empties do not extend getLastRow");
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.personnelRows, 32, "rows 2..33 inclusive");
  assert.equal(
    result.capacityEndRow,
    33,
    "current getLastRow() bounds stop before fully empty trailing slots",
  );
  assert.ok(
    result.formulaSync &&
      result.formulaSync.after &&
      result.capacityEndRow <= result.formulaSync.after.endRow,
    "after expand/shrink last PERSONNEL row must sit inside formula range",
  );
}

{
  const runtime = loadSyncContext();
  assert.equal(
    runtime.context._monthlyAdjustFormulaRowDelta_("=A5+B$5+$C5+$D$5", 5, 8),
    "=A8+B$5+$C8+$D$5",
    "relative rows shift; absolute rows stay",
  );
  assert.equal(
    runtime.context._monthlyAdjustFormulaRowDelta_("=C2:AG2", 2, 4),
    "=C4:AG4",
  );
}

function clearMonthCapacityExcept(month, keepThroughRow, summaryStart) {
  const clearUntil = Math.min(32, (summaryStart || 34) - 1);
  for (let row = keepThroughRow + 1; row <= clearUntil; row++) {
    month.cell(row, 2).value = "";
    month.cell(row, 3).value = "";
    month.cell(row, 3).formula = "";
  }
}

{
  // Reorder: shared callsigns move schedule/notes with the person.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 6 });
  clearMonthCapacityExcept(month, 3, 6);
  month.cell(2, 2).value = "CALL_A";
  month.cell(2, 3).value = "SCHED_A";
  month.cell(2, 3).formula = "=B2";
  month.cell(3, 2).value = "CALL_B";
  month.cell(3, 3).value = "SCHED_B";
  month.cell(3, 3).formula = "=B3";
  const personnel = buildPersonnel(3, {
    2: { callsign: "CALL_B", lastName: "B", firstName: "B" },
    3: { callsign: "CALL_A", lastName: "A", firstName: "A" },
  });
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.personRemap && result.personRemap.remapped, true);
  assert.equal(month.valueAt(2, 2), "CALL_B");
  assert.equal(month.cell(2, 3).formula, "=B2", "formula row delta to dest row 2");
  assert.equal(month.valueAt(3, 2), "CALL_A");
  assert.equal(month.cell(3, 3).formula, "=B3");
}

{
  // Rename 1↔1: carry unconsumed old-callsign schedule into the new callsign slot.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 5 });
  clearMonthCapacityExcept(month, 2, 5);
  month.cell(2, 2).value = "OLD_NAME";
  month.cell(2, 3).value = "KEEP_SCHEDULE";
  month.cell(2, 3).formula = "";
  month.cell(2, 4).value = "NOTE";
  const personnel = buildPersonnel(2, {
    2: { callsign: "NEW_NAME", lastName: "Ln", firstName: "Fn" },
  });
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.ok, true);
  assert.equal(result.personRemap && result.personRemap.remapped, true);
  assert.equal(month.valueAt(2, 2), "NEW_NAME");
  assert.equal(month.valueAt(2, 3), "KEEP_SCHEDULE");
  assert.equal(month.valueAt(2, 4), "NOTE");
}

{
  // Prototype-safe queues: callsigns that collide with Object.prototype names.
  const runtime = loadSyncContext();
  const month = buildMonthSheet("compact", { summaryStart: 6 });
  clearMonthCapacityExcept(month, 3, 6);
  month.cell(2, 2).value = "constructor";
  month.cell(2, 3).value = "SCHED_CTOR";
  month.cell(2, 3).formula = "";
  month.cell(3, 2).value = "toString";
  month.cell(3, 3).value = "SCHED_TS";
  month.cell(3, 3).formula = "";
  const personnel = buildPersonnel(3, {
    2: { callsign: "toString", lastName: "T", firstName: "S" },
    3: { callsign: "constructor", lastName: "C", firstName: "T" },
  });
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.ok, true);
  assert.equal(month.valueAt(2, 2), "toString");
  assert.equal(month.valueAt(2, 3), "SCHED_TS");
  assert.equal(month.valueAt(3, 2), "constructor");
  assert.equal(month.valueAt(3, 3), "SCHED_CTOR");
}

{
  // Duplicate active callsigns must abort remap (no schedule swap).
  const runtime = loadSyncContext();
  runtime.context.getPersonnelReadOnlyStatus_ = () => ({
    duplicateActiveCallsigns: 2,
  });
  const month = buildMonthSheet("compact", { summaryStart: 6 });
  clearMonthCapacityExcept(month, 3, 6);
  month.cell(2, 2).value = "ALPHA";
  month.cell(2, 3).value = "SCHED_1";
  month.cell(2, 3).formula = "";
  month.cell(3, 2).value = "BETA";
  month.cell(3, 3).value = "SCHED_2";
  month.cell(3, 3).formula = "";
  const scheduleBefore = [month.valueAt(2, 3), month.valueAt(3, 3)];
  const personnel = buildPersonnel(3, {
    2: { callsign: "DUP", lastName: "A", firstName: "A" },
    3: { callsign: "DUP", lastName: "B", firstName: "B" },
  });
  runtime.use(month, personnel);
  const result = runtime.context.syncMonthlyCallsignsFromPersonnel_(month, {
    allowShrink: true,
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "duplicate_active_callsigns");
  assert.deepEqual(
    [month.valueAt(2, 3), month.valueAt(3, 3)],
    scheduleBefore,
    "duplicate abort must not rewrite schedules",
  );
}

assert.match(syncModule, /function _monthlyRemapPersonRowsByCallsign_/);
assert.match(syncModule, /function _monthlyAdjustFormulaRowDelta_/);
assert.match(syncModule, /Object\.create\(null\)/);
assert.match(syncModule, /_monthlyWriteSeparatedValuesAndFormulas_/);

console.log("verify-monthly-callsign-sync: OK");
