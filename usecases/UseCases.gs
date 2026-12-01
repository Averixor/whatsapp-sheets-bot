/**
 * UseCases.gs — Stage7UseCases_ thin facade.
 * Domains: UseCases.Calendar.gs, UseCases.Maintenance.gs, UseCases.MonthOps.gs
 *
 * Delegates at call time (not init) so domain IIFEs load first in GAS file order.
 */

var Stage7UseCases_ = (function () {
  return {
    listMonths: function () {
      return UseCasesCalendar_.listMonths.apply(null, arguments);
    },

    checkVacationsAndBirthdays: function () {
      return UseCasesMaintenance_.checkVacationsAndBirthdays.apply(
        null,
        arguments,
      );
    },

    switchBotToMonth: function () {
      return UseCasesMonthOps_.switchBotToMonth.apply(null, arguments);
    },

    createNextMonth: function () {
      return UseCasesMonthOps_.createNextMonth.apply(null, arguments);
    },

    runMaintenanceScenario: function () {
      return UseCasesMaintenance_.runMaintenanceScenario.apply(null, arguments);
    },
  };
})();
