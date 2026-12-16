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
