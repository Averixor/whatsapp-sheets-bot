# WASB Architecture

## 1. Runtime shape

WASB is a spreadsheet-bound Google Apps Script application.

### Server runtime

- Google Apps Script V8
- `.gs` server modules live in purpose-named folders (`api/`, `core/`, `sheets/`, domain folders, etc.); GAS loads them into one global namespace regardless of folder
- spreadsheet remains the primary data store and operational surface

### Client runtime

- `ui/Sidebar.html` is the sidebar shell
- `ui/JavaScript.html` aggregates the modular client runtime
- `ui/Styles.html` bundles CSS partials via GAS `include()` (see partials `ui/Styles_*.html`)
- active JS include chain (via `JavaScript.html`; canonical order in `core/ProjectMetadata.gs` → `activeRuntimeChain` and `contracts/client-includes.contract.json`):
  - `Js.Core.html`
  - `Js.State.html`
  - `Js.Modals.html`
  - `Js.Api.html`
  - `Js.Render.Panel.html`
  - `Js.Render.Calendar.html`
  - `Js.Render.Results.html`
  - `Js.Vacations.Constants.html`
  - `Js.Vacations.Formatters.html`
  - `Js.Vacations.Render.Problems.html`
  - `Js.Vacations.Render.Calendar.html`
  - `Js.Vacations.Render.Main.html`
  - `Js.Vacations.Actions.html`
  - `Js.Vacations.Module.html`
  - `Js.VacationSync.html`
  - `Js.Diagnostics.html`
  - `Js.Security.Boot.html`
  - `Js.Security.Util.html`
  - `Js.Security.Access.html`
  - `Js.Security.Debug.html`
  - `Js.Security.Login.html`
  - `Js.Security.DebugView.html`
  - `Js.Security.Policy.html`
  - `Js.Security.Guards.html`
  - `Js.Security.Forms.html`
  - `Js.Security.Exports.html`
  - `Js.Helpers.html`
  - `Js.Events.html`
  - `Js.Actions.html`
- `Js.Security.html` and monolithic `Js.Vacations.html` are legacy shims and are not in the loader chain

### Packaging policy

- GAS runtime (`.gs`, `.html`, `appsscript.json`) deploys from purpose-named folders plus the root manifest via `clasp`; see [`docs/module-map.md`](./docs/module-map.md)
- Runtime source of truth is `.gs` and `.html`; obsolete paired `.js` GAS mirrors were removed because `clasp` never deployed them.
- Markdown is excluded from `clasp push` by `.claspignore`
- Git operational docs are the human source of truth; contracts are machine-readable policy
- one-off audits, production workbook snapshots, and transitional notes are not kept in the repository

## 2. Canonical server layers

### Application API

- file: `api/Stage7ServerApi.gs`
- purpose: user-facing application routes for sidebar and spreadsheet-driven work

Representative entrypoints:

- `apiStage7BootstrapSidebar()`
- `apiStage7GetAccessDescriptorLite()`
- `apiStage7GetMonthsList()`
- `apiStage7GetSidebarData()`
- `apiLoadCalendarDay()`
- `apiCheckVacationsAndBirthdays()`

### Maintenance API

- file: `api/Stage7MaintenanceApi.gs`
- purpose: diagnostics, access administration, protections, triggers, cache/system maintenance, repair flows

Representative entrypoints:

- `apiStage7GetAccessDescriptor()`
- `apiStage7DebugAccess()`
- `apiStage7QuickHealthCheck()`
- `apiStage7HealthCheck()`
- `apiRunStage7Diagnostics()`
- `apiRunStage7RegressionTests()`
- `apiStage7ListPendingRepairs()`
- `apiStage7RunRepair()`
- `apiStage7MaterializeComputedData()`
- `apiStage7MaterializeMonthJournal()`
- `apiStage7MaterializeAllMonthJournals()` // chunked bootstrap; uiAllowed:false; continuation in response.data.result.nextCursor until done

### Compatibility facade

- file: `ui-server/SidebarServer.gs`
- purpose: historical callers and compatibility shims
- rule: compatibility wrappers may exist, but they are not the canonical path

### Use-case and orchestration layer

- `usecases/UseCases.gs`
- `core/WorkflowOrchestrator.gs`
- `sheets/Validation.gs`
- `security/AuditTrail.gs`
- `operations/Reconciliation.gs`

This layer is used for heavier or sensitive workflows. Lightweight read-only routes should not be forced through the heaviest orchestration path unless they truly need it.

