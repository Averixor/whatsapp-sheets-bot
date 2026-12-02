# WASB — Google Apps Script bundle

WASB is a spreadsheet-bound Google Apps Script bundle for personnel tracking, daily summaries, person cards, calendar views, send-panel workflows, reference directories, derived month journals, and operational maintenance inside a single Google Sheets project.

This repository is packaged for Google Apps Script through `clasp`:

- runtime files live in purpose-named folders (`api/`, `core/`, `sheets/`, `reports/`, `vacations/`, `ui/`, etc.); the repository root is for manifests and tooling config
- operational documentation stays in Git and is excluded from `clasp push`

## Active release baseline

- **Stage:** 7.1
- **Release label:** Stage 7 — Maintenance & repository hygiene
- **Access model:** **open-access** — anyone with Google Sheets access to the workbook gets an owner-equivalent descriptor (`access/AccessControl.Open.gs` + `access/AccessEnforcement.gs`). Sheet sharing is the real boundary; spreadsheet protections are a no-op.
- **Runtime style:** modular HtmlService sidebar (`ui/Sidebar.html` → `ui/JavaScript.html` → `ui/Js.*` chain; security client = `Js.Security.Open.html` only)
- **Packaging policy:** Markdown is excluded from `clasp push`; Git docs are the operational source of truth; nested `.gs` deploy via `!**/*.gs` in `.claspignore` (see [`docs/module-map.md`](./docs/module-map.md))

## What is active in this release

- open-access product sidebar (full workbook UI; WhatsApp send stripped; main workbook only)
- derived month journal sheets: unified `JOURNAL` + `SUMMARY` (all months `01`–`12`, keyed by column **Місяць**)
- optional sidebar reference sheets: `PHONE_DIRECTORY` (service phones), `CAR` (vehicle register), and `WEAPON` (weapons/property register)
- inventory reconciliation sidebar (**Звірка**): month checkboxes on `INVENTORY_RECONCILIATION`, Drive document links, auto-sync index
- temporary-property register: dependent category/model dropdowns, automatic units and kit components, returns, balances, fuel details, and person-card integration
- vacation monthly sync: approved/applied vacations → month sheet `Відпус` (`vacations/VacationMonthlySync.gs`; conflicts in **Конфлікти з відпустками**)

## Maintainer workflow

**Typical two-step flow (one production GAS project):**

```bash
npm ci
npm run check              # all local verify scripts (alias: npm run ci)
git add -A && git commit -m "fix: …"
npm run push:remote        # git push only (no CI); add -- --with-gas on main for clasp
apiStage7MaterializeComputedData()  # after PERSONNEL / PHONES / VACATIONS / birthday / Status changes
apiStage7MaterializeMonthJournal({ monthSheet: "07" })  # active month slice in JOURNAL/SUMMARY; sidebar: Оновити журнал місяця
apiStage7MaterializeAllMonthJournals()                  # bootstrap all 01–12 (uiAllowed: false; GAS editor)
apiStage7MaterializeAllMonthJournals({ nextCursor: 3 }) # continuation; fields in response.data.result
apiStage7ClearPhoneCache()          # run in the production GAS editor after deploy
```

**Alternatives:**

| Command | Use when |
| -------- | -------- |
| `npm run deploy:prod` | Full CI + clasp push in one step (no git push) |
| `npm run ship -- "msg"` | Preflight → CI + staged commit + GitHub; `--deploy-gas` on main for clasp. Map: run `map:project-files` and stage first if needed. |
| `npm run gas:open` | Open the bound GAS project in the browser |

Use Node.js 24 (`.nvmrc`). `npm run deploy:prod` runs local CI and pushes the
production project with `executionApi.access = MYSELF`.

**Clasp (local, not in git):** one-time bind, then push:

```bash
npm run gas:setup -- <scriptId>          # creates .clasp.json + clasp login if needed
npm run ready                            # local CI + clasp status
npm run gas:push                         # production deploy
```

Windows PowerShell: prefer `npm.cmd run ci` / `npm.cmd run ready` if `npm` hits ExecutionPolicy.

- **Script properties** (Apps Script → Project settings → Script properties):
  - **`WASB_SPREADSHEET_ID`** — headless/triggers (see `RUNBOOK.md` §15)
  - **`WASB_OWNER_EMAIL`** — optional operator contact for mail/notifications
  - **`WASB_INVENTORY_RECONCILIATION_FOLDER_ID`** — Drive folder for inventory reconciliation
- After every production deploy and after **PERSONNEL**, **PHONES**, **VACATIONS**, birthday, or `Status` changes: run **`apiStage7MaterializeComputedData()`** when derived columns may be stale. If you changed a month sheet and need refreshed fact/history views, run **`apiStage7MaterializeMonthJournal({ monthSheet: "MM" })`** (sidebar updates only the active bot month’s slice inside `JOURNAL` / `SUMMARY`; past months stay intact). First-run bootstrap of every existing `01`–`12`: **`apiStage7MaterializeAllMonthJournals()`** — **не підключено до UI** (`uiAllowed: false`); **призначено для запуску з GAS editor** (public `api*`; could be called via `google.script.run` if wired manually). Continuation fields are inside the Stage7 envelope (`response.data.result.done` / `nextCursor` / `batchMonths` / `cursor`), not top-level — loop with `{ nextCursor: N }` until `done` (default 3 months per call). Legacy `ЖУРНАЛ_MM` / `ПІДСУМОК_MM` tabs are superseded and left alone. Then run **`apiStage7ClearPhoneCache()`** and reload the sidebar.

