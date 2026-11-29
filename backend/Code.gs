/*************************************************
 * SASCOFFE Orders & Loyalty backend v3 (Google Apps Script)
 *
 * What changed in v3 (Nov 29 2026):
 *  - New public read-only action "track": the customer types the order
 *    number on the site and gets ONLY the order status back
 *    (no phone, no name, no total, no other customer data).
 *
 * What changed in v2 (Nov 29 2026):
 *  - Points are awarded ONLY when staff confirms an order:
 *    staff sets the "status" column of the order row to "تم"
 *    in the Orders sheet, and the on-edit trigger awards the points.
 *    (installable trigger: run installTrigger once from the editor)
 *  - Rewards are given ONLY by staff: staff adds a row in the
 *    Redemptions sheet with the customer phone and the reward;
 *    points are deducted automatically if the balance covers it.
 *  - The public "redeem" action is disabled (staff only).
 *  - newOrder no longer awards points or consumes reward codes.
 *
 * Sheets layout (v2):
 *  Orders:      timestamp | orderNumber | phone | name | total | status | pointsAwarded | note
 *  Points:      phone | points | updated
 *  Redemptions: timestamp | phone | reward | status | note
 *  State:       key | value   (nextOrderNumber)
 *************************************************/

var FIRST_ORDER_NUMBER = 100;
var POINTS_PER_ORDER = 10;
var REWARDS = {
  discount10: { cost: 50,  label: "خصم 10%",        aliases: ["خصم 10%", "خصم", "10%", "10"] },
  freeDrink:  { cost: 100, label: "مشروب مجاني",     aliases: ["مشروب مجاني", "مشروب"] },
  gift:       { cost: 200, label: "هدية من الكافيه", aliases: ["هدية من الكافيه", "هدية", "هديه"] }
};

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function normPhone_(p) {
  var d = String(p || "").replace(/\D/g, "");
  if (d.indexOf("20") === 0 && d.length === 12) d = d.slice(2);
  if (d.length === 10 && d.charAt(0) === "1") d = "0" + d;
  return d;
}
function validPhone_(d) { return /^01[0125]\d{8}$/.test(d); }
function phoneCell_(p) { return "'" + p; } // force text so Sheets keeps the leading 0

function ss_() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty("SHEET_ID");
  var ss = null;
  if (id) {
    try { ss = SpreadsheetApp.openById(id); } catch (e) { ss = null; }
  }
  if (!ss) {
    ss = SpreadsheetApp.create("SASCOFFE Orders & Loyalty");
    props.setProperty("SHEET_ID", ss.getId());
    var orders = ss.getSheets()[0].setName("Orders");
    orders.appendRow(["timestamp", "orderNumber", "phone", "name", "total", "status", "pointsAwarded", "note"]);
    ss.insertSheet("Points").appendRow(["phone", "points", "updated"]);
    ss.insertSheet("Redemptions").appendRow(["timestamp", "phone", "reward", "status", "note"]);
    var state = ss.insertSheet("State");
    state.appendRow(["key", "value"]);
    state.appendRow(["nextOrderNumber", String(FIRST_ORDER_NUMBER)]);
    return ss;
  }
  migrateIfNeeded_(ss);
  return ss;
}

// One-time upgrade of the v1 sheet layout (rewardCode/code columns) to v2.
function migrateIfNeeded_(ss) {
  var orders = ss.getSheetByName("Orders");
  if (!orders) return;
  var header = orders.getRange(1, 1, 1, 8).getValues()[0];
  if (String(header[5]) === "status") return; // already v2
  if (String(header[5]) !== "rewardCode") return; // unknown layout, leave untouched
  var lastRow = orders.getLastRow();
  var old = lastRow > 1 ? orders.getRange(2, 1, lastRow - 1, 7).getValues() : [];
  orders.clearContents();
  orders.getRange(1, 1, 1, 8).setValues([["timestamp", "orderNumber", "phone", "name", "total", "status", "pointsAwarded", "note"]]);
  if (old.length) {
    // v1 already awarded points for these orders: mark them confirmed + awarded.
    var rows = old.map(function (r) {
      var note = [String(r[6] || ""), r[5] ? "reward: " + r[5] : ""].filter(Boolean).join(" | ");
      return [r[0], r[1], phoneCell_(normPhone_(r[2])), r[3], r[4], "تم", "نعم (نظام قديم)", note];
    });
    orders.getRange(2, 1, rows.length, 8).setValues(rows);
  }
  var red = ss.getSheetByName("Redemptions");
  if (!red) return;
  var rh = red.getRange(1, 1, 1, 6).getValues()[0];
  if (String(rh[3]) !== "code") return; // already v2 or unknown
  var rLast = red.getLastRow();
  var rold = rLast > 1 ? red.getRange(2, 1, rLast - 1, 6).getValues() : [];
  red.clearContents();
  red.getRange(1, 1, 1, 5).setValues([["timestamp", "phone", "reward", "status", "note"]]);
  if (rold.length) {
    var rrows = rold.map(function (r) {
      return [r[0], phoneCell_(normPhone_(r[1])), r[2], r[4] === "used" ? "✅ تم الاستخدام" : String(r[4] || ""), "code: " + r[3] + (r[5] ? " order #" + r[5] : "")];
    });
    red.getRange(2, 1, rrows.length, 5).setValues(rrows);
  }
}

