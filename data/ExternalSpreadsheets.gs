/**
 * ExternalSpreadsheets.gs — main-workbook logical sheet router (minimized).
 *
 * Historical multi-spreadsheet routing (hard-coded openById registry) is retired.
 * All logical sheets — including OPS_LOG / ACTIVE_OPERATIONS / CHECKPOINTS /
 * TEMPLATES — resolve on the bound/primary workbook via getWasbSpreadsheet_().
 *
 * createNextMonth and other write scenarios must not fail when a former
 * external spreadsheet ID is missing or inaccessible.
 *
 * WASB_EXTERNAL_STORAGE_MODE / migration APIs remain as read-only / refuse
 * stubs for leftover GAS-editor maintenance routes (not product UI).
 */

var WASB_EXTERNAL_STORAGE_MODE_PROPERTY_ = "WASB_EXTERNAL_STORAGE_MODE";
var WASB_EXTERNAL_MIGRATION_PARITY_PROPERTY_ = "WASB_EXTERNAL_MIGRATION_PARITY";
var WASB_EXTERNAL_CUTOVER_PROPERTY_ = "WASB_EXTERNAL_CUTOVER";

var _logicalSheetCache_ = Object.create(null);
var _externalStorageModeCache_ = null;
var _externalFallbackNoticed_ = false;

function _externalTrimName_(value) {
  return String(value == null ? "" : value).trim();
}

function _noticeMainWorkbookRouting_(detail) {
  if (_externalFallbackNoticed_) return;
  _externalFallbackNoticed_ = true;
  var message =
    "Зовнішні службові таблиці вимкнено: усі аркуші читаються з основної книги." +
    (detail ? " " + detail : "");
  try {
    console.warn(message);
  } catch (_) {}
}

function getExternalSpreadsheetEntry_(name) {
  return null;
}

function isExternalLogicalSheet_(name) {
  return false;
}

function getExternalSpreadsheetId_(name) {
  return "";
}

function listExternalSpreadsheetEntries_() {
  return [];
}

function invalidateExternalStorageRuntimeCache_() {
  _externalStorageModeCache_ = null;
  _logicalSheetCache_ = Object.create(null);
}

function _readExternalScriptProperty_(name) {
  try {
    return String(
      PropertiesService.getScriptProperties().getProperty(name) || "",
    ).trim();
  } catch (_) {
    return "";
  }
}

function getExternalStorageMode_() {
  if (_externalStorageModeCache_) return _externalStorageModeCache_;
  var raw = _readExternalScriptProperty_(WASB_EXTERNAL_STORAGE_MODE_PROPERTY_).toLowerCase();
  // Force closed: even a stale "external" property must not reopen dead IDs.
  var mode =
    raw === "migration" || raw === "external" || raw === "legacy" ? "legacy" : "legacy";
  if (raw && raw !== "legacy") {
    _noticeMainWorkbookRouting_(
      'Властивість ' +
        WASB_EXTERNAL_STORAGE_MODE_PROPERTY_ +
        '="' +
        raw +
        '" ігнорується (режим legacy / основна книга).',
    );
  }
  _externalStorageModeCache_ = mode;
  return mode;
}

function usesExternalProductionRouting_() {
  return false;
}

function getExternalMigrationReceipt_() {
  return { status: "FAIL", legacy: true };
}

function getExternalMigrationParity_() {
  return "fail";
}

function writeExternalMigrationReceipt_(receipt) {
  return receipt || { status: "FAIL", legacy: true };
}

function setExternalMigrationParity_(ok) {
  return ok ? "pass" : "fail";
}

function isExternalCutoverInProgress_() {
  return false;
}

function setExternalCutoverInProgress_(active) {
  if (!active) {
    try {
      PropertiesService.getScriptProperties().deleteProperty(
        WASB_EXTERNAL_CUTOVER_PROPERTY_,
      );
    } catch (_) {}
  }
}

function withExternalLogicalMutation_(name, fn) {
  return fn();
}

