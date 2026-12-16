/**
 * Stage7PhoneDictPayloadShims.gs
 *
 * Compatibility shims for diagnostics and older callers.
 * Canonical data still lives in PHONES / DICT / repositories.
 */

function _stage7ShimNormalizeHeader_(value) {
  return String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[’'`"ʼ]/g, "")
    .replace(/\s+/g, " ");
}

function _stage7ShimFindHeaderCol_(headers, names, fallbackIndex) {
  var normalized = (headers || []).map(_stage7ShimNormalizeHeader_);
  for (var i = 0; i < normalized.length; i++) {
    for (var j = 0; j < names.length; j++) {
      if (normalized[i].indexOf(names[j]) !== -1) return i;
    }
  }
  return typeof fallbackIndex === "number" ? fallbackIndex : -1;
}

function loadPhonesIndex_(options) {
  var opts = options || {};
  if (opts.readOnly === true) {
    var readOnlyPersonnelLoader =
      typeof opts.readOnlyPersonnelLoaderForTests === "function"
        ? opts.readOnlyPersonnelLoaderForTests
        : typeof PersonnelRepository_ === "object" &&
            PersonnelRepository_ &&
            typeof PersonnelRepository_.getReadOnlyPhonesIndex === "function"
          ? function () { return PersonnelRepository_.getReadOnlyPhonesIndex(); }
          : null;
    try {
      var readOnlyPersonnelIndex = readOnlyPersonnelLoader
        ? readOnlyPersonnelLoader()
        : null;
      if (readOnlyPersonnelIndex) return readOnlyPersonnelIndex;
    } catch (_) {
      // Canonical runtime semantics: transient PERSONNEL reads fall back to PHONES.
    }
  } else if (typeof isPersonnelSheetAvailable_ === "function" && isPersonnelSheetAvailable_()) {
    try {
      return buildPhonesIndexFromPersonnel_();
    } catch (personnelErr) {
      try {
        Logger.log(
          "[loadPhonesIndex_] PERSONNEL fallback to PHONES: " +
            (personnelErr && personnelErr.message
              ? personnelErr.message
              : personnelErr),
        );
      } catch (_) {}
    }
  }

  var ss = opts.spreadsheetForTests || getWasbSpreadsheet_();
  var sheetName =
    typeof CONFIG !== "undefined" && CONFIG && CONFIG.PHONES_SHEET
      ? CONFIG.PHONES_SHEET
      : "PHONES";
  var sheet = ss.getSheetByName(sheetName);

  var out = {
    byCallsign: {},
    byFml: {},
    byNorm: {},
    byRole: {},
    byPhone: {},
    items: [],
    versionMarker: "stage7-phones-index-compat-v2",
    source: "PHONES",
    sourceAvailable: !!sheet,
    readOnly: opts.readOnly === true,
  };

  if (!sheet || sheet.getLastRow() < 2) {
    return out;
  }

  var range = sheet.getRange(
    1,
    1,
    sheet.getLastRow(),
    Math.max(sheet.getLastColumn(), 1),
  );
  var values = range.getDisplayValues();
  var headers = values[0] || [];
  var rows = values.slice(1);

  var fmlCol = _stage7ShimFindHeaderCol_(
    headers,
    ["піб", "фио", "fml", "fullname", "full name"],
    -1,
  );
  var phoneCol = _stage7ShimFindHeaderCol_(
    headers,
    ["тел", "phone", "номер"],
    1,
  );
  var phone2Col = _stage7ShimFindHeaderCol_(
    headers,
    ["phone 2", "2 phone", "2_phone", "телефон 2"],
    -1,
  );
  var callsignCol = _stage7ShimFindHeaderCol_(
    headers,
    ["позив", "callsign"],
    0,
  );
  var roleCol = _stage7ShimFindHeaderCol_(
    headers,
    ["роль", "role", "посада"],
    callsignCol,
  );
  var birthdayCol = _stage7ShimFindHeaderCol_(
    headers,
    [
      "birthday",
      "день народження",
      "день народ",
      "дата народження",
      "дата нар",
      "дн",
      "д.н",
      "д. народ",
    ],
    -1,
  );

  rows.forEach(function (row, idx) {
    var fml = fmlCol >= 0 ? String(row[fmlCol] || "").trim() : "";
    var rawPhone = phoneCol >= 0 ? row[phoneCol] : "";
    var rawPhone2 = phone2Col >= 0 ? row[phone2Col] : "";
    var phone =
      typeof normalizePhone_ === "function"
        ? normalizePhone_(rawPhone)
        : String(rawPhone || "").trim();
    var phone2 =
      typeof normalizePhone_ === "function"
        ? normalizePhone_(rawPhone2)
        : String(rawPhone2 || "").trim();
    if (!phone && phone2) phone = phone2;
    var callsign =
      callsignCol >= 0 ? String(row[callsignCol] || "").trim() : "";
    var role = roleCol >= 0 ? String(row[roleCol] || "").trim() : callsign;
    var birthday =
      birthdayCol >= 0 ? String(row[birthdayCol] || "").trim() : "";

    if (!birthday && birthdayCol < 0 && row.length > 3) {
      var cand4 = String(row[3] || "").trim();
      var col4Claimed = false;
      [fmlCol, phoneCol, callsignCol, roleCol].forEach(function (c) {
        if (Number(c) === 3) col4Claimed = true;
      });
      if (cand4 && !col4Claimed) {
        birthday = cand4;
      }
    }

    if (!fml && !phone && !callsign && !role) return;

    // PHONES часто містить рядки-роздільники (наприклад, "Відділення ...") без телефону/позивного/ролі.
    // Їх не потрібно індексувати.
    if (!phone && !callsign && !role) return;

    var item = {
      row: idx + 2,
      fml: fml,
      phone: phone,
      callsign: callsign,
      role: role,
      rawPhone: String(rawPhone || "").trim(),
      phone2: phone2,
      rawPhone2: String(rawPhone2 || "").trim(),
      birthday: birthday,
    };

    out.items.push(item);

    var fmlKey =
      typeof _normFmlForProfiles_ === "function"
        ? _normFmlForProfiles_(fml)
        : String(fml || "")
            .trim()
            .toUpperCase();

    var normKey =
      typeof normalizeFML_ === "function"
        ? normalizeFML_(fml)
        : String(fml || "")
            .trim()
            .toLowerCase();

    var callsignKey =
      typeof _normCallsignKey_ === "function"
        ? _normCallsignKey_(callsign || role)
        : String(callsign || role || "")
            .trim()
            .toUpperCase();

    var roleKey =
      typeof _normCallsignKey_ === "function"
        ? _normCallsignKey_(role || callsign)
        : String(role || callsign || "")
            .trim()
            .toUpperCase();

    if (fmlKey) out.byFml[fmlKey] = item;
    if (normKey) out.byNorm[normKey] = item;
    if (callsignKey) out.byCallsign[callsignKey] = item;
    if (roleKey) out.byRole[roleKey] = item;
    if (phone) out.byPhone[phone] = item;
    if (phone2) out.byPhone[phone2] = item;
  });

  return out;
}

function _stage7PhoneMapAliasesForItem_(item) {
  var aliases = [];
  function add_(value) {
    var key = String(value || "").trim();
    if (key && aliases.indexOf(key) === -1) aliases.push(key);
  }
  if (!item) return aliases;
  if (item.fml) {
    add_(item.fml);
    if (typeof normalizeFML_ === "function") add_(normalizeFML_(item.fml));
    if (typeof _normFmlForProfiles_ === "function") {
      add_(_normFmlForProfiles_(item.fml));
    }
  }
  if (item.callsign) {
    add_(item.callsign);
    if (typeof _normCallsignKey_ === "function") {
      add_(_normCallsignKey_(item.callsign));
    }
  }
  if (item.role) {
    add_(item.role);
    if (typeof _normCallsignKey_ === "function") {
      add_(_normCallsignKey_(item.role));
    }
  }
  return aliases;
}

function _stage7BuildPhonesMapFromIndex_(index) {
  var map = {};

  (index.items || []).forEach(function (item) {
    if (!item || !item.phone) return;
    _stage7PhoneMapAliasesForItem_(item).forEach(function (key) {
      map[key] = item.phone;
    });
  });

  return map;
}

function loadPhonesMap_() {
  return _stage7BuildPhonesMapFromIndex_(loadPhonesIndex_());
}

function _stage7SummarizePhonesIndexConsistency_(index, map) {
  var source = index && typeof index === "object" ? index : {};
  var items = Array.isArray(source.items) ? source.items : [];
  var phoneMap = map && typeof map === "object" ? map : {};
  var validRecords = 0;
  var invalidRecords = 0;
  var mismatches = 0;

  function expectedKeys_(item) {
    var fml = String((item && item.fml) || "").trim();
    var callsign = String((item && item.callsign) || "").trim();
    var role = String((item && item.role) || "").trim();
    return {
      byFml: fml
        ? typeof _normFmlForProfiles_ === "function"
          ? _normFmlForProfiles_(fml)
          : fml.toUpperCase()
        : "",
      byNorm: fml
        ? typeof normalizeFML_ === "function"
          ? normalizeFML_(fml)
          : fml.toLowerCase()
        : "",
      byCallsign: callsign || role
        ? typeof _normCallsignKey_ === "function"
          ? _normCallsignKey_(callsign || role)
          : String(callsign || role).toUpperCase()
        : "",
      byRole: role || callsign
        ? typeof _normCallsignKey_ === "function"
          ? _normCallsignKey_(role || callsign)
          : String(role || callsign).toUpperCase()
        : "",
    };
  }

  function matches_(lookup, key, item) {
    return !key || !!lookup && lookup[key] === item;
  }

  items.forEach(function (item) {
    if (!item || !item.phone) {
      invalidRecords++;
      return;
    }
    validRecords++;
    var keys = expectedKeys_(item);
    if (!matches_(source.byFml, keys.byFml, item)) mismatches++;
    if (!matches_(source.byNorm, keys.byNorm, item)) mismatches++;
    if (!matches_(source.byCallsign, keys.byCallsign, item)) mismatches++;
    if (!matches_(source.byRole, keys.byRole, item)) mismatches++;
    if (!source.byPhone || source.byPhone[item.phone] !== item) mismatches++;
    if (item.phone2 && (!source.byPhone || source.byPhone[item.phone2] !== item)) {
      mismatches++;
    }
    _stage7PhoneMapAliasesForItem_(item).forEach(function (key) {
      if (key && phoneMap[key] !== item.phone) mismatches++;
    });
  });

  return {
    available: source.sourceAvailable === true,
    source: String(source.source || ""),
    validRecords: validRecords,
    invalidRecords: invalidRecords,
    mapIndexMismatches: mismatches,
  };
}

function getPhonesReadOnlyStatus_() {
  var index = loadPhonesIndex_({ readOnly: true });
  var map = _stage7BuildPhonesMapFromIndex_(index);
  return _stage7SummarizePhonesIndexConsistency_(index, map);
}

function findPhone_(query, options) {
  if (query === null || query === undefined) return "";

  if (typeof query === "string" || typeof query === "number") {
    query = {
      fml: String(query),
      fio: String(query),
      fullName: String(query),
      name: String(query),
      callsign: String(query),
      role: String(query),
    };
  }

  query = query || {};
  options = options || {};

  var index = options.index || loadPhonesIndex_();

  function clean_(value) {
    return String(value || "").trim();
  }

  function normLower_(value) {
    return clean_(value)
      .toLowerCase()
      .replace(/[’']/g, "")
      .replace(/\s+/g, " ");
  }

  function normUpper_(value) {
    return clean_(value)
      .toUpperCase()
      .replace(/[’']/g, "")
      .replace(/\s+/g, " ");
  }

  function addCandidate_(list, value) {
    value = clean_(value);
    if (!value) return;

    list.push(value);
    list.push(value.toLowerCase());
    list.push(value.toUpperCase());
    list.push(normLower_(value));
    list.push(normUpper_(value));

    if (typeof normalizeFML_ === "function") {
      try {
        list.push(normalizeFML_(value));
      } catch (_) {}
    }

    if (typeof _normFmlForProfiles_ === "function") {
      try {
        list.push(_normFmlForProfiles_(value));
      } catch (_) {}
    }

    if (typeof _normCallsignKey_ === "function") {
      try {
        list.push(_normCallsignKey_(value));
      } catch (_) {}
    }
  }

  function unique_(list) {
    var seen = {};
    var out = [];

    for (var i = 0; i < list.length; i++) {
      var item = clean_(list[i]);
      if (!item || seen[item]) continue;
      seen[item] = true;
      out.push(item);
    }

    return out;
  }

  function phoneFromRecord_(record) {
    if (record === null || record === undefined) return "";

    if (typeof record === "string" || typeof record === "number") {
      return clean_(record);
    }

    return clean_(
      record.phone ||
        record.phoneRaw ||
        record.phoneDisplay ||
        record.phoneNumber ||
        record.tel ||
        record.number ||
        record.value ||
        record.mobile ||
        record.mobilePhone ||
        record.Phone ||
        record.PHONE ||
        "",
    );
  }

  function tryMap_(map, keys) {
    if (!map) return "";

    for (var i = 0; i < keys.length; i++) {
      var key = keys[i];
      if (!key) continue;

      if (Object.prototype.hasOwnProperty.call(map, key)) {
        var phone = phoneFromRecord_(map[key]);
        if (phone) return phone;
      }
    }

    return "";
  }

  var fml = query.fml || query.fio || query.fullName || query.name || "";
  var callsign = query.callsign || query.callSign || query.nick || "";
  var role = query.role || "";
  var directPhone = query.phone || query.phoneRaw || query.number || "";

  if (directPhone) {
    if (typeof normalizePhone_ === "function") {
      try {
        return normalizePhone_(directPhone);
      } catch (_) {}
    }
    return clean_(directPhone);
  }

  var keys = [];
  addCandidate_(keys, fml);
  addCandidate_(keys, callsign);
  addCandidate_(keys, role);
  addCandidate_(keys, query.key);
  addCandidate_(keys, query.id);
  keys = unique_(keys);

  var maps = [
    index.byFml,
    index.byNorm,
    index.byRole,
    index.byCallsign,
    index.byCallSign,
    index.byFio,
    index.byName,
    index.byFullName,
    index.byPhone,
    index.fml,
    index.fio,
    index.names,
    index.roles,
    index.callsigns,
    index.phones,
    index,
  ].filter(Boolean);

  for (var m = 0; m < maps.length; m++) {
    var found = tryMap_(maps[m], keys);
    if (found) return found;
  }

  var rows = [];
  if (Array.isArray(index.items)) rows = rows.concat(index.items);
  if (Array.isArray(index.rows)) rows = rows.concat(index.rows);

  for (var r = 0; r < rows.length; r++) {
    var row = rows[r] || {};
    var rowKeys = [];

    addCandidate_(
      rowKeys,
      row.fml || row.fio || row.fullName || row.name || "",
    );
    addCandidate_(rowKeys, row.callsign || row.callSign || row.nick || "");
    addCandidate_(rowKeys, row.role || "");
    rowKeys = unique_(rowKeys);

    for (var a = 0; a < keys.length; a++) {
      for (var b = 0; b < rowKeys.length; b++) {
        if (keys[a] && rowKeys[b] && keys[a] === rowKeys[b]) {
          var rowPhone = phoneFromRecord_(row);
          if (rowPhone) return rowPhone;
        }
      }
    }
  }

  return "";
}

function resolveMessageRecipient_(options) {
  var input =
    options && typeof options === "object" ? Object.assign({}, options) : {};
  var override =
    input.recipientOverride && typeof input.recipientOverride === "object"
      ? input.recipientOverride
      : {};
  var explicitPhone = String(
    override.phone || input.recipientPhone || input.phone || "",
  ).trim();
  var selected = String(
    override.callsign ||
      override.role ||
      input.recipientCallsign ||
      input.recipientRole ||
      input.commanderRole ||
      "",
  ).trim();
  var fallbackRole = String(
    input.fallbackRole ||
      (typeof CONFIG !== "undefined" && CONFIG && CONFIG.COMMANDER_ROLE
        ? CONFIG.COMMANDER_ROLE
        : "ГРАФ"),
  ).trim();
  var phone = "";
  var source = "";

  if (explicitPhone) {
    phone =
      typeof normalizePhone_ === "function"
        ? normalizePhone_(explicitPhone)
        : String(explicitPhone).replace(/\D/g, "");
    if (!phone) {
      throw new Error("Некоректний номер отримувача.");
    }
    source = "override_phone";
  } else {
    var lookup = selected || fallbackRole;
    phone =
      typeof findPhone_ === "function"
        ? findPhone_({ callsign: lookup, role: lookup, fml: lookup })
        : "";
    if (!phone) {
      throw new Error(
        'Телефон для отримувача "' + String(lookup || "—") + '" не знайдено.',
      );
    }
    selected = lookup;
    source = selected === fallbackRole ? "commander_fallback" : "selected";
  }

  return {
    mode: String(input.recipientMode || (explicitPhone ? "manual" : "selected")),
    phone: phone,
    callsign: selected,
    role: selected,
    source: source,
  };
}

function _buildDictMapFromValues_(values) {
  var map = {};
  var headers = (values && values[0]) || [];
  var rows = (values || []).slice(1);

  var codeCol = _stage7ShimFindHeaderCol_(headers, ["code", "код"], 0);
  var labelCol = _stage7ShimFindHeaderCol_(
    headers,
    ["label", "назва", "послуга", "service"],
    1,
  );
  var placeCol = _stage7ShimFindHeaderCol_(
    headers,
    ["place", "місце", "location"],
    2,
  );
  var taskCol = _stage7ShimFindHeaderCol_(
    headers,
    ["task", "завдання", "message", "повідом"],
    3,
  );

  rows.forEach(function (row) {
    var code = codeCol >= 0 ? String(row[codeCol] || "").trim() : "";
    if (!code) return;

    map[code] = {
      code: code,
      label: labelCol >= 0 ? String(row[labelCol] || "").trim() : "",
      place: placeCol >= 0 ? String(row[placeCol] || "").trim() : "",
      task: taskCol >= 0 ? String(row[taskCol] || "").trim() : "",
      message: taskCol >= 0 ? String(row[taskCol] || "").trim() : "",
    };
  });

  return map;
}

// The consolidated dictionary keeps the existing summary columns A:C intact.
function _readConsolidatedDictMap_(spreadsheet) {
  var configName = typeof CONFIG !== "undefined" && CONFIG.DICT_SUM_SHEET
    ? CONFIG.DICT_SUM_SHEET : "DICT_SUM";
  var sheet = spreadsheet.getSheetByName("Довідник") ||
    spreadsheet.getSheetByName(configName);
  if (!sheet || sheet.getLastRow() < 2) return null;
  var values = sheet.getDataRange().getDisplayValues();
  var headers = (values[0] || []).map(_stage7ShimNormalizeHeader_);
  var code = headers.indexOf("код");
  if (code < 0) code = headers.indexOf("code");
  var label = headers.indexOf("вид служби");
  if (label < 0) label = headers.indexOf("type of service");
  if (label < 0) label = headers.indexOf("назва");
  var place = headers.indexOf("місце");
  var task = headers.indexOf("завдання");
  if ([code, label, place, task].some(function (index) { return index < 0; })) {
    return null;
  }
  // Do not interpret the order column as a dictionary metadata field.
  var canonical = [["Код", "Назва", "Місце", "Завдання"]];
  var seen = Object.create(null);
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    var key = String(row[code] || "").trim();
    if (!key) continue;
    if (seen[key]) throw new Error("Довідник містить повторюваний код");
    seen[key] = true;
    canonical.push([key, row[label], row[place], row[task]]);
  }
  if (canonical.length === 1) return null;
  return _buildDictMapFromValues_(canonical);
}

function loadDictMap_() {
  // Read the merged sheet before legacy cache lookup. This also handles edits
  // made directly in the dictionary without waiting for the old cache TTL.
  var consolidated = _readConsolidatedDictMap_(getWasbSpreadsheet_());
  if (consolidated !== null) return consolidated;
  var cacheKey =
    typeof cacheKeyDict_ === "function" ? cacheKeyDict_() : "DICT_MAP_V1";
  var ttl =
    typeof CONFIG !== "undefined" && CONFIG && Number(CONFIG.CACHE_TTL_SEC)
      ? Number(CONFIG.CACHE_TTL_SEC)
      : 300;

  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get(cacheKey);
    if (cached) {
      var parsed = JSON.parse(cached);
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch (e) {}

  var ss = getWasbSpreadsheet_();
  var sheetName =
    typeof CONFIG !== "undefined" && CONFIG && CONFIG.DICT_SHEET
      ? CONFIG.DICT_SHEET
      : "DICT";
  var sheet = ss.getSheetByName(sheetName);
  var map = {};

  if (sheet && sheet.getLastRow() >= 2) {
    map = _buildDictMapFromValues_(sheet.getDataRange().getDisplayValues());
  }

  try {
    var json = JSON.stringify(map);
    if (json.length < 90000) {
      CacheService.getScriptCache().put(cacheKey, json, ttl);
    }
  } catch (e) {}

  return map;
}

function buildPayloadForCell_(
  options,
  rowArg,
  colArg,
  phonesMapArg,
  dictMapArg,
) {
  var isSheetCall = options && typeof options.getRange === "function";
  var input = {};
  var sheet = null;
  var row = 0;
  var col = 0;

  function cfg_(key, fallback) {
    try {
      if (
        typeof CONFIG !== "undefined" &&
        CONFIG &&
        CONFIG[key] !== undefined &&
        CONFIG[key] !== null &&
        CONFIG[key] !== ""
      ) {
        return CONFIG[key];
      }
    } catch (_) {}
    return fallback;
  }

  function clean_(value) {
    return String(value || "").trim();
  }

  function normalizePhoneCompat_(value) {
    if (value === null || value === undefined) return "";
    if (typeof normalizePhone_ === "function") {
      try {
        return normalizePhone_(value);
      } catch (_) {}
    }

    var digits = String(value || "").replace(/\D/g, "");
    if (!digits) return "";

    if (digits.length === 9) digits = "380" + digits;
    if (digits.length === 10 && digits.charAt(0) === "0")
      digits = "38" + digits;
    if (digits.length === 11 && digits.charAt(0) === "8") digits = "3" + digits;

    return digits ? "+" + digits : "";
  }

  function a1FromRowColCompat_(r, c) {
    if (typeof a1FromRowCol_ === "function") {
      try {
        return a1FromRowCol_(r, c);
      } catch (_) {}
    }

    r = Number(r);
    c = Number(c);

    var letters = "";
    while (c > 0) {
      var mod = (c - 1) % 26;
      letters = String.fromCharCode(65 + mod) + letters;
      c = Math.floor((c - mod) / 26);
    }

    return letters + String(r);
  }

  function normalizeDateCompat_(cell) {
    if (!cell) return "";

    var value = "";
    var display = "";

    try {
      value = cell.getValue();
    } catch (_) {}
    try {
      display = clean_(cell.getDisplayValue());
    } catch (_) {}

    if (
      typeof DateUtils_ !== "undefined" &&
      DateUtils_ &&
      typeof DateUtils_.normalizeDate === "function"
    ) {
      try {
        return DateUtils_.normalizeDate(value, display);
      } catch (_) {}
    }

    if (display) return display;

    if (value instanceof Date && !isNaN(value.getTime())) {
      try {
        return Utilities.formatDate(value, getTimeZone_(), "dd.MM.yyyy");
      } catch (_) {
        return Utilities.formatDate(
          value,
          Session.getScriptTimeZone(),
          "dd.MM.yyyy",
        );
      }
    }

    return clean_(value);
  }

  function getDictItem_(dict, code) {
    dict = dict || {};
    code = clean_(code);
    if (!code) return {};

    return (
      dict[code] ||
      dict[code.toLowerCase()] ||
      dict[code.replace(/\s+/g, "")] ||
      dict[code.toLowerCase().replace(/\s+/g, "")] ||
      {}
    );
  }

  if (isSheetCall) {
    sheet = options;
    row = Number(rowArg);
    col = Number(colArg);

    var callsignCol = Number(cfg_("CALLSIGN_COL", 2)) || 2;
    var idCol = Number(cfg_("ID_COL", 0)) || 0;
    var brCol = Number(cfg_("BR_COL", 6)) || 6;
    var fmlCol = Number(cfg_("FML_COL", 7)) || 0;
    var dateRow = Number(cfg_("DATE_ROW", 1)) || 1;

    try {
      var monthlySchema =
        typeof SheetSchemas_ !== "undefined" && SheetSchemas_
          ? SheetSchemas_.get(sheet.getName())
          : null;
      if (monthlySchema && monthlySchema.columns) {
        callsignCol = Number(monthlySchema.columns.callsign) || callsignCol;
        brCol = Number(monthlySchema.columns.brDays) || brCol;
        fmlCol = Number(monthlySchema.columns.fml) || 0;
      }
    } catch (_) {
      try {
        if (typeof getMonthlyCallsignColForSheet_ === "function") {
          callsignCol = getMonthlyCallsignColForSheet_(sheet);
        }
        if (typeof getMonthlyBrDaysColForSheet_ === "function") {
          brCol = getMonthlyBrDaysColForSheet_(sheet);
        }
        if (typeof getMonthlyFmlColForSheet_ === "function") {
          fmlCol = getMonthlyFmlColForSheet_(sheet);
        }
      } catch (__) {}
    }

    var idFromSheet = "";
    var callsignFromSheet = "";
    var fmlFromSheet = "";
    var codeFromSheet = clean_(sheet.getRange(row, col).getDisplayValue());
    var brRaw = "";
    var brDays = 0;

    if (idCol > 0) {
      try {
        idFromSheet = clean_(sheet.getRange(row, idCol).getDisplayValue());
      } catch (_) {}
    }

    try {
      callsignFromSheet = clean_(
        sheet.getRange(row, callsignCol).getDisplayValue(),
      );
    } catch (_) {}

    if (fmlCol > 0) {
      try {
        fmlFromSheet = clean_(sheet.getRange(row, fmlCol).getDisplayValue());
      } catch (_) {}
    }

    try {
      brRaw = clean_(sheet.getRange(row, brCol).getDisplayValue());
      brDays = brRaw ? Number(String(brRaw).replace(",", ".")) || 0 : 0;
    } catch (_) {}

    var dateStr = normalizeDateCompat_(sheet.getRange(dateRow, col));

    input = {
      sheet: sheet,
      sheetName: sheet.getName(),
      row: row,
      col: col,
      cell: a1FromRowColCompat_(row, col),
      id: idFromSheet,
      fml: fmlFromSheet,
      name: fmlFromSheet,
      callsign: callsignFromSheet,
      code: codeFromSheet,
      status: codeFromSheet,
      date: dateStr,
      dateStr: dateStr,
      brDays: brDays,
      phonesMap: phonesMapArg || null,
      dictMap: dictMapArg || null,
    };
  } else {
    input = options || {};
    sheet = input.sheet || null;
    row = Number(input.row || 0);
    col = Number(input.col || 0);
  }

  var code = clean_(input.code || input.status || "");
  var dict = input.dictMap || dictMapArg || loadDictMap_();
  var dictItem = getDictItem_(dict, code);

  var fml = clean_(
    input.fml || input.fio || input.fullName || input.name || "",
  );
  var callsign = clean_(input.callsign || input.callSign || input.nick || "");
  var role = clean_(input.role || "");

  if (typeof resolvePersonnelForLookup_ === "function") {
    try {
      var personnelRecord = resolvePersonnelForLookup_(
        callsign,
        fml,
        input.id || "",
      );
      if (personnelRecord) {
        if (personnelRecord.fml) fml = clean_(personnelRecord.fml);
        if (personnelRecord.callsign) {
          callsign = clean_(personnelRecord.callsign);
          role = callsign;
        }
        if (personnelRecord.id) input.id = personnelRecord.id;
        if (!input.phone && personnelRecord.phone) {
          input.phone = personnelRecord.phone;
        }
      }
    } catch (_) {}
  }

  var phone = "";
  if (input.phone) {
    phone = normalizePhoneCompat_(input.phone);
  } else {
    var findOptions = {};
    var phonesSource = input.phonesMap || phonesMapArg || null;
    if (phonesSource) findOptions.index = phonesSource;

    phone = findPhone_(
      {
        fml: fml,
        fio: fml,
        fullName: fml,
        name: fml,
        callsign: callsign,
        role: role,
      },
      findOptions,
    );

    phone = normalizePhoneCompat_(phone);
  }

  var date = clean_(input.date || input.dateStr || "");
  if (!date && typeof _todayStr_ === "function") {
    try {
      date = _todayStr_();
    } catch (_) {}
  }

  var service = clean_(
    input.service || dictItem.service || dictItem.label || code,
  );
  var label = clean_(input.label || dictItem.label || service || code);
  var place = clean_(input.place || dictItem.place || "");
  var tasks = clean_(
    input.tasks ||
      input.task ||
      dictItem.tasks ||
      dictItem.task ||
      dictItem.message ||
      service ||
      label ||
      code,
  );

  var brDaysOut =
    input.brDays === undefined || input.brDays === null ? 0 : input.brDays;

  var message = "";
  if (typeof buildMessage_ === "function") {
    try {
      message = buildMessage_({
        date: date,
        reportDate: date,
        fml: fml,
        phone: phone,
        code: code,
        service: service,
        label: label,
        place: place,
        tasks: tasks,
        brDays: brDaysOut,
        status: code,
      });
    } catch (_) {
      message = "";
    }
  }

  if (!message) {
    message = [
      date ? "Дата: " + date : "",
      fml ? "ПІБ: " + fml : "",
      code ? "Код: " + code : "",
      service ? "Статус: " + service : "",
      place ? "Місце: " + place : "",
      tasks ? "Завдання: " + tasks : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  var safeMessage = message;
  if (typeof trimToEncoded_ === "function") {
    try {
      safeMessage = trimToEncoded_(message, cfg_("MAX_WA_TEXT", 3800));
    } catch (_) {}
  }

  var link = "";
  if (phone) {
    link = buildWhatsAppWebLink_(phone, safeMessage);
  }

  return {
    timestamp: new Date(),
    sheet:
      input.sheetName ||
      (sheet && typeof sheet.getName === "function" ? sheet.getName() : ""),
    cell: input.cell || (row && col ? a1FromRowColCompat_(row, col) : ""),
    row: row || input.row || "",
    col: col || input.col || "",
    fml: fml,
    callsign: callsign,
    phone: phone,
    code: code,
    service: service,
    label: label,
    place: place,
    tasks: tasks,
    brDays: brDaysOut,
    message: message,
    date: date,
    reportDateStr: date,
    link: link,
  };
}
