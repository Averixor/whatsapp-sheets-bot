# WASB migration baseline

The December 2026 tab `12` is the agreed template for new months. The existing month tabs are historical records. The migration derives their years from the date headers. The wider February–May tabs start at `H1`, and the compact tabs start at `C1`.

Run the read-only audit on an Excel export of the source book:

```powershell
python scripts/audit-workbook-migration.py <workbook.xlsx>
```

The audit reports tab names, calendar coverage, cross-sheet formula references, validation counts, conditional formatting counts, and journal period counts. Keep Excel files, Apps Script backups, and results derived from real personnel records outside Git. Check native formulas and rules in the Google Sheets test copy before deleting any source tabs.

## Confirmed baseline

| Check | Result |
| --- | --- |
| Oldest and newest monthly periods | February 2026 and January 2027 |
| Template day headers | `C1:AG1` |
| Template formatting and validation | 21 conditional rules and 2 validation rules in the Excel export |
| Journal history | The Excel export and the test copy agree on month and year for every dated row |
| Dictionary metadata | Place and task values in `DICT` need to be merged into the retained dictionary by code |
| Personnel identity | Existing ID columns and callsigns are incomplete. Use a stable record ID for continuity after edits. |

## Dependencies to preserve

- Month formulas reference `PERSONNEL` and `DICT_SUM`. Relink them by header when the referenced fields move, and verify the resulting formulas on the test copy.
- The December template contains multiple validation groups. Preserve the group boundaries and connect the lists to the retained dictionary.
- Keep the existing vacation schedule grid and formulas. Its presence is independent of the old vacation workflow and related tabs.
- Journal records carry dated personnel snapshots. Use the date and month together to identify existing records. Leave unresolved rows in place and review them before changing them.
- `SUMMARY` lacks a date column. Keep an archival copy of its existing content. The old journal bundle still invokes it, so remove this dependency before removing the tab from the test book.
- Keep the benchmark for every calculation in the template and compare identical inputs on the test copy before removing any legacy code. Formula counts alone do not establish calculation parity.

## Test and production boundaries

Use the separate test workbook and the `wasb-rework` branch. Verify the Apps Script project binding against the test workbook before deploying. The working spreadsheet and the `main` branch require acceptance before cutover.

## Staged dictionary migration and Ukrainian titles

Keep the existing dictionary summary columns A:C in place. The read-only audit
checks the join by code, label conflicts, target metadata conflicts, and row
order. Never merge by row position unless code alignment has been verified.
When the two source definitions agree, place the remaining dictionary metadata
in D:E. Do not remove the old dictionary while legacy readers or triggers remain.
The merged dictionary reader accepts the legacy summary title and the final
Ukrainian title, and reads by headers instead of interpreting the order column
as metadata.

The audit also reports proposed header translations without moving columns.
Unknown headers and existing model names remain unchanged. To prepare rename-only
native request objects, supply metadata exported from the separate test book:

```powershell
python scripts/audit-workbook-migration.py <workbook.xlsx> --native-metadata <test-metadata.json> --test-id <test-id> --original-id <original-id>
python scripts/audit-workbook-migration.py --self-test
```

Request generation does not modify any spreadsheet. It refuses conflicting
titles, unresolved migration issues, and a target ID equal to the source ID.
Keep generated reports and metadata outside Git. Review current native date
headers and formula/validation references before executing any rename requests.
Do not apply header translations until corresponding runtime aliases and
formula parity are verified.

## Test copy cutover

The native rename preserves sheet IDs. After the rename, localize the known
headers and update the matching header literals in formulas in the same batch.
Only change header lookups that point to the translated source range. Keep cell
coordinates, formulas outside those lookups, and validation rules in place.

For parity, compare formulas, result values, and validation rules before and
after the batch. When a formula recalculates from `TODAY()`, refresh the
pre-migration baseline under the same date before comparing results.

On the localized workbook, creating or selecting a month no longer uses the
operation log. Journal refresh no longer writes to the archived summary.
The legacy service-sheet initializer refuses to create extra tabs, and legacy
scheduled jobs skip execution. These compatibility paths are still present in
the source during the transition.

Keep the archive candidates until the bound Apps Script can be exercised on
the test copy. Verify creating a leap-year month, opening cards after edits,
and updating a month without changing another period before removing the
old tabs and the associated code.
