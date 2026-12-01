# Module map

Kept product surface: **vacations**, **birthdays**, **month admin**, **diagnostics**,
**data maintenance**, **console** — plus PERSONNEL / monthly callsign / Stage7 substrate.

| Domain | Folder | Main files | CI |
| --- | --- | --- | --- |
| Vacations | `vacations/` | `Vacation*.gs` | `npm run ci:vacations` |
| Personnel | `personnel/` | `PersonnelRepository.gs`, `PersonnelMaterialize.gs`, `PersonsRepository.gs` | personnel contracts |
| Month / sheets | `sheets/` | `MonthSheets.gs`, `MonthlyCallsignSync.gs`, `SheetSchemas.gs` | `ci:workbook` |
| Journal | `reports/` | `MonthJournalMaterialize.gs`, `SummaryDictSumShim.gs`, `Report_SummaryData.gs` | `ci:materialize` |
| Access (open) | `access/` | `AccessControl.Open.gs`, `AccessEnforcement.gs`, `AccessSheetTriggers.gs` | bridge / access contracts |
| API | `api/` | `Stage7ServerApi.gs`, `Stage7MaintenanceApi.gs` | `npm run ci` |
| Use cases | `usecases/` | `UseCases*.gs` | facade snapshot |
| Data | `data/` | `DataAccess.gs`, `DictionaryRepository.gs`, `PhoneDictPayloadShims.gs`, `OperationRepository.gs` | recipients / workbook |
| Diagnostics | `diagnostics/` | `Diagnostics.*.gs`, `SystemStatus.*.gs` | `ci:system-status` |
| Operations | `operations/` | `Triggers.gs`, `MaterializeComputedData.gs`, `LeaveBirthdayReminderMail.gs` | materialize |
| Maintenance | `maintenance/` | `ConditionalFormat*.gs`, `JobRuntime*.gs`, `Templates.gs` | `ci:format-rules` |
| UI | `ui/` | `Sidebar.html`, `JavaScript.html`, `Js.*.html`, `Styles*.html` | `ci:client` |
| UI server | `ui-server/` | `SidebarServer.gs`, `HtmlUtils.gs` | `ci:client` |
| Security | `security/` | `SecurityRedaction.gs` | `npm run ci` |
| Core | `core/` | `Code.gs`, config, envelope, metadata | `npm run ci` |

Root stays non-runtime (manifests, package, docs). Refresh the file map with
`npm run map:project-files` after create/delete/rename.