Full workflow, release checklist, and post-deploy checks: **`CONTRIBUTING.md`** and **`RUNBOOK.md`**.

## GitHub Actions CI

The repository runs a lightweight CI workflow on **`push`** and **`pull_request`** to **`main`**, and **`workflow_dispatch`**.

It runs the full **`npm run ci`** suite (Node verify/audit scripts after `npm run precheck` — see `package.json` and **RUNBOOK.md** §12), including:

- GAS sanity, clasp push patterns, **Ukrainian/Russian language** (`verify-no-russian-text.mjs`), **user-facing copy** (`verify-user-facing-copy.mjs`)
- Reference workbook layout, reference repositories, workbook contract, monthly callsign sync, send-panel bounds, temporary-property register, materialize / month-journal / age-birthday countdown
- Vacation planner, recipient, personnel-status, format-rules contracts
- Function graph audit; client includes, HTML labels, JS parse, layer deps, XSS, envelope compat
- UseCase facade, snapshot governance, OAuth scopes, project-files map, jsconfig

See [`.github/workflows/ci.yml`](./.github/workflows/ci.yml) (CI pins Node 24; `engines.node` is `>=24`, `actions/checkout@v5`, `actions/setup-node@v5`).

The workflow does not deploy to Apps Script. Deployment remains local via
**`npm run push:remote`**, **`npm run deploy:prod`**, or **`npm run gas:push`**.

## Documentation map

**Operational source-of-truth set:**

| File              | Purpose                                            |
| ----------------- | -------------------------------------------------- |
| `README.md`       | Release overview, layout, quick start              |
| `ARCHITECTURE.md` | Runtime shape, layers, data flow                   |
| `RUNBOOK.md`      | Import, bootstrap, ACCESS, deploy, troubleshooting |
| `SECURITY.md`     | Identity, roles, lockouts, protections             |
| `CHANGELOG.md`    | Release history                                    |

**Also in Git (maintainers; not uploaded to GAS editor):**

