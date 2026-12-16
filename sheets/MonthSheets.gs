/************ МІСЯЧНІ АРКУШІ ************/

function parseMonthPeriod_(value) {
  const key = String(value || "").trim();
  const match = key.match(/^(20\d{2})-(0[1-9]|1[0-2])$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return {
    key: key,
    year: year,
    month: month,
    sheetName: match[2] + "." + match[1].slice(2),
    days: new Date(year, month, 0).getDate(),
  };
}

function findSheetForMonthPeriod_(spreadsheet, period) {
  const named = spreadsheet.getSheetByName(period.sheetName);
  if (named) return named;
  const legacy = spreadsheet.getSheetByName(period.key.slice(5));
  const layout = legacy && detectMonthlyLayoutFromSheet_(legacy);
  if (!layout || !layout.matrix) return null;
  const range = legacy.getRange(Number(CONFIG.DATE_ROW) || 1, layout.matrix.startCol);
  const raw = range.getValue();
  const display = range.getDisplayValue();
  if (!(raw instanceof Date) && typeof raw !== "number" && !/\d{4}/.test(display)) {
    return null;
  }
  const date = DateUtils_.parseDateAny(raw, display);
  return date && date.getFullYear() === period.year && date.getMonth() + 1 === period.month
    ? legacy
    : null;
}

function findMonthSheetByDate_(spreadsheet, date) {
  if (!date) return null;
  const key = date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0");
  const period = parseMonthPeriod_(key);
  return period ? findSheetForMonthPeriod_(spreadsheet, period) : null;
}

function findPreviousMonthSheetByDate_(spreadsheet, date) {
  if (!date) return null;
  const previous = new Date(date.getFullYear(), date.getMonth() - 1, 1, 12);
  return findMonthSheetByDate_(spreadsheet, previous);
}

function _inferMonthYearFromSheet_(sheet) {
  const ref = sheet.getRange(getMonthlyCodeRangeA1ForSheet_(sheet));
  const row = Number(CONFIG.DATE_ROW) || 1;
  const startCol = ref.getColumn();
  const endCol = ref.getLastColumn();
  const vals = sheet.getRange(row, startCol, 1, endCol - startCol + 1).getValues()[0];
  const disp = sheet.getRange(row, startCol, 1, endCol - startCol + 1).getDisplayValues()[0];

  for (let i = 0; i < vals.length; i++) {
    try {
      const ddmmyyyy = DateUtils_.normalizeDate(vals[i], disp[i]);
      const m = ddmmyyyy.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
      if (m) {
        const mm = parseInt(m[2], 10);
        const yy = parseInt(m[3], 10);
        if (mm >= 1 && mm <= 12 && yy >= 2000) return { month: mm, year: yy };
      }
    } catch (e) { }
  }

  const now = new Date();
  return { month: now.getMonth() + 1, year: now.getFullYear() };
}

function _monthSheetColumnToLetter_(col) {
  var n = Number(col) || 0;
  var out = "";
  while (n > 0) {
    var rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out || "A";
}

function _monthSheetRangeA1_(startCol, startRow, endCol, endRow) {
  return (
    _monthSheetColumnToLetter_(startCol) +
    startRow +
    ":" +
    _monthSheetColumnToLetter_(endCol) +
    endRow
  );
}

function _ensureMonthDateColumns_(sheet, lastRequiredCol) {
  if (!sheet || !lastRequiredCol) return;

  var maxCols = 0;
  try {
    maxCols = Number(sheet.getMaxColumns()) || 0;
  } catch (e) {}

  if (maxCols && lastRequiredCol > maxCols) {
    sheet.insertColumnsAfter(maxCols, lastRequiredCol - maxCols);
  }
}

function _setMonthDatesRow_(sheet, month, year) {
  const ref = sheet.getRange(getMonthlyCodeRangeA1ForSheet_(sheet));
  const row = Number(CONFIG.DATE_ROW) || 1;
  const startCol = ref.getColumn();
  const currentWidth = ref.getLastColumn() - startCol + 1;
  const startDataRow =
    typeof ref.getRow === "function" ? Number(ref.getRow()) || 2 : 2;
  const dataRows =
    typeof ref.getNumRows === "function" ? Number(ref.getNumRows()) || 1 : 1;

  const daysInMonth = new Date(year, month, 0).getDate();
  const width = Math.max(currentWidth, daysInMonth);
  const endCol = startCol + width - 1;
  const endDataRow = startDataRow + dataRows - 1;
  const out = new Array(width).fill('');

  _ensureMonthDateColumns_(sheet, endCol);

  for (let d = 1; d <= daysInMonth; d++) {
    out[d - 1] = new Date(year, month - 1, d);
  }

  _resetMonthDateHeaderStyle_(sheet, row, startCol, width);
  sheet.getRange(row, startCol, 1, width).setValues([out]);
  colorWeekendDateHeaders_(sheet, row, startCol, daysInMonth, year, month);

  return {
    daysInMonth: daysInMonth,
    dateRangeA1: _monthSheetRangeA1_(startCol, row, endCol, row),
    clearRangeA1: _monthSheetRangeA1_(
      startCol,
      startDataRow,
      endCol,
      endDataRow,
    ),
  };
}

/**
 * Re-copy data validations from the source month after post-create sync.
 * Conditional formatting is restored separately via
 * replaceConditionalFormatRulesFromSheet_ (never CF paste).
 */
function _copyMonthSheetDataValidationsFromSource_(sourceSheet, targetSheet) {
  if (!sourceSheet || !targetSheet) {
    return { ok: false, dataValidationsCopied: false };
  }

  var validationsCopied = false;
  try {
    var sourceGrid = _monthlyCodeBoundsFromSheet_(sourceSheet);
    var targetGrid = _monthlyCodeBoundsFromSheet_(targetSheet);
    var sourceSummary = findMonthlySummaryBlockLocation_(sourceSheet);
    var targetSummary = findMonthlySummaryBlockLocation_(targetSheet);
    if (!sourceGrid || !targetGrid || !sourceSummary || !targetSummary) {
      throw new Error("Не визначено межі графіка для правил перевірки даних");
    }
    var sourceRows = sourceSummary.startRow - sourceGrid.startRow;
    if (_monthlySheetRowIsBlank_(sourceSheet, sourceSummary.startRow - 1)) sourceRows--;
    var targetRows = targetSummary.startRow - 2 - targetGrid.startRow + 1;
    var sourceCols = sourceGrid.endCol - sourceGrid.startCol + 1;
    var targetCols = targetGrid.endCol - targetGrid.startCol + 1;
    if (sourceRows > 0 && targetRows > 0 && sourceCols > 0 && targetCols > 0) {
      // copyTo and row insert/delete already preserve validations outside the
      // day grid. Re-copy only day rules, never overwrite the moved summary.
      var validations = sourceSheet
        .getRange(sourceGrid.startRow, sourceGrid.startCol, sourceRows, sourceCols)
        .getDataValidations();
      var mapped = [];
      for (var row = 0; row < targetRows; row++) {
        var sourceRow = validations[Math.min(row, sourceRows - 1)];
        var targetRow = [];
        for (var col = 0; col < targetCols; col++) {
          targetRow.push(sourceRow[Math.min(col, sourceCols - 1)]);
        }
        mapped.push(targetRow);
      }
      targetSheet.getRange(targetGrid.startRow, targetGrid.startCol, targetRows, targetCols)
        .setDataValidations(mapped);
      if (sourceCols > targetCols) {
        targetSheet.getRange(targetGrid.startRow, targetGrid.startCol + targetCols,
          targetRows, sourceCols - targetCols).clearDataValidations();
      }
      validationsCopied = true;
    }
  } catch (_) {}

  return {
    ok: validationsCopied,
    dataValidationsCopied: validationsCopied,
  };
}

function createNextMonthSheet() {
  const ui = SpreadsheetApp.getUi();
  try {
    const ss = getWasbSpreadsheet_();
    const src = ss.getActiveSheet();
    const srcName = String(src.getName()).trim();

    if (!/^\d{2}$/.test(srcName)) {
      throw new Error(`Активний лист "${srcName}" не є місячним. Потрібна назва виду "02", "03", "04"...`);
    }

    let nextNum = parseInt(srcName, 10) + 1;
    if (nextNum > 12) nextNum = 1;
    if (nextNum < 1) nextNum = 1;

    const nextName = String(nextNum).padStart(2, '0');

    if (ss.getSheetByName(nextName)) {
      throw new Error(`Лист "${nextName}" вже існує. Я його не перезаписую.`);
    }

    const newSheet = src.copyTo(ss).setName(nextName);

    const srcMY = _inferMonthYearFromSheet_(src);
    const targetMonth = nextNum;
    const targetYear = (targetMonth < srcMY.month) ? (srcMY.year + 1) : srcMY.year;
    const sourceFormulaBounds =
      typeof _monthlyCodeBoundsFromSheet_ === "function"
        ? _monthlyCodeBoundsFromSheet_(src)
        : null;

    const monthGrid = _setMonthDatesRow_(newSheet, targetMonth, targetYear);
    newSheet.getRange(monthGrid.clearRangeA1).clearContent();

    applyGlobalSheetStandards_();
    var callsignSync = null;
    if (typeof syncMonthlyCallsignsFromPersonnel_ !== "function") {
      callsignSync = {
        ok: false,
        message: "syncMonthlyCallsignsFromPersonnel_ недоступна",
      };
    } else {
      try {
        callsignSync = syncMonthlyCallsignsFromPersonnel_(newSheet, {
          allowShrink: true,
          skipFormulaRewrite: true,
        });
        if (!callsignSync || callsignSync.ok === false) {
          callsignSync = {
            ok: false,
            message:
              (callsignSync && callsignSync.message) ||
              "помилка синхронізації позивних",
            capacityEndRow: callsignSync && callsignSync.capacityEndRow,
            scheduleBounds: callsignSync && callsignSync.scheduleBounds,
          };
        }
      } catch (syncErr) {
        console.error(syncErr);
        callsignSync = {
          ok: false,
          message:
            syncErr && syncErr.message
              ? String(syncErr.message)
              : String(syncErr),
        };
      }
    }

    var formulaSync = null;
    if (callsignSync && callsignSync.ok !== false) {
      try {
        if (typeof rewriteMonthlyScheduleFormulasToCodeRange_ !== "function") {
          formulaSync = {
            ok: false,
            message: "rewriteMonthlyScheduleFormulasToCodeRange_ недоступна",
          };
        } else {
          var afterBounds =
            callsignSync && callsignSync.scheduleBounds
              ? callsignSync.scheduleBounds
              : typeof _monthlyCodeBoundsFromSheet_ === "function"
                ? _monthlyCodeBoundsFromSheet_(newSheet)
                : null;
          if (
            afterBounds &&
            callsignSync &&
            callsignSync.capacityEndRow &&
            typeof _monthlyBoundsWithEndRow_ === "function"
          ) {
            afterBounds = _monthlyBoundsWithEndRow_(
              afterBounds,
              callsignSync.capacityEndRow,
            );
          }
          formulaSync = rewriteMonthlyScheduleFormulasToCodeRange_(
            newSheet,
            sourceFormulaBounds,
            afterBounds,
          );
          if (!formulaSync || formulaSync.ok === false) {
            formulaSync = {
              ok: false,
              message:
                (formulaSync && formulaSync.message) ||
                "помилка переписування формул",
              before: formulaSync && formulaSync.before,
              after: formulaSync && formulaSync.after,
            };
          }
        }
      } catch (formulaSyncErr) {
        console.error(formulaSyncErr);
        formulaSync = {
          ok: false,
          message:
            formulaSyncErr && formulaSyncErr.message
              ? String(formulaSyncErr.message)
              : String(formulaSyncErr),
        };
      }
    } else {
      formulaSync = {
        ok: false,
        message: "пропущено через помилку синхронізації позивних",
      };
    }

    _assertCreateNextMonthSyncSucceeded_({
      sheet: newSheet,
      intendedName: nextName,
      callsignSync: callsignSync,
      formulaSync: formulaSync,
    });

    try {
      if (typeof syncVacationsWithMonthlySheet_ === "function") {
        syncVacationsWithMonthlySheet_({
          sheet: newSheet,
          source: "createMonthSheet",
        });
      }
    } catch (vacationSyncErr) {
      console.error(vacationSyncErr);
    }

    try {
      replaceConditionalFormatRulesFromSheet_(src, newSheet);
    } catch (formatSyncErr) {
      console.error(formatSyncErr);
      try {
        _markIncompleteMonthSheet_(newSheet, nextName);
      } catch (_) {}
      throw new Error(
        "Не вдалося перенести умовне форматування до нового місячного аркуша",
      );
    }
    try {
      _copyMonthSheetDataValidationsFromSource_(src, newSheet);
    } catch (_) {}

    try {
      if (typeof applyColumnWidthsStandardsToSheet_ === "function") {
        applyColumnWidthsStandardsToSheet_(newSheet);
      }
    } catch (widthErr) {
      console.error(widthErr);
    }

    _assertCreateNextMonthSyncSucceeded_({
      sheet: newSheet,
      intendedName: nextName,
      callsignSync: callsignSync,
      formulaSync: formulaSync,
    });

    newSheet.activate();
    highlightActiveMonthTab_(nextName);

    ui.alert('✓', `Створено "${nextName}" на основі "${srcName}"`, ui.ButtonSet.OK);
  } catch (error) {
    ui.alert('✕ Помилка', String(error), ui.ButtonSet.OK);
    console.error(error);
  }
}

/************ ПЕРЕМИКАННЯ БОТА НА ІНШИЙ МІСЯЦЬ ************/

function switchBotToSheet() {
  const ss = getWasbSpreadsheet_();
  const months = ss.getSheets().map(s => s.getName()).filter(n => /^\d{2}$/.test(n)).sort();
  if (!months.length) return SpreadsheetApp.getUi().alert('✕ Немає аркушів місяців (01..12)');

  const current = getBotMonthSheetName_();
  const options = months.map(n => `<option value="${n}" ${n === current ? 'selected' : ''}>${n}</option>`).join('');

  const html = HtmlService.createHtmlOutput(`
    <div style="font-family:Arial;padding:16px">
      <h3 style="margin:0 0 12px;color:#075e54">⇄ Перемкнути бота на місяць</h3>
      <div style="margin:10px 0">
        <div style="font-size:12px;color:#666;margin-bottom:6px">Поточний: <b>${HtmlUtils_.escapeHtml(current)}</b></div>
        <select id="m" style="padding:10px;width:100%;border:1px solid #ddd;border-radius:10px;font-size:16px">
          ${options}
        </select>
      </div>
      <div style="display:flex;gap:10px;justify-content:flex-end;margin-top:14px">
        <button onclick="google.script.host.close()" style="padding:10px 14px;border:1px solid #ddd;border-radius:10px;background:#f8f9fa;cursor:pointer">Скасувати</button>
        <button onclick="go()" style="padding:10px 16px;border:0;border-radius:10px;background:#25D366;color:#fff;font-weight:bold;cursor:pointer">✓ Перемкнути</button>
      </div>
      <script>
        function go(){
          const v = document.getElementById('m').value;
          google.script.run.withSuccessHandler(()=>google.script.host.close()).switchBotToMonth_(v);
        }
      </script>
    </div>
  `).setWidth(420).setHeight(240);

  SpreadsheetApp.getUi().showModalDialog(html, '⇄ Перемикання');
}

function switchBotToMonth_(monthSheetName) {
  setBotMonthSheetName_(monthSheetName);
  const ss = getWasbSpreadsheet_();
  const sh = ss.getSheetByName(monthSheetName);
  if (sh) sh.activate();
  SpreadsheetApp.getUi().toast(`Бот активний: ${monthSheetName}`, ' WhatsApp-Sheets-Bot', 3);
}

function _resetMonthDateHeaderStyle_(sheet, dateRow, startCol, rangeWidth) {
  if (!sheet || !dateRow || !startCol || !rangeWidth) return;

  sheet
    .getRange(dateRow, startCol, 1, rangeWidth)
    .setBackground(null)
    .setFontColor("#000000");
}

function colorWeekendDateHeaders_(sheet, dateRow, startCol, daysInMonth, year, month) {
  if (!sheet || !dateRow || !startCol || !daysInMonth || !year || !month) return;

  var weekendBg = "#f4cccc";
  var defaultFont = "#000000";

  for (var day = 1; day <= daysInMonth; day++) {
    var date = new Date(year, month - 1, day);
    var weekDay = date.getDay();
    var cell = sheet.getRange(dateRow, startCol + day - 1);

    cell.setFontColor(defaultFont);

    if (weekDay === 0 || weekDay === 6) {
      cell.setBackground(weekendBg);
    } else {
      cell.setBackground(null);
    }
  }
}