## 3. Repository and service layer

Key repositories and services:

- `personnel/PersonnelRepository.gs` — PERSONNEL substrate (Callsign / Status / phones)
- `data/DictionaryRepository.gs` — shared dictionary access used by month journal materialize
- `reports/MonthJournalMaterialize.gs` — derived unified `JOURNAL` / `SUMMARY` from month sheets + PERSONNEL + DICT/DICT_SUM
- `vacations/VacationsRepository.gs`
- `vacations/VacationPlannerService.gs`, `vacations/VacationMonthCalendar.gs`, `vacations/Vacation_Suggestions.gs`
- `vacations/VacationSidebarService.gs`
- `personnel/AlertsRepository.gs`
- `data/LogsRepository.gs`
- `maintenance/JobRuntimeRepository.gs`

The repository layer is the boundary between domain/application logic and spreadsheet storage details.

## 4. Identity and access model

### Primary identity

Primary identity is `Session.getTemporaryActiveUserKey()`.

That value is treated as the session identity anchor. The project stores **hashes** of it inside `ACCESS`, not raw keys.

The `ACCESS` bootstrap creates the full header set from `SHEET_HEADERS` in `access/AccessControl.Core.gs` (including `registration_status` and extended registration columns). Operational docs list the minimum admin-facing subset in **`README.md`** and **`RUNBOOK.md`**.

### Resolution order

The access descriptor resolves in this order:

1. `ACCESS.user_key_current_hash`
2. `ACCESS.user_key_prev_hash`
3. optional emergency email bridge, only when explicitly enabled by script property
4. bootstrap-owner mode, only when the access system is effectively unconfigured

### Current login flow

Normal operation:

- registered user → admitted by current key hash
- rotated key → auto-promoted from previous hash to current hash
- unregistered user with permitted self-bind record → logs in by **email/phone + callsign** and binds the current key

### Read-only descriptor rule

`AccessControl_.describe()` is intended to be a read-only access descriptor path.
Mutating actions such as login/self-bind, rotation binding, and access administration must stay in dedicated write flows.

## 5. Role model

Role order:
`guest < viewer < operator < maintainer < admin < sysadmin < owner`

Operational meaning:

- `guest` — safe-only mode
- `viewer` — read-only operational views
- `operator` — vacations / birthdays / month calendar actions within policy
- `maintainer` — operator rights plus diagnostics, data maintenance, and operational inspection
- `admin` — access/log administration
- `sysadmin` — protections, triggers, repair, cache/system maintenance
- `owner` — full access

## 6. Server-side security boundary

UI hiding is not a security boundary.
Dangerous actions must be enforced on the server.

This bundle applies server-side checks to:

- vacation / birthday operational actions
- maintenance/admin/sysadmin actions
- repair and lifecycle maintenance actions

### System trigger context (headless jobs)

Scheduled jobs run **without** a sidebar UI session. They must **not** fall through user-key resolution as `guest`.

Managed jobs (`operations/Triggers.gs` → `Stage7Triggers_.runJob`) attach an explicit system context when `trigger: true`:

- `actorRole: "system"`, `role: "system"`
- `allowSystem: true`, `isSystemTrigger: true`
- `source: "trigger"`, `accessSource: "system_trigger"`
- `identityStatus: "system_trigger"`

Canonical builder: `AccessEnforcement_.buildSystemTriggerAccessDescriptor(payload)`.
Validator: `AccessEnforcement_.isSystemTriggerContext(descriptor)`.

User-initiated actions still resolve through `AccessControl_.describe()` and the normal RBAC guards.

Jobs that call user-guarded use cases pass the system descriptor explicitly. Example: `checkVacationsAndBirthdays` uses `assertCanRunLeaveBirthdayCheck`, which allows **admin**, **sysadmin**, **owner**, or a **full** system trigger context — not operator/maintainer/guest.

Maintenance jobs routed through `runMaintenanceScenario` (`healthCheck`, `cleanupCaches`, `cleanupLifecycleRetention`, …) do not use user RBAC guards; they rely on the system job path and `WASB_SPREADSHEET_ID` for headless spreadsheet binding.

Manual job launch from the GAS editor (`apiRunStage7Job` with `trigger: false`) **does not** inherit system context; it requires the sysadmin session that invoked the API.

Spreadsheet audit handlers (`stage7SecurityAuditOnEdit`, `stage7SecurityAuditOnChange`) are also installed by `operations/Triggers.gs`, but they do **not** use the system actor to bypass checks. They resolve the editor from the Apps Script event and log suspicious protected-sheet edits or structural changes when the actor is not allowed.

