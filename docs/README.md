# WASB documentation index

Markdown is excluded from `clasp push` by `.claspignore`. Runtime lives in domain
`.gs` / `ui/*.html`. Keep operational truth in the docs below.

| File | Role |
| --- | --- |
| [README.md](../README.md) | Overview, quick start |
| [ARCHITECTURE.md](../ARCHITECTURE.md) | Runtime layers (may lag; prefer code + CI) |
| [RUNBOOK.md](../RUNBOOK.md) | Deploy, materialize, troubleshooting |
| [module-map.md](./module-map.md) | Domain folders and CI ownership |
| [SECURITY.md](../SECURITY.md) | Security notes (open-access mode) |
| [CHANGELOG.md](../CHANGELOG.md) | Release history |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Local workflow / CI |
| [AGENTS.md](../AGENTS.md) | Agent instructions |
| [vacation-planner.md](./vacation-planner.md) | Vacation planner + mini-calendar |
| [format-rules-governance.md](./format-rules-governance.md) | Conditional-format registry |
| [user-facing-copy.md](./user-facing-copy.md) | UA UI copy policy |
| [project-files-complete.txt](./project-files-complete.txt) | Canonical file tree (`npm run map:project-files`) |

Machine-readable policy: [`contracts/`](../contracts/).
