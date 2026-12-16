#!/usr/bin/env node
/**
 * Workbook regression checks that can run without Google Apps Script.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { readRepoFileByBasename } from "./lib/gas-files.mjs";

const repoRoot = path.resolve(import.meta.dirname, "..");

function readGasByBasename(fileName) {
  return readRepoFileByBasename(repoRoot, fileName, {
    errorPrefix: "verify-workbook-contract",
  });
}

function columnNumberToLetter(value) {
  let n = Number(value);
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function formatSheetDisplayValue_(value) {
  if (value instanceof Date && !isNaN(value.getTime())) {
    const day = String(value.getDate()).padStart(2, "0");
    const month = String(value.getMonth() + 1).padStart(2, "0");
    return `${day}.${month}.${value.getFullYear()}`;
  }
  return String(value ?? "");
}

function parseA1(value) {
  const match = String(value).match(/^([A-Z]+)(\d+):([A-Z]+)(\d+)$/i);
  if (!match) throw new Error(`Unsupported A1 range: ${value}`);
  const toNumber = (letters) =>
    String(letters)
      .toUpperCase()
      .split("")
      .reduce((sum, ch) => sum * 26 + ch.charCodeAt(0) - 64, 0);
  return {
    row: Number(match[2]),
    col: toNumber(match[1]),
    numRows: Number(match[4]) - Number(match[2]) + 1,
    numCols: toNumber(match[3]) - toNumber(match[1]) + 1,
  };
}

class FakeRange {
  constructor(sheet, row, col, numRows = 1, numCols = 1) {
    this.sheet = sheet;
    this.row = row;
    this.col = col;
    this.numRows = numRows;
    this.numCols = numCols;
  }

  getRow() {
    return this.row;
  }

  getColumn() {
    return this.col;
  }

  getLastColumn() {
    return this.col + this.numCols - 1;
  }

  getNumRows() {
    return this.numRows;
  }

  getNumColumns() {
    return this.numCols;
  }

  getLastRow() {
    return this.row + this.numRows - 1;
  }

  getValue() {
    return this.sheet.valueAt(this.row, this.col);
  }

  getDisplayValue() {
    return String(this.getValue() ?? "");
  }

  getDisplayValues() {
    function display(value) {
      if (
        value &&
        typeof value.getTime === "function" &&
        !Number.isNaN(value.getTime())
      ) {
        return `${String(value.getDate()).padStart(2, "0")}.${String(
          value.getMonth() + 1,
        ).padStart(2, "0")}.${value.getFullYear()}`;
      }
      return String(value ?? "");
    }
    return Array.from({ length: this.numRows }, (_, rowOffset) =>
      Array.from({ length: this.numCols }, (_, colOffset) =>
        display(this.sheet.valueAt(this.row + rowOffset, this.col + colOffset)),
      ),
    );
  }

  getValues() {
    return this.getDisplayValues();
  }

  setValues(values) {
    values.forEach((sourceRow, rowOffset) => {
      sourceRow.forEach((value, colOffset) => {
        this.sheet.setValue(this.row + rowOffset, this.col + colOffset, value);
      });
    });
    return this;
  }

  clearContent() {
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        this.sheet.setValue(this.row + rowOffset, this.col + colOffset, "");
      }
    }
    return this;
  }

  setBackground(color) {
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        this.sheet.setBackground(this.row + rowOffset, this.col + colOffset, color);
      }
    }
    return this;
  }

  setFontColor(color) {
    for (let rowOffset = 0; rowOffset < this.numRows; rowOffset++) {
      for (let colOffset = 0; colOffset < this.numCols; colOffset++) {
        this.sheet.setFontColor(this.row + rowOffset, this.col + colOffset, color);
      }
    }
    return this;
  }

  getFormula() {
    return this.sheet.formulaAt(this.row, this.col);
  }
}

class FakeSheet {
  constructor(name, rows) {
    this.name = name;
    this.rows = rows;
    this.formulas = {};
    this.backgrounds = {};
    this.fontColors = {};
  }

  getName() {
    return this.name;
  }

  getLastRow() {
    return this.rows.length - 1;
  }

  getLastColumn() {
    return Math.max(0, ...this.rows.map((row) => row.length - 1));
  }

  getMaxColumns() {
    return Math.max(0, ...this.rows.map((row) => row.length - 1));
  }

  insertColumnsAfter(afterPosition, howMany) {
    for (const row of this.rows) {
      const insertAt = Number(afterPosition) + 1;
      row.splice(insertAt, 0, ...Array(Number(howMany) || 0).fill(""));
    }
  }

  valueAt(row, col) {
    return (this.rows[row] || [])[col];
  }

  formulaAt(row, col) {
    return this.formulas[`${row}:${col}`] || "";
  }

  setFormula(row, col, formula) {
    this.formulas[`${row}:${col}`] = formula;
  }

  setValue(row, col, value) {
    while (this.rows.length <= row) {
      this.rows.push([]);
    }
    const rowRef = this.rows[row];
    while (rowRef.length <= col) {
      rowRef.push("");
    }
    rowRef[col] = value;
    delete this.formulas[`${row}:${col}`];
  }

  setBackground(row, col, color) {
    this.backgrounds[`${row}:${col}`] = color;
  }

  backgroundAt(row, col) {
    return this.backgrounds[`${row}:${col}`];
  }

  setFontColor(row, col, color) {
    this.fontColors[`${row}:${col}`] = color;
  }

  fontColorAt(row, col) {
    return this.fontColors[`${row}:${col}`];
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
}

function buildCompactJuneSheet(options = {}) {
  const rows = Array.from({ length: 46 }, () => Array(34).fill(""));
  rows[1][2] = "Позивний";
  for (let col = 3; col <= 32; col++) {
    rows[1][col] = `${String(col - 2).padStart(2, "0")}.06.2026`;
  }

  for (let row = 2; row <= 30; row++) {
    rows[row][1] = row % 3 === 0 ? 0 : 10;
    rows[row][2] = `CALLSIGN_${String(row - 1).padStart(2, "0")}`;
    rows[row][3] = "Резерв";
    rows[row][16] = "Резерв";
  }

  if (options.includeSummaryBlock === false) {
    return new FakeSheet("06", rows);
  }

  const summaryRows = [
    options.omitStaff ? null : { label: "За_штатом", value: 30 },
    { label: "За_списком", value: 29 },
    { label: "В_наявності", value: 23 },
    { label: "У_відрядженні", value: 2 },
    { label: "У_відпустці", value: 1 },
    { label: "Гусачівка", value: 3 },
    options.omitDroneCamp ? null : { label: "Drone Camp", value: 0 },
    { label: "ППД", value: 9 },
    { label: "КП", value: 2 },
    { label: "БР", value: 5 },
  ].filter(Boolean);
  summaryRows.forEach((item, index) => {
    const row = 34 + index;
    rows[row][2] = item.label;
    rows[row][16] = item.value;
  });

  return new FakeSheet("06", rows);
}

function loadWorkbookFunctions() {
  const context = vm.createContext({
    console,
    CONFIG: {
      CODE_RANGE_A1: "C2:AF30",
      DATE_ROW: 1,
      CALLSIGN_COL: 2,
      LAST_DATA_ROW: 30,
    },
    MONTHLY_CONFIG: { LAST_DATA_ROW: 30 },
    VACATION_ENGINE_CONFIG: {},
    DateUtils_: {
      normalizeDate(_value, displayValue) {
        return String(displayValue || "");
      },
    },
    getTemplateText_: () => "",
    getWasbSpreadsheet_: () => null,
    FULL_NAMES: {
      ОС: "Особовий склад",
      "Black Hawk": "Екіпаж Black Hawk",
      Гектор: "Екіпаж Гектор",
      БР: "Бойове розпорядження (100)",
      Евак: "Медевак",
      Копачі: "Охорона инженерів (копачів)",
      "1РБпАК": "Охорона позиції 1 роти безпілотних авіаційних комплексів",
      "2РБпАК": "Охорона позиції 2 роти безпілотних авіаційних комплексів",
      "1РУБпАК": "Охорона позиції 1 роти ударних безпілотних авіаційних комплексів",
      "2РУБпАК": "Охорона позиції 2 роти ударних безпілотних авіаційних комплексів",
      КП: "Командний пункт",
      ДСК: "Для службового користування",
      Резерв: "Резерв (30)",
      "*ВЗ": "Відряджений/-і до взводу зв′язку",
      "*ВМЗ": "Відряджений/-і до взводу матеріального забеспечення",
      "*1РБпАК": "Відряджений/-і до 1 роти безпілотних авіаційних комплексів",
      "*2РБпАК": "Відряджений/-і до 2 роти безпілотних авіаційних комплексів",
      "*1РУБпАК": "Відряджений/-і до 1 роти ударних безпілотних авіаційних комплексів",
      "*2РУБпАК": "Відряджений/-і до 2 роти ударних безпілотних авіаційних комплексів",
      Відрядження: "У відрядженні",
      Відпустка: "Відпустка",
      Лікарняний: "Ушпиталено/Лікарняний",
      "ППД Київ": "ППД Київ",
      Гусачівка: "Гусачівка",
      Відряд: "У відрядженні",
      Відпус: "Відпустка",
      Лікарн: "Ушпиталено/Лікарняний",
      "Drone Camp": "Drone Camp",
      "ВЛК відпустка": "Відпустка/Лікарняний",
      БЗВП: "Базова військова підготовка",
      "Н/З": "Не задіюється (0)",
      СЗЧ: "Самовільне залишення частини",
      Київ: "ППД Київ",
      Гусачі: "Гусачівка",
      Вибув: "Вибув",
    },
    SUMMARY_GROUPS: {
      Резерв: ["Резерв"],
      "Black Hawk": ["Black Hawk"],
      Гектор: ["Гектор"],
      БР: ["БР"],
      КП: ["КП"],
      Відрядження: ["Відрядження", "Відряд"],
      Відпустка: ["Відпустка", "Відпус"],
      Лікарняний: ["Лікарняний", "Лікарн"],
      "Drone Camp": ["Drone Camp"],
      "ППД Київ": ["ППД Київ", "Київ"],
      Гусачівка: ["Гусачівка", "Гусачі"],
      Вибув: ["Вибув"],
    },
  });

  for (const file of [
    "SummaryDictSumShim.gs",
    "SheetSchemas.gs",
    "MonthSheets.gs",
    "Report_SummaryData.gs",
    "Report_DailySimple.gs",
    "Report_DailyDetailed.gs",
    "Summaries.gs",
  ]) {
    vm.runInContext(readGasByBasename(file), context, {
      filename: file,
    });
  }

  return context;
}

const context = loadWorkbookFunctions();
const sheet = buildCompactJuneSheet();
const layout = context.detectMonthlyLayoutFromSheet_(sheet);

assert.equal(layout.layout, "compact");
assert.equal(layout.codeRangeA1, "C2:AF30");

const julySheetFromJune = buildCompactJuneSheet({ includeSummaryBlock: false });
const julyGrid = context._setMonthDatesRow_(julySheetFromJune, 7, 2026);
const julyLayout = context.detectMonthlyLayoutFromSheet_(julySheetFromJune);
assert.equal(julyGrid.daysInMonth, 31);
assert.equal(julyGrid.clearRangeA1, "C2:AG30");
assert.equal(julyLayout.codeRangeA1, "C2:AG30");
assert.equal(julySheetFromJune.valueAt(1, 33).getDate(), 31);
assert.equal(julySheetFromJune.valueAt(1, 33).getMonth(), 6);
assert.equal(julySheetFromJune.backgroundAt(1, 6), "#f4cccc");
assert.equal(julySheetFromJune.fontColorAt(1, 6), "#000000");
assert.equal(julySheetFromJune.backgroundAt(1, 8), null);
assert.equal(julySheetFromJune.fontColorAt(1, 8), "#000000");

julySheetFromJune.setBackground(1, 9, "#f4cccc");
julySheetFromJune.setFontColor(1, 9, "#cc0000");
julySheetFromJune.setBackground(1, 33, "#f4cccc");
julySheetFromJune.setFontColor(1, 33, "#cc0000");
const aprilGrid = context._setMonthDatesRow_(julySheetFromJune, 4, 2026);
assert.equal(aprilGrid.daysInMonth, 30);
assert.equal(
  aprilGrid.clearRangeA1,
  "C2:AG30",
  "shorter target month must still clear stale copied day columns",
);
assert.equal(julySheetFromJune.valueAt(1, 33), "");
assert.equal(julySheetFromJune.backgroundAt(1, 6), "#f4cccc");
assert.equal(julySheetFromJune.fontColorAt(1, 6), "#000000");
assert.equal(julySheetFromJune.backgroundAt(1, 9), null);
assert.equal(julySheetFromJune.fontColorAt(1, 9), "#000000");
assert.equal(julySheetFromJune.backgroundAt(1, 33), null);
assert.equal(julySheetFromJune.fontColorAt(1, 33), "#000000");

const juneWeekendCarryover = buildCompactJuneSheet({ includeSummaryBlock: false });
// June 2026: col 8 = day 6 (Sat), col 9 = day 7 (Sun)
juneWeekendCarryover.setBackground(1, 8, "#f4cccc");
juneWeekendCarryover.setFontColor(1, 8, "#cc0000");
juneWeekendCarryover.setBackground(1, 9, "#f4cccc");
juneWeekendCarryover.setFontColor(1, 9, "#cc0000");
context._setMonthDatesRow_(juneWeekendCarryover, 7, 2026);
// July 2026: col 8 = day 6 (Mon), col 9 = day 7 (Tue) — must not inherit June weekend paint
assert.equal(juneWeekendCarryover.backgroundAt(1, 8), null);
assert.equal(juneWeekendCarryover.fontColorAt(1, 8), "#000000");
assert.equal(juneWeekendCarryover.backgroundAt(1, 9), null);
assert.equal(juneWeekendCarryover.fontColorAt(1, 9), "#000000");
assert.equal(juneWeekendCarryover.backgroundAt(1, 6), "#f4cccc", "July Sat day 4");
assert.equal(juneWeekendCarryover.backgroundAt(1, 11), null, "July Thu day 9");

assert.equal(
  context.countMonthlyScheduleRowsForColumn_(sheet, 16),
  29,
  "compact monthly footer rows must not be counted as personnel",
);

assert.equal(context.findDateColumnInMonthSheet_(sheet, "14.06.2026"), 16);

const summary = context.buildDaySummaryForColumn_(sheet, 16);
assert.match(summary, /^14\.06\n\nЗа штатом: 30/);
assert.match(summary, /За списком: 29/);
assert.match(summary, /В наявності: 23/);
assert.match(summary, /У відрядженні: 2/);
assert.match(summary, /У відпустці: 1/);
assert.match(summary, /Гусачівка: 3/);
assert.match(summary, /Drone Camp: 0/);
assert.match(summary, /ППД: 9/);
assert.match(summary, /КП: 2/);
assert.match(summary, /БР: 5/);
assert.doesNotMatch(summary, /За_списком/);
assert.doesNotMatch(summary, /В_наявності/);
assert.doesNotMatch(summary, /У_відрядженні/);
assert.doesNotMatch(summary, /У_відпустці/);
assert.doesNotMatch(summary, /Drone_Camp/);
assert.doesNotMatch(summary, /За_штатом/);
assert.doesNotMatch(summary, /Особовий склад —/);

assert.equal(context.parseSummaryNumber_("29"), 29);
assert.equal(context.parseSummaryNumber_("29 осіб"), 29);
assert.equal(context.parseSummaryNumber_("  29  "), 29);
assert.equal(context.parseSummaryNumber_("—"), 0);

const location = context.findSummaryBlockLocation_(sheet);
assert.equal(location.labelCol, 2);
assert.equal(location.startRow, 34);

const block = context.readDailySummaryFromFormulaBlockForSheet_(
  sheet,
  "14.06.2026",
  0,
);
assert.equal(block.monthSheetName, "06");
assert.equal(block.dateColumn, 16);
assert.equal(block.values.За_штатом, 30);
assert.equal(block.values.За_списком, 29);
assert.equal(block.values.Drone_Camp, 0);

const missingValueSummary = context.buildDaySummaryForColumn_(
  buildCompactJuneSheet({ omitDroneCamp: true }),
  16,
);
assert.match(missingValueSummary, /Drone Camp: 0/);

const missingStaffSummary = context.buildDaySummaryForColumn_(
  buildCompactJuneSheet({ omitStaff: true }),
  16,
);
assert.match(missingStaffSummary, /^14\.06\n\nЗа штатом: 0/);

assert.throws(
  () =>
    context.readDailySummaryFromFormulaBlockForSheet_(sheet, "15.07.2026", 0),
  /Не знайдено колонку дати/,
);
assert.throws(
  () =>
    context.readDailySummaryFromFormulaBlockForSheet_(
      buildCompactJuneSheet({ includeSummaryBlock: false }),
      "14.06.2026",
      0,
    ),
  /Не знайдено формульний блок зведення/,
);

const originalGetEntries = context.getMonthlyScheduleEntriesForColumn_;
const originalPersonnelMap = context.getPersonnelMapByCallsignAll_;
const originalResolveFml = context.resolveSummaryPersonFml_;

context.getMonthlyScheduleEntriesForColumn_ = function (_sheet, _col) {
  return [
    { rowIndex: 2, callsign: "CALLSIGN_01", code: "БР" },
    { rowIndex: 3, callsign: "CALLSIGN_02", code: "КП" },
    { rowIndex: 4, callsign: "CALLSIGN_03", code: "Відпус" },
    { rowIndex: 5, callsign: "CALLSIGN_04", code: "Відряд" },
    { rowIndex: 6, callsign: "CALLSIGN_05", code: "БР" },
  ];
};
context.getPersonnelMapByCallsignAll_ = function () {
  return {
    CALLSIGN_01: { fml: "Іваненко Іван Іванович" },
    CALLSIGN_02: { fml: "Петренко Петро Петрович" },
    CALLSIGN_03: { fml: "Сидоренко Сидір Сидорович" },
    CALLSIGN_04: { fml: "Коваль Костянтин Костянтинович" },
    CALLSIGN_05: { fml: "Шевченко Тарас Григорович" },
  };
};
context.resolveSummaryPersonFml_ = function (
  _sheet,
  _rowIndex,
  callsign,
  personnelByCallsign,
) {
  const key = String(callsign || "").trim();
  const rec = personnelByCallsign && personnelByCallsign[key];
  return String((rec && rec.fml) || "").trim();
};

const people = context.collectPeopleDetailed_(sheet, 16);
assert.equal(people.length, 5);
assert.ok(people.some((p) => p.code === "БР"));
assert.ok(people.some((p) => p.code === "КП"));
assert.ok(people.some((p) => p.code === "Відпус"));
assert.ok(people.some((p) => p.code === "Відряд"));

const detailed = context.formatDetailedSummary_("14.06.2026", people);
assert.match(detailed, /\*Бойове розпорядження \(100\)\* — 2/);
assert.match(detailed, /\*Командний пункт\* — 1/);
assert.match(detailed, /\*Відпустка\* — 1/);
assert.match(detailed, /\*У відрядженні\* — 1/);
assert.ok(
  detailed.indexOf("Бойове розпорядження") < detailed.indexOf("Командний пункт"),
  "DICT_SUM order must keep БР before КП",
);

context.getMonthlyScheduleEntriesForColumn_ = originalGetEntries;
context.getPersonnelMapByCallsignAll_ = originalPersonnelMap;
context.resolveSummaryPersonFml_ = originalResolveFml;

const dictSumRules = context.getDefaultDictSumRules_();
const actualDictSumTruth = Array.from(dictSumRules, (rule) => [
  String(rule.code),
  Number(rule.order),
  String(rule.label),
]);
const expectedDictSumTruth = [
  ["Black Hawk", 10, "Екіпаж Black Hawk"],
  ["Гектор", 15, "Екіпаж Гектор"],
  ["БР", 20, "Бойове розпорядження (100)"],
  ["Евак", 25, "Медевак"],
  ["Копачі", 30, "Охорона инженерів (копачів)"],
  ["1РБпАК", 35, "Охорона позиції 1 роти безпілотних авіаційних комплексів"],
  ["2РБпАК", 40, "Охорона позиції 2 роти безпілотних авіаційних комплексів"],
  ["1РУБпАК", 45, "Охорона позиції 1 роти ударних безпілотних авіаційних комплексів"],
  ["2РУБпАК", 100, "Охорона позиції 2 роти ударних безпілотних авіаційних комплексів"],
  ["КП", 105, "Командний пункт"],
  ["ДСК", 110, "Для службового користування"],
  ["Резерв", 140, "Резерв (30)"],
  ["*ВЗ", 145, "Відряджений/-і до взводу зв′язку"],
  ["*ВМЗ", 150, "Відряджений/-і до взводу матеріального забеспечення"],
  ["*1РБпАК", 155, "Відряджений/-і до 1 роти безпілотних авіаційних комплексів"],
  ["*2РБпАК", 160, "Відряджений/-і до 2 роти безпілотних авіаційних комплексів"],
  ["*1РУБпАК", 165, "Відряджений/-і до 1 роти ударних безпілотних авіаційних комплексів"],
  ["*2РУБпАК", 200, "Відряджений/-і до 2 роти ударних безпілотних авіаційних комплексів"],
  ["Відрядження", 205, "У відрядженні"],
  ["Лікарняний", 210, "Ушпиталено/Лікарняний"],
  ["ППД Київ", 215, "ППД Київ"],
  ["Гусачівка", 220, "Гусачівка"],
  ["Drone Camp", 225, "Drone Camp"],
  ["ВЛК відпустка", 230, "Відпустка/Лікарняний"],
  ["Відпустка", 235, "Відпустка"],
  ["БЗВП", 240, "Базова військова підготовка"],
  ["Н/З", 245, "Не задіюється (0)"],
  ["СЗЧ", 300, "Самовільне залишення частини"],
  ["Вибув", 333, "Вибув"],
];
assert.deepEqual(
  actualDictSumTruth,
  expectedDictSumTruth,
  "DICT_SUM defaults must match the canonical code/service/order table",
);
assert.equal(
  context.SUMMARY_GROUPS["Відпустка"].includes("Відпус"),
  true,
  "legacy vacation code must map to canonical Відпустка group",
);
assert.equal(
  context.SUMMARY_GROUPS["Гусачівка"].includes("Гусачі"),
  true,
  "legacy Гусачі code must map to canonical Гусачівка group",
);

const dictMaterializeHolder = { dictSheet: null, dictSumSheet: null };
const dictMaterializeContext = vm.createContext({
  console,
  CONFIG: {
    DICT_SHEET: "DICT",
    DICT_SUM_SHEET: "DICT_SUM",
  },
  CacheService: {
    getScriptCache() {
      return { remove() {} };
    },
  },
  cacheKeyDict_: () => "DICT_TEST",
  DataAccess_: {
    getSheet(schemaKey) {
      if (schemaKey === "dict") return dictMaterializeHolder.dictSheet;
      if (schemaKey === "dictSum") return dictMaterializeHolder.dictSumSheet;
      return null;
    },
  },
});
vm.runInContext(readGasByBasename("DictMaterialize.gs"), dictMaterializeContext, {
  filename: "DictMaterialize.gs",
});

const dictSumSheet = new FakeSheet("DICT_SUM", [
  [],
  ["", "Код", "Назва", "Порядок"],
  ["", "БР", "Бойове розпорядження", "20"],
  ["", "КП", "Командний пункт", "105"],
]);
const dictSheet = new FakeSheet("DICT", [
  [],
  ["", "Код", "Вид служби", "Місце", "Завдання"],
  ["", "STALE_A", "STALE_B", "Kyiv", "Task 1"],
  ["", "TAIL_A", "TAIL_B", "Lviv", "Task 2"],
  ["", "TAIL2_A", "TAIL2_B", "", ""],
]);
dictSheet.setFormula(1, 1, "=ARRAYFORMULA(DICT_SUM!A1:A)");
dictSheet.setFormula(1, 2, "=ARRAYFORMULA(DICT_SUM!B1:B)");

dictMaterializeHolder.dictSheet = dictSheet;
dictMaterializeHolder.dictSumSheet = dictSumSheet;

const dictMaterializeResult =
  dictMaterializeContext.materializeDictFromDictSum_();
assert.equal(dictMaterializeResult.ok, true);
assert.equal(dictMaterializeResult.rowsWritten, 3);

assert.equal(dictSheet.valueAt(1, 1), "Код");
assert.equal(dictSheet.valueAt(1, 2), "Назва");
assert.equal(dictSheet.valueAt(2, 1), "БР");
assert.equal(dictSheet.valueAt(2, 2), "Бойове розпорядження");
assert.equal(dictSheet.valueAt(3, 1), "КП");
assert.equal(dictSheet.valueAt(3, 2), "Командний пункт");
assert.equal(dictSheet.valueAt(4, 1), "");
assert.equal(dictSheet.valueAt(4, 2), "");
assert.equal(dictSheet.formulaAt(1, 1), "");
assert.equal(dictSheet.formulaAt(1, 2), "");
assert.equal(dictSheet.valueAt(2, 3), "Kyiv", "DICT place column must stay intact");
assert.equal(dictSheet.valueAt(2, 4), "Task 1", "DICT tasks column must stay intact");

const mirrored = dictMaterializeContext.readDictSumMirrorValues_(dictSumSheet);
assert.deepEqual(mirrored, [
  ["Код", "Назва"],
  ["БР", "Бойове розпорядження"],
  ["КП", "Командний пункт"],
]);

const monthOpsSource = readGasByBasename("UseCases.MonthOps.gs");
assert.match(
  monthOpsSource,
  /scenario:\s*"switchBotToMonth"[\s\S]*idempotency:\s*false/,
  "switchBotToMonth must not suppress repeat switches via idempotency",
);
assert.match(
  monthOpsSource,
  /setBotMonthSheetName_\(input\.month\);[\s\S]*\.activate\(\)/,
  "switchBotToMonth must activate the target month sheet tab",
);
assert.match(
  readGasByBasename("MonthSheets.gs"),
  /_resetMonthDateHeaderStyle_[\s\S]*setBackground\(null\)[\s\S]*setFontColor\("#000000"\)/,
  "month date header reset must clear background and force black text",
);
assert.doesNotMatch(
  readGasByBasename("MonthSheets.gs"),
  /weekendFont|setFontColor\(['"]#cc0000['"]\)/,
  "weekend date headers must not paint red text",
);

const codeConfigSource = fs.readFileSync(
  path.join(repoRoot, "core", "Code.gs"),
  "utf8",
);
assert.match(
  codeConfigSource,
  /SLOT_COL_WIDTH:\s*30/,
  "monthly column A width must be 30",
);
assert.match(
  codeConfigSource,
  /CALLSIGN_COL_WIDTH:\s*160/,
  "monthly column B width must be 160",
);
assert.match(
  codeConfigSource,
  /DATA_COL_WIDTH:\s*130/,
  "monthly schedule/day column width must be 130",
);
assert.match(
  codeConfigSource,
  /"Black Hawk": \["Black Hawk", "Black"\]/,
  "legacy schedule code Black must fold into Black Hawk",
);
assert.match(
  codeConfigSource,
  /"Drone Camp": \["Drone Camp", "DC"\]/,
  "legacy schedule code DC must fold into Drone Camp",
);
assert.match(codeConfigSource, /Копачі:/);
assert.match(codeConfigSource, /"ВЛК відпустка":/);
assert.match(codeConfigSource, /"Н\/З":/);
assert.match(codeConfigSource, /ДСК:/);

const sheetStandardsSource = readGasByBasename("SheetStandards.gs");
assert.match(
  sheetStandardsSource,
  /getMonthlyCodeRangeA1ForSheet_/,
  "monthly column widths must adapt to live schedule/code range",
);
assert.match(
  sheetStandardsSource,
  /findMonthlyNotesCol_/,
  "monthly column widths must stop before notes column when present",
);
assert.match(
  monthOpsSource,
  /applyColumnWidthsStandardsToSheet_\(newSheet\)/,
  "Stage7 createNextMonth must re-apply column widths after syncs",
);
assert.match(
  readGasByBasename("MonthSheets.gs"),
  /applyColumnWidthsStandardsToSheet_\(newSheet\)/,
  "legacy createNextMonthSheet must re-apply column widths after syncs",
);

const dictShimContext = vm.createContext({});
vm.runInContext(readGasByBasename("Stage7PhoneDictPayloadShims.gs"), dictShimContext, {
  filename: "Stage7PhoneDictPayloadShims.gs",
});
const blankHeaderDict = dictShimContext._buildDictMapFromValues_([
  ["", "", "Місце", "Завдання"],
  ["Black Hawk", "Екіпаж Black Hawk", "", "Супровід екіпажів"],
  ["*ВЗ", "Відряджений/-і до взводу зв′язку", "ВЗ", ""],
]);
assert.equal(blankHeaderDict["Black Hawk"].label, "Екіпаж Black Hawk");
assert.equal(blankHeaderDict["Black Hawk"].place, "");
assert.equal(blankHeaderDict["Black Hawk"].task, "Супровід екіпажів");
assert.equal(blankHeaderDict["*ВЗ"].place, "ВЗ");
const labeledDict = dictShimContext._buildDictMapFromValues_([
  ["Code", "Type of service", "Місце", "Завдання"],
  ["БР", "Бойове розпорядження (100)", "", "Охорона"],
]);
assert.equal(labeledDict["БР"].label, "Бойове розпорядження (100)");
assert.equal(labeledDict["БР"].task, "Охорона");

// Consolidated dictionary: same summary order column, metadata by headers.
{
  let current = [
    ["Code", "Type of service", "Order", "Місце", "Завдання"],
    ["demo", "Example", "10", "", "note"],
  ];
  let title = "DICT_SUM";
  const workbook = { getSheetByName: (name) => name === title ? {
    getLastRow: () => current.length,
    getDataRange: () => ({ getDisplayValues: () => current }),
  } : null };
  let result = dictShimContext._readConsolidatedDictMap_(workbook);
  assert.equal(result.demo.label, "Example");
  assert.equal(result.demo.place, "");
  assert.equal(result.demo.task, "note");
  title = "Довідник";
  current = [
    ["Код", "Вид служби", "Порядок", "Місце", "Завдання"],
    ["demo", "Example", "10", "", "updated"],
  ];
  result = dictShimContext._readConsolidatedDictMap_(workbook);
  assert.equal(result.demo.task, "updated");
  current.push(["demo", "Duplicate", "20", "", ""]);
  assert.throws(() => dictShimContext._readConsolidatedDictMap_(workbook), /повторюваний код/);
  title = "DICT_SUM";
  current = [["Code", "Type of service", "Order"], ["demo", "Example", "10"]];
  assert.equal(dictShimContext._readConsolidatedDictMap_(workbook), null);
}

console.log(
  `verify-workbook-contract: OK (${sheet.getName()} ${layout.codeRangeA1}, personnel=29)`,
);