function getPoints_(ss, phone) {
  var sh = ss.getSheetByName("Points");
  var vals = sh.getDataRange().getValues();
  for (var i = 1; i < vals.length; i++) {
    if (String(vals[i][0]) === phone) return { row: i + 1, points: Number(vals[i][1]) || 0 };
  }
  return { row: -1, points: 0 };
}
function setPoints_(ss, phone, pts) {
  var sh = ss.getSheetByName("Points");
  var cur = getPoints_(ss, phone);
  if (cur.row > 0) {
    sh.getRange(cur.row, 2).setValue(pts);
    sh.getRange(cur.row, 3).setValue(new Date());
  } else {
    sh.appendRow([phoneCell_(phone), pts, new Date()]);
  }
  return pts;
}

function resolveReward_(input) {
  var s = String(input || "").trim();
  for (var k in REWARDS) {
    if (s === k || s === REWARDS[k].label) return { id: k, cost: REWARDS[k].cost, label: REWARDS[k].label };
    for (var i = 0; i < REWARDS[k].aliases.length; i++) {
      if (s === REWARDS[k].aliases[i]) return { id: k, cost: REWARDS[k].cost, label: REWARDS[k].label };
    }
  }
  return null;
}

/***** Staff trigger: installable "on edit" trigger on the spreadsheet *****/
function onSpreadsheetEdit(e) {
  if (!e || !e.range || !e.source) return;
  if (e.range.getNumRows() !== 1 || e.range.getNumColumns() !== 1) return;
  var sh = e.range.getSheet();
  var row = e.range.getRow();
  var col = e.range.getColumn();
  if (row < 2) return;
  try {
    // --- Confirm an order: staff sets Orders!status (col F) to "تم" ---
    if (sh.getName() === "Orders" && col === 6) {
      var val = String(e.range.getValue()).trim();
      if (val !== "تم" && val !== "تم التأكيد" && val.toLowerCase() !== "confirmed") return;
      if (String(sh.getRange(row, 7).getValue()).trim()) return; // already awarded
      var phone = normPhone_(sh.getRange(row, 3).getValue());
      if (!validPhone_(phone)) { sh.getRange(row, 8).setValue("رقم موبايل غير صحيح — النقط لم تتحسب"); return; }
      var pts = getPoints_(e.source, phone).points + POINTS_PER_ORDER;
      setPoints_(e.source, phone, pts);
      sh.getRange(row, 7).setValue("نعم " + new Date().toLocaleString("ar-EG"));
      sh.getRange(row, 8).setValue("+" + POINTS_PER_ORDER + " نقطة → الرصيد: " + pts);
      return;
    }
    // --- Give a reward: staff adds phone (col B) + reward (col C) on a Redemptions row ---
    if (sh.getName() === "Redemptions" && (col === 2 || col === 3)) {
      if (String(sh.getRange(row, 4).getValue()).trim()) return; // already processed
      var rphone = normPhone_(sh.getRange(row, 2).getValue());
      var rewardIn = String(sh.getRange(row, 3).getValue()).trim();
      if (!rphone || !rewardIn) return; // wait until both cells are filled
      var r = resolveReward_(rewardIn);
      if (!r) { sh.getRange(row, 4).setValue("❌ مكافأة غير معروفة — اكتب: خصم 10% / مشروب مجاني / هدية"); return; }
      if (!validPhone_(rphone)) { sh.getRange(row, 4).setValue("❌ رقم موبايل غير صحيح"); return; }
      if (!sh.getRange(row, 1).getValue()) sh.getRange(row, 1).setValue(new Date());
      var cur = getPoints_(e.source, rphone).points;
      if (cur < r.cost) { sh.getRange(row, 4).setValue("❌ رصيد غير كافٍ (الرصيد: " + cur + ")"); return; }
      setPoints_(e.source, rphone, cur - r.cost);
      sh.getRange(row, 4).setValue("✅ تم الخصم");
      sh.getRange(row, 5).setValue("-" + r.cost + " نقطة (" + r.label + ") → الرصيد: " + (cur - r.cost));
      return;
    }
  } catch (err) { /* never block a staff edit */ }
}

var ORDER_STATUS = {
  pending:    "طلبك وصل الفرع — مستني تأكيد الموظف",
  confirmed:  "تم تأكيد طلبك ✅",
  preparing:  "طلبك بيتحضر دلوقتي",
  ready:      "طلبك جاهز للاستلام",
  delivering: "طلبك خرج للتوصيل",
  delivered:  "تم تسليم الطلب",
  cancelled:  "الطلب ملغي — كلمنا على واتساب لو محتاج توضيح",
  other:      "طلبك عند الفرع — كلمنا على واتساب لأي تفاصيل"
};

