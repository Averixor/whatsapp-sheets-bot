/**
 * AccessEnforcement.gs — open mode: all actions allowed, no audit.
 */

var AccessEnforcement_ =
  AccessEnforcement_ ||
  (function () {
    function allowDescriptor(descriptorOpt) {
      return descriptorOpt && typeof descriptorOpt === "object"
        ? descriptorOpt
        : {
            role: "owner",
            enabled: true,
            knownUser: true,
            registered: true,
            source: "open",
          };
    }

    function yes() {
      return true;
    }

    function passthrough(sidebar) {
      return sidebar;
    }

    function okViolation() {
      return {
        success: true,
        message: "open-access",
        alertLogged: false,
        emailSent: false,
        recipients: [],
        data: {},
      };
    }

    return {
      reportViolation: function () {
        return okViolation();
      },
      reportClientAccessSignal: function () {
        return okViolation();
      },
      sanitizeClientSignalDetails: function (details) {
        return details && typeof details === "object" ? details : {};
      },
      canViewSidebarPersonnel: yes,
      assertCanViewSidebarPersonnel: function (_action, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      shouldRedactSidebarPersonnelSensitiveFields: function () {
        return false;
      },
      applySidebarPersonnelAccessPolicy: passthrough,
      canOpenPersonCard: function (_descriptor, callsign) {
        return !!String(callsign || "").trim();
      },
      assertCanOpenPersonCard: function (_callsign, _dateStr, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      canUseDaySummary: yes,
      assertCanUseDaySummary: function (_dateStr, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      canUseDetailedSummary: yes,
      assertCanUseDetailedSummary: function (_dateStr, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      canUseWorkingActions: yes,
      assertCanUseWorkingActions: function (_action, _details, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      canRunLeaveBirthdayCheck: yes,
      assertCanRunLeaveBirthdayCheck: function (_details, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      buildSystemTriggerAccessDescriptor: function (payload) {
        return {
          role: "system",
          actorRole: "system",
          allowSystem: true,
          isSystemTrigger: true,
          enabled: true,
          knownUser: true,
          registered: true,
          source: "trigger",
          accessSource: "system_trigger",
        };
      },
      isSystemTriggerContext: function () {
        return true;
      },
      canUseSendPanel: yes,
      assertCanUseSendPanel: function (_action, _details, descriptorOpt) {
        return allowDescriptor(descriptorOpt);
      },
      describeEditActorByEmail: function (email) {
        return {
          email: String(email || "").trim().toLowerCase(),
          role: "owner",
          enabled: true,
          registered: true,
          isAdmin: true,
          knownUser: true,
          source: "open",
        };
      },
      PROTECTED_SHEETS: [],
      getProtectedSheets: function () {
        return [];
      },
      isStructuralChangeType: function () {
        return false;
      },
      isHighPrivilegeRole: function () {
        return true;
      },
    };
  })();

function stage7ReportAccessViolation(actionName, details) {
  return AccessEnforcement_.reportViolation(actionName, details || {});
}

function stage7SecurityAuditOnEdit(e) {}

function stage7SecurityAuditOnChange(e) {}
