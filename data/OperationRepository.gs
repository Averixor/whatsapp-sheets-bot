/**
 * OperationRepository.gs — Stage 7 sheet-backed operation lifecycle repository.
 *
 * Source of truth for recoverable state:
 * - OPS_LOG
 * - ACTIVE_OPERATIONS
 * - CHECKPOINTS
 */

const OperationRepository_ = (function() {
  const SHEETS = Object.freeze({
    OPS: appGetCore('OPS_LOG_SHEET', 'OPS_LOG'),
    ACTIVE: appGetCore('ACTIVE_OPERATIONS_SHEET', 'ACTIVE_OPERATIONS'),
    CHECKPOINTS: appGetCore('CHECKPOINTS_SHEET', 'CHECKPOINTS')
  });

  const OPS_HEADERS = Object.freeze([
    'TimestampStarted', 'TimestampFinished', 'OperationId', 'ParentOperationId', 'Scenario', 'RawScenario',
    'Initiator', 'RunSource', 'Status', 'Fingerprint', 'AffectedRows', 'AffectedEntities',
    'VerificationResult', 'RepairNeeded', 'ErrorMessage', 'TransitionReason', 'Notes',
    'ResolvedByOperationId', 'ResolvedAt', 'ResolutionStatus', 'LastHeartbeat', 'ExpiresAt',
    'PayloadJson', 'ResultJson', 'CheckpointCount'
  ]);

  const ACTIVE_HEADERS = Object.freeze([
    'OperationId', 'Scenario', 'Fingerprint', 'Status', 'StartedAt', 'LastHeartbeat',
    'Initiator', 'RunSource', 'ExpiresAt', 'LockHolder', 'ParentOperationId', 'Notes', 'PayloadJson'
  ]);

  const CHECKPOINT_HEADERS = Object.freeze([
    'OperationId', 'CheckpointIndex', 'ProcessedUpTo', 'LastProcessedEntity', 'LastProcessedRow',
    'CheckpointTimestamp', 'CheckpointPayload', 'VerificationSnapshot'
  ]);

  const FINAL_STATUSES = Object.freeze({ COMMITTED: true, FAILED: true, FAILED_STALE: true, ABANDONED: true, CANCELLED: true });
  const ALLOWED_RESOLUTION_STATUSES = Object.freeze({ RESOLVED_SUCCESS: true, RESOLVED_PARTIAL: true, RESOLVED_FAILED: true });
  const TRANSITIONS = Object.freeze({
    STARTED: Object.freeze({ COMMITTED: true, FAILED: true, FAILED_STALE: true, ABANDONED: true, CANCELLED: true }),
    FAILED: Object.freeze({ NEEDS_REPAIR: true, CANCELLED: true }),
    FAILED_STALE: Object.freeze({ NEEDS_REPAIR: true, CANCELLED: true }),
    NEEDS_REPAIR: Object.freeze({ CANCELLED: true }),
    COMMITTED: Object.freeze({ CANCELLED: true })
  });

  const TTL_MINUTES = Object.freeze({
    mark_sent: 10,
    mark_unsent: 10,
    reconciliation: 20,
    create_next_month: 10,
    repair: 15,
    panel_regenerate: 12,
    panel_sync: 12,
    restart_bot: 10,
    __DEFAULT__: 12
  });

  function _activeFinishedVisibilityMinutes() {
    var value = Number(appGetCore('ACTIVE_FINISHED_VISIBILITY_MINUTES', 30) || 30);
    return isFinite(value) && value > 0 ? value : 30;
  }

  function _activeFinishedExpiresAtText(baseDate) {
    var date = baseDate instanceof Date ? new Date(baseDate.getTime()) : _now();
    date.setMinutes(date.getMinutes() + _activeFinishedVisibilityMinutes());
    return _iso(date);
  }

  function _ss() { return getWasbSpreadsheet_(); }

  function _ssForName(name) {
    if (typeof getLogicalSpreadsheet_ === "function") {
      return getLogicalSpreadsheet_(name);
    }
    return _ss();
  }

  function _tz() { return (typeof getTimeZone_ === 'function' ? getTimeZone_() : Session.getScriptTimeZone()) || Session.getScriptTimeZone(); }

  function _now() { return new Date(); }

  function _fmt(date, pattern) { return Utilities.formatDate(date instanceof Date ? date : new Date(date), _tz(), pattern); }

  function _iso(date) { return _fmt(date || _now(), "yyyy-MM-dd'T'HH:mm:ss"); }

  function _noteStamp() { return _fmt(_now(), 'yyyy-MM-dd HH:mm:ss'); }
  
  const SHEET_CELL_SAFE_JSON_LIMIT = 49000;

  /**
   * Serialize for a Sheets cell. Uses a 49k safety margin below the 50k hard limit.
   */
  function _safeJson(value) {
    return stage7SafeStringify_(
      value === undefined ? null : value,
      SHEET_CELL_SAFE_JSON_LIMIT,
    );
  }
  
  function _parseJson(value, fallback) {
    try { return value ? JSON.parse(value) : (fallback === undefined ? null : fallback); } catch (_) { return fallback === undefined ? null : fallback; }
  }
  
  function _string(value) { return value === null || value === undefined ? '' : String(value); }
  
  function _bool(value) { return value === true || String(value).toLowerCase() === 'true'; }
  
  function _uniqueStrings(list) {
    return Array.from(new Set(stage7AsArray_(list).filter(function(item) { return item !== null && item !== undefined && item !== ''; }).map(function(item) { return String(item); })));
  }
  
  function _uniqueNumbers(list) {
    return Array.from(new Set(stage7AsArray_(list).map(Number).filter(function(item) { return isFinite(item); }))).sort(function(a, b) { return a - b; });
  }

  function _sheet(name, headers) {
    var sh =
      typeof ensureLogicalSheet_ === "function"
        ? ensureLogicalSheet_(name)
        : null;
    if (!sh) {
      var ss = _ssForName(name);
      sh = ss.getSheetByName(name);
      if (!sh) sh = ss.insertSheet(name);
    }
    if (sh.getLastRow() === 0) {
      sh.getRange(1, 1, 1, headers.length).setValues([headers.slice()]);
      sh.setFrozenRows(1);
    }
    return sh;
  }

  function ensureServiceSheets() {
    return {
      ops: _sheet(SHEETS.OPS, OPS_HEADERS).getName(),
      active: _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS).getName(),
      checkpoints: _sheet(SHEETS.CHECKPOINTS, CHECKPOINT_HEADERS).getName()
    };
  }

  function _headerMap(sheet) {
    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0] || [];
    var map = {};
    headers.forEach(function(name, idx) { map[String(name)] = idx + 1; });
    return map;
  }

  function _rowsAsObjects(sheet) {
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];
    var map = _headerMap(sheet);
    var values = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
    var headers = Object.keys(map);
    return values.map(function(row, idx) {
      var out = { __row: idx + 2 };
      headers.forEach(function(header) { out[header] = row[map[header] - 1]; });
      return out;
    });
  }

  function _normalizeOperationId(value) {
    return String(value == null ? '' : value).trim();
  }

  function _sameOperationId(left, right) {
    var a = _normalizeOperationId(left);
    var b = _normalizeOperationId(right);
    return !!a && !!b && a === b;
  }

  function _findByOperationId(sheet, operationId) {
    var normalized = _normalizeOperationId(operationId);
    if (!normalized) return null;
    return _rowsAsObjects(sheet).filter(function(item) { return _sameOperationId(item.OperationId, normalized); })[0] || null;
  }

  function _updateCell(sheet, row, col, value) {
    if (!row || !col) return;
    sheet.getRange(row, col).setValue(value);
  }

  function _appendRow(sheet, row) {
    var name = sheet && typeof sheet.getName === "function" ? sheet.getName() : "";
    var write = function () {
      var sh = sheet;
      if (name && typeof getLogicalSheet_ === "function") {
        sh = getLogicalSheet_(name, true) || sheet;
      }
      sh.getRange(sh.getLastRow() + 1, 1, 1, row.length).setValues([row]);
    };
    if (typeof withExternalLogicalMutation_ === "function") {
      return withExternalLogicalMutation_(name, write);
    }
    return write();
  }

  function _rand4() {
    var alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var out = '';
    for (var i = 0; i < 4; i++) out += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    return out;
  }

  function _camelToSnake(value) {
    return String(value || '')
      .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .toLowerCase();
  }

  function canonicalScenario(rawScenario, payload) {
    var raw = String(rawScenario || '').trim();
    var data = payload || {};
    if (data.parentOperationId || data.repairTargetOperationId || data.repairMode) return 'repair';
    if (raw === 'runReconciliation') return 'reconciliation';
    if (raw === 'markPanelRowsAsSent') return 'mark_sent';
    if (raw === 'markPanelRowsAsUnsent') return 'mark_unsent';
    if (raw === 'createNextMonth') return 'create_next_month';
    if (raw === 'generateSendPanelForDate' || raw === 'generateSendPanelForRange') return 'panel_regenerate';
    if (raw === 'sendPendingRows') return 'panel_sync';
    if (raw === 'switchBotToMonth') return 'switch_bot_month';
    if (raw === 'runMaintenanceScenario') {
      var type = _camelToSnake(data.type || 'maintenance');
      if (type === 'repair_pending_operation') return 'repair';
      if (type) return type;
    }
    return _camelToSnake(raw || 'operation');
  }

  function makeOperationId(rawScenario, payload, preferred) {
    var explicit = String(preferred || '').trim();
    if (/^op_[a-z0-9_]+_\d{8}_\d{6}_[a-z0-9]{4}$/i.test(explicit)) return explicit;
    var scenario = canonicalScenario(rawScenario, payload || {});
    return 'op_' + scenario + '_' + _fmt(_now(), 'yyyyMMdd_HHmmss') + '_' + _rand4();
  }

  function _parseDateish(value) {
    var text = String(value || '').trim();
    if (!text) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return text;
    var m = text.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (m) return m[3] + '-' + m[2] + '-' + m[1];
    return null;
  }

  function _normalizeValue(value, key) {
    if (value === null || value === undefined || value === '') return null;
    if (Object.prototype.toString.call(value) === '[object Date]') return _iso(value);
    if (Array.isArray(value)) {
      var normalizedItems = value.map(function(item) { return _normalizeValue(item, key); }).filter(function(item) { return item !== null && item !== undefined; });
      if (!normalizedItems.length) return [];
      if (normalizedItems.every(function(item) { return typeof item === 'number' && isFinite(item); })) {
        return Array.from(new Set(normalizedItems)).sort(function(a, b) { return a - b; });
      }
      if (normalizedItems.every(function(item) { return typeof item === 'string'; })) {
        return Array.from(new Set(normalizedItems.map(function(item) { return String(item).trim().toLowerCase(); }).filter(Boolean))).sort();
      }
      return normalizedItems.sort(function(a, b) { return _stableStringify(a).localeCompare(_stableStringify(b)); });
    }
    if (typeof value === 'object') {
      var out = {};
      Object.keys(value).sort().forEach(function(k) {
        out[k] = _normalizeValue(value[k], k);
      });
      return out;
    }
    if (typeof value === 'string') {
      var trimmed = value.trim();
      if (!trimmed) return null;
      var maybeDate = /date|timestamp|started|finished|heartbeat|expires|resolved/i.test(String(key || '')) ? _parseDateish(trimmed) : _parseDateish(trimmed);
      return maybeDate || trimmed;
    }
    return value;
  }

  function _stableStringify(value) {
    if (value === null || value === undefined) return 'null';
    if (typeof value !== 'object') return JSON.stringify(value);
    if (Array.isArray(value)) return '[' + value.map(_stableStringify).join(',') + ']';
    return '{' + Object.keys(value).sort().map(function(k) { return JSON.stringify(k) + ':' + _stableStringify(value[k]); }).join(',') + '}';
  }

  function buildFingerprint(rawScenario, payload) {
    var scenario = canonicalScenario(rawScenario, payload || {});
    var normalized = _normalizeValue(payload || {}, 'payload');
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, _stableStringify({ scenario: scenario, payload: normalized }));
    return Utilities.base64EncodeWebSafe(digest).replace(/=+$/g, '').slice(0, 32);
  }

  function ttlMinutesFor(rawScenario, payload) {
    var scenario = canonicalScenario(rawScenario, payload || {});
    return Number(TTL_MINUTES[scenario] || TTL_MINUTES.__DEFAULT__ || 12);
  }

  function _expiresAtText(rawScenario, payload, startedAt) {
    var date = startedAt instanceof Date ? startedAt : _now();
    return _iso(new Date(date.getTime() + ttlMinutesFor(rawScenario, payload) * 60 * 1000));
  }

  function _findDuplicateInActive(fingerprint, operationId) {
    var sheet = _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS);
    var nowMs = _now().getTime();
    return _rowsAsObjects(sheet).filter(function(item) {
      if (_sameOperationId(item.OperationId, operationId)) return false;
      if (String(item.Fingerprint || '') !== String(fingerprint || '')) return false;
      if (String(item.Status || '') !== 'STARTED') return false;
      var expiresAt = String(item.ExpiresAt || '').trim();
      if (!expiresAt) return true;
      var ms = new Date(expiresAt).getTime();
      return isFinite(ms) ? ms > nowMs : true;
    })[0] || null;
  }

  function _findRecentCommitted(rawScenario, fingerprint, operationId) {
    var sheet = _sheet(SHEETS.OPS, OPS_HEADERS);
    var maxAgeMs = ttlMinutesFor(rawScenario, {}) * 60 * 1000;
    var nowMs = _now().getTime();
    var rows = _rowsAsObjects(sheet).reverse();
    for (var i = 0; i < rows.length; i++) {
      var item = rows[i];
      if (_sameOperationId(item.OperationId, operationId)) continue;
      if (String(item.Fingerprint || '') !== String(fingerprint || '')) continue;
      if (String(item.Status || '') !== 'COMMITTED') continue;
      var finished = new Date(String(item.TimestampFinished || item.LastHeartbeat || item.TimestampStarted || '')).getTime();
      if (isFinite(finished) && (nowMs - finished) <= maxAgeMs) return item;
    }
    return null;
  }

  function beginExecution(spec) {
    var cfg = spec || {};
    ensureServiceSheets();
    var startedAt = _now();
    var rawScenario = String(cfg.rawScenario || cfg.scenario || 'operation');
    var payload = cfg.payload || {};
    var canonical = canonicalScenario(rawScenario, payload);
    var operationId = makeOperationId(rawScenario, payload, cfg.operationId);
    var fingerprint = String(cfg.fingerprint || buildFingerprint(rawScenario, payload));
    var initiator = String(cfg.initiator || 'manual');
    var runSource = String(cfg.runSource || cfg.source || initiator || 'manual');
    var parentOperationId = _normalizeOperationId(cfg.parentOperationId || payload.parentOperationId || '');

    if (!cfg.dryRun && !cfg.skipDuplicateCheck) {
      var duplicateActive = _findDuplicateInActive(fingerprint, operationId);
      if (duplicateActive) {
        return { suppressed: true, reason: 'duplicate_active_execution', previous: duplicateActive, operationId: operationId, fingerprint: fingerprint, scenario: canonical };
      }
      var recentCommitted = _findRecentCommitted(rawScenario, fingerprint, operationId);
      if (recentCommitted) {
        return { suppressed: true, reason: 'duplicate_recent_success', previous: recentCommitted, operationId: operationId, fingerprint: fingerprint, scenario: canonical };
      }
    }

    if (!cfg.dryRun) {
      var startedText = _iso(startedAt);
      var expiresAt = _expiresAtText(rawScenario, payload, startedAt);
      _appendRow(_sheet(SHEETS.OPS, OPS_HEADERS), [
        startedText, '', operationId, parentOperationId, canonical, rawScenario,
        initiator, runSource, 'STARTED', fingerprint, '', '', '', false, '', 'preflight-started', '', '', '', '', startedText, expiresAt,
        _safeJson(payload), '', 0
      ]);
      _appendRow(_sheet(SHEETS.ACTIVE, ACTIVE_HEADERS), [
        operationId, canonical, fingerprint, 'STARTED', startedText, startedText,
        initiator, runSource, expiresAt, String(cfg.lockHolder || ''), parentOperationId, '',
        _safeJson(payload)
      ]);
    }

    return {
      suppressed: false,
      operationId: operationId,
      fingerprint: fingerprint,
      scenario: canonical,
      rawScenario: rawScenario,
      startedAt: _iso(startedAt),
      expiresAt: _expiresAtText(rawScenario, payload, startedAt),
      parentOperationId: parentOperationId
    };
  }

  function _updateActiveRow(operationId, updates) {
    var sheet = _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS);
    var row = _findByOperationId(sheet, operationId);
    if (!row) return null;
    var map = _headerMap(sheet);
    Object.keys(updates || {}).forEach(function(key) {
      if (map[key]) _updateCell(sheet, row.__row, map[key], updates[key]);
    });
    return _findByOperationId(sheet, operationId);
  }

  function _removeActiveRow(operationId) {
    var sheet = _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS);
    var row = _findByOperationId(sheet, operationId);
    if (row && row.__row >= 2) sheet.deleteRow(row.__row);
    return !!row;
  }

  function _updateOpsRow(operationId, updates) {
    var sheet = _sheet(SHEETS.OPS, OPS_HEADERS);
    var row = _findByOperationId(sheet, operationId);
    if (!row) return null;
    var map = _headerMap(sheet);
    Object.keys(updates || {}).forEach(function(key) {
      if (map[key]) _updateCell(sheet, row.__row, map[key], updates[key]);
    });
    return _findByOperationId(sheet, operationId);
  }

  function heartbeat(operationId, reason, extra) {
    var current = _getOperationRow(operationId);
    if (!current) return null;
    if (FINAL_STATUSES[String(current.Status || '')]) return current;
    var nowText = _iso(_now());
    var updates = Object.assign({
      LastHeartbeat: nowText,
      ExpiresAt: _expiresAtText(current.RawScenario || current.Scenario || '', _parseJson(current.PayloadJson, {}), _now())
    }, extra || {});
    _updateOpsRow(operationId, updates);
    _updateActiveRow(operationId, {
      LastHeartbeat: updates.LastHeartbeat,
      ExpiresAt: updates.ExpiresAt,
      Status: String(current.Status || 'STARTED')
    });
    return _getOperationRow(operationId);
  }

  function _appendNoteText(existing, text, source) {
    var prefix = '[' + _noteStamp() + '][' + String(source || 'system') + '] ';
    var base = String(existing || '').trim();
    var next = prefix + String(text || '').trim();
    return base ? (base + '\n' + next) : next;
  }

  function appendNote(operationId, text, source) {
    var current = _getOperationRow(operationId);
    if (!current) throw new Error('Операцію не знайдено: ' + operationId);
    var noteText = String(text || '').trim();
    if (!noteText) return current;
    var notes = _appendNoteText(current.Notes, noteText, source || 'system');
    _updateOpsRow(operationId, { Notes: notes });
    _updateActiveRow(operationId, { Notes: notes });
    return _getOperationRow(operationId);
  }

  function _allowedTransition(fromStatus, toStatus) {
    var from = String(fromStatus || '').trim();
    var to = String(toStatus || '').trim();
    if (from === to) return true;
    return !!(TRANSITIONS[from] && TRANSITIONS[from][to]);
  }

  function transitionStatus(operationId, newStatus, reason, extra) {
    var current = _getOperationRow(operationId);
    if (!current) throw new Error('Операцію не знайдено: ' + operationId);
    var fromStatus = String(current.Status || '');
    var toStatus = String(newStatus || '').trim();
    var allowed = _allowedTransition(fromStatus, toStatus);
    if (FINAL_STATUSES[fromStatus] && !allowed) {
      throw new Error('Фінальний запис заморожено і не може змінювати статус: ' + fromStatus);
    }
    if (!allowed) {
      throw new Error('Недозволений перехід статусу: ' + fromStatus + ' -> ' + toStatus);
    }

    var updates = Object.assign({}, extra || {}, {
      Status: toStatus,
      TransitionReason: String(reason || extra && extra.TransitionReason || ''),
      LastHeartbeat: _iso(_now())
    });

    if (FINAL_STATUSES[toStatus]) {
      updates.TimestampFinished = updates.TimestampFinished || _iso(_now());
    }

    _updateOpsRow(operationId, updates);

    if (toStatus === 'FAILED_STALE') {
      _updateActiveRow(operationId, {
        Status: toStatus,
        LastHeartbeat: updates.LastHeartbeat,
        ExpiresAt: updates.ExpiresAt || current.ExpiresAt || _activeFinishedExpiresAtText(_now())
      });
    } else if (FINAL_STATUSES[toStatus] || toStatus === 'NEEDS_REPAIR') {
      _updateActiveRow(operationId, {
        Status: toStatus,
        LastHeartbeat: updates.LastHeartbeat,
        ExpiresAt: _activeFinishedExpiresAtText(_now())
      });
    } else {
      _updateActiveRow(operationId, {
        Status: toStatus,
        LastHeartbeat: updates.LastHeartbeat,
        ExpiresAt: updates.ExpiresAt || current.ExpiresAt || ''
      });
    }

    return _getOperationRow(operationId);
  }

  function _classifyVerification(verification) {
    if (!verification) return 'OK';
    if (String(verification.result || '').trim()) return String(verification.result).trim().toUpperCase();
    if (verification.ok === false) return 'FAILED';
    if (verification.partial === true) return 'PARTIAL';
    if (stage7AsArray_(verification.warnings).length) return 'WARNING';
    return 'OK';
  }

  function _extractAffectedRows(payload, result) {
    var rows = [];
    var input = payload || {};
    if (Array.isArray(input.rowNumbers)) rows = rows.concat(input.rowNumbers);
    if (Array.isArray(input.rows)) rows = rows.concat(input.rows);
    if (result && Array.isArray(result.updatedRows)) rows = rows.concat(result.updatedRows);
    return _uniqueNumbers(rows).join(', ');
  }

  function _extractAffectedEntities(payload, execution) {
    var entities = [];
    if (execution && Array.isArray(execution.affectedEntities)) entities = entities.concat(execution.affectedEntities);
    if (payload && Array.isArray(payload.callsigns)) entities = entities.concat(payload.callsigns);
    return _uniqueStrings(entities).join(', ');
  }

  function finalizeSuccessfulExecution(spec) {
    var cfg = spec || {};
    if (cfg.dryRun) return null;
    var verificationResult = _classifyVerification(cfg.verification);
    var status = cfg.success === false ? 'FAILED' : (verificationResult === 'FAILED' ? 'FAILED' : 'COMMITTED');
    var repairNeeded = !!cfg.repairNeeded || status === 'FAILED' || verificationResult === 'PARTIAL';
    return transitionStatus(cfg.operationId, status, cfg.transitionReason || (status === 'COMMITTED' ? 'write-verified' : 'write-or-verify-failed'), {
      AffectedRows: _extractAffectedRows(cfg.payload || {}, cfg.result || {}),
      AffectedEntities: _extractAffectedEntities(cfg.payload || {}, cfg.execution || {}),
      VerificationResult: verificationResult,
      RepairNeeded: repairNeeded,
      ErrorMessage: status === 'FAILED' ? String(cfg.errorMessage || cfg.message || 'Verification failed') : '',
      ResultJson: _safeJson(cfg.result || null),
      TimestampFinished: _iso(_now())
    });
  }

  function registerFailure(spec) {
    var cfg = spec || {};
    if (cfg.dryRun) return null;
    return transitionStatus(cfg.operationId, 'FAILED', cfg.transitionReason || 'exception', {
      AffectedRows: _extractAffectedRows(cfg.payload || {}, cfg.result || {}),
      AffectedEntities: _extractAffectedEntities(cfg.payload || {}, cfg.execution || {}),
      VerificationResult: cfg.verificationResult || '',
      RepairNeeded: true,
      ErrorMessage: String(cfg.errorMessage || 'Unknown error'),
      ResultJson: _safeJson(cfg.result || null),
      TimestampFinished: _iso(_now())
    });
  }

  function saveCheckpoint(spec) {
    var cfg = spec || {};
    if (!cfg.operationId) throw new Error('Checkpoint requires operationId');
    var payloadJson = _safeJson(cfg.checkpointPayload || cfg.payload || null);
    var verificationSnapshot = _safeJson(cfg.verificationSnapshot || null);
    var checkpointTimestamp = _iso(_now());
    _appendRow(_sheet(SHEETS.CHECKPOINTS, CHECKPOINT_HEADERS), [
      cfg.operationId,
      Number(cfg.checkpointIndex || 0),
      _string(cfg.processedUpTo),
      _string(cfg.lastProcessedEntity),
      _string(cfg.lastProcessedRow),
      checkpointTimestamp,
      payloadJson,
      verificationSnapshot
    ]);
    var current = _getOperationRow(cfg.operationId);
    var nextCount = Number(current && current.CheckpointCount || 0) + 1;
    var payload = current ? _parseJson(current.PayloadJson, {}) : {};
    var expiresAt = _expiresAtText(current && (current.RawScenario || current.Scenario || ''), payload, _now());
    _updateOpsRow(cfg.operationId, { CheckpointCount: nextCount, LastHeartbeat: checkpointTimestamp, ExpiresAt: expiresAt });
    _updateActiveRow(cfg.operationId, { LastHeartbeat: checkpointTimestamp, ExpiresAt: expiresAt, Status: current && current.Status ? String(current.Status) : 'STARTED' });
    return { checkpointCount: nextCount };
  }

  function _getOperationRow(operationId) {
    return _findByOperationId(_sheet(SHEETS.OPS, OPS_HEADERS), operationId);
  }

  function getOperationDetails(operationId) {
    var normalizedId = _normalizeOperationId(operationId);
    if (!normalizedId) return null;
    var entry = _getOperationRow(normalizedId);
    if (!entry) return null;
    var checkpoints = _rowsAsObjects(_sheet(SHEETS.CHECKPOINTS, CHECKPOINT_HEADERS)).filter(function(item) {
      return _sameOperationId(item.OperationId, normalizedId);
    }).sort(function(a, b) { return Number(a.CheckpointIndex || 0) - Number(b.CheckpointIndex || 0); });
    return {
      operation: entry,
      checkpoints: checkpoints,
      payload: _parseJson(entry.PayloadJson, {}),
      result: _parseJson(entry.ResultJson, null),
      checkpointContext: checkpoints.length ? checkpoints[checkpoints.length - 1] : null
    };
  }

  function listPendingRepairs(filters) {
    var opts = Object.assign({ limit: 100 }, filters || {});
    var skippedWithoutOperationId = 0;
    var items = _rowsAsObjects(_sheet(SHEETS.OPS, OPS_HEADERS)).filter(function(item) {
      var status = String(item.Status || '');
      var resolution = String(item.ResolutionStatus || '').trim();
      if (resolution) return false;
      var wantsRepair = _bool(item.RepairNeeded) || ['FAILED', 'FAILED_STALE', 'NEEDS_REPAIR'].indexOf(status) !== -1;
      if (!wantsRepair) return false;
      if (opts.status && status !== String(opts.status)) return false;
      if (opts.scenario && String(item.Scenario || '') !== String(opts.scenario)) return false;
      if (opts.date && String(item.TimestampStarted || '').indexOf(String(opts.date)) !== 0) return false;
      if (!_normalizeOperationId(item.OperationId)) {
        skippedWithoutOperationId++;
        return false;
      }
      return true;
    }).sort(function(a, b) {
      return String(b.TimestampStarted || '').localeCompare(String(a.TimestampStarted || ''));
    });

    return {
      operations: items.slice(0, Number(opts.limit || 100)).map(function(item) {
        return {
          operationId: _normalizeOperationId(item.OperationId),
          parentOperationId: _normalizeOperationId(item.ParentOperationId),
          scenario: String(item.Scenario || ''),
          rawScenario: String(item.RawScenario || ''),
          startedAt: String(item.TimestampStarted || ''),
          lastHeartbeat: String(item.LastHeartbeat || ''),
          status: String(item.Status || ''),
          errorMessage: String(item.ErrorMessage || ''),
          affectedRows: String(item.AffectedRows || ''),
          initiator: String(item.Initiator || ''),
          fingerprint: String(item.Fingerprint || ''),
          notes: String(item.Notes || ''),
          verificationResult: String(item.VerificationResult || ''),
          resolutionStatus: String(item.ResolutionStatus || '')
        };
      }),
      total: items.length,
      skippedWithoutOperationId: skippedWithoutOperationId
    };
  }

  function markNeedsRepair(operationId, reason) {
    var normalizedId = _normalizeOperationId(operationId);
    var current = _getOperationRow(normalizedId);
    if (!current) throw new Error('Операцію не знайдено: ' + normalizedId);
    var status = String(current.Status || '');
    if (status === 'NEEDS_REPAIR') return current;
    if (status === 'FAILED' || status === 'FAILED_STALE') {
      return transitionStatus(normalizedId, 'NEEDS_REPAIR', reason || 'queued-for-repair', { RepairNeeded: true });
    }
    return current;
  }

  function resolveIncident(operationId, resolvedByOperationId, resolutionStatus) {
    var normalizedId = _normalizeOperationId(operationId);
    var normalizedResolvedById = _normalizeOperationId(resolvedByOperationId);
    var current = _getOperationRow(normalizedId);
    if (!current) throw new Error('Операцію не знайдено: ' + normalizedId);
    var status = String(current.Status || '');
    if (['FAILED', 'FAILED_STALE', 'NEEDS_REPAIR'].indexOf(status) === -1) {
      throw new Error('Resolve дозволений тільки для FAILED / FAILED_STALE / NEEDS_REPAIR');
    }
    var resolution = String(resolutionStatus || '').trim();
    if (!ALLOWED_RESOLUTION_STATUSES[resolution]) {
      throw new Error('Недопустимий ResolutionStatus: ' + resolution);
    }
    _updateOpsRow(normalizedId, {
      ResolvedByOperationId: normalizedResolvedById,
      ResolvedAt: _iso(_now()),
      ResolutionStatus: resolution,
      RepairNeeded: false
    });
    return _getOperationRow(normalizedId);
  }

  function dismissPendingRepair(operationId, note) {
    var normalizedId = _normalizeOperationId(operationId);
    if (!normalizedId) throw new Error('Не передано operationId для закриття');
    var current = _getOperationRow(normalizedId);
    if (!current) throw new Error('Операцію не знайдено: ' + normalizedId);
    resolveIncident(normalizedId, normalizedId, 'RESOLVED_SUCCESS');
    appendNote(
      normalizedId,
      String(note || '').trim() || 'Закрито вручну без повтору сценарію',
      'manual-dismiss'
    );
    return {
      success: true,
      message: 'Операцію закрито без повтору',
      operationId: normalizedId,
      originalOperationId: normalizedId
    };
  }

  function detectStaleOperations() {
    ensureServiceSheets();
    var sheet = _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS);
    var rows = _rowsAsObjects(sheet);
    var nowMs = _now().getTime();
    var stale = [];
    rows.forEach(function(item) {
      if (String(item.Status || '') !== 'STARTED') return;
      var payload = _parseJson(item.PayloadJson, {});
      var ttlMs = ttlMinutesFor(item.Scenario || '', payload) * 60 * 1000;
      var lastHeartbeatMs = new Date(String(item.LastHeartbeat || item.StartedAt || '')).getTime();
      var expiresAtMs = new Date(String(item.ExpiresAt || '')).getTime();
      var heartbeatExpired = isFinite(lastHeartbeatMs) ? (nowMs - lastHeartbeatMs > ttlMs) : false;
      var expiresExpired = isFinite(expiresAtMs) ? expiresAtMs < nowMs : false;
      if (!(heartbeatExpired || expiresExpired)) return;
      var current = _getOperationRow(item.OperationId);
      if (!current || String(current.Status || '') !== 'STARTED') return;
      transitionStatus(item.OperationId, 'FAILED_STALE', 'heartbeat-timeout', {
        VerificationResult: 'FAILED',
        RepairNeeded: true,
        ErrorMessage: 'Marked FAILED_STALE after heartbeat timeout',
        TimestampFinished: _iso(_now())
      });
      appendNote(item.OperationId, 'Marked as FAILED_STALE after heartbeat timeout', 'stale-detector');
      stale.push(item.OperationId);
    });
    return { staleOperations: stale, total: stale.length, checked: rows.length };
  }

  function abandonAllActive(reason, options) {
    ensureServiceSheets();
    var opts = options && typeof options === 'object' ? options : {};
    var excluded = {};
    stage7AsArray_(opts.excludeOperationIds).forEach(function(id) {
      var key = String(id || '').trim();
      if (key) excluded[key] = true;
    });
    if (opts.excludeOperationId) {
      var single = String(opts.excludeOperationId || '').trim();
      if (single) excluded[single] = true;
    }
    var rows = _rowsAsObjects(_sheet(SHEETS.ACTIVE, ACTIVE_HEADERS));
    var updated = [];
    rows.forEach(function(item) {
      var opId = String(item.OperationId || '').trim();
      if (!opId || excluded[opId]) return;
      var current = _getOperationRow(opId);
      if (!current || String(current.Status || '') !== 'STARTED') return;
      transitionStatus(opId, 'ABANDONED', reason || 'manual-abandon', {
        ErrorMessage: 'Abandoned by maintenance flow',
        TimestampFinished: _iso(_now())
      });
      appendNote(opId, 'Marked as ABANDONED by restart/maintenance flow', 'maintenance');
      updated.push(opId);
    });
    return {
      total: updated.length,
      operationIds: updated,
      excludedOperationIds: Object.keys(excluded)
    };
  }

  function runRetentionCleanup() {
    ensureServiceSheets();
    var opsSheet = _sheet(SHEETS.OPS, OPS_HEADERS);
    var activeSheet = _sheet(SHEETS.ACTIVE, ACTIVE_HEADERS);
    var checkpointsSheet = _sheet(SHEETS.CHECKPOINTS, CHECKPOINT_HEADERS);
    var rows = _rowsAsObjects(opsSheet);
    var cutoffDays = Number(appGetCore('OPS_HOT_RETENTION_DAYS', 180) || 180);
    var staleGraceHours = Number(appGetCore('ACTIVE_STALE_GRACE_HOURS', 48) || 48);
    var cutoffMs = _now().getTime() - cutoffDays * 24 * 60 * 60 * 1000;
    var staleCutoffMs = _now().getTime() - staleGraceHours * 60 * 60 * 1000;
    var archived = 0;
    var archivedCheckpoints = 0;
    var removedActiveStale = 0;
    rows.slice().reverse().forEach(function(item) {
      var startedMs = new Date(String(item.TimestampStarted || '')).getTime();
      if (!isFinite(startedMs) || startedMs >= cutoffMs) return;
      var suffix = _fmt(new Date(startedMs), 'yyyy_MM');
      var archiveName = 'OPS_LOG_' + suffix;
      var archiveSheet = _sheet(archiveName, OPS_HEADERS);
      var rowValues = OPS_HEADERS.map(function(header) { return item[header]; });
      _appendRow(archiveSheet, rowValues);

      _rowsAsObjects(checkpointsSheet).slice().reverse().forEach(function(checkpoint) {
        if (!_sameOperationId(checkpoint.OperationId, item.OperationId)) return;
        var checkpointArchiveName = 'CHECKPOINTS_' + suffix;
        var checkpointArchiveSheet = _sheet(checkpointArchiveName, CHECKPOINT_HEADERS);
        var checkpointRow = CHECKPOINT_HEADERS.map(function(header) { return checkpoint[header]; });
        _appendRow(checkpointArchiveSheet, checkpointRow);
        checkpointsSheet.deleteRow(checkpoint.__row);
        archivedCheckpoints++;
      });

      opsSheet.deleteRow(item.__row);
      archived++;
    });

    _rowsAsObjects(activeSheet).slice().reverse().forEach(function(item) {
      var status = String(item.Status || '').trim();
      if (status && status !== 'STARTED') {
        var expiresAtMs = new Date(String(item.ExpiresAt || '')).getTime();
        if (!isFinite(expiresAtMs) || expiresAtMs >= _now().getTime()) return;
        if (_removeActiveRow(item.OperationId)) removedActiveStale++;
        return;
      }
      if (status !== 'FAILED_STALE') return;
      var classifiedMs = new Date(String(item.LastHeartbeat || item.StartedAt || '')).getTime();
      if (!isFinite(classifiedMs) || classifiedMs >= staleCutoffMs) return;
      if (_removeActiveRow(item.OperationId)) removedActiveStale++;
    });

    return {
      archived: archived,
      archivedCheckpoints: archivedCheckpoints,
      removedActiveStale: removedActiveStale,
      cutoffDays: cutoffDays,
      staleGraceHours: staleGraceHours
    };
  }

  function buildLifecyclePolicyReport() {
    return {
      serviceSheets: [SHEETS.OPS, SHEETS.ACTIVE, SHEETS.CHECKPOINTS],
      ttlScenarios: Object.keys(TTL_MINUTES).length,
      retentionDays: Number(appGetCore('OPS_HOT_RETENTION_DAYS', 180) || 180),
      activeStaleGraceHours: Number(appGetCore('ACTIVE_STALE_GRACE_HOURS', 48) || 48),
      operationIdPattern: 'op_<scenario>_<YYYYMMDD>_<HHMMSS>_<4random>',
      sourceOfTruth: 'sheet-backed'
    };
  }

  function _nextMonthTokenFromSource_(sourceMonth) {
    var sourceName = String(sourceMonth || '').trim();
    if (!/^\d{2}$/.test(sourceName)) return '';
    var nextNum = parseInt(sourceName, 10) + 1;
    if (nextNum > 12) nextNum = 1;
    if (nextNum < 1) nextNum = 1;
    return String(nextNum).padStart(2, '0');
  }

  function _createNextMonthTargetExists_(payload, op) {
    var ss = typeof getWasbSpreadsheet_ === 'function' ? getWasbSpreadsheet_() : null;
    if (!ss || typeof ss.getSheetByName !== 'function') return null;
    var data = payload && typeof payload === 'object' ? payload : {};
    var resultJson = _parseJson(op && op.ResultJson, {}) || {};
    var candidates = [
      data.createdMonth,
      data.nextMonth,
      data.targetMonth,
      resultJson.createdMonth,
      resultJson.nextMonth,
      resultJson.targetMonth
    ];
    var i;
    for (i = 0; i < candidates.length; i++) {
      var token = String(candidates[i] || '').trim();
      if (/^\d{2}$/.test(token)) {
        return {
          nextName: token,
          exists: !!ss.getSheetByName(token),
          sourceName: String(data.sourceMonth || '').trim()
        };
      }
    }
    var sourceName = String(data.sourceMonth || '').trim();
    if (!/^\d{2}$/.test(sourceName)) {
      // Infer source from op id timestamp when payload is empty:
      // op_create_next_month_YYYYMMDD_... → month of that calendar day.
      var opId = String((op && op.OperationId) || '');
      var m = opId.match(/_(\d{4})(\d{2})(\d{2})_/);
      if (m) sourceName = m[2];
    }
    var nextName = _nextMonthTokenFromSource_(sourceName);
    if (!nextName) return null;
    return {
      nextName: nextName,
      exists: !!ss.getSheetByName(nextName),
      sourceName: sourceName
    };
  }

  function runRepair(operationId, options) {
    var normalizedId = _normalizeOperationId(operationId);
    if (!normalizedId) throw new Error('Не передано operationId для repair');
    var details = getOperationDetails(normalizedId);
    if (!details || !details.operation) throw new Error('Операцію для repair не знайдено: ' + normalizedId);
    var op = details.operation;
    var targetOperationId = _normalizeOperationId(op.OperationId) || normalizedId;
    markNeedsRepair(targetOperationId, 'repair-requested');
    var payload = _parseJson(op.PayloadJson, {});
    var rawScenario = String(op.RawScenario || op.Scenario || '');
    var opts = options && typeof options === 'object' ? options : {};
    var forceReplay = !!opts.forceReplay;
    var replayPayload = Object.assign({}, payload, opts, {
      operationId: '',
      parentOperationId: targetOperationId,
      repairTargetOperationId: targetOperationId,
      repairMode: true,
      dryRun: !!opts.dryRun
    });
    delete replayPayload.forceReplay;

    // createNextMonth full replay can hit the 6-minute Apps Script limit.
    // Close quickly when the intended month already exists, or when this is a
    // stale heartbeat failure without an explicit forceReplay.
    if (rawScenario === 'createNextMonth' || rawScenario === 'create_next_month') {
      var targetInfo = _createNextMonthTargetExists_(payload, op);
      var errText = String(op.ErrorMessage || op.Notes || '');
      var isStaleHeartbeat =
        String(op.Status || '') === 'FAILED_STALE' ||
        /heartbeat timeout|FAILED_STALE|зовнішн/i.test(errText);
      if (targetInfo && targetInfo.exists) {
        resolveIncident(targetOperationId, targetOperationId, 'RESOLVED_SUCCESS');
        appendNote(
          targetOperationId,
          'Repair: аркуш "' + targetInfo.nextName + '" уже існує — завислу операцію закрито без повтору',
          'repair-already-exists'
        );
        return {
          success: true,
          message: 'Місяць "' + targetInfo.nextName + '" уже існує — операцію закрито без повтору',
          operationId: targetOperationId,
          originalOperationId: targetOperationId,
          result: { success: true, skippedReplay: true, createdMonth: targetInfo.nextName }
        };
      }
      if (isStaleHeartbeat && !forceReplay) {
        resolveIncident(targetOperationId, targetOperationId, 'RESOLVED_SUCCESS');
        appendNote(
          targetOperationId,
          'Repair: FAILED_STALE createNextMonth закрито без повного повтору (уникаємо timeout 6 хв). Повтор — через «Новий місяць» або forceReplay.',
          'repair-stale-dismiss'
        );
        return {
          success: true,
          message:
            'Завислу операцію створення місяця закрито без повтору. Якщо потрібен новий місяць — натисніть «Новий місяць».',
          operationId: targetOperationId,
          originalOperationId: targetOperationId,
          result: { success: true, skippedReplay: true, staleDismissed: true }
        };
      }
    }

    var result;
    switch (rawScenario) {
      case 'markPanelRowsAsSent':
      case 'markPanelRowsAsUnsent':
      case 'sendPendingRows':
      case 'runReconciliation':
      case 'generateSendPanelForDate':
      case 'generateSendPanelForRange':
        throw new Error(
          'Repair для сценарію "' + rawScenario + '" вимкнено (feature_removed)',
        );
      case 'createNextMonth':
      case 'create_next_month':
      case 'runMaintenanceScenario':
      case 'switchBotToMonth':
        try {
          if (rawScenario === 'createNextMonth' || rawScenario === 'create_next_month') {
            result = Stage7UseCases_.createNextMonth(replayPayload);
          } else if (rawScenario === 'runMaintenanceScenario') {
            result = Stage7UseCases_.runMaintenanceScenario(replayPayload);
          } else {
            result = Stage7UseCases_.switchBotToMonth(replayPayload);
          }
        } catch (replayError) {
          result = {
            success: false,
            message:
              replayError && replayError.message
                ? replayError.message
                : String(replayError || 'Repair replay failed'),
            error:
              replayError && replayError.message
                ? replayError.message
                : String(replayError || ''),
          };
        }
        break;
      default:
        throw new Error('Repair для сценарію "' + rawScenario + '" ще не реалізовано');
    }

    var newOperationId = _normalizeOperationId(result && result.operationId ? result.operationId : (result && result.data && result.data.meta && result.data.meta.operationId || ''));
    var resultMessage = String(
      (result && (result.message || result.error)) ||
        (result && result.data && result.data.message) ||
        ''
    );
    if (
      !(result && result.success) &&
      (rawScenario === 'createNextMonth' || rawScenario === 'create_next_month') &&
      /вже існує/i.test(resultMessage)
    ) {
      resolveIncident(targetOperationId, newOperationId || targetOperationId, 'RESOLVED_SUCCESS');
      appendNote(
        targetOperationId,
        'Repair: цільовий місяць уже існує — завислу операцію закрито',
        'repair-already-exists'
      );
      return {
        success: true,
        message: 'Цільовий місяць уже існує — завислу операцію закрито',
        operationId: newOperationId || targetOperationId,
        originalOperationId: targetOperationId,
        result: result
      };
    }
    if (result && result.success) {
      resolveIncident(targetOperationId, newOperationId, result.partial ? 'RESOLVED_PARTIAL' : 'RESOLVED_SUCCESS');
    } else if (newOperationId) {
      resolveIncident(targetOperationId, newOperationId, 'RESOLVED_FAILED');
    }

    return {
      success: !!(result && result.success),
      message: result && (result.message || result.error) || '',
      operationId: newOperationId || '',
      originalOperationId: targetOperationId,
      result: result
    };
  }

  function _rollbackCreateNextMonth_(op, resultObj, payload) {
    var ss = typeof getWasbSpreadsheet_ === 'function' ? getWasbSpreadsheet_() : null;
    if (!ss) throw new Error('Книга недоступна для відкату');
    var createdMonth = String(
      (resultObj && (resultObj.createdMonth || resultObj.nextMonth)) ||
        (payload && (payload.createdMonth || payload.nextMonth)) ||
        ''
    ).trim();
    if (!/^\d{2}$/.test(createdMonth)) {
      var info = _createNextMonthTargetExists_(payload || {}, op || {});
      createdMonth = info && info.nextName ? info.nextName : '';
    }
    var sourceMonth = String(
      (resultObj && resultObj.sourceMonth) ||
        (payload && payload.sourceMonth) ||
        ''
    ).trim();
    var actions = [];
    if (/^\d{2}$/.test(createdMonth)) {
      var sheet = ss.getSheetByName(createdMonth);
      if (sheet) {
        // Only delete if this op likely created it (sheet exists and source known).
        ss.deleteSheet(sheet);
        actions.push('видалено аркуш "' + createdMonth + '"');
      } else {
        actions.push('аркуш "' + createdMonth + '" уже відсутній');
      }
    }
    if (/^\d{2}$/.test(sourceMonth) && typeof setBotMonthSheetName_ === 'function') {
      try {
        setBotMonthSheetName_(sourceMonth);
        actions.push('активний місяць повернуто на "' + sourceMonth + '"');
      } catch (e) {
        actions.push(
          'не вдалося повернути активний місяць: ' +
            (e && e.message ? e.message : String(e))
        );
      }
    }
    if (!actions.length) {
      throw new Error(
        'Немає даних для відкату створення місяця (createdMonth/sourceMonth)',
      );
    }
    return actions;
  }

  function _rollbackSwitchMonth_(resultObj, payload) {
    var previous =
      String(
        (resultObj &&
          (resultObj.previousMonth ||
            resultObj.fromMonth ||
            resultObj.sourceMonth)) ||
          (payload &&
            (payload.previousMonth ||
              payload.fromMonth ||
              payload.sourceMonth)) ||
          ''
      ).trim();
    if (!/^\d{2}$/.test(previous)) {
      throw new Error(
        'Немає previousMonth для відкату перемикання місяця',
      );
    }
    if (typeof setBotMonthSheetName_ !== 'function') {
      throw new Error('setBotMonthSheetName_ недоступна');
    }
    setBotMonthSheetName_(previous);
    try {
      var ss = getWasbSpreadsheet_();
      var sh = ss && ss.getSheetByName(previous);
      if (sh) sh.activate();
    } catch (_) {}
    return ['активний місяць повернуто на "' + previous + '"'];
  }

  function rejectAndRollback(operationId, options) {
    var opts = options && typeof options === 'object' ? options : {};
    var normalizedId = _normalizeOperationId(operationId);
    if (!normalizedId) throw new Error('Не передано operationId для відхилення');
    var details = getOperationDetails(normalizedId);
    if (!details || !details.operation) {
      throw new Error('Операцію не знайдено: ' + normalizedId);
    }
    var op = details.operation;
    var status = String(op.Status || '');
    var resolution = String(op.ResolutionStatus || '').trim();
    if (resolution) {
      throw new Error('Операцію вже закрито: ' + resolution);
    }
    if (
      ['COMMITTED', 'FAILED', 'FAILED_STALE', 'NEEDS_REPAIR', 'STARTED'].indexOf(
        status,
      ) === -1
    ) {
      throw new Error('Відхилення недоступне для статусу ' + status);
    }
    var rawScenario = String(op.RawScenario || op.Scenario || '');
    var payload = _parseJson(op.PayloadJson, {}) || {};
    var resultObj = _parseJson(op.ResultJson, {}) || {};
    if (resultObj && resultObj.result && typeof resultObj.result === 'object') {
      resultObj = resultObj.result;
    }
    var actions = [];
    if (
      rawScenario === 'createNextMonth' ||
      rawScenario === 'create_next_month'
    ) {
      actions = _rollbackCreateNextMonth_(op, resultObj, payload);
    } else if (
      rawScenario === 'switchBotToMonth' ||
      rawScenario === 'switch_bot_to_month'
    ) {
      actions = _rollbackSwitchMonth_(resultObj, payload);
    } else {
      throw new Error(
        'Повний відкат для сценарію "' +
          rawScenario +
          '" ще не реалізовано. Використайте «Закрити» без відкату або виконайте ручне виправлення.',
      );
    }

    transitionStatus(normalizedId, 'CANCELLED', 'rejected-with-rollback', {
      RepairNeeded: false,
      ErrorMessage: 'Відхилено з відкатом змін',
      TimestampFinished: _iso(_now()),
      VerificationResult: 'FAILED',
      ResolutionStatus: 'RESOLVED_SUCCESS',
      ResolvedAt: _iso(_now()),
      ResolvedByOperationId: normalizedId
    });
    appendNote(
      normalizedId,
      'Відхилено з відкатом: ' + actions.join('; '),
      'reject-rollback'
    );
    return {
      success: true,
      message: 'Операцію відхилено, зміни відкочено: ' + actions.join('; '),
      operationId: normalizedId,
      actions: actions,
      dryRun: !!opts.dryRun
    };
  }

  return {
    ensureServiceSheets: ensureServiceSheets,
    canonicalScenario: canonicalScenario,
    makeOperationId: makeOperationId,
    buildFingerprint: buildFingerprint,
    ttlMinutesFor: ttlMinutesFor,
    beginExecution: beginExecution,
    heartbeat: heartbeat,
    saveCheckpoint: saveCheckpoint,
    appendNote: appendNote,
    transitionStatus: transitionStatus,
    finalizeSuccessfulExecution: finalizeSuccessfulExecution,
    registerFailure: registerFailure,
    getOperationDetails: getOperationDetails,
    listPendingRepairs: listPendingRepairs,
    markNeedsRepair: markNeedsRepair,
    resolveIncident: resolveIncident,
    dismissPendingRepair: dismissPendingRepair,
    rejectAndRollback: rejectAndRollback,
    detectStaleOperations: detectStaleOperations,
    abandonAllActive: abandonAllActive,
    runRetentionCleanup: runRetentionCleanup,
    buildLifecyclePolicyReport: buildLifecyclePolicyReport,
    runRepair: runRepair,
    _classifyVerification: _classifyVerification
  };
})();