// Maps whatever staff typed in the Orders!status column to a status code.
function statusCode_(raw) {
  var s = String(raw || "").trim().toLowerCase().replace(/[\u064B-\u0652]/g, "");
  if (!s || s === "pending" || s === "قيد المراجعة" || s === "منتظر" || s === "لسه") return "pending";
  if (s.indexOf("ملغ") >= 0 || s.indexOf("cancel") >= 0) return "cancelled";
  if (s.indexOf("تسليم") >= 0 || s.indexOf("delivered") >= 0) return "delivered";
  if (s.indexOf("توصيل") >= 0 || s.indexOf("طريق") >= 0 || s.indexOf("shipping") >= 0) return "delivering";
  if (s.indexOf("جاهز") >= 0 || s.indexOf("ready") >= 0) return "ready";
  if (s.indexOf("تحضير") >= 0 || s.indexOf("بيتجهز") >= 0 || s.indexOf("prepar") >= 0) return "preparing";
  if (s.indexOf("تم") >= 0 || s.indexOf("confirm") >= 0 || s.indexOf("مؤكد") >= 0) return "confirmed";
  return "other";
}

// Public order tracking: returns status only. Never phone, name or total.
function trackOrder_(num) {
  var sh = ss_().getSheetByName("Orders");
  var last = sh.getLastRow();
  if (last < 2) return { ok: false, error: "not_found" };
  var vals = sh.getRange(2, 2, last - 1, 5).getValues(); // orderNumber | phone | name | total | status
  for (var i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0]).replace(/[^\d]/g, "") === String(num)) {
      var code = statusCode_(vals[i][4]);
      return { ok: true, orderNumber: Number(num), statusCode: code, statusLabel: ORDER_STATUS[code] || ORDER_STATUS.other };
    }
  }
  return { ok: false, error: "not_found" };
}

function doGet(e) {
  try {
    var a = (e && e.parameter && e.parameter.action) || "ping";
    if (a === "ping") return json_({ ok: true, service: "sascoffe-loyalty", version: 3, time: new Date().toISOString() });
    if (a === "track") {
      var onum = String(e.parameter.order || "").replace(/\D/g, "").slice(0, 8);
      if (!onum) return json_({ ok: false, error: "bad_order" });
      return json_(trackOrder_(onum));
    }
    if (a === "sheetinfo") return json_({ ok: true, sheetUrl: ss_().getUrl() });
    if (a === "points") {
      var phone = normPhone_(e.parameter.phone);
      if (!validPhone_(phone)) return json_({ ok: false, error: "bad_phone" });
      var ss = ss_();
      var pts = getPoints_(ss, phone).points;
      var rewards = {};
      for (var k in REWARDS) rewards[k] = { cost: REWARDS[k].cost, label: REWARDS[k].label, affordable: pts >= REWARDS[k].cost };
      return json_({ ok: true, phone: phone, points: pts, rewards: rewards });
    }
    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var body = {};
    try { body = JSON.parse(e.postData.contents || "{}"); } catch (pe) { return json_({ ok: false, error: "bad_json" }); }
    var ss = ss_();

    if (body.action === "newOrder") {
      var phone = normPhone_(body.phone);
      if (!validPhone_(phone)) return json_({ ok: false, error: "bad_phone" });
      var st = ss.getSheetByName("State");
      var next = Number(st.getRange(2, 2).getValue()) || FIRST_ORDER_NUMBER;
      st.getRange(2, 2).setValue(next + 1);
      // Order is recorded as pending. Points are awarded ONLY when staff
      // confirms the order (sets status to "تم" in the sheet).
      ss.getSheetByName("Orders").appendRow([new Date(), next, phoneCell_(phone), String(body.name || ""), Number(body.total) || 0, "pending", "", ""]);
      return json_({ ok: true, orderNumber: next, status: "pending", points: getPoints_(ss, phone).points });
    }

    if (body.action === "redeem") {
      // v2: rewards are given by staff only, from the Redemptions sheet.
      return json_({ ok: false, error: "staff_only" });
    }

    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

// Run once manually from the editor (select installTrigger -> Run) to install the staff on-edit trigger.
function installTrigger() {
  var ss = ss_();
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === "onSpreadsheetEdit") ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger("onSpreadsheetEdit").forSpreadsheet(ss).onEdit().create();
}
// Run once manually from the editor (select function -> Run) to wipe test data and restart numbering at 100.
function resetForLaunch() {
  var ss = ss_();
  ss.getSheetByName("State").getRange(2, 2).setValue(FIRST_ORDER_NUMBER);
  ["Orders", "Points", "Redemptions"].forEach(function (name) {
    var sh = ss.getSheetByName(name);
    if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
  });
}
