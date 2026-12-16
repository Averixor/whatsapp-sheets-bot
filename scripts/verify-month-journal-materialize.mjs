#!/usr/bin/env node
/**
 * Month journal materialize — unified JOURNAL/SUMMARY, API, sidebar, access.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { loadContract, repoRoot } from "./lib/load-contract.mjs";
import { readRepoFileByBasename } from "./lib/gas-files.mjs";

const contract = loadContract("month-journal.contract.json");
const accessContract = JSON.parse(
  readFileSync(`${repoRoot}/contracts/access-api.contract.json`, "utf8"),
);

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

const journal = readRepoFileByBasename(repoRoot, "MonthJournalMaterialize.gs", {
  errorPrefix: "verify-month-journal-materialize",
});
const maintenanceApi = readRepoFileByBasename(
  repoRoot,
  "Stage7MaintenanceApi.gs",
  { errorPrefix: "verify-month-journal-materialize" },
);
const metadata = readRepoFileByBasename(repoRoot, "ProjectMetadata.gs", {
  errorPrefix: "verify-month-journal-materialize",
});
const routing = readRepoFileByBasename(repoRoot, "RoutingRegistry.gs", {
  errorPrefix: "verify-month-journal-materialize",
});
const sidebar = readRepoFileByBasename(repoRoot, "Sidebar.html", {
  errorPrefix: "verify-month-journal-materialize",
});
const securityOpen = readRepoFileByBasename(repoRoot, "Js.Security.Open.html", {
  errorPrefix: "verify-month-journal-materialize",
});
const apiClient = readRepoFileByBasename(repoRoot, "Js.Api.html", {
  errorPrefix: "verify-month-journal-materialize",
});
const resultsUi = readRepoFileByBasename(repoRoot, "Js.Render.Results.html", {
  errorPrefix: "verify-month-journal-materialize",
});
const monthOps = readRepoFileByBasename(repoRoot, "UseCases.MonthOps.gs", {
  errorPrefix: "verify-month-journal-materialize",
});
const serverApi = readRepoFileByBasename(repoRoot, "Stage7ServerApi.gs", {
  errorPrefix: "verify-month-journal-materialize",
});

assert.match(journal, /function materializeMonthJournal_/);
assert.match(journal, /function materializeMonthPersonSummary_/);
assert.match(journal, /function slimMonthJournalBundleResult_/);
assert.match(journal, /function materializeMonthJournalBundle_/);
assert.match(journal, /function materializeAllExistingMonthJournals_/);
assert.match(journal, /function listExistingMonthSheetNames_/);
assert.match(journal, /function _monthJournalRemapSummaryRow_/);
assert.match(journal, /function _monthJournalReplaceMonthSlice_/);

{
  const dateUtils = readRepoFileByBasename(repoRoot, "DateUtils.gs");
  const context = vm.createContext({});
  vm.runInContext(dateUtils + "\n" + journal, context);
  assert.equal(context._monthJournalStoredPeriod_("01", "03.01.2027"), "2027-01");
  assert.equal(context._monthJournalStoredPeriod_(1, "2028-01-03"), "2028-01");
  assert.equal(context._monthJournalStoredPeriod_("2027-01", "03.01.2028"), "");
  assert.equal(context._monthJournalStoredPeriod_("01", "03.01"), "");
  assert.equal(context._monthJournalStoredPeriod_("02", "29.02.2027"), "");

  const existing = [
    [1, "03.01.2027", "previous"],
    ["01", "03.01.2028", "other-year"],
    ["01", "03.01", "needs-review"],
  ];
  let written;
  const sheet = {
    getLastRow: () => existing.length + 1,
    getLastColumn: () => 3,
    getRange(row) {
      return {
        getValues: () => existing,
        clearContent() {},
        setValues(values) {
          if (row === 2) written = JSON.parse(JSON.stringify(values));
        },
      };
    },
  };
  const updated = ["2027-01", "04.01.2027", "updated"];
  assert.equal(
    context._monthJournalReplaceMonthSlice_(sheet, ["Місяць", "Дата", "Позивний"], "2027-01", [updated]),
    1,
  );
  assert.deepEqual(written, [existing[2], existing[1], updated]);

  context.materializeMonthJournal_ = () => ({
    ok: true, monthSheet: "01.27", journalSheet: "Журнал", rowsWritten: 7,
  });
  context.materializeMonthPersonSummary_ = () => {
    throw new Error("Journal refresh must not rebuild the archived summary");
  };
  const refreshed = context.materializeMonthJournalBundle_("01.27");
  assert.equal(refreshed.journalSheet, "Журнал");
  assert.equal(refreshed.journalRowsWritten, 7);
  assert.equal(Object.hasOwn(refreshed, "summarySheet"), false);
}
// SUMMARY merge/preserve: data rows via getValues (numeric counters); headers may use display.
{
  const summaryFnMatch = journal.match(
    /function materializeMonthPersonSummary_\([\s\S]*?\n(?=function\s)/,
  );
  assert.ok(
    summaryFnMatch,
    "materializeMonthPersonSummary_ body not found for getValues guard",
  );
  const summaryFn = summaryFnMatch[0];
  assert.match(
    summaryFn,
    /existingData\s*=\s*existingSheet[\s\S]{0,160}?\.getValues\(\s*\)/,
    "SUMMARY preserve path must read existing data with getValues()",
  );
  assert.doesNotMatch(
    summaryFn,
    /existingData\s*=\s*existingSheet[\s\S]{0,160}?\.getDisplayValues\(\s*\)/,
    "SUMMARY preserve path must not read existing data with getDisplayValues()",
  );
}
assert.match(journal, /MONTH_JOURNAL_DEFAULT_MONTHS_PER_CALL_/);
assert.match(journal, /nextCursor/);
assert.match(journal, /done:\s*done/);
// Client/API responses must not embed full in-memory journalRows (HtmlService INTERNAL).
assert.match(journal, /slimMonthJournalBundleResult_/);
assert.doesNotMatch(
  journal,
  /return \{[\s\S]{0,400}journal:\s*journalResult/,
);
assert.match(maintenanceApi, /slimMonthJournalBundleResult_/);
assert.match(maintenanceApi, /nextCursor/);
assert.match(journal, /function buildMonthJournalCompressedSummary_/);
assert.match(journal, /function findMonthlyNotesCol_/);
assert.match(journal, /getBotMonthSheetName_/);
// getRange(row, column, numRows, numColumns) — write height must be rows.length / merged.length
assert.match(
  journal,
  /getRange\(\s*2\s*,\s*1\s*,\s*(?:rows|merged)\.length\s*,\s*headerCount\s*\)\.setValues\(\s*(?:rows|merged)\s*\)/,
);
assert.doesNotMatch(journal, /var endRow\s*=\s*1\s*\+\s*rows\.length/);

// Unified English sheet names — no per-month UA suffixes.
assert.match(
  journal,
  new RegExp(
    `MONTH_JOURNAL_SHEET_NAME_\\s*=\\s*"${escapeRegExp(contract.derivedSheetNames.journal)}"`,
  ),
);
assert.match(
  journal,
  new RegExp(
    `MONTH_JOURNAL_SUMMARY_SHEET_NAME_\\s*=\\s*"${escapeRegExp(contract.derivedSheetNames.summary)}"`,
  ),
);
assert.doesNotMatch(journal, /ЖУРНАЛ_/);
assert.doesNotMatch(journal, /ПІДСУМОК_/);
assert.match(
  journal,
  new RegExp(escapeRegExp(contract.monthKeyHeader)),
);

contract.journalHeaders.forEach((header) => {
  assert.match(journal, new RegExp(escapeRegExp(header)));
});
contract.summaryBaseHeaders.forEach((header) => {
  assert.match(journal, new RegExp(escapeRegExp(header)));
});
(contract.summaryTrailingHeaders || []).forEach((header) => {
  assert.match(journal, new RegExp(escapeRegExp(header)));
});
contract.notesHeaderMatchers.forEach((matcher) => {
  assert.match(journal, new RegExp(escapeRegExp(matcher)));
});
contract.dependencies.forEach((dependency) => {
  assert.match(journal, new RegExp(escapeRegExp(dependency)));
});
assert.match(journal, new RegExp(escapeRegExp(contract.unknownCodeLabel)));

if (contract.personnelPolicy?.mode === "read-only-lookup") {
  const sheet = contract.personnelPolicy.forbidWritesToSheet;
  assert.doesNotMatch(
    journal,
    new RegExp(
      `${escapeRegExp(sheet)}.*setValues|getSheetByName\\("${escapeRegExp(sheet)}"\\)[\\s\\S]*setValues`,
    ),
  );
}

assert.match(
  maintenanceApi,
  new RegExp(`function ${escapeRegExp(contract.api.functionName)}`),
);
assert.match(
  maintenanceApi,
  new RegExp(`function ${escapeRegExp(contract.apiAllMonths.functionName)}`),
);
assert.match(maintenanceApi, /resolveMonthJournalSheetName_/);
assert.match(
  maintenanceApi,
  new RegExp(escapeRegExp(contract.apiAllMonths.bundleHelper)),
);
assert.match(
  maintenanceApi,
  new RegExp(escapeRegExp(contract.api.emptyMonthMessage)),
);

assert.match(metadata, new RegExp(escapeRegExp(contract.api.functionName)));
assert.match(
  metadata,
  new RegExp(escapeRegExp(contract.apiAllMonths.functionName)),
);
assert.match(
  metadata,
  new RegExp(`${escapeRegExp(contract.api.routingAction)}:`),
);
assert.match(
  metadata,
  new RegExp(`${escapeRegExp(contract.apiAllMonths.routingAction)}:`),
);
assert.match(
  routing,
  new RegExp(`${escapeRegExp(contract.api.routingAction)}:`),
);
assert.match(
  routing,
  new RegExp(`${escapeRegExp(contract.apiAllMonths.routingAction)}:`),
);
assert.match(
  routing,
  new RegExp(
    `${escapeRegExp(contract.apiAllMonths.routingAction)}:[\\s\\S]*?uiAllowed:\\s*false`,
  ),
);

if (contract.api.publicEndpoint) {
  assert.ok(accessContract.publicEndpoints.includes(contract.api.functionName));
}
if (contract.apiAllMonths.publicEndpoint) {
  assert.ok(
    accessContract.publicEndpoints.includes(contract.apiAllMonths.functionName),
  );
}
assert.ok(
  accessContract.rolePolicyGroups[contract.api.minRole].includes(
    contract.api.functionName,
  ),
);
assert.ok(
  accessContract.rolePolicyGroups[contract.apiAllMonths.minRole].includes(
    contract.apiAllMonths.functionName,
  ),
);

assert.match(
  sidebar,
  new RegExp(escapeRegExp(contract.sidebar.buttonLabel)),
);
assert.match(
  sidebar,
  new RegExp(escapeRegExp(contract.sidebar.action)),
);
// Sidebar wires only the active-month action — not the all-months bootstrap API.
assert.doesNotMatch(
  sidebar,
  new RegExp(escapeRegExp(contract.apiAllMonths.functionName)),
);
assert.doesNotMatch(sidebar, /materializeAllMonthJournals/);
assert.doesNotMatch(resultsUi, /materializeAllMonthJournals/);

assert.match(
  securityOpen,
  /async function assertActionAccess_/,
  "open-access security shim must expose assertActionAccess_",
);
assert.match(
  securityOpen,
  /return true/,
  "open-access assertActionAccess_ must allow sidebar journal actions",
);
assert.match(
  apiClient,
  new RegExp(escapeRegExp(contract.sidebar.action)),
);

const switchUseCase = monthOps.match(
  /function switchBotToMonth\([\s\S]*?\n\s*function createNextMonth\(/,
)?.[0];
assert.ok(switchUseCase, "switchBotToMonth use case must be present");
assert.ok(
  switchUseCase.indexOf("setBotMonthSheetName_(input.month)") <
    switchUseCase.indexOf("materializeMonthJournalBundle_(input.month)"),
  "active month must be switched before its JOURNAL/SUMMARY slice is refreshed",
);
assert.match(switchUseCase, /refresh:\s*\["panel"\]/);
assert.doesNotMatch(
  switchUseCase.match(/sync:\s*function[\s\S]*?\n\s*\},\n\s*\}\);/)?.[0] || "",
  /monthsList/,
  "month switch must not reload an unchanged months list",
);
assert.match(
  apiClient,
  /apiStage7SwitchBotToMonth[\s\S]{0,160}refreshJournal:\s*true/,
);
assert.match(
  serverApi,
  /function apiStage7SwitchBotToMonth\([\s\S]{0,400}typeof monthSheetName === "object"/,
);
assert.match(resultsUi, /monthSwitcherLoadPromise_/);
assert.match(resultsUi, /monthSwitchInProgress_/);
assert.match(
  resultsUi,
  /materializeMonthJournal\(\{[\s\S]{0,120}monthSheet:/,
  "manual journal refresh must target the settled UI month explicitly",
);

console.log(
  `verify-month-journal-materialize: OK (${contract.derivedSheetNames.journal}+${contract.derivedSheetNames.summary}; ${contract.sidebar.buttonLabel}; all=${contract.apiAllMonths.functionName})`,
);
