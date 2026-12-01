/**
 * PersonsRepository.gs — minimal substrate after person-card UI removal.
 * Provides empty/safe fallbacks for diagnostics, smoke helpers, and PERSONNEL
 * monthly-row enrichment that still reference this namespace.
 */

var PersonsRepository_ = (function () {
  function getSidebarPersonnel(dateStr) {
    return {
      date: String(dateStr || ""),
      month: typeof getBotMonthSheetName_ === "function" ? getBotMonthSheetName_() : "",
      people: [],
      callsigns: [],
    };
  }

  function getPersonByCallsign(callsign) {
    return {
      callsign: String(callsign || "").trim(),
      fml: "",
      phone: "",
      sheet: typeof getBotMonthSheetName_ === "function" ? getBotMonthSheetName_() : "",
      unavailable: true,
      message: "Картки особового складу вимкнено",
    };
  }

  function getMonthlyRows() {
    return [];
  }

  function getAvailableDates() {
    return [];
  }

  function getAnyCallsign() {
    return "";
  }

  function getDateContext(dateStr) {
    return {
      date: String(dateStr || ""),
      month: typeof getBotMonthSheetName_ === "function" ? getBotMonthSheetName_() : "",
    };
  }

  return {
    getSidebarPersonnel: getSidebarPersonnel,
    getPersonByCallsign: getPersonByCallsign,
    getMonthlyRows: getMonthlyRows,
    getAvailableDates: getAvailableDates,
    getAnyCallsign: getAnyCallsign,
    getDateContext: getDateContext,
  };
})();