## 7. Data and service sheets

Main operational sheets typically include:

- month sheets (`01`..`12`) — schedule codes (позивний + графік по датах); нижній формульний блок підтримує derived `JOURNAL` / `SUMMARY` bounds
- `PERSONNEL` — **canonical** personal data (header-based via `personnel/PersonnelRepository.gs`). **Schedule key: Callsign** (monthly sheets). **Lookup: Callsign → FML**. `ID` = optional Армія+ (not a system key). `Position` = org slot, not person key. **Status dropdown (9 UA values):** `В наявності`, `У відрядженні`, `Вибув`, `Відпустка`, `Лікарняний`, `Тимчасовий`, `Гусачівка`, `БЗВП`, `СЗЧ`. Runtime-active: all except **Вибув** / **СЗЧ**; empty defaults to **В наявності**. Contract: `contracts/personnel-status.contract.json`. Substrate only — no personnel roster UI in the product sidebar.
- `PHONES` — legacy fallback when `PERSONNEL` is empty/unavailable (`loadPhonesIndex_` prefers `PERSONNEL`)
- `DICT`
- `DICT_SUM`
- `VACATIONS` — legacy vacation source (`A:I` only; `K:Q` presentation/migration)
- `VACATION_REQUESTS` — opt-in flat vacation source; activated explicitly with
  Script Property `WASB_VACATION_SOURCE=VACATION_REQUESTS`
- `JOURNAL` — derived fact table for all months `01`–`12` (column **Місяць** scopes rows; one person × one day × one code)
- `SUMMARY` — full person×month summary with DICT_SUM counters and compressed history text
- `LOG`
- `TEMPLATES`

Protected / service sheets include:

- `ACCESS`
- `OPS_LOG`
- `ACTIVE_OPERATIONS`
- `CHECKPOINTS`
- `AUDIT_LOG`
- `JOB_RUNTIME_LOG`
- `ALERTS_LOG`

### Optional business sheets (auto-seeded)

Два аркуші для місячного звіту (email менеджерів / події):

| Sheet (name) | Primary module                                                 | Seeded when                         |
| ------------ | -------------------------------------------------------------- | ----------------------------------- |
| `Дані`       | `reports/MonthlyReport.gs` (`MonthlyReport_.ensureDataSheet_`) | Sidebar bootstrap; empty sheet only |
| `Проєкти`    | `operations/ProjectRequests.gs` (`ensureProjectsSheet_`)       | same                                |

Тригер входу: **`apiStage7BootstrapSidebar()`** → **`_ensureOptionalBusinessSheetsQuiet_()`** in `api/Stage7ServerApi.gs`. Деталі колонок і шаблонних рядків — **`RUNBOOK.md` §20**. Проєктні «Заявки» з сайдбару видалено.

## 7.1 Product sidebar surface

Kept product surface:

- **Відпустки** — planner, mini-calendar, monthly sync
- **Дні народження** — leave/birthday checks and related materialize
- month admin — **Новий місяць** / **Перемістити бота**
- diagnostics, data maintenance (`materializeComputedData`, month journal, clear cache/log), console

Top spreadsheet menu: **`WASB` → `Відкрити панель` only**.

Removed from product UI (legacy modules may still exist in the tree): send panel, daily summaries, registers, inventory reconciliation, personnel roster UI.

## 7.2 Vacation planner and mini-calendar

Vacation planning runs in the sidebar **Відпустки** tab (`ui/Js.Vacations.*.html` partials via `JavaScript.html`).
Source adapter: `vacations/VacationsRepository.gs` (default `VACATIONS` `A:I`).

| Layer | Module | Role |
| ----- | ------ | ---- |
| Config | `vacations/VacationPlannerConfig.gs` | Rules (`MAX_CONCURRENT: 3`, overload 4/3d, min 15 days, …) |
| Logic | `vacations/VacationPlannerService.gs` | Validate options, build schedule audit |
| Calendar | `vacations/VacationMonthCalendar.gs` | Month grid, day `loadLevel`, previews |
| Suggestions | `vacations/Vacation_Suggestions.gs` | Safe move proposals per issue |
| API | `vacations/VacationSidebarService.gs` | Sidebar entrypoints |
| Monthly sync | `vacations/VacationMonthlySync.gs` | One-way approved vacation → month sheet (`Відпус`); conflicts via `ui/Js.VacationSync.html` |
| UI | `ui/Js.Vacations.*.html` | Tabs, mini-calendar, problems, bulk fix (`Js.Vacations.Module` entry) |

