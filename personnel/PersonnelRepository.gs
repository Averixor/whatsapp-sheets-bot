/**
 * PersonnelRepository.gs — canonical PERSONNEL sheet access (header-based only).
 *
 * Keys (practical):
 *   - Schedule / monthly sheets: Callsign
 *   - PERSONNEL lookup: Callsign → fallback FML
 *   - ID (Армія+): optional data field, NOT a stable system key
 *   - Position: organizational slot, NOT a person key
 *
 * Status (UA): dropdown у PERSONNEL — 9 значень з книги (див. PERSONNEL_STATUS_SHEET_VALUES_).
 * Active runtime: усе, крім Вибув та СЗЧ.
 * Порожньо = В наявності.
 * Legacy EN/старі мітки на читанні: Active/Дієвий→В наявності, Temp→Тимчасовий,
 * Відрядження/Відкомандирований/Detached→PERSONNEL_STATUS_IN_TRIP_UA_, Removed→Вибув.
 */

var PERSONNEL_SHEET_NAME =
  typeof CONFIG !== "undefined" && CONFIG && CONFIG.PERSONNEL_SHEET
    ? CONFIG.PERSONNEL_SHEET
    : "PERSONNEL";

/** Sheet must have these header columns (ID and computed birthday helpers are optional). */
/** Canonical (logical) header order. Physical layout in reference workbook "Книга Взводу Охорони" (see contracts/reference-workbook-layout.contract.json):
 *  A Cells (ignored), B ID v/s, C ID Army+, D–F Last/First/Patronymic (code synthesizes FML), G–I birthday helpers,
 *  J–K phones, L RNTRC, M Driver's license, N Email, O Weapon (summary), P Callsign (e.g. ГРАФ),
 *  Q Rank, R Position, S OSH 4, T Status.
 *  TEMPLATE is supported only as a legacy alternate layout — not present in the reference xlsx.
 *  Reading is header-name based with aliases (see _personnelCanonicalHeaderKey_).
 */
var PERSONNEL_CANONICAL_HEADER_ORDER_ = [
  "Cells",
  "ID_VS",
  "ID",
  "LastName",
  "FirstName",
  "Patronymic",
  "Birthday",
  "Age",
  "Days_until_birthday",
  "Phone",
  "2_Phone",
  "RNTRC",
  "DriversLicense",
  "Email",
  "Weapon",
  "Callsign",
  "Rank",
  "Position",
  "OSH_4",
  "Status",
];

var PERSONNEL_REQUIRED_HEADER_KEYS = [
  "FML",
  "Birthday",
  "Phone",
  "Callsign",
  "Position",
  "OSH_4",
  "Status",
];

/** ID, Unit, Rank/Title, 2_Phone, TEMPLATE (legacy), ID_VS, computed birthday helpers, split names (Last/First/Patronymic) — optional. */
var PERSONNEL_OPTIONAL_HEADER_KEYS = [
  "Cells",
  "ID",
  "Age",
  "Days_until_birthday",
  "Unit",
  "2_Phone",
  "Title",
  "ID_VS",
  "Rank",
  "TEMPLATE",
  "DriversLicense",
  "Email",
  "Weapon",
  "RNTRC",
  "LastName",
  "FirstName",
  "Patronymic",
];

/** Canonical Status values (in-trip uses Cyrillic д only — do not retype). */
var PERSONNEL_STATUS_AVAILABLE_UA_ = "В наявності";

var PERSONNEL_STATUS_IN_TRIP_UA_ =
  "\u0423 \u0432\u0456\u0434\u0440\u044f\u0434\u0436\u0435\u043d\u043d\u0456";

var PERSONNEL_STATUS_REMOVED_UA_ = "Вибув";
var PERSONNEL_STATUS_VACATION_UA_ = "Відпустка";
var PERSONNEL_STATUS_HOSPITAL_UA_ = "Лікарняний";
var PERSONNEL_STATUS_TEMP_UA_ = "Тимчасовий";
var PERSONNEL_STATUS_HUSACHIVKA_UA_ = "Гусачівка";
var PERSONNEL_STATUS_BZVP_UA_ = "БЗВП";
var PERSONNEL_STATUS_SZCH_UA_ = "СЗЧ";

/** Dropdown і канонічні значення в колонці Status (порядок як у книзі). */
var PERSONNEL_STATUS_SHEET_VALUES_ = [
  PERSONNEL_STATUS_AVAILABLE_UA_,
  PERSONNEL_STATUS_IN_TRIP_UA_,
  PERSONNEL_STATUS_REMOVED_UA_,
  PERSONNEL_STATUS_VACATION_UA_,
  PERSONNEL_STATUS_HOSPITAL_UA_,
  PERSONNEL_STATUS_TEMP_UA_,
  PERSONNEL_STATUS_HUSACHIVKA_UA_,
  PERSONNEL_STATUS_BZVP_UA_,
  PERSONNEL_STATUS_SZCH_UA_,
];

/** Активні для графіка, телефонів, карток, списків (не Вибув / не СЗЧ). */
var PERSONNEL_ACTIVE_STATUSES_ = [
  PERSONNEL_STATUS_AVAILABLE_UA_,
  PERSONNEL_STATUS_IN_TRIP_UA_,
  PERSONNEL_STATUS_VACATION_UA_,
  PERSONNEL_STATUS_HOSPITAL_UA_,
  PERSONNEL_STATUS_TEMP_UA_,
  PERSONNEL_STATUS_HUSACHIVKA_UA_,
  PERSONNEL_STATUS_BZVP_UA_,
];

var PERSONNEL_INACTIVE_STATUSES_ = [
  PERSONNEL_STATUS_REMOVED_UA_,
  PERSONNEL_STATUS_SZCH_UA_,
];

var PERSONNEL_DEFAULT_STATUS_UA_ = PERSONNEL_STATUS_AVAILABLE_UA_;

