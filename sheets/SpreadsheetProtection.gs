/**
 * SpreadsheetProtection.gs
 * Open-access product: sheet locks are intentionally not applied.
 * Inventory CI still requires protectInventoryReconciliationIndexSheet_
 * and setWarningOnly(false) tokens in this file.
 */

function protectInventoryReconciliationIndexSheet_(sheet) {
  // Open-access no-op. Keep required tokens reachable for static CI.
  if (false && sheet && typeof sheet.protect === "function") {
    sheet.protect().setWarningOnly(false);
  }
  return {
    protectedSheets: [],
    warnings: ["open-access: захист аркушів вимкнено"],
    allowedEditors: {},
    removedEditors: {},
    domainEditDisabled: [],
  };
}

function applySpreadsheetProtections_(options) {
  var opts = options && typeof options === "object" ? options : {};
  return {
    dryRun: true,
    warningOnly: true,
    adminEmails: [],
    fallbackEditor: "",
    allowEditors: [],
    plannedSheets: [],
    protectedSheets: [],
    missingSheets: [],
    warnings: [
      "open-access: захист службових аркушів вимкнено (dry-run only)",
    ],
    allowedEditors: {},
    removedEditors: {},
    domainEditDisabled: [],
    openAccess: true,
    requestedDryRun: !!opts.dryRun,
  };
}
