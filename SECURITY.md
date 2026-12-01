# WASB Security

Product truth for the current minimal release: [`AGENTS.md`](./AGENTS.md).
This file describes the **open-access** runtime that ships with that surface.

## 1. Access model (open)

Runtime access is a thin open shim:

- `access/AccessControl.Open.gs`
- `access/AccessEnforcement.gs` (allow-all for product actions)

There is **no** live RBAC gate for the KEEP sidebar. Operators who can open the bound spreadsheet can use the panel.

Historical ACCESS-sheet / hash / self-bind / role-matrix flows are retired from the product UI. Related `apiStage7*` access endpoints may still exist for bootstrap/compatibility and migration tooling; they are not the day-to-day product security model.

## 2. Product surface (KEEP)

| Area | Notes |
| --- | --- |
| Vacations | Planner + monthly sync |
| Birthdays | Checks + reminder mail path |
| Month admin | New month / move bot |
| Diagnostics | Health / pending repairs |
| Data maintenance | Materialize computed, month journal, clear cache/log |
| Console | Sidebar console |

Removed from product: send panel, daily summaries, registers, inventory **Звірка**, temporary-property UI, personnel roster / person cards.

## 3. Deployment boundaries

- Production `appsscript.json` keeps `"executionApi": { "access": "MYSELF" }`.
- Prefer `npx clasp` / `npm run gas:push` against the bound project after local `npm run ci`.
- Script properties for headless/triggers: `WASB_SPREADSHEET_ID`, `WASB_OWNER_EMAIL` (see `RUNBOOK.md`).

## 4. Data handling

- Do not commit production workbooks, personal data, or `.clasp.json` bindings.
- User-facing copy stays Ukrainian and free of technical sheet keys (`docs/user-facing-copy.md`).
- Diagnostics may log technical identifiers; operator-facing toasts/alerts must stay human-readable.

## 5. Contracts

Endpoint inventory and open-access markers live in:

- `contracts/access-api.contract.json`
- `contracts/access.contract.json`

When adding public Stage7 APIs, update those contracts and `core/ProjectMetadata.gs` / `core/RoutingRegistry.gs` together.
