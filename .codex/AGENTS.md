# ECC for Codex CLI

This supplements the root `AGENTS.md` with repo-local Codex CLI orchestration rules for `whatsapp-sheets-bot` (WASB). Do not duplicate domain rules already defined in root `AGENTS.md` or `SECURITY.md`.

## Context & Credentials

- **Canonical sources of truth:** root `AGENTS.md`, `SECURITY.md`, `ARCHITECTURE.md`, `RUNBOOK.md`, `contracts/*.json`, and `docs/project-files-complete.txt`.
- **Companion skills:** `.claude/skills/whatsapp-sheets-bot/SKILL.md` (if present). Note that `.agents/` is not tracked in this repository.
- **Secrets & bindings:** Keep personal credentials (`.clasprc.json`, `GITHUB_PERSONAL_ACCESS_TOKEN`, real `WASB_SPREADSHEET_ID` / `WASB_OWNER_EMAIL`) in `~/.codex/config.toml` or local ignored `.clasp.json`. Never commit `.clasp.json` (only `.clasp*.example.json` are tracked).
- **Push scope (`.claspignore`):** Only `appsscript.json`, `**/*.gs`, and `**/*.html` are pushed to Google Apps Script; all `.mjs`, `.md`, `.json`, and `.codex/` files stay local.

## MCP Baseline

`.codex/config.toml` configures six optional (`required = false`) MCP servers with `mcp_lazy_stdio_startup = true` so offline or headless runs never block startup:
- **GitHub** (`@modelcontextprotocol/server-github`, reads `GITHUB_PERSONAL_ACCESS_TOKEN`)
- **Context7** (`@upstash/context7-mcp`)
- **Exa** (`https://exa.ai`)
- **Memory** (`@modelcontextprotocol/server-memory`)
- **Playwright** (`@playwright/mcp --extension`, requires an active browser extension bridge)
- **Sequential Thinking** (`@modelcontextprotocol/server-sequential-thinking`)

## Multi-Agent Delegation

Multi-agent support is enabled (`max_concurrent_threads_per_session = 6`) with read-only roles in `.codex/agents/`:
- **Explorer** (`agents/explorer.toml`): Spawn before non-trivial edits to trace `api*` entrypoints, `usecases/`, `contracts/`, and `docs/project-files-complete.txt`.
- **Reviewer** (`agents/reviewer.toml`): Spawn before finishing changes or running `npm run deploy:prod` to audit against WASB security, contract, and copy invariants.
- **Docs researcher** (`agents/docs-researcher.toml`): Spawn when touching `appsscript.json` OAuth scopes, GAS V8 services, `@google/clasp@3.3.0`, or checking doc alignment.

## Standard Codex Task Workflow

1. **Explore:** Consult `docs/project-files-complete.txt` (or spawn `explorer`) to pick the existing domain folder (`access/`, `api/`, `contracts/`, `core/`, `data/`, `diagnostics/`, `inventory/`, `maintenance/`, `operations/`, `personnel/`, `reports/`, `security/`, `sendpanel/`, `sheets/`, `smoke/`, `ui/`, `ui-server/`, `usecases/`, `vacations/`).
2. **Implement:** Keep client JS (`ui/Js.*.html`), server HTML (`ui-server/`), CSS (`ui/Styles*.html`), and GAS (`.gs`) separated. Never run `npm audit fix --force`.
3. **Sync Map & Verify:**
   - If any tracked file was created, deleted, renamed, or moved, run `npm run c` (runs `map:project-files` + full `check`).
   - Otherwise run `npm run ci` (requires Node >= 24 per `.nvmrc`).
4. **Review & Ship:** Spawn `reviewer` on the final diff. Use `npm run gh -- "msg"` for staged-only commits (never `git add -A`) and `npm run deploy:prod` for production `clasp push`.