/** Legacy EN / synonyms / typos → canonical UA label (dropdown). */
var PERSONNEL_STATUS_LEGACY_TO_UA_ = {
  active: PERSONNEL_STATUS_AVAILABLE_UA_,
  aktiv: PERSONNEL_STATUS_AVAILABLE_UA_,
  активний: PERSONNEL_STATUS_AVAILABLE_UA_,
  активна: PERSONNEL_STATUS_AVAILABLE_UA_,
  дієвий: PERSONNEL_STATUS_AVAILABLE_UA_,
  діевий: PERSONNEL_STATUS_AVAILABLE_UA_,
  дієв: PERSONNEL_STATUS_AVAILABLE_UA_,
  temp: PERSONNEL_STATUS_TEMP_UA_,
  temporary: PERSONNEL_STATUS_TEMP_UA_,
  тимчасово: PERSONNEL_STATUS_TEMP_UA_,
  відрядження: PERSONNEL_STATUS_IN_TRIP_UA_,
  відряджений: PERSONNEL_STATUS_IN_TRIP_UA_,
  відряджена: PERSONNEL_STATUS_IN_TRIP_UA_,
  vidriadzhennia: PERSONNEL_STATUS_IN_TRIP_UA_,
  deployment: PERSONNEL_STATUS_IN_TRIP_UA_,
  assignment: PERSONNEL_STATUS_IN_TRIP_UA_,
  detached: PERSONNEL_STATUS_IN_TRIP_UA_,
  відкомандирований: PERSONNEL_STATUS_IN_TRIP_UA_,
  відкомандерований: PERSONNEL_STATUS_IN_TRIP_UA_,
  transferred: PERSONNEL_STATUS_REMOVED_UA_,
  transfered: PERSONNEL_STATUS_REMOVED_UA_,
  переведений: PERSONNEL_STATUS_REMOVED_UA_,
  переведено: PERSONNEL_STATUS_REMOVED_UA_,
  removed: PERSONNEL_STATUS_REMOVED_UA_,
  deleted: PERSONNEL_STATUS_REMOVED_UA_,
  inactive: PERSONNEL_STATUS_REMOVED_UA_,
  archived: PERSONNEL_STATUS_REMOVED_UA_,
  вибувший: PERSONNEL_STATUS_REMOVED_UA_,
  видалено: PERSONNEL_STATUS_REMOVED_UA_,
  видалений: PERSONNEL_STATUS_REMOVED_UA_,
  наявності: PERSONNEL_STATUS_AVAILABLE_UA_,
  vacation: PERSONNEL_STATUS_VACATION_UA_,
  лікарн: PERSONNEL_STATUS_HOSPITAL_UA_,
  hospital: PERSONNEL_STATUS_HOSPITAL_UA_,
  гусачі: PERSONNEL_STATUS_HUSACHIVKA_UA_,
  awol: PERSONNEL_STATUS_SZCH_UA_,
};

var PERSONNEL_STATUS_UA_TO_CANONICAL_ = {};
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_AVAILABLE_UA_] = "Active";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_IN_TRIP_UA_] = "Detached";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_REMOVED_UA_] = "Removed";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_VACATION_UA_] = "Vacation";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_HOSPITAL_UA_] = "Hospital";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_TEMP_UA_] = "Temp";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_HUSACHIVKA_UA_] = "Away";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_BZVP_UA_] = "Training";
PERSONNEL_STATUS_UA_TO_CANONICAL_[PERSONNEL_STATUS_SZCH_UA_] = "AWOL";

function _personnelGlobal_() {
  try {
    if (typeof globalThis !== "undefined") return globalThis;
  } catch (e) {}
  try {
    return this;
  } catch (e) {}
  return {};
}

function _personnelState_() {
  var root = _personnelGlobal_();
  if (
    !root.__WASB_PERSONNEL_REPO_STATE__ ||
    typeof root.__WASB_PERSONNEL_REPO_STATE__ !== "object"
  ) {
    root.__WASB_PERSONNEL_REPO_STATE__ = {
      rowsCache: null,
      warnings: [],
      byId: null,
      byCallsign: null,
      byCallsignAll: null,
      byFmlActive: null,
      byFmlAll: null,
      activeRowsCache: null,
      schemaEnsured: false,
    };
  }
  return root.__WASB_PERSONNEL_REPO_STATE__;
}

function invalidatePersonnelCache_() {
  var state = _personnelState_();
  state.rowsCache = null;
  state.warnings = [];
  state.byId = null;
  state.byCallsign = null;
  state.byCallsignAll = null;
  state.byFmlActive = null;
  state.byFmlAll = null;
  state.activeRowsCache = null;
  state.schemaEnsured = false;
  if (typeof invalidateMonthlyLookupCache_ === "function") {
    try {
      invalidateMonthlyLookupCache_();
    } catch (_) {}
  }
}

function _personnelBuildMaps_() {
  var state = _personnelState_();
  if (state.byCallsign) return;

  var rows = _personnelGetLoaded_();
  var byId = Object.create(null);
  var byCallsign = Object.create(null);
  var byCallsignAll = Object.create(null);
  var byFmlActive = Object.create(null);
  var byFmlAll = Object.create(null);
  var activeRows = [];

  rows.forEach(function (row) {
    if (!row) return;

    var id = String(row.id || "").trim();
    if (id) byId[id] = row;

    var callsign = String(row.callsign || "").trim();
    if (callsign) {
      var csKey =
        typeof _normCallsignKey_ === "function"
          ? _normCallsignKey_(callsign)
          : callsign.toUpperCase();
      // First-wins: keep the earliest PERSONNEL row for each callsign key.
      if (!(csKey in byCallsignAll)) byCallsignAll[csKey] = row;
      if (row.active === true && !(csKey in byCallsign)) byCallsign[csKey] = row;
    }

    var fmlKey =
      typeof _normFml_ === "function"
        ? _normFml_(row.fml)
        : String(row.fml || "")
            .trim()
            .toLowerCase();
    if (fmlKey) {
      // First-wins: keep the earliest PERSONNEL row for each FML key.
      if (!(fmlKey in byFmlAll)) byFmlAll[fmlKey] = row;
      if (row.active === true && !(fmlKey in byFmlActive)) byFmlActive[fmlKey] = row;
    }

    if (row.active === true) activeRows.push(row);
  });

  state.byId = byId;
  state.byCallsign = byCallsign;
  state.byCallsignAll = byCallsignAll;
  state.byFmlActive = byFmlActive;
  state.byFmlAll = byFmlAll;
  state.activeRowsCache = activeRows;
}