`VacationMonthlySync_` runs after month creation and inside `apiStage7MaterializeComputedData()` as stage **Синхронізація відпусток із місячним графіком**. Empty cells are auto-filled; non-empty mismatches become sidebar conflicts until a maintainer confirms. Metadata is stored in Document Properties; confirmed replacements append service notes.

Full design: [`docs/vacation-planner.md`](./docs/vacation-planner.md). Contracts:
`scripts/verify-vacation-planner.mjs`, `scripts/verify-vacation-monthly-sync.mjs`.

## 7.3 Month journal

Month-journal materialization is separate from `apiStage7MaterializeComputedData()`:

- source: month sheet `01`..`12` + PERSONNEL + DICT + DICT_SUM
- output: unified English tabs `JOURNAL` and `SUMMARY` (column **Місяць**; no per-month sheet suffixes)
- active update: replaces only that month’s rows; other months stay intact
- bootstrap: `apiStage7MaterializeAllMonthJournals({ cursor?, monthsPerCall? })` — chunked (default 3 months/call); **не підключено до UI** (`uiAllowed: false`); **призначено для GAS editor** (public `api*` + maintainer). Continuation fields live inside the Stage7 envelope (`response.data.result.done` / `nextCursor` / `batchMonths` / `cursor`), not top-level — re-invoke with `{ nextCursor }` until `done`
- maintenance API (active/requested month slice): `apiStage7MaterializeMonthJournal()`
- UI actions: sidebar button **Оновити журнал місяця** targets the settled active month explicitly; **Перемістити бота** switches first and then refreshes the selected month slice.
- legacy `ЖУРНАЛ_MM` / `ПІДСУМОК_MM` tabs are superseded and not deleted automatically

Workbook layout expectations for PERSONNEL and related tabs remain in `contracts/reference-workbook-layout.contract.json`.

## 8. Sidebar runtime principles

- first paint should stay lightweight
- access status should be cheap to resolve
- heavy diagnostics should not run implicitly on sidebar load
- load vacation / calendar / maintenance payloads when needed, not on every paint
- UI role hints must stay aligned with server policy

## 9. Diagnostics and tests

Main validation tools:

- `apiStage7QuickHealthCheck()`
- `apiStage7HealthCheck()`
- `apiRunStage7Diagnostics()`
- `apiRunStage7RegressionTests()`
- `smoke/SmokeTests.gs` (`runSmokeTests()`)
- `tests/DomainTests.gs`

**System status foundation (this branch):** internal modules
`diagnostics/SystemStatus.Foundation.gs`, `SystemStatus.Probes.gs`,
`SystemStatus.Fingerprints.gs` with contracts
`contracts/system-status.contract.json` and
`contracts/system-status-fingerprints.contract.json`. Local CI:
`verify-system-status-foundation.mjs`, `verify-system-status-fingerprints.mjs`.
No sidebar/public Stage7 routing yet (planned SS-3).

Diagnostics are for verification, not as a replacement for server-side enforcement.

## 10. Script properties and spreadsheet binding

Canonical resolver: **`data/DataAccess.gs`**.

| Property                                 | Purpose                                                                              |
| ---------------------------------------- | ------------------------------------------------------------------------------------ |
| `WASB_SPREADSHEET_ID`                    | Spreadsheet for headless/trigger runs                                                |
| `WASB_OWNER_EMAIL`                       | Owner email for privileged security notifications                                    |
| `WASB_ACCESS_MIGRATION_EMAIL_BRIDGE`     | Emergency email bridge; off in normal operation                                      |
| `WASB_ACCESS_TEMP_PASSWORD_PLAIN_LOOKUP` | Legacy plaintext temp-password lookup during migration only; off in normal operation |

Service sheet bootstrap: **`sheets/ServiceSheetsBootstrap.gs`** → `apiStage7BootstrapRuntimeAndAlertsSheets()`.

Never hardcode production spreadsheet IDs in source files.

## 11. Documentation and truth alignment

Operational truth belongs in `README.md`, `ARCHITECTURE.md`, `RUNBOOK.md`,
`SECURITY.md`, `CONTRIBUTING.md`, `AGENTS.md`, and `CHANGELOG.md`.
Machine-readable truth belongs in `contracts/` and `scripts/snapshots/`.
Production status must be verified from current CI, clasp, smoke, and GAS
diagnostics rather than copied into a static audit document.
