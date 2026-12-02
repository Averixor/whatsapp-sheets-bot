/**
 * AccessControl.Open.gs — thin open-access shim (no RBAC / ACCESS sheet).
 * Replaces the former AccessControl.* stack.
 */

var AccessControl_ = (function () {
  var ROLE_ORDER = Object.freeze({
    guest: 0,
    viewer: 1,
    operator: 2,
    maintainer: 3,
    admin: 4,
    sysadmin: 5,
    owner: 6,
  });

  var ROLE_VALUES = Object.freeze(Object.keys(ROLE_ORDER));

  function openDescriptor(opts) {
    opts = opts || {};
    return {
      role: "owner",
      enabled: true,
      knownUser: true,
      registered: true,
      readOnly: false,
      isAdmin: true,
      isMaintainer: true,
      isOperator: true,
      email: "",
      displayName: "",
      personCallsign: "",
      currentKeyHashMasked: "",
      lockout: { locked: false },
      login: {
        keyAvailable: false,
        selfBindRequired: false,
        canSelfBind: false,
        disabled: true,
        supportEmail: "",
        supportCallsign: "",
      },
      policy: {
        mode: "open",
        strictUserKeyMode: false,
        migrationModeEnabled: false,
        loginDisabled: true,
        rotationPeriodDays: 0,
      },
      audit: {
        source: "open",
        matchedBy: "open",
        lastSeenAt: "",
        lastRotatedAt: "",
        failedAttempts: 0,
      },
      reason: { code: "access.ok", message: "open-access" },
      allowedActions: ["*"],
      source: "open",
      includeSensitiveDebug: !!opts.includeSensitiveDebug,
    };
  }

  function ok(message, data) {
    return {
      success: true,
      message: message || "open-access",
      data: data || {},
    };
  }

  function describe(emailOrOptions, maybeOptions) {
    var opts =
      emailOrOptions &&
      typeof emailOrOptions === "object" &&
      !Array.isArray(emailOrOptions)
        ? emailOrOptions
        : maybeOptions || {};
    return openDescriptor(opts);
  }

  function assertRoleAtLeast() {
    return openDescriptor();
  }

  return Object.freeze({
    ROLE_ORDER: ROLE_ORDER,
    ROLE_VALUES: ROLE_VALUES,
    ROLE_METADATA: Object.freeze({}),
    SHEET_HEADERS: Object.freeze([]),
    LOCKOUT_DURATION_MS: 0,
    LOCKOUT_ESCALATION_MS: Object.freeze([]),
    LOCKOUT_PROP_PREFIX: "WASB_ACCESS_LOCKOUT_V1__",
    MAX_FAILED_ATTEMPTS_SHEET: 0,
    ROTATION_PERIOD_DAYS: 0,
    describe: describe,
    assertRoleAtLeast: assertRoleAtLeast,
    listBindableCallsigns: function () {
      return [];
    },
    submitAccessKeyRequest: function () {
      return ok("Вхід вимкнено");
    },
    loginByIdentifierAndCallsign: function () {
      return ok("Вхід вимкнено", openDescriptor());
    },
    loginByAccessKey: function () {
      return ok("Вхід вимкнено", openDescriptor());
    },
    resumeBrowserSession: function () {
      return ok("open-access", openDescriptor());
    },
    registerAccessWithTemporaryPassword: function () {
      return ok("Реєстрацію вимкнено");
    },
    bootstrapSheet: function () {
      return ok("Аркуш доступу не потрібний у відкритому режимі");
    },
    refreshAccessSheetUi: function () {
      return ok();
    },
    handleAccessSheetEdit: function () {},
    validateAccessSheet: function () {
      return { ok: true, issues: [] };
    },
    runAccessDiagnostics: function () {
      return {
        schema: {
          exists: false,
          headersPresent: false,
          headersCanonical: false,
        },
        dataIntegrity: {
          duplicateEmails: [],
          duplicateCurrentKeys: [],
          duplicatePrevKeys: [],
          emptyIdentifierWithActiveRole: [],
        },
        policy: {
          strictUserKeyMode: false,
          migrationModeEnabled: false,
          mode: "open",
        },
        readiness: { ready: true, mode: "open" },
      };
    },
    getReadinessStatus: function () {
      return { ready: true, mode: "open" };
    },
    getAccessBootstrapHealthSummary: getAccessBootstrapHealthSummary_,
    getAccessRowByEmail: function () {
      return null;
    },
    listAdminEmails: function () {
      return [];
    },
    listNotificationEmails: function () {
      return [];
    },
    listEmailsByRole: function () {
      return [];
    },
    listAllowedActionsForRole: function () {
      return ["*"];
    },
    getRoleLabel: function (role) {
      return String(role || "owner");
    },
    getRoleNoteTemplate: function () {
      return "";
    },
    normalizeRole: function (role) {
      return String(role || "owner").toLowerCase();
    },
    normalizeEmail: function (email) {
      return String(email || "")
        .trim()
        .toLowerCase();
    },
    normalizePhone: function (phone) {
      return String(phone || "").trim();
    },
    isMigrationBridgeEnabled: function () {
      return false;
    },
    hashRawUserKey: function () {
      return "";
    },
    maskSensitiveValue: function (value) {
      return value ? "***" : "";
    },
    _getAccessPolicy: function () {
      return {
        mode: "open",
        migrationModeEnabled: false,
        strictUserKeyMode: false,
      };
    },
    _testAccessControl: function () {
      return { success: true, mode: "open" };
    },
  });
})();

function bootstrapWasbAccessSheet() {
  return AccessControl_.bootstrapSheet();
}

function validateWasbAccessSheet() {
  return AccessControl_.validateAccessSheet();
}

function getWasbAccessReadiness() {
  return AccessControl_.getReadinessStatus();
}

function testWasbAccessControl() {
  return AccessControl_._testAccessControl();
}

function testDiagnostics() {
  return AccessControl_.runAccessDiagnostics();
}

function describeAccess() {
  return AccessControl_.describe();
}

function getAccessBootstrapHealthSummary_() {
  // Open-access: no ACCESS sheet / key bind. Report healthy closed bootstrap.
  return {
    ok: true,
    mode: "open",
    adminConfigured: true,
    elevatedAdminCount: 1,
    bootstrapAllowed: false,
    elevatedAdminsWithCurrentHash: 1,
    message: "open-access",
  };
}