| File | Purpose |
| --- | --- |
| [`CONTRIBUTING.md`](./CONTRIBUTING.md) | Local workflow, CI, clasp, commit policy |
| [`AGENTS.md`](./AGENTS.md) | Cursor / cloud agent instructions |
| [`docs/README.md`](./docs/README.md) | Documentation index and ownership rules |
| [`docs/developer-guide.md`](./docs/developer-guide.md) | First-week maintainer map: layers, safe zones |
| [`docs/module-map.md`](./docs/module-map.md) | Domain folders: where GAS modules live, which CI guards them |
| [`docs/adr/002-domain-folder-map.md`](./docs/adr/002-domain-folder-map.md) | Phased folder moves (ADR-002) |
| [`docs/daily-summary-architecture.md`](./docs/daily-summary-architecture.md) | Short/detailed day summary: formula block, modules, sidebar flow |
| [`docs/vacation-planner.md`](./docs/vacation-planner.md) | Vacation planner, concurrent rules, mini-calendar UX |
| [`docs/inventory-reconciliation.md`](./docs/inventory-reconciliation.md) | Inventory month tracking, Drive folder scan, sidebar **Звірка** |
| [`docs/temporary-property-register.md`](./docs/temporary-property-register.md) | Temporary issue/return register, catalog, kits, migration |
| [`docs/user-facing-copy.md`](./docs/user-facing-copy.md) | UX copy policy; enforced by `verify-user-facing-copy.mjs` |
| [`docs/format-rules-governance.md`](./docs/format-rules-governance.md) | Manual conditional-format registry |
| [`docs/adr/003-working-domain-layout.md`](./docs/adr/003-working-domain-layout.md) | Working domain folder layout (post-#34) |

Contracts and snapshots are machine-readable governance artifacts under
`contracts/` and `scripts/snapshots/`. Do not commit one-off audits, production
workbook exports, personal data, or local workbook paths.

## Repository layout

```text
.
├── appsscript.json                   # GAS manifest (repo root only)
├── core/ api/ data/ sheets/ usecases/ ui-server/   # server runtime
├── reports/ vacations/ sendpanel/ access/ personnel/ inventory/
├── ui/                               # all .html (Sidebar, JavaScript, Js.*, Styles*)
├── tests/                            # Stage7TestRunner + domain/manual tests (deployed)
├── docs/ contracts/ scripts/         # Git-only tooling and documentation
└── README.md RUNBOOK.md ARCHITECTURE.md …
```

Runtime layout is documented in [`docs/module-map.md`](docs/module-map.md) and
[ADR-003](docs/adr/003-working-domain-layout.md). After PR #34 there are **0**
runtime `.gs` at repo root; all `.html` live in `ui/`.

## Quick import checklist

1. Open the spreadsheet-bound Apps Script project.
2. Deploy with **`clasp push`** from this repository (nested `!**/*.gs` and `!**/*.html` from all domain folders per `.claspignore`), or upload the same tree in the GAS editor.
3. Import only GAS runtime files from this repository; there is no `_extras/` folder in the compact bundle.
4. Run `apiStage7BootstrapRuntimeAndAlertsSheets()` once.
5. Run `apiSetupTemporaryPropertyRegister()` once to create or migrate the temporary-property register.
6. Share the spreadsheet only with trusted editors (open-access: Sheets sharing is the gate).
7. Run `apiStage7QuickHealthCheck()`.
8. Open the sidebar and confirm the full product UI loads.

Після першого відкриття сайдбару (або явного виклику **`apiStage7BootstrapSidebar()`**) за потреби створюються порожні optional аркуші **`Дані`**, **`Проєкти`** із заголовками й одним шаблонним рядком; якщо аркуш уже має дані, вміст не перезаписується. Див. **`RUNBOOK.md`** §20.

## Access model

Open-access (current product):

- `AccessControl_.describe` → owner-equivalent open descriptor (`policy.mode: "open"`).
- `AccessEnforcement_` allows all product actions; no ACCESS-sheet RBAC.
- `SpreadsheetProtection` does not lock sheets.
- Details: **`SECURITY.md`**.

## PERSONNEL model

- Monthly sheets store **Callsign + schedule**; `PERSONNEL` stores person fields.
- `Callsign` is the schedule/lookup key (reference xlsx: column **P** on PERSONNEL, values like `ГРАФ`). `FML` is the fallback display identity (synthesized from `Last name` + `First name` + `Patronymic`). `TEMPLATE` is legacy-only (not in the reference workbook).
- `ID` is optional Армія+ data; `Position` is not a person key.
- Active UA statuses (dropdown, 9 values): `В наявності`, `У відрядженні`,
  `Вибув`, `Відпустка`, `Лікарняний`, `Тимчасовий`, `Гусачівка`, `БЗВП`, `СЗЧ`.
  Runtime-active (schedule, phones, cards): all except **`Вибув`** and **`СЗЧ`**.
  Empty status defaults to **`В наявності`**. If the `Status` header is missing, runtime self-heal seeds it in the reference column (**T**) or appends a safe new column before validation. Legacy labels (`Дієвий`, `Active`, `Відрядження`, EN) map on read only — see `personnel/PersonnelRepository.gs`.
- Runtime reads by header names and supports documented aliases (split names, `ID v/s`, OSH 4, legacy TEMPLATE, etc.). After edits,
  run `apiStage7ClearPhoneCache()`.

## High-value maintenance entrypoints

- `apiStage7QuickHealthCheck()` — shallow health report for routine checks
- `apiStage7HealthCheck()` — full health report
- `apiRunStage7Diagnostics()` — structured diagnostics report
- `apiRunStage7RegressionTests()` — regression suite entrypoint
- `apiStage7ApplyProtections()` — open-access no-op / dry-run style report only
- `apiStage7BootstrapSidebar()` — sidebar bootstrap + optional business sheets
- `apiStage7BootstrapRuntimeAndAlertsSheets()` — service sheet bootstrap (`sheets/ServiceSheetsBootstrap.gs`)
- `apiStage7MaterializeComputedData()` — helper columns, PHONES/BIRTHDAY/VACATIONS/panel materialize, status validation, monthly callsign sync
- `apiStage7MaterializeMonthJournal()` — refresh active/requested month’s slice in `JOURNAL` / `SUMMARY` (sidebar: **Оновити журнал місяця**)
- Sidebar **Перемістити бота** switches the active month first and then refreshes that exact month slice in `JOURNAL` / `SUMMARY`; it does not reload the unchanged month list.
- `apiStage7MaterializeComputedData({ stages: [...] })` can run selected stages (`personnel`, `vacationComputed`, `vacationSchedule`, `vacationMonthlySync`, `sendPanel`, `systemStatus`; `vacations` selects all vacation stages). Omit `stages` for the full refresh. The response and Sidebar execution log include per-stage `durationMs` timings.
- `apiStage7MaterializeAllMonthJournals({ nextCursor?, monthsPerCall? })` — chunked bootstrap of all existing `01`–`12` into `JOURNAL` / `SUMMARY` (**не підключено до UI**, `uiAllowed: false`; **призначено для GAS editor**; public `api*` + maintainer). Continuation: `response.data.result.nextCursor` until `response.data.result.done`

## Non-goals for this bundle

- it is not an external-backend rewrite
- it is not a framework migration
- it is not a generic multi-tenant SaaS product
- it does not treat UI visibility or leftover role enums as a security boundary (Sheets sharing is the gate)

For operational details, continue in `RUNBOOK.md`. For the open-access model, go to `SECURITY.md`.