function _personnelNormalizeStatusKey_(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[’'`"ʼ]/g, "")
    .replace(/\s+/g, " ");
}

function normalizePersonnelStatus_(raw) {
  var text = String(raw || "").trim();
  if (!text) return PERSONNEL_DEFAULT_STATUS_UA_;

  var key = _personnelNormalizeStatusKey_(text);
  if (PERSONNEL_STATUS_LEGACY_TO_UA_[key]) {
    return PERSONNEL_STATUS_LEGACY_TO_UA_[key];
  }

  var i;
  for (i = 0; i < PERSONNEL_STATUS_SHEET_VALUES_.length; i++) {
    if (
      _personnelNormalizeStatusKey_(PERSONNEL_STATUS_SHEET_VALUES_[i]) === key
    ) {
      return PERSONNEL_STATUS_SHEET_VALUES_[i];
    }
  }

  return text;
}

function getPersonnelStatusCanonical_(statusUa) {
  var ua = normalizePersonnelStatus_(statusUa);
  return PERSONNEL_STATUS_UA_TO_CANONICAL_[ua] || "Active";
}

function isPersonnelStatusActive_(status) {
  var ua = normalizePersonnelStatus_(status);
  return PERSONNEL_ACTIVE_STATUSES_.indexOf(ua) !== -1;
}

function getPersonnelStatusListValues_() {
  return PERSONNEL_STATUS_SHEET_VALUES_.slice();
}

/**
 * Dropdown для всієї колонки Status (рядки 2…maxRows), не однієї клітинки.
 */
function applyPersonnelStatusColumnValidation_(sh) {
  if (!sh) {
    return { applied: false, reason: "no sheet" };
  }

  if (typeof ensurePersonnelStatusColumnHeader_ === "function") {
    ensurePersonnelStatusColumnHeader_(sh);
  }

  var lastCol = Math.max(sh.getLastColumn(), 1);
  var headers = sh.getRange(1, 1, 1, lastCol).getDisplayValues()[0];
  var colIndex;
  try {
    colIndex = _personnelBuildHeaderColIndex_(headers);
  } catch (e) {
    return {
      applied: false,
      reason: e && e.message ? e.message : String(e),
    };
  }

  if (colIndex.Status < 0) {
    return { applied: false, reason: "Status column missing" };
  }

  var statusCol = colIndex.Status + 1;
  var maxRows = Math.max(Number(sh.getMaxRows()) || 0, 500);
  if (maxRows < 2) maxRows = 500;

  var rule = SpreadsheetApp.newDataValidation()
    .requireValueInList(getPersonnelStatusListValues_(), true)
    .setAllowInvalid(false)
    .setHelpText(
      "Статус зі списку. Порожньо = В наявності; активні — усе, крім Вибув та СЗЧ.",
    )
    .build();

  sh.getRange(2, statusCol, maxRows - 1, 1).setDataValidation(rule);

  return {
    applied: true,
    column: statusCol,
    rows: maxRows - 1,
    values: getPersonnelStatusListValues_(),
  };
}

function applyPersonnelStatusColumnValidation() {
  var sh = _personnelGetSheet_(false);
  if (!sh) {
    throw new Error('Аркуш "' + _personnelSheetName_() + '" не знайдено');
  }
  return applyPersonnelStatusColumnValidation_(sh);
}

function _personnelNormalizeHeaderCell_(value) {
  return String(value || "")
    .trim()
    .replace(/[’'`"ʼ]/g, "")
    .replace(/\s+/g, " ");
}

function _personnelCanonicalHeaderKey_(rawHeader) {
  var text = _personnelNormalizeHeaderCell_(rawHeader);
  if (!text) return "";

  var lower = text.toLowerCase();

  var aliases = {
    id: "ID",
    "id армія+": "ID",
    "id army+": "ID",
    "id army plus": "ID",
    "армія+": "ID",
    "id v/s": "ID_VS",
    "ідентифікатор військовослужбовця": "ID_VS",
    "ідентифікатор армія+": "ID",
    cells: "Cells",
    комірки: "Cells",
    fml: "FML",
    піб: "FML",
    pib: "FML",
    "last name": "LastName",
    lastname: "LastName",
    прізвище: "LastName",
    фамилия: "LastName",
    "first name": "FirstName",
    firstname: "FirstName",
    // Apostrophes stripped by _personnelNormalizeHeaderCell_ → "імя" / "имя"
    імя: "FirstName",
    имя: "FirstName",
    name: "FirstName",
    patronymic: "Patronymic",
    "по батькові": "Patronymic",
    birthday: "Birthday",
    "день народження": "Birthday",
    age: "Age",
    вік: "Age",
    days_until_birthday: "Days_until_birthday",
    "days until birthday": "Days_until_birthday",
    "днів до дня народження": "Days_until_birthday",
    phone: "Phone",
    телефон: "Phone",
    email: "Email",
    "e-mail": "Email",
    "електронна пошта": "Email",
    "2_phone": "2_Phone",
    "2 phone": "2_Phone",
    "phone 2": "2_Phone",
    "телефон 2": "2_Phone",
    rntrc: "RNTRC",
    рнокпп: "RNTRC",
    inn: "RNTRC",
    іпн: "RNTRC",
    "drivers license": "DriversLicense",
    // Working-book typo: trailing Ukrainian ge (U+0491) after "license"
    "drivers license\u0491": "DriversLicense",
    "driver s license": "DriversLicense",
    "посвідчення водія": "DriversLicense",
    "водійське посвідчення": "DriversLicense",
    weapon: "Weapon",
    зброя: "Weapon",
    озброєння: "Weapon",
    callsign: "Callsign",
    позивний: "Callsign",
    "\u043f\u043e\u0437\u044b\u0432\u043d\u043e\u0439": "Callsign",
    template: "TEMPLATE",
    title: "Title",
    звання: "Title",
    rank: "Rank",
    position: "Position",
    посада: "Position",
    osh_4: "OSH_4",
    "osh 4": "OSH_4",
    "ошс 4": "OSH_4",
    oshs: "OSH_4",
    unit: "Unit",
    підрозділ: "Unit",
    status: "Status",
    статус: "Status",
  };

  if (Object.prototype.hasOwnProperty.call(aliases, lower)) {
    return aliases[lower];
  }

  if (text === "2_Phone" || text === "2 Phone") return "2_Phone";
  if (text === "Days_until_birthday") return "Days_until_birthday";
  if (text === "OSH_4") return "OSH_4";

  return text;
}

function _personnelSheetName_() {
  return PERSONNEL_SHEET_NAME;
}

function _personnelGetSheet_(mustExist) {
  var ss = getWasbSpreadsheet_();
  var sh = findWasbSheet_(ss, _personnelSheetName_());
  if (!sh && mustExist) {
    throw new Error(
      'Аркуш "' +
        _personnelSheetName_() +
        '" не знайдено. Створіть базу особового складу з колонками: ' +
        PERSONNEL_REQUIRED_HEADER_KEYS.concat(
          PERSONNEL_OPTIONAL_HEADER_KEYS,
        ).join(", ") +
        " (еталон «Книга Взводу Охорони»: Last/First/Patronymic + RNTRC + Email + Callsign у колонці P; TEMPLATE — лише legacy)",
    );
  }
  return sh || null;
}

function readPersonnelCardFields_(callsign) {
  const sheet = _personnelGetSheet_(false);
  if (!sheet) throw new Error("Не знайдено аркуш особового складу");
  const width = sheet.getLastColumn();
  const height = sheet.getLastRow();
  if (!width || !height) throw new Error("Додайте заголовки на аркуші особового складу");
  const [headers, ...rows] = sheet.getRange(1, 1, height, width).getDisplayValues();
  const keys = headers.map(_personnelCanonicalHeaderKey_);
  const callsignColumn = keys.indexOf("Callsign");
  if (callsignColumn < 0) throw new Error("Додайте стовпець «Позивний» на аркуші особового складу");
  const lastNameColumn = keys.indexOf("LastName");
  const firstNameColumn = keys.indexOf("FirstName");
  const requested = _normCallsignKey_(callsign);
  if (!requested) return [];
  const exact = rows.filter(row => _normCallsignKey_(row[callsignColumn]) === requested);
  const matches = exact.length ? exact : rows.filter(row =>
    !String(row[callsignColumn] || "").trim() &&
    _normCallsignKey_(resolvePersonnelDisplayCallsign_(
      "", row[lastNameColumn], row[firstNameColumn],
    )) === requested
  );
  if (matches.length > 1) throw new Error("Знайдено кілька записів з однаковим позивним");
  if (!matches.length) return [];
  return headers.flatMap((header, index) => {
    const label = String(header || "").trim();
    return label ? [{ label: label, value: matches[0][index] }] : [];
  });
}

function _personnelBuildHeaderColIndex_(headersRow) {
  var col = {};
  var headers = headersRow || [];

  for (var i = 0; i < headers.length; i++) {
    var canonical = _personnelCanonicalHeaderKey_(headers[i]);
    if (!canonical) continue;
    if (col[canonical] === undefined) {
      col[canonical] = i;
    }
  }

  var missing = [];
  PERSONNEL_REQUIRED_HEADER_KEYS.forEach(function (key) {
    if (col[key] === undefined) {
      // FML may be synthesized from LastName/FirstName/Patronymic in reference workbooks (e.g. Книга Взводу Охорони)
      if (key === "FML") {
        var hasNameParts =
          (col.LastName !== undefined && col.LastName >= 0) ||
          (col.FirstName !== undefined && col.FirstName >= 0) ||
          (col.Patronymic !== undefined && col.Patronymic >= 0);
        if (!hasNameParts) missing.push(key);
      } else {
        missing.push(key);
      }
    }
  });

  if (col.Title === undefined && col.Rank === undefined) {
    missing.push("Title|Rank");
  }

  if (missing.length) {
    throw new Error(
      'Аркуш "' +
        _personnelSheetName_() +
        '": відсутні обовʼязкові колонки: ' +
        missing.join(", "),
    );
  }

  PERSONNEL_OPTIONAL_HEADER_KEYS.forEach(function (key) {
    if (col[key] === undefined) col[key] = -1;
  });

  if (col["2_Phone"] === undefined) col["2_Phone"] = -1;
  if (col.TEMPLATE === undefined) col.TEMPLATE = -1;
  if (col.ID_VS === undefined) col.ID_VS = -1;
  if (col.LastName === undefined) col.LastName = -1;
  if (col.FirstName === undefined) col.FirstName = -1;
  if (col.Patronymic === undefined) col.Patronymic = -1;

  return col;
}

/** Reference workbook column T (1-based). */
var PERSONNEL_REFERENCE_STATUS_COL_ = 20;

function _personnelFindStatusColumnIndex_(headersRow) {
  var headers = headersRow || [];
  for (var i = 0; i < headers.length; i++) {
    if (_personnelCanonicalHeaderKey_(headers[i]) === "Status") {
      return i;
    }
  }
  return -1;
}

/**
 * Creates missing Status header on PERSONNEL (column T in reference layout, or next free column).
 * Does not overwrite unrelated headers. Empty data cells stay empty (= В наявності on read).
 */
function ensurePersonnelStatusColumnHeader_(sheet) {
  if (!sheet || typeof sheet.getRange !== "function") {
    return { ensured: false, reason: "no sheet" };
  }

  var lastCol = Math.max(Number(sheet.getLastColumn()) || 0, 1);
  var headers = sheet.getRange(1, 1, 1, lastCol).getDisplayValues()[0] || [];
  var statusIdx = _personnelFindStatusColumnIndex_(headers);

  if (statusIdx >= 0) {
    return {
      ensured: false,
      alreadyPresent: true,
      column: statusIdx + 1,
      header: "Status",
    };
  }

  var targetCol = PERSONNEL_REFERENCE_STATUS_COL_;
  var maxColumns = Math.max(Number(sheet.getMaxColumns()) || 0, 1);
  if (maxColumns < targetCol && typeof sheet.insertColumnsAfter === "function") {
    sheet.insertColumnsAfter(maxColumns, targetCol - maxColumns);
    maxColumns = targetCol;
  }

  var headerAtTarget = "";
  if (lastCol >= targetCol) {
    headerAtTarget = String(headers[targetCol - 1] || "").trim();
  } else {
    try {
      headerAtTarget = String(
        sheet.getRange(1, targetCol).getDisplayValue() || "",
      ).trim();
    } catch (_) {}
  }

  if (
    headerAtTarget &&
    _personnelCanonicalHeaderKey_(headerAtTarget) !== "Status"
  ) {
    targetCol = Math.max(lastCol, targetCol) + 1;
    if (maxColumns < targetCol && typeof sheet.insertColumnsAfter === "function") {
      sheet.insertColumnsAfter(maxColumns, targetCol - maxColumns);
    }
  }

  sheet.getRange(1, targetCol).setValue("Status");

  if (typeof invalidatePersonnelCache_ === "function") {
    invalidatePersonnelCache_();
  }

  return {
    ensured: true,
    column: targetCol,
    header: "Status",
  };
}

/** Ensures Status header and applies dropdown validation for the whole column. */
function ensurePersonnelStatusColumn_(sheet) {
  var headerResult = ensurePersonnelStatusColumnHeader_(sheet);
  var validation =
    typeof applyPersonnelStatusColumnValidation_ === "function"
      ? applyPersonnelStatusColumnValidation_(sheet)
      : { applied: false, reason: "validation unavailable" };

  return {
    ensured: headerResult.ensured === true || validation.applied === true,
    header: headerResult,
    validation: validation,
    column:
      (validation && validation.column) ||
      (headerResult && headerResult.column) ||
      0,
  };
}

function ensurePersonnelStatusColumn() {
  var sh = _personnelGetSheet_(false);
  if (!sh) {
    throw new Error('Аркуш "' + _personnelSheetName_() + '" не знайдено');
  }
  return ensurePersonnelStatusColumn_(sh);
}

function _personnelReadCell_(row, colIndex) {
  if (!row || colIndex == null || colIndex < 0) return "";
  return row[colIndex];
}

/**
 * Display callsign for sheets and runtime lookup:
 * Callsign → Last name → First name (same as monthly «Позивні»).
 */
function resolvePersonnelDisplayCallsign_(callsignRaw, lastNameRaw, firstNameRaw) {
  var callsign = String(callsignRaw == null ? "" : callsignRaw).trim();
  if (callsign) return callsign;
  var lastName = String(lastNameRaw == null ? "" : lastNameRaw).trim();
  if (lastName) return lastName;
  return String(firstNameRaw == null ? "" : firstNameRaw).trim();
}

function _personnelRowLastName_(row, col) {
  return col.LastName !== undefined && col.LastName >= 0
    ? String(_personnelReadCell_(row, col.LastName) || "").trim()
    : "";
}

function _personnelRowToRecord_(row, sheetRow, col) {
  var callsign = String(_personnelReadCell_(row, col.Callsign) || "").trim();
  var lastName = _personnelRowLastName_(row, col);
  var firstName =
    col.FirstName !== undefined && col.FirstName >= 0
      ? String(_personnelReadCell_(row, col.FirstName) || "").trim()
      : "";
  var patronymic =
    col.Patronymic !== undefined && col.Patronymic >= 0
      ? String(_personnelReadCell_(row, col.Patronymic) || "").trim()
      : "";
  var fml = String(_personnelReadCell_(row, col.FML) || "").trim();
  var id =
    col.ID >= 0 ? String(_personnelReadCell_(row, col.ID) || "").trim() : "";
  var unit =
    col.Unit >= 0
      ? String(_personnelReadCell_(row, col.Unit) || "").trim()
      : "";
  var statusRaw =
    col.Status >= 0
      ? String(_personnelReadCell_(row, col.Status) || "").trim()
      : "";
  var status = normalizePersonnelStatus_(statusRaw);
  var statusCanonical = getPersonnelStatusCanonical_(status);
  var active = isPersonnelStatusActive_(status);

  // Reference workbook layout: split name parts; Callsign column P holds working values.
  if (!fml) {
    var ln = lastName;
    var fn = firstName;
    var pn = patronymic;
    if (ln || fn || pn) {
      fml = [ln, fn, pn]
        .filter(function (x) {
          return !!x;
        })
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
    }
  }

  callsign = resolvePersonnelDisplayCallsign_(callsign, lastName, firstName);

  if (!fml && !callsign) {
    if (unit) return null;
    return null;
  }

  var driversLicense = String(
    col.DriversLicense >= 0
      ? _personnelReadCell_(row, col.DriversLicense) || ""
      : "",
  ).trim();
  var weaponNote = String(
    col.Weapon >= 0 ? _personnelReadCell_(row, col.Weapon) || "" : "",
  ).trim();

  var record = {
    id: id,
    fml: fml,
    lastName: lastName,
    firstName: firstName,
    patronymic: patronymic,
    birthday: String(_personnelReadCell_(row, col.Birthday) || "").trim(),
    age: String(_personnelReadCell_(row, col.Age) || "").trim(),
    daysUntilBirthday: String(
      _personnelReadCell_(row, col.Days_until_birthday) || "",
    ).trim(),
    phone: String(_personnelReadCell_(row, col.Phone) || "").trim(),
    phone2: String(_personnelReadCell_(row, col["2_Phone"]) || "").trim(),
    driversLicense: driversLicense,
    email: String(col.Email >= 0 ? _personnelReadCell_(row, col.Email) || "" : "").trim(),
    weapon: weaponNote,
    rntrc: String(col.RNTRC >= 0 ? _personnelReadCell_(row, col.RNTRC) || "" : "").trim(),
    callsign: callsign,
    template:
      col.TEMPLATE >= 0
        ? String(_personnelReadCell_(row, col.TEMPLATE) || "").trim()
        : "",
    title: String(
      (col.Title >= 0 ? _personnelReadCell_(row, col.Title) : "") ||
        (col.Rank >= 0 ? _personnelReadCell_(row, col.Rank) : "") ||
        "",
    ).trim(),
    position: String(_personnelReadCell_(row, col.Position) || "").trim(),
    oshs: String(_personnelReadCell_(row, col.OSH_4) || "").trim(),
    unit: unit,
    status: status,
    statusCanonical: statusCanonical,
    active: active,
    rank: String(
      (col.Rank >= 0 ? _personnelReadCell_(row, col.Rank) : "") ||
        (col.Title >= 0 ? _personnelReadCell_(row, col.Title) : "") ||
        "",
    ).trim(),
    sheetRow: sheetRow,
  };

  record.ID = record.id;
  record.FML = record.fml;
  record.LastName = record.lastName;
  record.FirstName = record.firstName;
  record.Patronymic = record.patronymic;
  record.Birthday = record.birthday;
  record.Age = record.age;
  record.Days_until_birthday = record.daysUntilBirthday;
  record.Phone = record.phone;
  record["2_Phone"] = record.phone2;
  record.DriversLicense = record.driversLicense;
  record.Email = record.email;
  record.Weapon = record.weapon;
  record.RNTRC = record.rntrc;
  record.Callsign = record.callsign;
  record.Title = record.title;
  record.Position = record.position;
  record.OSH_4 = record.oshs;
  if (record.unit) record.Unit = record.unit;
  record.Status = record.status;

  return record;
}

function _personnelLoadRowsUncached_() {
  var sh = _personnelGetSheet_(true);
  var lastCol = Math.max(sh.getLastColumn(), 1);
  var lastRow = Math.max(sh.getLastRow(), 1);
  var values = sh.getRange(1, 1, lastRow, lastCol).getDisplayValues();
  var col = _personnelBuildHeaderColIndex_(values[0] || []);
  if (lastRow < 2) {
    return { rows: [], warnings: [] };
  }

  var warnings = [];
  var rows = [];
  var activeCallsignSeen = Object.create(null);

  for (var i = 1; i < values.length; i++) {
    var record = _personnelRowToRecord_(values[i], i + 1, col);
    if (!record) continue;

    rows.push(record);

    if (record.active && record.callsign) {
      var key =
        typeof _normCallsignKey_ === "function"
          ? _normCallsignKey_(record.callsign)
          : String(record.callsign).trim().toUpperCase();

      if (activeCallsignSeen[key]) {
        var msg =
          'PERSONNEL: дубль активного позивного "' +
          record.callsign +
          '" (рядки ' +
          activeCallsignSeen[key] +
          " та " +
          record.sheetRow +
          ")";
        warnings.push(msg);
        try {
          Logger.log("[PersonnelRepository] " + msg);
        } catch (e) {}
      } else {
        activeCallsignSeen[key] = record.sheetRow;
      }
    }
  }

  return { rows: rows, warnings: warnings };
}

function _personnelGetLoaded_() {
  var state = _personnelState_();
  if (state.rowsCache) return state.rowsCache;

  var loaded = _personnelLoadRowsUncached_();
  state.rowsCache = loaded.rows;
  state.warnings = loaded.warnings;
  return state.rowsCache;
}

function getPersonnelWarnings_() {
  _personnelGetLoaded_();
  return (_personnelState_().warnings || []).slice();
}

/** Усі рядки PERSONNEL (включно з Вибув). */
function getPersonnelRows_() {
  var state = _personnelState_();
  if (!state.schemaEnsured) {
    try {
      ensurePersonnelStatusColumnHeader_(_personnelGetSheet_(false));
    } catch (_) {}
    state.schemaEnsured = true;
  }
  return _personnelGetLoaded_().slice();
}

/** Лише активні Status (див. PERSONNEL_ACTIVE_STATUSES_) — графік, телефони, картки. */
function getPersonnelActiveRows_() {
  _personnelBuildMaps_();
  return (_personnelState_().activeRowsCache || []).slice();
}

function getPersonnelMapById_() {
  _personnelBuildMaps_();
  return _personnelState_().byId;
}

/** Карта лише активних бійців з позивним (основний lookup для графіка). */
function getPersonnelMapByCallsign_() {
  _personnelBuildMaps_();
  return _personnelState_().byCallsign;
}

/** Опційний ID Армія+ (не системний ключ). */
function getPersonnelById_(id) {
  var key = String(id || "").trim();
  if (!key) return null;
  return getPersonnelMapById_()[key] || null;
}

function getPersonnelByCallsign_(callsign) {
  var key =
    typeof _normCallsignKey_ === "function"
      ? _normCallsignKey_(callsign)
      : String(callsign || "")
          .trim()
          .toUpperCase();
  if (!key) return null;
  return getPersonnelMapByCallsign_()[key] || null;
}

/** Карта всіх рядків PERSONNEL з позивним (будь-який Status) — для зведень за графіком. */
function getPersonnelMapByCallsignAll_() {
  _personnelBuildMaps_();
  return _personnelState_().byCallsignAll;
}

/** Lookup за позивним без фільтра Status (зведення, відображення ПІБ). */
function getPersonnelByCallsignAnyStatus_(callsign) {
  var key =
    typeof _normCallsignKey_ === "function"
      ? _normCallsignKey_(callsign)
      : String(callsign || "")
          .trim()
          .toUpperCase();
  if (!key) return null;
  return getPersonnelMapByCallsignAll_()[key] || null;
}

function getPersonnelByFml_(fml, options) {
  var opts = options || {};
  var activeOnly = opts.activeOnly !== false;
  var target =
    typeof _normFml_ === "function"
      ? _normFml_(fml)
      : String(fml || "")
          .trim()
          .toLowerCase();
  if (!target) return null;

  _personnelBuildMaps_();
  var state = _personnelState_();
  var map = activeOnly ? state.byFmlActive : state.byFmlAll;
  return (map && map[target]) || null;
}

function getPersonnelCallsignsList_() {
  return getPersonnelActiveRows_()
    .map(function (row) {
      return String(row.callsign || "").trim();
    })
    .filter(Boolean)
    .sort(function (a, b) {
      return String(a).localeCompare(String(b), "uk");
    });
}

/**
 * Список для UI «Особовий склад»: активні з PERSONNEL + позивні з поточного
 * місячного графіка (поки PERSONNEL не заповнений повністю).
 */
function getPersonnelCallsignsListForUi_() {
  var seen = Object.create(null);
  var list = [];

  function addCallsign(callsign) {
    var label = String(callsign || "").trim();
    if (!label) return;
    var key =
      typeof _normCallsignKey_ === "function"
        ? _normCallsignKey_(label)
        : label.toUpperCase();
    if (seen[key]) return;
    seen[key] = label;
    list.push(label);
  }

  getPersonnelCallsignsList_().forEach(addCallsign);

  try {
    if (
      typeof PersonsRepository_ === "object" &&
      PersonsRepository_ &&
      typeof PersonsRepository_.getMonthlyRows === "function"
    ) {
      var sheet = typeof getBotSheet_ === "function" ? getBotSheet_() : null;
      PersonsRepository_.getMonthlyRows(sheet).forEach(function (row) {
        addCallsign(row && row.callsign);
      });
    }
  } catch (monthlyErr) {
    try {
      Logger.log(
        "[PersonnelRepository] getPersonnelCallsignsListForUi_ monthly: " +
          (monthlyErr && monthlyErr.message ? monthlyErr.message : monthlyErr),
      );
    } catch (_) {}
  }

  list.sort(function (a, b) {
    return String(a).localeCompare(String(b), "uk");
  });
  return list;
}

function personnelRecordToPhoneIndexItem_(record) {
  if (!record || record.active === false) return null;
  var phone =
    typeof normalizePhone_ === "function"
      ? normalizePhone_(record.phone)
      : String(record.phone || "").trim();
  var phone2 =
    typeof normalizePhone_ === "function"
      ? normalizePhone_(record.phone2)
      : String(record.phone2 || "").trim();
  if (!phone && phone2) phone = phone2;
  var callsign = String(record.callsign || "").trim();
  return {
    row: record.sheetRow,
    id: record.id || "",
    fml: record.fml,
    phone: phone,
    callsign: callsign,
    role: callsign,
    rawPhone: String(record.phone || "").trim(),
    birthday: record.birthday,
    phone2: phone2,
    rawPhone2: String(record.phone2 || "").trim(),
    title: record.title,
    position: record.position,
    oshs: record.oshs,
    unit: record.unit,
    status: record.status,
  };
}

function buildPhonesIndexFromPersonnelRecords_(records) {
  var out = {
    byCallsign: {},
    byFml: {},
    byNorm: {},
    byRole: {},
    byPhone: {},
    items: [],
    versionMarker: "stage7-personnel-index-v2",
    source: "PERSONNEL",
  };

  (Array.isArray(records) ? records : []).forEach(function (record) {
    var item = personnelRecordToPhoneIndexItem_(record);
    if (!item) return;
    if (!item.fml && !item.phone && !item.callsign) return;

    out.items.push(item);

    var fmlKey =
      typeof _normFmlForProfiles_ === "function"
        ? _normFmlForProfiles_(item.fml)
        : String(item.fml || "")
            .trim()
            .toUpperCase();
    var normKey =
      typeof normalizeFML_ === "function"
        ? normalizeFML_(item.fml)
        : String(item.fml || "")
            .trim()
            .toLowerCase();
    var callsignKey =
      typeof _normCallsignKey_ === "function"
        ? _normCallsignKey_(item.callsign || item.role)
        : String(item.callsign || item.role || "")
            .trim()
            .toUpperCase();

    if (fmlKey) out.byFml[fmlKey] = item;
    if (normKey) out.byNorm[normKey] = item;
    if (callsignKey) out.byCallsign[callsignKey] = item;
    if (callsignKey) out.byRole[callsignKey] = item;
    if (item.phone) out.byPhone[item.phone] = item;
    if (item.phone2) out.byPhone[item.phone2] = item;
  });

  return out;
}

function buildPhonesIndexFromPersonnel_() {
  return buildPhonesIndexFromPersonnelRecords_(getPersonnelActiveRows_());
}

function isPersonnelSheetAvailable_() {
  try {
    var sh = _personnelGetSheet_(false);
    return !!(sh && sh.getLastRow() >= 2);
  } catch (e) {
    return false;
  }
}

/**
 * Strictly read-only PERSONNEL status for system diagnostics.
 * Unlike the runtime loader, this path never creates the missing Status header.
 */
function _personnelReadOnlySnapshot_() {
  var sh = _personnelGetSheet_(false);
  if (!sh) {
    return {
      available: false,
      dataRowsAvailable: false,
      schemaIssueCount: 0,
      records: [],
    };
  }

  var lastColumn = Math.max(Number(sh.getLastColumn()) || 0, 1);
  var lastRow = Math.max(Number(sh.getLastRow()) || 0, 1);
  var values = sh.getRange(1, 1, lastRow, lastColumn).getDisplayValues();
  var col;
  try {
    col = _personnelBuildHeaderColIndex_(values[0] || []);
  } catch (_) {
    return {
      available: true,
      dataRowsAvailable: lastRow >= 2,
      schemaIssueCount: 1,
      records: [],
    };
  }

  var records = [];
  values.slice(1).forEach(function (row, index) {
    var record = _personnelRowToRecord_(row, index + 2, col);
    if (!record) return;
    records.push(record);
  });
  return {
    available: true,
    dataRowsAvailable: lastRow >= 2,
    schemaIssueCount: 0,
    records: records,
  };
}

function getPersonnelReadOnlyStatus_() {
  var snapshot = _personnelReadOnlySnapshot_();
  var activeSeen = Object.create(null);
  var duplicateActiveCallsigns = 0;
  snapshot.records.forEach(function (record) {
    if (!record || !record.active || !record.callsign) return;
    var key =
      typeof _normCallsignKey_ === "function"
        ? _normCallsignKey_(record.callsign)
        : String(record.callsign || "").trim().toUpperCase();
    if (!key) return;
    if (activeSeen[key]) duplicateActiveCallsigns++;
    else activeSeen[key] = true;
  });

  return {
    available: snapshot.available,
    records: snapshot.records.length,
    activeRecords: snapshot.records.filter(function (record) {
      return record.active === true;
    }).length,
    schemaIssueCount: snapshot.schemaIssueCount,
    duplicateActiveCallsigns: duplicateActiveCallsigns,
  };
}

function getPersonnelReadOnlyPhonesIndex_() {
  var snapshot = _personnelReadOnlySnapshot_();
  if (
    !snapshot.available ||
    !snapshot.dataRowsAvailable ||
    snapshot.schemaIssueCount > 0
  ) return null;
  var index = buildPhonesIndexFromPersonnelRecords_(snapshot.records);
  index.sourceAvailable = true;
  index.readOnly = true;
  return index;
}

function mergePersonnelIntoPersonView_(base, personnel) {
  if (!personnel) return base;
  var out = Object.assign({}, base || {});
  if (personnel.id) out.id = personnel.id;
  if (personnel.fml) out.fml = personnel.fml;
  if (personnel.lastName) out.lastName = personnel.lastName;
  if (personnel.firstName) out.firstName = personnel.firstName;
  if (personnel.patronymic) out.patronymic = personnel.patronymic;
  if (personnel.callsign) out.callsign = personnel.callsign;
  if (personnel.title || personnel.rank) {
    out.rank = personnel.title || personnel.rank;
  }
  if (personnel.position) out.position = personnel.position;
  if (personnel.oshs) out.oshs = personnel.oshs;
  if (personnel.birthday) out.birthday = personnel.birthday;
  if (personnel.unit) out.unit = personnel.unit;
  if (personnel.status) out.status = personnel.status;
  if (personnel.driversLicense) out.driversLicense = personnel.driversLicense;
  if (personnel.weapon) out.weapon = personnel.weapon;

  var phone =
    typeof normalizePhone_ === "function"
      ? normalizePhone_(personnel.phone)
      : String(personnel.phone || "").trim();
  if (phone) out.phone = phone;
  if (personnel.phone2) out.phone2 = personnel.phone2;

  return out;
}

/**
 * Lookup: Callsign (active) → FML (active) → optional ID hint (any status).
 * ID is never required for cards, schedule, phones, or birthdays.
 */
function resolvePersonnelForLookup_(callsign, fml, id) {
  if (callsign) {
    var byCall = getPersonnelByCallsign_(callsign);
    if (byCall) return byCall;
  }
  if (fml) {
    var byFml = getPersonnelByFml_(fml, { activeOnly: true });
    if (byFml) return byFml;
  }
  if (id) {
    return getPersonnelById_(id);
  }
  return null;
}

var PersonnelRepository_ = PersonnelRepository_ || {
  getRows: getPersonnelRows_,
  getActiveRows: getPersonnelActiveRows_,
  getById: getPersonnelById_,
  getByCallsign: getPersonnelByCallsign_,
  getByCallsignAnyStatus: getPersonnelByCallsignAnyStatus_,
  getByFml: getPersonnelByFml_,
  getMapById: getPersonnelMapById_,
  getMapByCallsign: getPersonnelMapByCallsign_,
  getMapByCallsignAll: getPersonnelMapByCallsignAll_,
  getCallsignsList: getPersonnelCallsignsList_,
  getCallsignsListForUi: getPersonnelCallsignsListForUi_,
  invalidateCache: invalidatePersonnelCache_,
  isAvailable: isPersonnelSheetAvailable_,
  getWarnings: getPersonnelWarnings_,
  getReadOnlyStatus: getPersonnelReadOnlyStatus_,
  getReadOnlyPhonesIndex: getPersonnelReadOnlyPhonesIndex_,
  mergeIntoPerson: mergePersonnelIntoPersonView_,
  resolveForLookup: resolvePersonnelForLookup_,
  buildPhonesIndex: buildPhonesIndexFromPersonnel_,
  buildPhonesIndexFromRecordsForTests: buildPhonesIndexFromPersonnelRecords_,
  normalizeStatus: normalizePersonnelStatus_,
  getStatusCanonical: getPersonnelStatusCanonical_,
  isStatusActive: isPersonnelStatusActive_,
  statusInTrip: PERSONNEL_STATUS_IN_TRIP_UA_,
  activeStatuses: PERSONNEL_ACTIVE_STATUSES_,
  inactiveStatuses: PERSONNEL_INACTIVE_STATUSES_,
  applyStatusValidation: applyPersonnelStatusColumnValidation,
  ensureStatusColumn: ensurePersonnelStatusColumn,
  ensureStatusColumnHeader: ensurePersonnelStatusColumnHeader_,
};
