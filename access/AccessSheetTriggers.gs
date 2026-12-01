/**
 * AccessSheetTriggers.gs
 *
 * Spreadsheet edit/change triggers. Open-book mode: no sheet-feature handlers
 * after inventory reconciliation and temporary-property modules were removed.
 * Keep trigger-compatibility diagnostics used by System Status.
 */

function onEdit(e) {
  if (!e || !e.range) return;
}

function onChange(e) {}

function _accessTriggerLogError_(context, error, extraDetails) {
  const errorText =
    error && error.message ? error.message : String(error || "Unknown error");
  const message = "[" + context + "] " + errorText;

  try {
    Logger.log(message);
  } catch (_) {}

  if (
    typeof AlertsRepository_ === "object" &&
    AlertsRepository_ &&
    typeof AlertsRepository_.appendAlert === "function"
  ) {
    try {
      AlertsRepository_.appendAlert({
        type: "trigger_error",
        severity: "error",
        source: context,
        message: message,
        details: {
          error: errorText,
          extra: extraDetails || {},
        },
      });
    } catch (_) {}
  }
}

function _getStage7TriggerCompatibilityPolicy_() {
  return {
    legacyInstallable: [
      { handler: "onEdit", eventType: ScriptApp.EventType.ON_EDIT, maxCount: 1 },
      {
        handler: "onChange",
        eventType: ScriptApp.EventType.ON_CHANGE,
        maxCount: 1,
      },
    ],
  };
}

function validateTriggers() {
  const triggers = ScriptApp.getProjectTriggers();
  const policy = _getStage7TriggerCompatibilityPolicy_();
  const counts = {};
  const handlerCounts = {};

  for (let i = 0; i < triggers.length; i++) {
    const trigger = triggers[i];
    const handler = trigger.getHandlerFunction();
    const eventType = trigger.getEventType();
    const key = handler + "\n" + eventType;
    counts[key] = (counts[key] || 0) + 1;
    handlerCounts[handler] = (handlerCounts[handler] || 0) + 1;
  }

  const issues = [];
  const policyCounts = {};
  let wrongEventCount = 0;
  policy.legacyInstallable.forEach(function (rule) {
    const count = Number(counts[rule.handler + "\n" + rule.eventType] || 0);
    const wrongCount = Math.max(
      Number(handlerCounts[rule.handler] || 0) - count,
      0,
    );
    policyCounts[rule.handler] = count;
    if (count > rule.maxCount) {
      issues.push(
        "Знайдено " +
          count +
          " " +
          rule.handler +
          " тригерів (рекомендується " +
          rule.maxCount +
          ")",
      );
    }
    if (wrongCount > 0) {
      wrongEventCount += wrongCount;
      issues.push(
        "Знайдено " +
          wrongCount +
          " " +
          rule.handler +
          " тригерів з неправильним типом події",
      );
    }
  });

  return {
    ok: issues.length === 0,
    totalTriggers: triggers.length,
    onEditCount: Number(policyCounts.onEdit || 0),
    onChangeCount: Number(policyCounts.onChange || 0),
    wrongEventCount: wrongEventCount,
    issues: issues,
  };
}
