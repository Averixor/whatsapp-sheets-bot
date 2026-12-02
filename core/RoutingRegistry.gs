/**
 * RoutingRegistry.gs — canonical Stage 7 routing / safety registry.
 *
 * This file is the single source of truth for active route metadata:
 * - canonical route name
 * - public API entrypoint
 * - underlying use case / service
 * - category and compatibility status
 * - read/write mode
 * - lock requirement
 * - dry-run support
 * - UI eligibility
 */

var WASB_STAGE7_ROUTING_REGISTRY_STORE_ =
  (typeof WASB_STAGE7_ROUTING_REGISTRY_STORE_ !== "undefined" &&
    WASB_STAGE7_ROUTING_REGISTRY_STORE_) ||
  Object.freeze({
    sidebar: Object.freeze({
      bootstrapSidebar: Object.freeze({
        routeName: "sidebar.bootstrapSidebar",
        publicApiMethod: "apiStage7BootstrapSidebar",
        useCase: "Stage7ServerApi.apiStage7BootstrapSidebar",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["bootstrapSidebar"],
        verifyAfterWrite: false,
      }),

      getMonthsList: Object.freeze({
        routeName: "sidebar.getMonthsList",
        publicApiMethod: "apiStage7GetMonthsList",
        useCase: "Stage7UseCases_.listMonths",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      getSidebarData: Object.freeze({
        routeName: "sidebar.getSidebarData",
        publicApiMethod: "apiStage7GetSidebarData",
        useCase: "Stage7UseCases_.loadCalendarDay",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      getSendPanelData: Object.freeze({
        routeName: "sidebar.getSendPanelData",
        publicApiMethod: "apiStage7GetSendPanelData",
        useCase: "Stage7UseCases_.getSendPanelData",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      getPhoneDirectory: Object.freeze({
        routeName: "sidebar.getPhoneDirectory",
        publicApiMethod: "apiStage7GetPhoneDirectory",
        useCase: "ReferenceSheetsRepository_.readPhoneDirectory",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["phoneDirectory"],
        verifyAfterWrite: false,
      }),

      getCarsRegister: Object.freeze({
        routeName: "sidebar.getCarsRegister",
        publicApiMethod: "apiStage7GetCarsRegister",
        useCase: "ReferenceSheetsRepository_.readCarsRegister",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["carsRegister"],
        verifyAfterWrite: false,
      }),

      getWeaponsRegister: Object.freeze({
        routeName: "sidebar.getWeaponsRegister",
        publicApiMethod: "apiStage7GetWeaponsRegister",
        useCase: "ReferenceSheetsRepository_.readWeaponsRegister",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["weaponsRegister"],
        verifyAfterWrite: false,
      }),

      getExpenseRegister: Object.freeze({
        routeName: "sidebar.getExpenseRegister",
        publicApiMethod: "apiStage7GetExpenseRegister",
        useCase: "ReferenceSheetsRepository_.readExpenseRegister",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["expenseRegister"],
        verifyAfterWrite: false,
      }),

      getAircraftSerials: Object.freeze({
        routeName: "sidebar.getAircraftSerials",
        publicApiMethod: "apiStage7GetAircraftSerials",
        useCase: "ReferenceSheetsRepository_.readAircraftSerials",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["aircraftSerials"],
        verifyAfterWrite: false,
      }),

      getInventoryReconciliation: Object.freeze({
        routeName: "sidebar.getInventoryReconciliation",
        publicApiMethod: "apiStage7GetInventoryReconciliation",
        useCase: "InventoryReconciliation_.getDashboard",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["inventoryReconciliation"],
        verifyAfterWrite: false,
      }),

      syncInventoryReconciliation: Object.freeze({
        routeName: "sidebar.syncInventoryReconciliation",
        publicApiMethod: "apiStage7SyncInventoryReconciliation",
        useCase: "InventoryReconciliation_.syncFiles",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["inventoryReconciliationSync"],
        verifyAfterWrite: true,
      }),

      setInventoryReconciliationFolder: Object.freeze({
        routeName: "sidebar.setInventoryReconciliationFolder",
        publicApiMethod: "apiStage7SetInventoryReconciliationFolder",
        useCase: "InventoryReconciliation_.setFolder",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),

      getSelectedInventoryReconciliation: Object.freeze({
        routeName: "sidebar.getSelectedInventoryReconciliation",
        publicApiMethod: "apiStage7GetSelectedInventoryReconciliation",
        useCase: "InventoryReconciliation_.getSelected",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      generateSendPanelForDate: Object.freeze({
        routeName: "sidebar.generateSendPanelForDate",
        publicApiMethod: "apiGenerateSendPanelForDate",
        useCase: "Stage7UseCases_.generateSendPanelForDate",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["generatePanel"],
        verifyAfterWrite: true,
      }),

      generateSendPanelForRange: Object.freeze({
        routeName: "sidebar.generateSendPanelForRange",
        publicApiMethod: "apiGenerateSendPanelForRange",
        useCase: "Stage7UseCases_.generateSendPanelForRange",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),

      markPanelRowsAsPending: Object.freeze({
        routeName: "sidebar.markPanelRowsAsPending",
        publicApiMethod: "apiMarkPanelRowsAsPending",
        useCase: "Stage7UseCases_.markPanelRowsAsPending",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["markPanelRowsAsPending"],
        verifyAfterWrite: true,
      }),

      markPanelRowsAsSent: Object.freeze({
        routeName: "sidebar.markPanelRowsAsSent",
        publicApiMethod: "apiMarkPanelRowsAsSent",
        useCase: "Stage7UseCases_.markPanelRowsAsSent",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["markPanelRowsAsSent", "markSendPanelRowsAsSent"],
        verifyAfterWrite: true,
      }),

      markPanelRowsAsSentFast: Object.freeze({
        routeName: "sidebar.markPanelRowsAsSentFast",
        publicApiMethod: "apiMarkPanelRowsAsSentFast",
        useCase: "SendPanelRepository_.markRowsAsSent",
        category: "sidebar",
        compatibilityStatus: "canonical-fast-path",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["markPanelRowsAsSentFast"],
        verifyAfterWrite: true,
      }),

      markPanelRowsAsUnsent: Object.freeze({
        routeName: "sidebar.markPanelRowsAsUnsent",
        publicApiMethod: "apiMarkPanelRowsAsUnsent",
        useCase: "Stage7UseCases_.markPanelRowsAsUnsent",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["markPanelRowsAsUnsent"],
        verifyAfterWrite: true,
      }),

      sendPendingRows: Object.freeze({
        routeName: "sidebar.sendPendingRows",
        publicApiMethod: "apiSendPendingRows",
        useCase: "Stage7UseCases_.sendPendingRows",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["sendUnsent"],
        verifyAfterWrite: true,
      }),

      buildDaySummary: Object.freeze({
        routeName: "sidebar.buildDaySummary",
        publicApiMethod: "apiBuildDaySummary",
        useCase: "Stage7UseCases_.buildDaySummary",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["daySummary"],
        verifyAfterWrite: false,
      }),

      buildDetailedSummary: Object.freeze({
        routeName: "sidebar.buildDetailedSummary",
        publicApiMethod: "apiBuildDetailedSummary",
        useCase: "Stage7UseCases_.buildDetailedSummary",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["detailedDay"],
        verifyAfterWrite: false,
      }),

      openPersonCard: Object.freeze({
        routeName: "sidebar.openPersonCard",
        publicApiMethod: "apiOpenPersonCard",
        useCase: "Stage7UseCases_.openPersonCard",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      checkVacationsAndBirthdays: Object.freeze({
        routeName: "sidebar.checkVacationsAndBirthdays",
        publicApiMethod: "apiCheckVacationsAndBirthdays",
        useCase: "Stage7UseCases_.checkVacationsAndBirthdays",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["vacationReminder", "birthdayCheck"],
        verifyAfterWrite: false,
      }),

      switchBotToMonth: Object.freeze({
        routeName: "sidebar.switchBotToMonth",
        publicApiMethod: "apiStage7SwitchBotToMonth",
        useCase: "Stage7UseCases_.switchBotToMonth",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["switchMonth"],
        verifyAfterWrite: false,
      }),

      createNextMonth: Object.freeze({
        routeName: "sidebar.createNextMonth",
        publicApiMethod: "apiStage7CreateNextMonth",
        useCase: "Stage7UseCases_.createNextMonth",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["createNextMonth"],
        verifyAfterWrite: true,
      }),

      runReconciliation: Object.freeze({
        routeName: "sidebar.runReconciliation",
        publicApiMethod: "apiRunReconciliation",
        useCase: "Stage7UseCases_.runReconciliation",
        category: "sidebar",
        compatibilityStatus: "canonical",
        mode: "write-conditional",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["runReconciliation"],
        verifyAfterWrite: true,
      }),
    }),

    spreadsheet: Object.freeze({
      previewSelectionMessage: Object.freeze({
        routeName: "spreadsheet.previewSelectionMessage",
        publicApiMethod: "apiPreviewSelectionMessage",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      previewMultipleMessages: Object.freeze({
        routeName: "spreadsheet.previewMultipleMessages",
        publicApiMethod: "apiPreviewMultipleMessages",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      previewGroupedMessages: Object.freeze({
        routeName: "spreadsheet.previewGroupedMessages",
        publicApiMethod: "apiPreviewGroupedMessages",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      prepareRangeMessages: Object.freeze({
        routeName: "spreadsheet.prepareRangeMessages",
        publicApiMethod: "apiPrepareRangeMessages",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      buildCommanderSummaryPreview: Object.freeze({
        routeName: "spreadsheet.buildCommanderSummaryPreview",
        publicApiMethod: "apiBuildCommanderSummaryPreview",
        useCase: "SummaryService_.buildCommanderPreview",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      buildCommanderSummaryLink: Object.freeze({
        routeName: "spreadsheet.buildCommanderSummaryLink",
        publicApiMethod: "apiBuildCommanderSummaryLink",
        useCase: "SummaryService_.buildCommanderLink",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      logPreparedMessages: Object.freeze({
        routeName: "spreadsheet.logPreparedMessages",
        publicApiMethod: "apiLogPreparedMessages",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      runSelectionDiagnostics: Object.freeze({
        routeName: "spreadsheet.runSelectionDiagnostics",
        publicApiMethod: "apiRunSelectionDiagnostics",
        useCase: "SelectionActionService_",
        category: "spreadsheet",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),
    }),

    maintenance: Object.freeze({
      clearCache: Object.freeze({
        routeName: "maintenance.clearCache",
        publicApiMethod: "apiStage7ClearCache",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["clearCache"],
        verifyAfterWrite: false,
      }),

      clearLog: Object.freeze({
        routeName: "maintenance.clearLog",
        publicApiMethod: "apiStage7ClearLog",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["clearLog"],
        verifyAfterWrite: false,
      }),

      clearPhoneCache: Object.freeze({
        routeName: "maintenance.clearPhoneCache",
        publicApiMethod: "apiStage7ClearPhoneCache",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["clearPhoneCache"],
        verifyAfterWrite: false,
      }),

      materializeComputedData: Object.freeze({
        routeName: "maintenance.materializeComputedData",
        publicApiMethod: "apiStage7MaterializeComputedData",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["materializeComputedData"],
        verifyAfterWrite: false,
      }),

      materializeMonthJournal: Object.freeze({
        routeName: "maintenance.materializeMonthJournal",
        publicApiMethod: "apiStage7MaterializeMonthJournal",
        useCase: "materializeMonthJournalBundle_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["materializeMonthJournal"],
        verifyAfterWrite: false,
      }),

      materializeAllMonthJournals: Object.freeze({
        routeName: "maintenance.materializeAllMonthJournals",
        publicApiMethod: "apiStage7MaterializeAllMonthJournals",
        useCase: "materializeAllExistingMonthJournals_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: false,
        clientActionAliases: ["materializeAllMonthJournals"],
        verifyAfterWrite: false,
      }),

      setupTemporaryPropertyRegister: Object.freeze({
        routeName: "maintenance.setupTemporaryPropertyRegister",
        publicApiMethod: "apiStage7SetupTemporaryPropertyRegister",
        useCase: "TemporaryPropertyRegister_.setup",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["setupTemporaryPropertyRegister"],
        verifyAfterWrite: false,
      }),

      refreshTemporaryPropertyRegister: Object.freeze({
        routeName: "maintenance.refreshTemporaryPropertyRegister",
        publicApiMethod: "apiStage7RefreshTemporaryPropertyRegister",
        useCase: "TemporaryPropertyRegister_.setup",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["refreshTemporaryPropertyRegister"],
        verifyAfterWrite: false,
      }),

      restartBot: Object.freeze({
        routeName: "maintenance.restartBot",
        publicApiMethod: "apiStage7RestartBot",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["restartBot"],
        verifyAfterWrite: false,
      }),

      setupVacationTriggers: Object.freeze({
        routeName: "maintenance.setupVacationTriggers",
        publicApiMethod: "apiStage7SetupVacationTriggers",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["setupTrigger"],
        verifyAfterWrite: false,
      }),

      cleanupDuplicateTriggers: Object.freeze({
        routeName: "maintenance.cleanupDuplicateTriggers",
        publicApiMethod: "apiStage7CleanupDuplicateTriggers",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["cleanupTriggers"],
        verifyAfterWrite: false,
      }),

      debugPhones: Object.freeze({
        routeName: "maintenance.debugPhones",
        publicApiMethod: "apiStage7DebugPhones",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["debugPhones"],
        verifyAfterWrite: false,
      }),

      buildBirthdayLink: Object.freeze({
        routeName: "maintenance.buildBirthdayLink",
        publicApiMethod: "apiStage7BuildBirthdayLink",
        useCase: "apiStage7BuildBirthdayLink",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      runMaintenanceScenario: Object.freeze({
        routeName: "maintenance.runMaintenanceScenario",
        publicApiMethod: "apiRunStage7MaintenanceScenario",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write-conditional",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      installJobs: Object.freeze({
        routeName: "maintenance.installJobs",
        publicApiMethod: "apiInstallStage7Jobs",
        useCase: "Stage7Triggers_.installManagedTriggers",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      listJobs: Object.freeze({
        routeName: "maintenance.listJobs",
        publicApiMethod: "apiListStage7Jobs",
        useCase: "Stage7Triggers_.listJobs",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      runJob: Object.freeze({
        routeName: "maintenance.runJob",
        publicApiMethod: "apiRunStage7Job",
        useCase: "Stage7Triggers_.runJob",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write-conditional",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),

      quickHealthCheck: Object.freeze({
        routeName: "maintenance.quickHealthCheck",
        publicApiMethod: "apiStage7QuickHealthCheck",
        useCase: "runDiagnosticsByMode_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["quickHealthCheck"],
        verifyAfterWrite: false,
      }),

      healthCheck: Object.freeze({
        routeName: "maintenance.healthCheck",
        publicApiMethod: "apiStage7HealthCheck",
        useCase: "runDiagnosticsByMode_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["healthCheck"],
        verifyAfterWrite: false,
      }),

      runDiagnostics: Object.freeze({
        routeName: "maintenance.runDiagnostics",
        publicApiMethod: "apiRunStage7Diagnostics",
        useCase: "runDiagnosticsByMode_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      runRegressionTests: Object.freeze({
        routeName: "maintenance.runRegressionTests",
        publicApiMethod: "apiRunStage7RegressionTests",
        useCase: "runRegressionTestSuite",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      runAllProjectTests: Object.freeze({
        routeName: "maintenance.runAllProjectTests",
        publicApiMethod: "apiRunStage7AllProjectTests",
        useCase: "Stage7TestRunner.runAllProjectTests",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["runAllProjectTests"],
        verifyAfterWrite: false,
      }),

      runProjectTestChunk: Object.freeze({
        routeName: "maintenance.runProjectTestChunk",
        publicApiMethod: "apiRunStage7ProjectTestChunk",
        useCase: "Stage7TestRunner.runProjectTestChunk",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["runProjectTestChunk"],
        verifyAfterWrite: false,
      }),

      listJobRuntime: Object.freeze({
        routeName: "maintenance.listJobRuntime",
        publicApiMethod: "apiListStage7JobRuntime",
        useCase: "JobRuntime_.buildRuntimeReport",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      listPendingRepairs: Object.freeze({
        routeName: "maintenance.listPendingRepairs",
        publicApiMethod: "apiStage7ListPendingRepairs",
        useCase: "OperationRepository_.listPendingRepairs",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["pendingRepairs"],
        verifyAfterWrite: false,
      }),

      getOperationDetails: Object.freeze({
        routeName: "maintenance.getOperationDetails",
        publicApiMethod: "apiStage7GetOperationDetails",
        useCase: "OperationRepository_.getOperationDetails",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["operationDetails"],
        verifyAfterWrite: false,
      }),

      runRepair: Object.freeze({
        routeName: "maintenance.runRepair",
        publicApiMethod: "apiStage7RunRepair",
        useCase: "OperationRepository_.runRepair",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write-conditional",
        lockRequired: true,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["runRepair"],
        verifyAfterWrite: true,
      }),

      dismissPendingRepair: Object.freeze({
        routeName: "maintenance.dismissPendingRepair",
        publicApiMethod: "apiStage7DismissPendingRepair",
        useCase: "OperationRepository_.dismissPendingRepair",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["dismissPendingRepair"],
        verifyAfterWrite: false,
      }),

      rejectAndRollback: Object.freeze({
        routeName: "maintenance.rejectAndRollback",
        publicApiMethod: "apiStage7RejectAndRollback",
        useCase: "OperationRepository_.rejectAndRollback",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["rejectAndRollback"],
        verifyAfterWrite: true,
      }),

      runLifecycleRetentionCleanup: Object.freeze({
        routeName: "maintenance.runLifecycleRetentionCleanup",
        publicApiMethod: "apiStage7RunLifecycleRetentionCleanup",
        useCase: "Stage7UseCases_.runMaintenanceScenario",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: ["lifecycleRetentionCleanup"],
        verifyAfterWrite: false,
      }),

      getExternalSpreadsheetMigrationStatus: Object.freeze({
        routeName: "maintenance.getExternalSpreadsheetMigrationStatus",
        publicApiMethod: "apiGetExternalSpreadsheetMigrationStatus",
        useCase: "getExternalSpreadsheetMigrationStatus_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: ["externalMigration"],
        verifyAfterWrite: false,
      }),

      getExternalStorageMode: Object.freeze({
        routeName: "maintenance.getExternalStorageMode",
        publicApiMethod: "apiGetExternalStorageMode",
        useCase: "describeExternalStorageMode_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "read",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      beginExternalSpreadsheetMigration: Object.freeze({
        routeName: "maintenance.beginExternalSpreadsheetMigration",
        publicApiMethod: "apiBeginExternalSpreadsheetMigration",
        useCase: "beginExternalSpreadsheetMigration_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),

      previewExternalSpreadsheetMigration: Object.freeze({
        routeName: "maintenance.previewExternalSpreadsheetMigration",
        publicApiMethod: "apiPreviewExternalSpreadsheetMigration",
        useCase: "previewExternalSpreadsheetMigration_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: false,
        dryRunSupported: true,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),

      applyExternalSpreadsheetMigration: Object.freeze({
        routeName: "maintenance.applyExternalSpreadsheetMigration",
        publicApiMethod: "apiApplyExternalSpreadsheetMigration",
        useCase: "applyExternalSpreadsheetMigration_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),

      finalizeExternalSpreadsheetMigration: Object.freeze({
        routeName: "maintenance.finalizeExternalSpreadsheetMigration",
        publicApiMethod: "apiFinalizeExternalSpreadsheetMigration",
        useCase: "finalizeExternalSpreadsheetMigration_",
        category: "maintenance",
        compatibilityStatus: "canonical",
        mode: "write",
        lockRequired: true,
        dryRunSupported: false,
        uiAllowed: true,
        clientActionAliases: [],
        verifyAfterWrite: true,
      }),
    }),

    compatibility: Object.freeze({
      loadCalendarDay: Object.freeze({
        routeName: "compatibility.loadCalendarDay",
        publicApiMethod: "apiLoadCalendarDay",
        useCase: "apiStage7GetSidebarData",
        category: "compatibility",
        compatibilityStatus: "alias",
        mode: "read",
        lockRequired: false,
        dryRunSupported: false,
        uiAllowed: false,
        clientActionAliases: [],
        verifyAfterWrite: false,
      }),
    }),
  });

// Допоміжні функції
function _routingRegistryDeepCopy_(value) {
  return JSON.parse(JSON.stringify(value));
}

function getRoutingRegistryStore_() {
  return _routingRegistryDeepCopy_(WASB_STAGE7_ROUTING_REGISTRY_STORE_);
}

function getRoutingRegistry_() {
  return listRoutingRoutes_();
}

function listRoutingRoutes_() {
  var groups = WASB_STAGE7_ROUTING_REGISTRY_STORE_ || {};
  var out = [];
  Object.keys(groups).forEach(function (group) {
    Object.keys(groups[group] || {}).forEach(function (key) {
      out.push(
        Object.assign({ group: group, action: key }, groups[group][key] || {}),
      );
    });
  });
  return out;
}

function getRoutingRouteByName_(routeName) {
  var target = String(routeName || "").trim();
  return (
    listRoutingRoutes_().find(function (item) {
      return item.routeName === target;
    }) || null
  );
}

function getRoutingRouteByApiMethod_(methodName) {
  var target = String(methodName || "").trim();
  return (
    listRoutingRoutes_().find(function (item) {
      return item.publicApiMethod === target;
    }) || null
  );
}

function getRoutingUiActionMap_() {
  var map = {};
  listRoutingRoutes_().forEach(function (item) {
    (item.clientActionAliases || []).forEach(function (alias) {
      map[String(alias)] = item.routeName;
    });
  });
  return map;
}

function normalizeRoutingUiAction_(action) {
  var safe = String(action || "").trim();
  var map = getRoutingUiActionMap_();
  return map[safe] || safe;
}

function getCriticalWriteRoutes_() {
  return listRoutingRoutes_().filter(function (item) {
    return String(item.mode || "").indexOf("write") === 0;
  });
}

function getRouteCoverageReport_() {
  var routes = listRoutingRoutes_();
  var critical = getCriticalWriteRoutes_();
  return {
    total: routes.length,
    groups: [
      ...new Set(
        routes.map(function (item) {
          return item.group;
        }),
      ),
    ],
    criticalWrites: critical.length,
    lockCoverage: critical.filter(function (item) {
      return item.lockRequired;
    }).length,
    dryRunCoverage: critical.filter(function (item) {
      return item.dryRunSupported;
    }).length,
    uiAllowedRoutes: routes.filter(function (item) {
      return item.uiAllowed;
    }).length,
    missingLockCoverage: critical
      .filter(function (item) {
        return !item.lockRequired;
      })
      .map(function (item) {
        return item.routeName;
      }),
  };
}
