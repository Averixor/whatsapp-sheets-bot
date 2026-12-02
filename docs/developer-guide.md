# WASB Developer Guide

Коротка «карта місцевості» для maintainer у перший тиждень. Операційний маршрут під час інциденту — у [RUNBOOK.md](../RUNBOOK.md) §9 (debug decision tree).

## Головна ідея

WASB — не випадковий набір `.gs` файлів, а **шари**. Перед зміною зрозумій, який шар відповідає за задачу.

```
Sidebar / Client UI (ui/Js.*, ui/Sidebar.html)
  ↓
api* server endpoints (`api/Stage7ServerApi.gs`, `api/SpreadsheetActionsApi.gs`, …)
  ↓
AccessEnforcement_  — open-access allow (сумісний API assertCan…)
  ↓
AccessControl_      — open descriptor (AccessControl.Open.gs)
  ↓
Google Sheets       — PERSONNEL, місячні листи, … (sharing = реальна межа доступу)
```

## Шари системи

| Шар | За що відповідає |
| ----- | ----------------- |
| Sidebar / `ui/Js.*` | Що бачить користувач у UI (`Js.Security.Open.html` — open-access shim) |
| `api*` | Який server-side сценарій викликано |
| `AccessEnforcement_` | Сумісний API дозволів; у open-access усі дії дозволені |
| `AccessControl_` | Open descriptor (`role: owner`, `policy.mode: open`); без ACCESS RBAC |
| Spreadsheet sharing | Реальна межа: хто має доступ до книги |
| PERSONNEL | Люди, Callsign, Status (UA), телефони |
| Місячні аркуші (`01`…`12`) | Добовий графік, формульний блок |
| `MonthJournalMaterialize` | Derived unified `JOURNAL` / `SUMMARY` from month sheets + PERSONNEL + DICT |
| `ReferenceSheetsRepository_` | Optional sidebar reference sheets `PHONE_DIRECTORY` / `CAR` / `WEAPON` |
| `Report_*` | Зведення дня (short з formula block, detailed окремо) — modules in `reports/` |
| Vacation modules | Відпустки, перевірки, міні-календар, monthly sync — server modules in `vacations/`; UI in `ui/Js.Vacations.*.html` + `ui/Js.VacationSync.html` |
| `InventoryReconciliation_` | Звірка служб: `INVENTORY_RECONCILIATION`, Drive index, sidebar **Звірка** (`inventory/InventoryReconciliation.gs`) |
| `TemporaryPropertyRegister_` | Тимчасово видане майно: `Property_issued_for_temporary_u` + `PROPERTY_CATALOG` / `PROPERTY_KITS` (`inventory/TemporaryPropertyRegister.gs`) |
| `contracts/` + `scripts/verify-*` | Захист від тихої деградації (governance CI) |

Детальніша архітектура: [ARCHITECTURE.md](../ARCHITECTURE.md). Open-access: [SECURITY.md](../SECURITY.md).

## Що не чіпати в перший тиждень без окремого рішення

| Зона | Чому небезпечно |
| ---- | ---------------- |
| `AccessControl.Open.gs` / `AccessEnforcement.gs` | Поточна модель доступу; не повертати ACCESS RBAC без окремого ADR |
| `SpreadsheetProtection.gs` | Навмисний no-op у open-access |
| PERSONNEL keys (Callsign, Status UA) | Графік, картки, телефони, health; Status auto-heal/validation |
| Formula block на місячних листах | Short summary ([daily-summary-architecture.md](./daily-summary-architecture.md)) |
| `JOURNAL` / `SUMMARY` derived sheets | Фактична історія всіх місяців; зріз активного місяця оновлюється окремо |
| Production `clasp` remote | Ризик deploy не в той script project |

## Як думати під час зміни

Перед PR відповідай на п'ять питань:

1. **Який симптом або задача?**
2. **Який шар відповідає?** (див. таблицю вище або RUNBOOK §9)
3. **Який `api*` endpoint зачеплено?**
4. **Чи змінюється access surface?** (open-access shim, sharing assumptions)
5. **Чи оновлено contract / CI / docs?**

Якщо змінюєш derived місячний журнал або reference sheets, зміна **не завершена**, поки не проходять відповідні перевірки: `verify-month-journal-materialize`, `verify-reference-repositories`, `verify-reference-workbook-layout`.

Структурні зміни (move/split/merge): [ADR-001](./adr/001-structural-changes.md). **Робоча** карта папок: [ADR-003](./adr/003-working-domain-layout.md), [module-map.md](./module-map.md). Історичні фази: [ADR-002](./adr/002-domain-folder-map.md).

## Де лежать файли

Коротка таблиця domain → folder → CI: [module-map.md](./module-map.md). Після PR #34 усі runtime `.gs` / `.html` у доменних папках (`core/`, `api/`, `ui/`, `reports/`, `vacations/`, …); у корені лишаються конфіг і документація. Структура **робоча**, не фінальна — уточнення через ADR-003.

## Правило для refactor

Move / split / merge файлів — лише **механічна** зміна: ті самі публічні `api*`, контракти, поведінка.

Якщо змінюється поведінка endpoint або contract — це **функціональна** зміна, не refactor (окремий ADR / review).

## Мінімальна перевірка

```bash
npm run check    # alias: npm run ci
```

**Typical deploy (one production GAS):**

```bash
git add -A && git commit -m "fix: …"
npm run push:remote
```

Or CI + clasp only: `npm run deploy:prod`. Staged ship pipeline: prepare map if needed (`npm run map:project-files` + `git add`), then `npm run ship -- "fix: …"`.

Після deploy у GAS editor: **`apiStage7MaterializeComputedData()`** (після змін PERSONNEL/PHONES/VACATIONS/birthday/Status), за потреби **`apiStage7MaterializeMonthJournal({ monthSheet: "MM" })`** (зріз активного місяця в `JOURNAL`/`SUMMARY`; кнопка сайдбару **Оновити журнал місяця**), або **`apiStage7MaterializeAllMonthJournals()`** з повтором `{ nextCursor }` до `response.data.result.done` (bootstrap усіх наявних `01`–`12`; **не підключено до UI**, `uiAllowed: false`; **призначено для GAS editor**; public `api*` — continuation у `response.data.result.*`, не top-level), потім **`apiStage7ClearPhoneCache()`**, потім перевірка картки людини, reference sidebar views, і health (`apiStage7QuickHealthCheck()`). Сайдбар **Перемістити бота** спочатку перемикає місяць, а потім оновлює його зріз у `JOURNAL`/`SUMMARY`. Для профільованого запуску можна передати `apiStage7MaterializeComputedData({ stages: ["personnel", "sendPanel", "systemStatus"], monthSheet: "MM" })`; без `stages` виконується повний набір, а `response.data.result.timings` містить тривалість етапів. Повний checklist: [RUNBOOK.md](../RUNBOOK.md) §12–§13.

## Куди далі

- [ARCHITECTURE.md](../ARCHITECTURE.md)
- [SECURITY.md](../SECURITY.md)
- [RUNBOOK.md](../RUNBOOK.md)
- [module-map.md](./module-map.md)
- [AGENTS.md](../AGENTS.md)
- [CONTRIBUTING.md](../CONTRIBUTING.md)
