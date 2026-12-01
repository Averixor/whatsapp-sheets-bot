# WASB — Google Apps Script bundle

WASB is a spreadsheet-bound Google Apps Script bundle for personnel schedule ops
inside a single Google Sheets project.

**Current product surface (KEEP):** vacations, birthdays, month admin
(new month / move bot), diagnostics, data maintenance (materialize computed,
month journal, clear cache/log), and console. Substrate: PERSONNEL, monthly
callsign sync, Stage7 envelope, open-access shim.

Product truth for agents/maintainers: [`AGENTS.md`](./AGENTS.md).

This repository is packaged for Google Apps Script through `clasp`:

- runtime files live in purpose-named folders (`api/`, `core/`, `sheets/`,
  `reports/`, `vacations/`, `ui/`, …); the repository root is for manifests and
  tooling config
- operational documentation stays in Git and is excluded from `clasp push`

## Active release baseline

- **Stage:** 7.1
- **Access model:** open-access shim (no live RBAC for KEEP sidebar)
- **Runtime style:** modular HtmlService sidebar (`ui/Sidebar.html` →
  `ui/JavaScript.html` → `ui/Js.*` chain)
- **Packaging policy:** Markdown is excluded from `clasp push`; Git docs are the
  operational source of truth; nested `.gs` deploy via `!**/*.gs` in
  `.claspignore` (see [`docs/module-map.md`](./docs/module-map.md))

## What is active in this release

- Vacations planner + monthly sync to month sheets
- Birthday checks / reminder path
- Month admin: create next month, switch bot month
- Diagnostics: health check, pending repairs
- Data maintenance: materialize computed data, materialize month journal,
  clear cache / log / phone cache
- Sidebar console
- Derived month journals: unified `JOURNAL` + `SUMMARY`

Removed from product UI: send panel, daily summaries, registers, inventory
**Звірка**, temporary-property UI, personnel roster / person cards.

## Maintainer workflow

**Typical two-step flow (one production GAS project):**

```bash
npm ci
npm run check              # all local verify scripts (alias: npm run ci)
git add -A && git commit -m "fix: …"
npm run push:remote        # git push only (no CI); add -- --with-gas on main for clasp
apiStage7MaterializeComputedData()  # after PERSONNEL / PHONES / VACATIONS / birthday / Status changes
apiStage7MaterializeMonthJournal({ monthSheet: "07" })  # active month slice in JOURNAL/SUMMARY
apiStage7MaterializeAllMonthJournals()                  # bootstrap all 01–12 (GAS editor)
apiStage7ClearPhoneCache()          # run in the production GAS editor after deploy
```

**Alternatives:**

| Command | Use when |
| -------- | -------- |
| `npm run deploy:prod` | Full CI + clasp push in one step (no git push) |
| `npm run ship -- "msg"` | Preflight → CI + staged commit + GitHub; `--deploy-gas` on main for clasp |
| `npm run gas:open` | Open the bound GAS project in the browser |

Use Node.js 24 (`.nvmrc`).

**Clasp (local, not in git):**

```bash
npm run gas:setup -- <scriptId>
npm run ready
npm run gas:push
```

- **Script properties** (Apps Script → Project settings):
  - **`WASB_SPREADSHEET_ID`** — headless/triggers (see `RUNBOOK.md`)
  - **`WASB_OWNER_EMAIL`** — owner notification mail

Full workflow: **`CONTRIBUTING.md`** and **`RUNBOOK.md`**.

## GitHub Actions CI

CI runs **`npm run ci`** on push/PR to `main` (Node 24). It does not deploy to
Apps Script. Deployment remains local via `npm run push:remote`,
`npm run deploy:prod`, or `npm run gas:push`.

## Documentation map

| File | Purpose |
| --- | --- |
| `README.md` | Release overview, layout, quick start |
| `AGENTS.md` | Product KEEP surface + agent rules (source of truth) |
| `ARCHITECTURE.md` | Runtime shape, layers, data flow |
| `RUNBOOK.md` | Import, bootstrap, deploy, troubleshooting |
| `SECURITY.md` | Open-access model + deployment boundaries |
| `CHANGELOG.md` | Release history |
| [`docs/README.md`](./docs/README.md) | Documentation index |
| [`docs/module-map.md`](./docs/module-map.md) | Domain folders |
| [`docs/vacation-planner.md`](./docs/vacation-planner.md) | Vacation planner |
| [`docs/user-facing-copy.md`](./docs/user-facing-copy.md) | UX copy policy |

## Repository layout

```text
.
├── appsscript.json
├── core/ api/ data/ sheets/ usecases/ ui-server/
├── reports/ vacations/ access/ personnel/ diagnostics/ operations/
├── ui/
├── tests/ smoke/
├── docs/ contracts/ scripts/
└── README.md RUNBOOK.md ARCHITECTURE.md AGENTS.md SECURITY.md …
```

Runtime layout: [`docs/module-map.md`](docs/module-map.md).

## Quick import checklist

1. Open the spreadsheet-bound Apps Script project.
2. Deploy with **`clasp push`** from this repository.
3. Run `apiStage7BootstrapRuntimeAndAlertsSheets()` once if service sheets are missing.
4. Run `apiStage7QuickHealthCheck()`.
5. Open the sidebar (`WASB` → `Відкрити панель`) and confirm KEEP actions work.
6. After PERSONNEL / derived-data edits: `apiStage7MaterializeComputedData()` then
   `apiStage7ClearPhoneCache()`.

## Notes

- Physical tab names in `CONFIG` / `SheetSchemas_` may stay technical until a
  dedicated sheet-rename migration.
- Some `feature_removed` stubs remain for retired public APIs so old clients fail
  safely instead of throwing on missing globals.
- Do not commit `.clasp.json`, production workbooks, or personal data.
