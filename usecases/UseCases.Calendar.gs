/**
 * UseCases.Calendar.gs — months list for month switcher.
 */

var UseCasesCalendar_ = (function () {
  function listMonths(options) {
    const payload = Object.assign({}, options || {});
    return WorkflowOrchestrator_.run({
      scenario: "listMonths",
      payload: payload,
      write: false,
      lock: false,
      execute: function () {
        const ss = getWasbSpreadsheet_();
        const months = ss
          .getSheets()
          .map(function (sheet) {
            return sheet.getName();
          })
          .filter(function (name) {
            return /^\d{2}$/.test(name);
          })
          .sort();
        const current = getBotMonthSheetName_();
        return {
          success: true,
          message: "Місяці завантажено",
          result: {
            months: months,
            current: current,
          },
          changes: [],
          affectedSheets: months.slice(),
          affectedEntities: [],
          appliedChangesCount: 0,
          skippedChangesCount: 0,
          partial: false,
        };
      },
    });
  }

  return {
    listMonths: listMonths,
  };
})();