function describeExternalStorageMode_() {
  var mode = getExternalStorageMode_();
  return {
    mode: mode,
    property: WASB_EXTERNAL_STORAGE_MODE_PROPERTY_,
    parity: "fail",
    receipt: getExternalMigrationReceipt_(),
    recommendedExternal: false,
    recommendedNext: "",
    usesExternalProductionRouting: false,
    mainWorkbookOnly: true,
    blurb:
      "Зовнішні таблиці вимкнено. Службові аркуші (зокрема журнал операцій) живуть в основній книзі.",
  };
}

function setExternalStorageMode_(mode, options) {
  var next = _externalTrimName_(mode).toLowerCase();
  if (next !== "legacy" && next !== "migration" && next !== "external") {
    throw new Error(
      "Недопустимий WASB_EXTERNAL_STORAGE_MODE: " +
        String(mode || "") +
        ". Дозволено: legacy, migration, external.",
    );
  }
  if (next !== "legacy") {
    throw new Error(
      "Зовнішнє зберігання вимкнено в цій збірці. Залиште режим legacy " +
        "(або видаліть Script Property " +
        WASB_EXTERNAL_STORAGE_MODE_PROPERTY_ +
        "). Усі аркуші — в основній книзі.",
    );
  }
  try {
    PropertiesService.getScriptProperties().setProperty(
      WASB_EXTERNAL_STORAGE_MODE_PROPERTY_,
      "legacy",
    );
  } catch (_) {}
  invalidateExternalStorageRuntimeCache_();
  var report = describeExternalStorageMode_();
  report.ok = true;
  return report;
}

function beginExternalSpreadsheetMigration_() {
  return {
    ok: false,
    mode: "legacy",
    skipped: false,
    message:
      "Міграція зовнішніх таблиць вимкнена. Бот працює лише з основною книгою.",
  };
}

function getExternalSpreadsheetMigrationStatus_() {
  var described = describeExternalStorageMode_();
  return {
    ok: true,
    mode: described.mode,
    blurb: described.blurb,
    mainWorkbookOnly: true,
    recommendedExternal: false,
  };
}

function previewExternalSpreadsheetMigration_() {
  return {
    ok: false,
    message: "Міграція зовнішніх таблиць вимкнена в цій збірці.",
    resources: [],
  };
}

function applyExternalSpreadsheetMigration_() {
  return {
    ok: false,
    applied: false,
    message: "Міграція зовнішніх таблиць вимкнена в цій збірці.",
    resources: [],
  };
}

function finalizeExternalSpreadsheetMigration_() {
  return {
    ok: false,
    message: "Міграція зовнішніх таблиць вимкнена в цій збірці.",
    resources: [],
  };
}

function getExternalMigrationSourceSpreadsheetId_() {
  try {
    return getWasbSpreadsheet_().getId();
  } catch (_) {
    return "";
  }
}

function getExternalMigrationTargetSpreadsheetId_(name) {
  return "";
}

function getLogicalSpreadsheet_(name) {
  _noticeMainWorkbookRouting_();
  return getWasbSpreadsheet_();
}

function getLogicalSheet_(name, required) {
  var text = _externalTrimName_(name);
  if (!text) {
    if (required === false) return null;
    throw new Error("Порожня назва аркуша");
  }
  if (Object.prototype.hasOwnProperty.call(_logicalSheetCache_, text)) {
    var cached = _logicalSheetCache_[text];
    if (cached || required === false) return cached || null;
  }
  _noticeMainWorkbookRouting_();
  var sheet = findWasbSheet_(getWasbSpreadsheet_(), text);
  _logicalSheetCache_[text] = sheet || null;
  if (!sheet && required !== false) {
    throw new Error('Аркуш "' + text + '" не знайдено в основній книзі');
  }
  return sheet || null;
}

function ensureLogicalSheet_(name) {
  var text = _externalTrimName_(name);
  if (!text) throw new Error("Порожня назва аркуша");
  var existing = getLogicalSheet_(text, false);
  if (existing) return existing;
  _noticeMainWorkbookRouting_();
  var ss = getWasbSpreadsheet_();
  if (isWasbLocalizedWorkbook_(ss) &&
      !Object.prototype.hasOwnProperty.call(WASB_RETAINED_TAB_NAMES_, text) &&
      !isMonthSheetName_(text)) {
    throw new Error("Цей аркуш не входить до структури робочої книги");
  }
  var created = ss.insertSheet(text);
  _logicalSheetCache_[text] = created;
  return created;
}
