# WASB Security

## 1. Product access model (current)

WASB runs in **open-access** mode.

| Layer | Behavior |
| ----- | -------- |
| `access/AccessControl.Open.gs` (`AccessControl_`) | Anyone who can open the bound spreadsheet gets an **owner-equivalent** descriptor (`role: "owner"`, `allowedActions: ["*"]`, `policy.mode: "open"`). Login / self-bind / ACCESS-sheet identity are disabled. |
| `access/AccessEnforcement.gs` (`AccessEnforcement_`) | All action guards allow; no role redaction; violation reporting is a no-op success envelope. |
| `sheets/SpreadsheetProtection.gs` | Spreadsheet protections are an intentional **no-op** (dry-run style reports only). |
| Client | `ui/Js.Security.Open.html` only (legacy `Js.Security.*` login/policy stack removed). |

**Real security boundary:** Google Sheets sharing (who can open / edit the spreadsheet) plus Apps Script `executionApi.access = MYSELF` for Execution API callers.

There is **no** current-product RBAC, ACCESS sheet as identity store, user-key registration, emergency email bridge, temporary-password registration, or viewer hardening. Role labels may still appear in descriptors for API compatibility; they are not a permission boundary.

## 2. What “open” means operationally

1. Open the shared spreadsheet → open the sidebar → full product UI for that workbook.
2. Server APIs that still call `AccessControl_.describe` / `AccessEnforcement_.assertCan…` receive an open/owner descriptor and proceed.
3. Sheet locks / protected ranges are not applied by WASB; do not rely on `apiStage7ApplyProtections()` for access control.
4. A leftover `ACCESS` tab (if present in an old workbook) is **not** consulted for authorization.

## 3. Server API surface

Public `api*` entrypoints remain the only supported client/server contract. Compatibility wrappers in `ui-server/` are not a second security model.

- Production `appsscript.json` stays `"executionApi": { "access": "MYSELF" }`.
- Client transport uses `Api.run` via `_apiTransport_` in `ui/Js.Core.html` (legacy `USE_NEW_API_PATH` bridge removed).
- Contract metadata may still list historical access/migration routes; product behavior is open-access as above. Prefer matching live modules over stale registry names when in doubt.

## 4. Script properties (production)

| Property | Purpose |
| -------- | ------- |
| `WASB_SPREADSHEET_ID` | Spreadsheet binding for headless/trigger runs |
| `WASB_OWNER_EMAIL` | Optional operator contact for mail/notifications where code still reads it |
| `WASB_INVENTORY_RECONCILIATION_FOLDER_ID` | Drive folder for inventory reconciliation documents |

Do **not** enable legacy access-migration properties as current product controls. Never commit real spreadsheet IDs or personal emails into the repository.

### GAS OAuth scopes

Canonical allowlist: `contracts/oauth-scopes.contract.json` (CI: `verify-oauth-scopes.mjs`).

| Scope | Purpose |
| ----- | ------- |
| `spreadsheets` | SpreadsheetApp |
| `drive.file` | Container spreadsheet (per-file Drive) |
| `drive.readonly` | Read-only Drive folder traversal for inventory reconciliation |
| `script.container.ui` | HtmlService sidebar/dialogs |
| `script.send_mail` | `MailApp` (monthly report and notification mail) |
| `userinfo.email` | Session user email where audit/logging still records it |
| `script.scriptapp` | Triggers, properties, locks |

Do not re-add `gmail` / full `drive` / `script.external_request` without explicit review. Monthly report mail uses **`MailApp.sendEmail`**, not `GmailApp`.

## 5. Audit and notifications

Best-effort logging may still write to service sheets such as `ALERTS_LOG`, `AUDIT_LOG`, or `LOG` where those modules remain. Email delivery is best-effort and is **not** an access-control channel.

Edit auditing (`onEdit` / `onChange`) is best-effort only; GAS does not always provide a reliable edit actor.

## 6. Operating rules

- Treat **spreadsheet sharing** as the gate: only trusted editors should have the workbook.
- Do not document or reintroduce ACCESS-sheet RBAC, self-bind, or key-hash identity as current behavior.
- Do not treat UI visibility, leftover role enums, or protection dry-run reports as a security boundary.
- After production deploy: run **`apiStage7ClearPhoneCache()`**; after PERSONNEL-derived edits also run materialize helpers per `AGENTS.md` / `RUNBOOK.md`.

## 7. Automated scanning boundaries

Do not conflate:

1. local / GitHub **CI** success,
2. **CodeQL** success,
3. review of Google Apps Script **`.gs`** security.

CodeQL currently targets Actions workflows plus the JavaScript/TypeScript
extractor (`.mjs`, `.html`). Coverage of `.gs` is an open follow-up:
[`docs/codeql-coverage.md`](./docs/codeql-coverage.md).
