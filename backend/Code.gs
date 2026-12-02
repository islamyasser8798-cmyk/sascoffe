/*************************************************
 * SASCOFFE Orders & Loyalty backend v4 (Google Apps Script)
 *
 * v10 (Nov 30 2026): instant order alerts. Every new customer order fires a push
 *  notification (ntfy.sh) so staff hear it even with the dashboard closed/locked.
 *  Additive: if the push fails the order still goes through untouched.
 *
 * v4 (Nov 29 2026): private staff dashboard (Google login only, not on the
 *  public site), reservations logged to a Reservations sheet with a
 *  confirmation status, and the public phone-based balance lookup removed.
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
var REFERRER_POINTS = 50;          // v6: نقاط صاحب كود الإحالة بعد تأكيد طلب صاحبه
var REFERRAL_FRIEND_PERCENT = 10; // v6: خصم صاحب الكود على أول طلب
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
  bump_();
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
      confirmOrderRow_(e.source, sh, row);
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


/***** v4: staff access, reservations, dashboard *****/
var TZ = "Africa/Cairo";
function fmt_(d) {
  if (!d) return "";
  if (Object.prototype.toString.call(d) === "[object Date]") return Utilities.formatDate(d, TZ, "yyyy-MM-dd HH:mm");
  return String(d);
}
function fmtDate_(d) {
  if (Object.prototype.toString.call(d) === "[object Date]") return Utilities.formatDate(d, TZ, "yyyy-MM-dd");
  return String(d || "");
}
// Staff = the owner Google account plus optional STAFF_EMAILS (comma separated, Script Properties).
// The dashboard deployment runs as the signed-in user; the public deployment is anonymous, so
// Session.getActiveUser() is empty there and every staff call is refused.
var OWNER_EMAIL = "islamyasser8798@gmail.com";
function isGoogleStaff_() {
  try {
    var u = String(Session.getActiveUser().getEmail() || "").toLowerCase();
    if (!u) return false;
    if (u === OWNER_EMAIL) return true;
    var extra = String(PropertiesService.getScriptProperties().getProperty("STAFF_EMAILS") || "").toLowerCase().split(/[,\s]+/);
    return extra.indexOf(u) >= 0;
  } catch (e) { return false; }
}
// PIN_OK_ is set to true only inside one request, after a valid PIN session token was checked (see staffCall_).
var PIN_OK_ = false;
function isStaff_() { return PIN_OK_ === true || isGoogleStaff_(); }
function assertStaff_() { if (!isStaff_()) throw new Error("staff_only"); }

var RES_HEADER = ["timestamp", "id", "phone", "name", "match", "date", "time", "guests", "drinks", "notes", "status", "note"];
function resSheet_(ss) {
  var sh = ss.getSheetByName("Reservations");
  if (!sh) { sh = ss.insertSheet("Reservations"); sh.appendRow(RES_HEADER); }
  return sh;
}
function resCode_(raw) {
  var s = String(raw || "").trim();
  if (!s || s === "pending") return "pending";
  if (s.indexOf("ملغ") >= 0) return "cancelled";
  if (s.indexOf("حضر") >= 0) return "attended";
  if (s.indexOf("تأكيد") >= 0 || s.indexOf("تم") >= 0) return "confirmed";
  return "pending";
}
var RES_LABEL = { pending: "منتظر التأكيد", confirmed: "تم التأكيد", cancelled: "ملغي", attended: "حضر" };

function clip_(v, n) { return String(v == null ? "" : v).replace(/[\r\n]+/g, " ").slice(0, n); }
// Strip leading formula characters so customer text can never become a sheet formula.
function safeText_(v, n) { return clip_(v, n).replace(/^[=+\-@]+/, ""); }

function newReservation_(ss, body) {
  var sh = resSheet_(ss);
  var phone = normPhone_(body.phone);
  var id = "H" + (sh.getLastRow() + 99); // first reservation = H100
  sh.appendRow([new Date(), id, "'" + (phone || safeText_(body.phone, 20)), safeText_(body.name, 60), safeText_(body.match, 120),
    "'" + safeText_(body.date, 12), "'" + safeText_(body.time, 8), "'" + safeText_(body.guests, 4), safeText_(body.drinks, 200), safeText_(body.notes, 300), "pending", validPhone_(phone) ? "" : "رقم غير صحيح - راجعه"]);
  return id;
}

function confirmOrderRow_(ss, sh, row) {
  if (String(sh.getRange(row, 7).getValue()).trim()) return "already";
  var phone = normPhone_(sh.getRange(row, 3).getValue());
  if (!validPhone_(phone)) { sh.getRange(row, 8).setValue("رقم موبايل غير صحيح — النقط لم تتحسب"); return "badphone"; }
  var pts = getPoints_(ss, phone).points + POINTS_PER_ORDER;
  setPoints_(ss, phone, pts);
  sh.getRange(row, 7).setValue("نعم " + fmt_(new Date()));
  sh.getRange(row, 8).setValue("+" + POINTS_PER_ORDER + " نقطة → الرصيد: " + pts);
  try { awardReferral_(ss, String(sh.getRange(row, 2).getValue())); } catch (e) {} // v6: صاحب كود الإحالة
  return "awarded";
}

function processRedemption_(ss, rphone, rewardIn) {
  var r = resolveReward_(rewardIn);
  if (!r) return { ok: false, status: "❌ مكافأة غير معروفة", note: "" };
  if (!validPhone_(rphone)) return { ok: false, status: "❌ رقم موبايل غير صحيح", note: "" };
  var cur = getPoints_(ss, rphone).points;
  if (cur < r.cost) return { ok: false, status: "❌ رصيد غير كافٍ (الرصيد: " + cur + ")", note: "" };
  setPoints_(ss, rphone, cur - r.cost);
  return { ok: true, status: "✅ تم الخصم", note: "-" + r.cost + " نقطة (" + r.label + ") → الرصيد: " + (cur - r.cost) };
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { bump_(); lock.releaseLock(); }
}


// ---- v5: fast change detection (cache version) + cached dashboard data ----
function bump_() {
  try { var cc = CacheService.getScriptCache(); cc.put("ver", String(Date.now()), 21600); cc.remove("dd"); } catch (e) {}
}
function pulse_ver_() { var cc = CacheService.getScriptCache(); var v = cc.get("ver"); if (!v) { v = String(Date.now()); cc.put("ver", v, 21600); } return v; }
function pulse() {
  assertStaff_();
  var cc = CacheService.getScriptCache();
  var v = cc.get("ver");
  if (!v) { v = String(Date.now()); cc.put("ver", v, 21600); }
  return v;
}
function parseDetails_(raw) {
  try { var o = JSON.parse(String(raw || "")); return (o && typeof o === "object") ? o : null; } catch (e) { return null; }
}
function cleanDetails_(b) {
  var items = [];
  var src = Object.prototype.toString.call(b.items) === "[object Array]" ? b.items.slice(0, 60) : [];
  src.forEach(function (i) {
    if (!i) return;
    items.push({ n: clip_(i.n, 80), q: Math.max(0, Math.min(999, Number(i.q) || 0)), o: clip_(i.o, 120), p: Math.max(0, Math.min(100000, Number(i.p) || 0)) });
  });
  return JSON.stringify({ items: items, type: b.type === "delivery" ? "delivery" : "pickup", addr: clip_(b.addr, 300), pay: clip_(b.pay, 140) });
}

// ---- Functions called by the dashboard page (google.script.run). Staff only. ----
function dashData() {
  assertStaff_();
  var cc = CacheService.getScriptCache();
  var hit = cc.get("dd");
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var out = dashDataBuild_();
  try { var s = JSON.stringify(out); if (s.length < 95000) cc.put("dd", s, 300); } catch (e) {}
  return out;
}
function dashDataBuild_() {
  var ss = ss_();
  var now = new Date();
  var today = Utilities.formatDate(now, TZ, "yyyy-MM-dd");

  var osh = ss.getSheetByName("Orders"), orders = [];
  var ol = osh.getLastRow();
  if (ol > 1) {
    var ostart = Math.max(2, ol - 249);
    osh.getRange(ostart, 1, ol - ostart + 1, 9).getValues().forEach(function (r) {
      var code = statusCode_(r[5]);
      orders.push({ ts: (Object.prototype.toString.call(r[0]) === "[object Date]") ? r[0].getTime() : 0, d: parseDetails_(r[8]), time: fmt_(r[0]), day: fmtDate_(r[0]), number: r[1], phone: String(r[2]), name: String(r[3]), total: Number(r[4]) || 0,
        code: code, label: (code === "pending" ? "منتظر التأكيد" : String(r[5])), awarded: !!String(r[6]).trim(), note: String(r[7]) });
    });
  }
  orders.reverse();

  var rsh = resSheet_(ss), res = [];
  var rl = rsh.getLastRow();
  if (rl > 1) {
    var rstart = Math.max(2, rl - 249);
    rsh.getRange(rstart, 1, rl - rstart + 1, 12).getValues().forEach(function (r) {
      var code = resCode_(r[10]);
      res.push({ created: fmt_(r[0]), id: String(r[1]), phone: String(r[2]), name: String(r[3]), match: String(r[4]), date: fmtDate_(r[5]), time: (Object.prototype.toString.call(r[6]) === "[object Date]") ? Utilities.formatDate(r[6], "GMT+2", "HH:mm") : String(r[6]),
        guests: String(r[7]), drinks: String(r[8]), notes: String(r[9]), code: code, label: RES_LABEL[code], note: String(r[11]) });
    });
  }
  res.reverse();

  var psh = ss.getSheetByName("Points"), pts = [], pointsOut = 0;
  var pl = psh.getLastRow();
  if (pl > 1) {
    psh.getRange(2, 1, pl - 1, 3).getValues().forEach(function (r) {
      var p = Number(r[1]) || 0; pointsOut += p;
      pts.push({ phone: String(r[0]), points: p, updated: fmt_(r[2]) });
    });
  }
  pts.sort(function (a, b) { return b.points - a.points; });

  var dsh = ss.getSheetByName("Redemptions"), reds = [];
  var dl = dsh.getLastRow();
  if (dl > 1) {
    dsh.getRange(2, 1, dl - 1, 5).getValues().forEach(function (r) {
      reds.push({ time: fmt_(r[0]), phone: String(r[1]), reward: String(r[2]), status: String(r[3]), note: String(r[4]) });
    });
  }
  reds.reverse();

  var todayOrders = orders.filter(function (o) { return o.day === today && o.code !== "cancelled"; });
  var summary = {
    pendingOrders: orders.filter(function (o) { return o.code === "pending"; }).length,
    todayOrders: todayOrders.length,
    todayTotal: todayOrders.reduce(function (s, o) { return s + o.total; }, 0),
    pendingRes: res.filter(function (r) { return r.code === "pending"; }).length,
    upcomingRes: res.filter(function (r) { return r.code === "confirmed" && r.date >= today; }).length,
    customers: pts.length,
    pointsOut: pointsOut
  };
  return {
    now: fmt_(now), ver: pulse_ver_(), summary: summary,
    orders: orders.slice(0, 300), reservations: res.slice(0, 300), points: pts.slice(0, 500), redemptions: reds.slice(0, 60),
    rewards: Object.keys(REWARDS).map(function (k) { return { id: k, label: REWARDS[k].label, cost: REWARDS[k].cost }; })
  };
}

var ORDER_SET = { confirm: "تم", preparing: "جاري التحضير", ready: "جاهز", delivered: "تم التسليم", cancel: "ملغي" };
function setOrderStatus(orderNumber, action, extra) {
  assertStaff_();
  if (!ORDER_SET[action]) throw new Error("bad_status");
  return withLock_(function () {
    var ss = ss_(), sh = ss.getSheetByName("Orders");
    var last = sh.getLastRow();
    for (var i = last; i >= 2; i--) {
      if (String(sh.getRange(i, 2).getValue()) === String(orderNumber)) {
        sh.getRange(i, 6).setValue(ORDER_SET[action]);
        if (extra && typeof extra === "object" && action === "confirm") {
          var dd = parseDetails_(sh.getRange(i, 9).getValue()) || { type: "pickup", addr: "", pay: "" };
          var fee = Math.max(0, Math.min(100000, Number(extra.fee) || 0));
          var eta = clip_(extra.eta, 60);
          if (fee > 0) dd.fee = fee; else delete dd.fee;
          if (eta) dd.eta = eta; else delete dd.eta;
          sh.getRange(i, 9).setValue(JSON.stringify(dd));
        }
        var msg = "تم التحديث";
        if (action !== "cancel") {
          var res = confirmOrderRow_(ss, sh, i);
          if (res === "awarded") msg = "تم التأكيد وإضافة " + POINTS_PER_ORDER + " نقط";
          if (res === "badphone") msg = "تم، بس رقم الموبايل غلط فالنقط ما اتحسبتش";
        }
        return { ok: true, msg: msg };
      }
    }
    throw new Error("order_not_found");
  });
}


function editOrder(orderNumber, itemsJson) {
  assertStaff_();
  var items;
  try { items = JSON.parse(String(itemsJson || "[]")); } catch (e) { throw new Error("bad_items"); }
  var clean = cleanDetails_({ items: items });
  var parsed = JSON.parse(clean);
  var list = parsed.items.filter(function (i) { return i.q > 0 && i.n; });
  if (!list.length) throw new Error("no_items");
  var total = list.reduce(function (s, i) { return s + i.p * i.q; }, 0);
  return withLock_(function () {
    var ss = ss_(), sh = ss.getSheetByName("Orders");
    var last = sh.getLastRow();
    for (var i = last; i >= 2; i--) {
      if (String(sh.getRange(i, 2).getValue()) === String(orderNumber)) {
        var code = statusCode_(sh.getRange(i, 6).getValue());
        if (code === "cancelled" || code === "delivered") throw new Error("order_closed");
        var d = parseDetails_(sh.getRange(i, 9).getValue()) || { type: "pickup", addr: "", pay: "" };
        d.items = list; d.edited = true; d.editedAt = new Date().getTime();
        sh.getRange(i, 9).setValue(JSON.stringify(d));
        sh.getRange(i, 5).setValue(total);
        sh.getRange(i, 8).setValue("تم تعديل الطلب " + fmt_(new Date()));
        return { ok: true, msg: "تم تعديل الأوردر", total: total };
      }
    }
    throw new Error("order_not_found");
  });
}

var RES_SET = { confirm: "تم التأكيد", attended: "حضر", cancel: "ملغي" };
function setReservationStatus(id, action) {
  assertStaff_();
  if (!RES_SET[action]) throw new Error("bad_status");
  return withLock_(function () {
    var sh = resSheet_(ss_());
    var last = sh.getLastRow();
    for (var i = last; i >= 2; i--) {
      if (String(sh.getRange(i, 2).getValue()) === String(id)) {
        sh.getRange(i, 11).setValue(RES_SET[action]);
        return { ok: true, msg: "تم تحديث الحجز" };
      }
    }
    throw new Error("reservation_not_found");
  });
}

function staffRedeem(phoneIn, rewardId) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var phone = normPhone_(phoneIn);
    var r = processRedemption_(ss, phone, rewardId);
    ss.getSheetByName("Redemptions").appendRow([new Date(), "'" + phone, (resolveReward_(rewardId) || {}).label || String(rewardId), r.status, r.note]);
    return { ok: r.ok, msg: r.ok ? "تم خصم النقط وتسجيل المكافأة" : r.status };
  });
}

var DASH_HTML = "<!DOCTYPE html>\n<html lang=\"ar\" dir=\"rtl\"><head><meta charset=\"utf-8\">\n<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">\n<title>SASCOFFE | لوحة الموظفين</title>\n<style>\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nbody{margin:0;background:#12100e;color:#f4ece4;font-family:Tahoma,Arial,sans-serif;font-size:14px}\nheader{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:10px 14px;background:#1d1814;border-bottom:1px solid #3a2f26;position:sticky;top:0;z-index:20}\nheader h1{margin:0;font-size:17px;color:#f0a24a}header small{color:#9c8f84;display:block;font-size:11px}\n.hb{display:flex;gap:6px;align-items:center}\n#snd{border:0;border-radius:999px;padding:8px 12px;font-size:13px;font-weight:bold;cursor:pointer;background:#e8872a;color:#1a1008}\n#snd.on{background:#173a22;color:#7be09a}\nnav{display:flex;gap:6px;padding:8px 12px;overflow-x:auto;background:#17130f;position:sticky;top:55px;z-index:19}\nnav button{flex:none;background:#241d17;color:#d9cdc1;border:1px solid #3a2f26;border-radius:999px;padding:8px 14px;font-size:13px;cursor:pointer}\nnav button.on{background:#e8872a;color:#1a1008;border-color:#e8872a;font-weight:bold}\nnav i{font-style:normal;background:#ff5b3a;color:#fff;border-radius:999px;padding:1px 7px;margin-right:4px;font-size:11px}\nmain{padding:12px;max-width:1100px;margin:auto}\n#alarm{display:none;background:#ff5b3a;color:#fff;padding:12px 16px;font-weight:bold;font-size:15px;text-align:center;cursor:pointer;animation:fl 1s infinite;position:sticky;top:0;z-index:30}\n@keyframes fl{50%{background:#c0392b}}\n.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px}\n.card{background:#1d1814;border:1px solid #3a2f26;border-radius:14px;padding:12px}\n.card b{display:block;font-size:24px;color:#f0a24a;margin-top:2px}.card span{color:#b3a699;font-size:12px}\n.card.warn b{color:#ff7a59}\n.chips{display:flex;gap:6px;overflow-x:auto;margin:6px 0 10px;padding-bottom:2px}\n.chips button{flex:none;background:#241d17;color:#d9cdc1;border:1px solid #3a2f26;border-radius:10px;padding:6px 11px;font-size:12px;cursor:pointer}\n.chips button.on{background:#3a2a18;border-color:#e8872a;color:#f0a24a}\ninput,select{background:#241d17;color:#f4ece4;border:1px solid #3a2f26;border-radius:10px;padding:9px;font-size:14px}\ninput.s{width:100%}\n.tools{display:flex;gap:8px;margin:8px 0;flex-wrap:wrap}\n.list{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:10px}\n.oc{background:#1d1814;border:1px solid #3a2f26;border-radius:14px;padding:12px;display:flex;flex-direction:column;gap:6px}\n.oc.new{border-color:#ff7a59;box-shadow:0 0 0 2px #ff7a5955}\n.oc .top{display:flex;justify-content:space-between;align-items:center}\n.oc .n{font-size:20px;font-weight:bold;color:#f0a24a}\n.oc .meta{color:#9c8f84;font-size:12px}\n.oc .items{color:#d9cdc1;font-size:13px;line-height:1.6;max-height:4.8em;overflow:hidden}\n.oc .tot{font-size:16px;font-weight:bold}\n.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}\n.badge{display:inline-block;padding:3px 9px;border-radius:999px;font-size:12px;font-weight:bold}\n.pending{background:#4a3414;color:#ffc46b}.ok{background:#173a22;color:#7be09a}.bad{background:#46201c;color:#ff9b8a}.info{background:#1a3045;color:#8cc8ff}\n.btn{border:0;border-radius:10px;padding:9px 14px;font-size:13px;cursor:pointer;background:#e8872a;color:#1a1008;font-weight:bold}\n.btn.g{background:#2f261e;color:#e6d9cc;border:1px solid #4a3b2e}.btn.r{background:#5a2620;color:#ffd0c8}\n.btn:active{transform:scale(.97)}.btn:disabled{opacity:.5}\nh2{font-size:15px;margin:16px 0 8px;color:#f0a24a}\n.empty{color:#9c8f84;padding:24px;text-align:center}\n#msg{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);background:#e8872a;color:#1a1008;padding:10px 16px;border-radius:12px;font-weight:bold;display:none;z-index:99;max-width:90%}\n.num{direction:ltr;unicode-bidi:plaintext}a{color:#8cc8ff;text-decoration:none}\n.tw{overflow-x:auto;border-radius:12px;border:1px solid #3a2f26}\ntable{width:100%;border-collapse:collapse;background:#1d1814}th,td{padding:9px 8px;text-align:right;border-bottom:1px solid #2c241d}th{background:#241d17;color:#b3a699;font-size:12px;font-weight:normal}\n#ov{display:none;position:fixed;inset:0;background:#000b;z-index:50;overflow:auto;padding:14px}\n.inv{background:#fffdf8;color:#222;max-width:420px;margin:0 auto;border-radius:6px;padding:18px 16px;font-size:13px;position:relative}\n.inv h3{margin:0;text-align:center;font-size:20px;letter-spacing:1px}.inv .sub{text-align:center;color:#777;font-size:11px;margin-bottom:8px}\n.inv hr{border:0;border-top:1px dashed #aaa;margin:10px 0}\n.inv .kv{display:flex;justify-content:space-between;gap:8px;padding:2px 0}.inv .kv span:first-child{color:#777}\n.inv table{background:none;color:#222}.inv th{background:none;color:#777;border-bottom:1px solid #ccc}.inv td{border-bottom:1px dotted #ddd;padding:6px 4px}\n.inv .big{font-size:18px;font-weight:bold}\n.invb{max-width:420px;margin:10px auto;display:flex;gap:8px;justify-content:center}\n.ed{display:flex;align-items:center;gap:6px}.ed b{min-width:22px;text-align:center}.ed button{border:1px solid #bbb;background:#f3eee6;border-radius:6px;width:28px;height:28px;font-size:16px;cursor:pointer}\n.btn.wa{background:#1f8f4a;color:#fff;text-decoration:none;display:inline-block}\n@media print{body *{visibility:hidden}#ov,#ov *{visibility:visible}#ov{position:absolute;background:#fff;padding:0}.invb{display:none}}\n</style></head><body>\n<div id=\"alarm\" onclick=\"ackAlarm(true)\"></div>\n<header><div><h1>☕ SASCOFFE | لوحة الموظفين</h1><small id=\"upd\">...</small></div>\n<div class=\"hb\"><button id=\"snd\" onclick=\"toggleSound()\">🔕 فعّل الجرس</button><button class=\"btn g\" onclick=\"load(true)\">⟳</button></div></header>\n<nav id=\"nav\"></nav>\n<main id=\"main\"><div class=\"empty\">⏳ جاري التحميل...</div></main>\n<div id=\"ov\" onclick=\"if(event.target===this)closeInv()\"></div>\n<div id=\"msg\"></div>\n<script>\nvar D=null,TAB=\"home\",Q=\"\",OF=\"active\",RF=\"active\",VER=null,KNOWN=null,KNOWNR=null,ALARM=[],AC=null,SOUND=false,RING=null,BLINK=null,BUSY=false;\nvar TABS=[[\"home\",\"الرئيسية\"],[\"orders\",\"الأوردرات\"],[\"res\",\"الحجوزات\"],[\"loy\",\"النقط\"]];\nvar ST_AR={pending:\"جديد\",confirmed:\"مؤكد\",preparing:\"بيتحضر\",ready:\"جاهز\",delivering:\"في الطريق\",delivered:\"تم التسليم\",cancelled:\"ملغي\",other:\"أخرى\"};\nfunction esc(s){return String(s==null?\"\":s).replace(/[&<>\"']/g,function(c){return {\"&\":\"&amp;\",\"<\":\"&lt;\",\">\":\"&gt;\",'\"':\"&quot;\",\"'\":\"&#39;\"}[c]})}\nfunction $(i){return document.getElementById(i)}\nfunction toast(t){var m=$(\"msg\");m.textContent=t;m.style.display=\"block\";clearTimeout(toast.t);toast.t=setTimeout(function(){m.style.display=\"none\"},2600)}\n/* ---------- sound ---------- */\nfunction ctx(){if(!AC){var C=window.AudioContext||window.webkitAudioContext;if(C)AC=new C()}return AC}\nfunction strike(t,f,vol){var a=AC;[[1,1],[2.76,.5],[5.4,.25],[8.9,.1]].forEach(function(p){var o=a.createOscillator(),g=a.createGain();o.type=\"sine\";o.frequency.value=f*p[0];g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(vol*p[1],t+.01);g.gain.exponentialRampToValueAtTime(.0001,t+1.4/p[0]**.3);o.connect(g);g.connect(a.destination);o.start(t);o.stop(t+1.6)})}\nfunction bell(n){if(!SOUND||!AC)return;try{AC.resume();var t=AC.currentTime+.02;strike(t,880,.35);strike(t+.45,1175,.35);if(n>1){strike(t+1,880,.35);strike(t+1.45,1175,.35)}}catch(e){}}\nfunction chime(){if(!SOUND||!AC)return;try{AC.resume();var t=AC.currentTime+.02;strike(t,660,.25);strike(t+.3,880,.25)}catch(e){}}\nfunction toggleSound(){\n if(SOUND){SOUND=false;stopRing();$(\"snd\").className=\"\";$(\"snd\").textContent=\"🔕 فعّل الجرس\";return}\n var a=ctx();if(!a){toast(\"المتصفح لا يدعم الصوت\");return}\n a.resume();SOUND=true;$(\"snd\").className=\"on\";$(\"snd\").textContent=\"🔔 الجرس شغال\";\n try{var o=a.createOscillator(),g=a.createGain();g.gain.value=.0001;o.frequency.value=30;o.connect(g);g.connect(a.destination);o.start()}catch(e){}\n bell(1);toast(\"🔔 الجرس اتفعّل. سيب الصفحة مفتوحة\");if(ALARM.length)startRing()}\nfunction startRing(){if(RING)return;bell(2);RING=setInterval(function(){bell(2)},4500);if(!BLINK){var on=0;BLINK=setInterval(function(){on=!on;document.title=on?\"🔔 أوردر جديد!\":\"SASCOFFE | لوحة الموظفين\"},900)}}\nfunction stopRing(){clearInterval(RING);RING=null;clearInterval(BLINK);BLINK=null;document.title=\"SASCOFFE | لوحة الموظفين\"}\nfunction showAlarm(){var el=$(\"alarm\");if(!ALARM.length){el.style.display=\"none\";stopRing();return}\n el.style.display=\"block\";el.textContent=\"🔔 أوردر جديد \"+ALARM.map(function(n){return \"#\"+n}).join(\" \")+(SOUND?\" — اضغط لإيقاف الجرس\":\" — اضغط للعرض\");if(SOUND)startRing()}\nfunction ackAlarm(go){ALARM=[];showAlarm();if(go){TAB=\"orders\";OF=\"pending\";render()}}\nfunction detect(d){\n var cur={},curR={};d.orders.forEach(function(o){cur[o.number]=1});d.reservations.forEach(function(r){curR[r.id]=1});\n if(KNOWN===null){KNOWN=cur;KNOWNR=curR;ALARM=d.orders.filter(function(o){return o.code==\"pending\"}).map(function(o){return o.number}).slice(0,5);showAlarm();return}\n var nw=d.orders.filter(function(o){return !KNOWN[o.number]&&o.code==\"pending\"});\n nw.forEach(function(o){if(ALARM.indexOf(o.number)<0)ALARM.push(o.number)});\n var nr=d.reservations.filter(function(r){return !KNOWNR[r.id]&&r.code==\"pending\"});\n KNOWN=cur;KNOWNR=curR;\n ALARM=ALARM.filter(function(n){return d.orders.some(function(o){return o.number==n&&o.code==\"pending\"})});\n if(nw.length){toast(\"🔔 أوردر جديد #\"+nw[0].number);showAlarm()}else showAlarm();\n if(nr.length){toast(\"📅 حجز جديد من \"+nr[0].name);chime()}}\n/* ---------- data ---------- */\nfunction load(force){if(BUSY&&!force)return;BUSY=true;google.script.run.withSuccessHandler(function(d){BUSY=false;D=d;VER=d.ver;$(\"upd\").textContent=\"آخر تحديث: \"+d.now;detect(d);render()}).withFailureHandler(function(e){BUSY=false;if(!D)$(\"main\").innerHTML='<div class=\"empty\">تعذر التحميل: '+esc(e.message||e)+'</div>'}).dashData()}\nfunction poll(){google.script.run.withSuccessHandler(function(v){if(VER!==null&&v!==VER)load()}).withFailureHandler(function(){}).pulse()}\nvar TICK=0;setInterval(function(){TICK++;poll();if(TICK%10==0)load()},6000);\nfunction age(ts){if(!ts)return\"\";var m=Math.floor((Date.now()-ts)/60000);if(m<1)return\"دلوقتي\";if(m<60)return\"من \"+m+\" دقيقة\";var h=Math.floor(m/60);return h<24?\"من \"+h+\" ساعة\":\"من \"+Math.floor(h/24)+\" يوم\"}\nfunction act(fn,args,okmsg,opt){google.script.run.withSuccessHandler(function(r){toast(r&&r.msg?r.msg:okmsg);load(true)}).withFailureHandler(function(e){toast(\"خطأ: \"+(e.message||e));load(true)})[fn].apply(null,args);if(opt)opt()}\nfunction setO(n,s){var o=D.orders.filter(function(x){return x.number==n})[0];if(o){var m={confirm:\"confirmed\",preparing:\"preparing\",ready:\"ready\",delivered:\"delivered\",cancel:\"cancelled\"}[s];o.code=m;o.label=ST_AR[m];ALARM=ALARM.filter(function(x){return x!=n});showAlarm();render();if(OVO==n)openInv(n)}act(\"setOrderStatus\",[n,s],s==\"cancel\"?\"تم الإلغاء. اضغط 📲 لإبلاغ العميل\":\"تم التحديث\")}\nfunction setR(id,s){var r=D.reservations.filter(function(x){return x.id==id})[0];if(r){r.code={confirm:\"confirmed\",attended:\"attended\",cancel:\"cancelled\"}[s];r.label=ST_AR[r.code]||r.code;render()}act(\"setReservationStatus\",[id,s],\"تم تحديث الحجز\")}\n/* ---------- views ---------- */\nfunction nav(){$(\"nav\").innerHTML=TABS.map(function(t){var n=\"\";if(D){if(t[0]==\"orders\"&&D.summary.pendingOrders)n=\"<i>\"+D.summary.pendingOrders+\"</i>\";if(t[0]==\"res\"&&D.summary.pendingRes)n=\"<i>\"+D.summary.pendingRes+\"</i>\"}return '<button class=\"'+(TAB==t[0]?\"on\":\"\")+'\" onclick=\"go(\\''+t[0]+'\\')\">'+t[1]+n+'</button>'}).join(\"\")}\nfunction go(t){TAB=t;Q=\"\";window.scrollTo(0,0);render()}\nfunction badge(code,label){var c={pending:\"pending\",confirmed:\"ok\",attended:\"ok\",preparing:\"info\",ready:\"info\",delivering:\"info\",delivered:\"ok\",cancelled:\"bad\",other:\"pending\"}[code]||\"pending\";return '<span class=\"badge '+c+'\">'+esc(label||ST_AR[code])+'</span>'}\nfunction c(l,v,w){return '<div class=\"card'+(w?\" warn\":\"\")+'\"><span>'+l+'</span><b>'+esc(v)+'</b></div>'}\nfunction f(o){if(!Q)return true;return JSON.stringify(o).toLowerCase().indexOf(Q.toLowerCase())>=0}\nfunction search(ph){return '<div class=\"tools\"><input id=\"q\" class=\"s\" placeholder=\"'+ph+'\" value=\"'+esc(Q)+'\" oninput=\"Q=this.value;var p=this.selectionStart;render();var e=$(\\'q\\');e.focus();e.setSelectionRange(p,p)\"></div>'}\nfunction chips(list,cur,fn){return '<div class=\"chips\">'+list.map(function(x){return '<button class=\"'+(cur==x[0]?\"on\":\"\")+'\" onclick=\"'+fn+'(\\''+x[0]+'\\')\">'+x[1]+(x[2]!=null?\" (\"+x[2]+\")\":\"\")+'</button>'}).join(\"\")+'</div>'}\nfunction setOF(v){OF=v;render()}function setRF(v){RF=v;render()}\nfunction itemsLine(o){var it=o.d&&o.d.items;if(!it||!it.length)return '<span style=\"color:#9c8f84\">بدون تفاصيل أصناف</span>';return it.map(function(i){return esc(i.n)+\" ×\"+esc(i.q)}).join(\"، \")}\nfunction oCard(o){var b=\"\";var n=esc(o.number);\n if(o.code==\"pending\")b+='<button class=\"btn\" onclick=\"setO('+n+',\\'confirm\\')\">✔ تأكيد</button>';\n if(o.code==\"confirmed\")b+='<button class=\"btn\" onclick=\"setO('+n+',\\'preparing\\')\">بيتحضر</button>';\n if(o.code==\"preparing\")b+='<button class=\"btn\" onclick=\"setO('+n+',\\'ready\\')\">جاهز</button>';\n if(o.code==\"ready\"||o.code==\"confirmed\"||o.code==\"preparing\")b+='<button class=\"btn g\" onclick=\"setO('+n+',\\'delivered\\')\">تم التسليم</button>';\n b+='<button class=\"btn g\" onclick=\"openInv('+n+')\">🧾 الفاتورة</button>';\n var nk=noticeKind(o);if(nk)b+=waLink(o,nk[0],nk[1]);\n if(o.code!=\"cancelled\"&&o.code!=\"delivered\")b+='<button class=\"btn r\" onclick=\"if(confirm(\\'إلغاء الأوردر؟\\'))setO('+n+',\\'cancel\\')\">إلغاء</button>';\n var typ=o.d&&o.d.type?(o.d.type==\"delivery\"?\"🛵 توصيل\":\"🏪 استلام\"):\"\";\n return '<div class=\"oc'+(o.code==\"pending\"?\" new\":\"\")+'\"><div class=\"top\"><span class=\"n\">#'+n+'</span>'+badge(o.code,o.label)+'</div><div>'+esc(o.name)+' · <a class=\"num\" href=\"tel:'+esc(o.phone)+'\">'+esc(o.phone)+'</a></div><div class=\"meta\">'+esc(o.time)+' · '+age(o.ts)+(typ?' · '+typ:'')+'</div><div class=\"items\">'+itemsLine(o)+(o.d&&o.d.edited?' <span class=\"badge info\">معدّل</span>':'')+'</div><div class=\"tot\">'+esc(o.total)+' ج</div><div class=\"row\">'+b+'</div></div>'}\nfunction rCard(r){var b=\"\";var i=esc(r.id);\n if(r.code==\"pending\")b+='<button class=\"btn\" onclick=\"setR(\\''+i+'\\',\\'confirm\\')\">✔ تأكيد</button>';\n if(r.code==\"confirmed\")b+='<button class=\"btn g\" onclick=\"setR(\\''+i+'\\',\\'attended\\')\">حضر</button>';\n if(r.code==\"pending\"||r.code==\"confirmed\")b+='<button class=\"btn r\" onclick=\"if(confirm(\\'إلغاء الحجز؟\\'))setR(\\''+i+'\\',\\'cancel\\')\">إلغاء</button>';\n return '<div class=\"oc'+(r.code==\"pending\"?\" new\":\"\")+'\"><div class=\"top\"><span class=\"n\" style=\"font-size:16px\">'+i+'</span>'+badge(r.code,r.label)+'</div><div>'+esc(r.name)+' · <a class=\"num\" href=\"tel:'+esc(r.phone)+'\">'+esc(r.phone)+'</a></div><div>⚽ '+esc(r.match)+'</div><div class=\"meta\">📅 '+esc(r.date)+' · 🕒 '+esc(r.time)+' · 👥 '+esc(r.guests)+'</div><div class=\"items\">☕ '+esc(r.drinks)+(r.notes?'<br>📝 '+esc(r.notes):'')+'</div><div class=\"row\">'+b+'</div></div>'}\nfunction cnt(a,fn){return a.filter(fn).length}\nfunction render(){nav();if(!D)return;var h=\"\";\n if(TAB==\"home\"){var s=D.summary;h+='<div class=\"cards\">'+c(\"أوردرات جديدة\",s.pendingOrders,s.pendingOrders>0)+c(\"أوردرات النهارده\",s.todayOrders)+c(\"مبيعات النهارده (ج)\",s.todayTotal)+c(\"حجوزات جديدة\",s.pendingRes,s.pendingRes>0)+c(\"حجوزات جاية مؤكدة\",s.upcomingRes)+c(\"عملاء النقط\",s.customers)+'</div>';\n  var po=D.orders.filter(function(o){return o.code==\"pending\"}).slice(0,8),pr=D.reservations.filter(function(r){return r.code==\"pending\"}).slice(0,8);\n  h+='<h2>أوردرات جديدة</h2>'+(po.length?'<div class=\"list\">'+po.map(oCard).join(\"\")+'</div>':'<div class=\"empty\">مفيش أوردرات جديدة ✔</div>');\n  h+='<h2>حجوزات جديدة</h2>'+(pr.length?'<div class=\"list\">'+pr.map(rCard).join(\"\")+'</div>':'<div class=\"empty\">مفيش حجوزات جديدة ✔</div>')}\n if(TAB==\"orders\"){var A=D.orders;var act_=function(o){return o.code!=\"delivered\"&&o.code!=\"cancelled\"};\n  h+=chips([[\"pending\",\"جديد\",cnt(A,function(o){return o.code==\"pending\"})],[\"active\",\"شغّال\",cnt(A,act_)],[\"done\",\"تم\",cnt(A,function(o){return o.code==\"delivered\"})],[\"cancelled\",\"ملغي\",cnt(A,function(o){return o.code==\"cancelled\"})],[\"all\",\"الكل\",A.length]],OF,\"setOF\");\n  h+=search(\"ابحث برقم الأوردر أو الموبايل أو الاسم\");\n  var L=A.filter(function(o){return OF==\"all\"||(OF==\"pending\"&&o.code==\"pending\")||(OF==\"active\"&&act_(o))||(OF==\"done\"&&o.code==\"delivered\")||(OF==\"cancelled\"&&o.code==\"cancelled\")}).filter(f);\n  h+=L.length?'<div class=\"list\">'+L.map(oCard).join(\"\")+'</div>':'<div class=\"empty\">مفيش أوردرات هنا</div>'}\n if(TAB==\"res\"){var R=D.reservations;var ar=function(r){return r.code==\"pending\"||r.code==\"confirmed\"};\n  h+=chips([[\"pending\",\"جديد\",cnt(R,function(r){return r.code==\"pending\"})],[\"active\",\"شغّال\",cnt(R,ar)],[\"all\",\"الكل\",R.length]],RF,\"setRF\");\n  h+=search(\"ابحث بالاسم أو الموبايل أو الماتش\");\n  var LR=R.filter(function(r){return RF==\"all\"||(RF==\"pending\"&&r.code==\"pending\")||(RF==\"active\"&&ar(r))}).filter(f);\n  h+=LR.length?'<div class=\"list\">'+LR.map(rCard).join(\"\")+'</div>':'<div class=\"empty\">مفيش حجوزات هنا</div>'}\n if(TAB==\"loy\"){h+='<h2>إعطاء مكافأة لعميل</h2><div class=\"tools\"><input id=\"rp\" class=\"num\" placeholder=\"موبايل العميل 01xxxxxxxxx\" inputmode=\"numeric\"><select id=\"rr\">'+D.rewards.map(function(r){return '<option value=\"'+esc(r.id)+'\">'+esc(r.label)+' ('+r.cost+' نقطة)</option>'}).join(\"\")+'</select><button class=\"btn\" onclick=\"redeem()\">خصم النقط وتسجيل المكافأة</button></div>';\n  h+=search(\"ابحث بالموبايل\");h+='<div class=\"tw\"><table><tr><th>الموبايل</th><th>النقط</th><th>آخر تحديث</th></tr>'+(D.points.filter(f).map(function(p){return '<tr><td class=\"num\">'+esc(p.phone)+'</td><td><b>'+esc(p.points)+'</b></td><td>'+esc(p.updated)+'</td></tr>'}).join(\"\")||'<tr><td colspan=\"3\" class=\"empty\">مفيش عملاء لسه</td></tr>')+'</table></div>';\n  h+='<h2>آخر المكافآت</h2><div class=\"tw\"><table><tr><th>الوقت</th><th>الموبايل</th><th>المكافأة</th><th>الحالة</th></tr>'+(D.redemptions.map(function(r){return '<tr><td>'+esc(r.time)+'</td><td class=\"num\">'+esc(r.phone)+'</td><td>'+esc(r.reward)+'</td><td>'+esc(r.status)+'</td></tr>'}).join(\"\")||'<tr><td colspan=\"4\" class=\"empty\">مفيش مكافآت لسه</td></tr>')+'</table></div>'}\n var keep=document.activeElement&&document.activeElement.id==\"rp\"?$(\"rp\").value:null;\n $(\"main\").innerHTML=h;var q=$(\"q\");if(q&&document.activeElement===document.body){}\n if(keep!==null&&$(\"rp\"))$(\"rp\").value=keep}\nfunction redeem(){var p=$(\"rp\").value,r=$(\"rr\").value;if(!p)return toast(\"اكتب رقم الموبايل\");if(!confirm(\"تأكيد خصم النقط لـ \"+p+\" ؟\"))return;act(\"staffRedeem\",[p,r],\"تم\")}\n\n/* ---------- customer notice (WhatsApp, staff taps send) ---------- */\nfunction waPhone(p){var d=String(p||\"\").replace(/\\D/g,\"\");if(d.indexOf(\"20\")==0&&d.length==12)return d;if(d.charAt(0)==\"0\")d=d.slice(1);return \"20\"+d}\nfunction itemsTxt(o){var it=(o.d&&o.d.items)||[];return it.map(function(i){return \"• \"+i.n+\" ×\"+i.q+\" — \"+((Number(i.p)||0)*(Number(i.q)||0))+\" ج\"}).join(\"\\n\")}\nfunction waMsg(o,k){var n=o.name?(\"أهلاً \"+o.name):\"أهلاً بيك\";var id=\"رقم #\"+o.number;\n if(k==\"cancel\")return n+\" 🌿\\nبنعتذر، طلبك \"+id+\" من SASCOFFE اتلغى.\\nلو حابب تطلب تاني أو تستفسر إحنا في الخدمة ☕\";\n if(k==\"edit\")return n+\" ☕\\nطلبك \"+id+\" من SASCOFFE اتعدّل:\\n\"+itemsTxt(o)+\"\\nالإجمالي الجديد: \"+o.total+\" ج\\nلو فيه أي ملاحظة قولنا.\";\n if(k==\"ready\")return n+\" ☕\\nطلبك \"+id+\" من SASCOFFE جاهز ✅\";\n return n+\" ☕\\nطلبك \"+id+\" من SASCOFFE اتأكد وجاري تحضيره 👌\"}\nfunction waLink(o,k,label,cls){return '<a class=\"btn wa'+(cls?\" \"+cls:\"\")+'\" target=\"_blank\" rel=\"noopener\" href=\"https://wa.me/'+waPhone(o.phone)+'?text='+encodeURIComponent(waMsg(o,k))+'\">'+label+'</a>'}\nfunction noticeKind(o){if(o.code==\"cancelled\")return[\"cancel\",\"📲 إبلاغ بالإلغاء\"];if(o.code==\"ready\")return[\"ready\",\"📲 إبلاغ: جاهز\"];if(o.d&&o.d.edited&&(o.code!=\"pending\"||true)&&o.code!=\"delivered\")return[\"edit\",\"📲 إبلاغ بالتعديل\"];if(o.code==\"confirmed\"||o.code==\"preparing\")return[\"confirm\",\"📲 إبلاغ بالتأكيد\"];return null}\n/* ---------- edit order ---------- */\nvar EDIT=null;\nfunction startEdit(n){var o=D.orders.filter(function(x){return x.number==n})[0];if(!o||!o.d||!o.d.items||!o.d.items.length)return toast(\"الأوردر ده من غير تفاصيل أصناف، مينفعش يتعدل\");EDIT={n:n,items:o.d.items.map(function(i){return {n:i.n,q:Number(i.q)||1,o:i.o||\"\",p:Number(i.p)||0}})};openInv(n)}\nfunction eq(idx,d){var i=EDIT.items[idx];i.q=Math.max(0,Math.min(99,i.q+d));openInv(EDIT.n)}\nfunction cancelEdit(){EDIT=null;openInv(OVO)}\nfunction saveEdit(){var items=EDIT.items.filter(function(i){return i.q>0});if(!items.length)return toast(\"لازم يفضل صنف واحد. لو عايز تلغي الأوردر اضغط إلغاء\");\n var n=EDIT.n;var o=D.orders.filter(function(x){return x.number==n})[0];var tot=items.reduce(function(s,i){return s+i.p*i.q},0);\n if(!confirm(\"حفظ التعديل؟ الإجمالي الجديد \"+tot+\" ج\"))return;\n o.d.items=items;o.d.edited=true;o.total=tot;EDIT=null;render();openInv(n);\n act(\"editOrder\",[n,JSON.stringify(items)],\"تم تعديل الأوردر. اضغط 📲 لإبلاغ العميل\")}\n/* ---------- invoice ---------- */\nvar OVO=null;\nfunction openInv(n){var o=D.orders.filter(function(x){return x.number==n})[0];if(!o)return;OVO=n;var d=o.d||{};var ed=EDIT&&EDIT.n==n;var it=ed?EDIT.items:(d.items||[]);var sum=0;\n var rows=it.map(function(i,ix){var line=(Number(i.p)||0)*(Number(i.q)||0);sum+=line;var qc=ed?'<div class=\"ed\"><button onclick=\"eq('+ix+',-1)\">−</button><b>'+esc(i.q)+'</b><button onclick=\"eq('+ix+',1)\">+</button></div>':esc(i.q);return '<tr><td>'+esc(i.n)+(i.o?'<br><small style=\"color:#777\">'+esc(i.o)+'</small>':'')+'</td><td style=\"text-align:center\">'+qc+'</td><td style=\"text-align:center\">'+esc(i.p)+'</td><td style=\"text-align:left\">'+line+'</td></tr>'}).join(\"\");\n var canEdit=o.code!=\"cancelled\"&&o.code!=\"delivered\";\n var h='<div class=\"inv\"><h3>☕ SASCOFFE</h3><div class=\"sub\">فاتورة طلب'+(d.edited?' (معدّل)':'')+'</div><hr>'+\n '<div class=\"kv\"><span>رقم الطلب</span><b>#'+esc(o.number)+'</b></div><div class=\"kv\"><span>التاريخ</span><span>'+esc(o.time)+'</span></div>'+\n '<div class=\"kv\"><span>العميل</span><span>'+esc(o.name)+'</span></div><div class=\"kv\"><span>الموبايل</span><span class=\"num\">'+esc(o.phone)+'</span></div>'+\n (d.type?'<div class=\"kv\"><span>نوع الطلب</span><span>'+(d.type==\"delivery\"?\"توصيل\":\"استلام من الفرع\")+'</span></div>':'')+\n (d.addr?'<div class=\"kv\"><span>'+(d.type==\"delivery\"?\"العنوان\":\"طاولة/ملاحظة\")+'</span><span style=\"text-align:left\">'+esc(d.addr)+'</span></div>':'')+\n (d.pay?'<div class=\"kv\"><span>الدفع</span><span style=\"text-align:left\">'+esc(d.pay)+'</span></div>':'')+\n '<div class=\"kv\"><span>الحالة</span><span>'+esc(o.label)+'</span></div><hr>'+\n (it.length?'<table><tr><th style=\"text-align:right\">الصنف</th><th>الكمية</th><th>السعر</th><th style=\"text-align:left\">الإجمالي</th></tr>'+rows+'</table><div class=\"kv\" style=\"margin-top:6px\"><span>مجموع الأصناف</span><span>'+sum+' ج</span></div>':'<div class=\"empty\" style=\"color:#777;padding:8px\">تفاصيل الأصناف غير متاحة (طلب قبل التحديث)</div>')+\n '<hr><div class=\"kv big\"><span>الإجمالي</span><span>'+(ed?sum:esc(o.total))+' ج</span></div>'+(o.awarded?'<div class=\"kv\"><span>نقط الولاء</span><span>✅ اتحسبت</span></div>':'')+\n '<hr><div class=\"sub\">شكراً لزيارتكم SASCOFFE</div></div><div class=\"invb\">';\n if(ed)h+='<button class=\"btn\" onclick=\"saveEdit()\">💾 حفظ التعديل</button><button class=\"btn g\" onclick=\"cancelEdit()\">رجوع</button>';\n else{var nk=noticeKind(o);\n  if(o.code==\"pending\")h+='<button class=\"btn\" onclick=\"setO('+esc(o.number)+',\\'confirm\\')\">✔ تأكيد</button>';\n  if(canEdit)h+='<button class=\"btn g\" onclick=\"startEdit('+esc(o.number)+')\">✏️ تعديل</button>';\n  if(nk)h+=waLink(o,nk[0],nk[1]);\n  h+='<button class=\"btn g\" onclick=\"try{window.print()}catch(e){toast(\\'الطباعة غير متاحة\\')}\">🖨 طباعة</button><button class=\"btn g\" onclick=\"closeInv()\">إغلاق</button>'}\n h+='</div>';\n $(\"ov\").innerHTML=h;$(\"ov\").style.display=\"block\"}\nfunction closeInv(){OVO=null;EDIT=null;$(\"ov\").style.display=\"none\"}\nload();\n</script></body></html>\n";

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
  var vals = sh.getRange(2, 2, last - 1, 8).getValues(); // orderNumber | phone | name | total | status
  for (var i = vals.length - 1; i >= 0; i--) {
    if (String(vals[i][0]).replace(/[^\d]/g, "") === String(num)) {
      var code = statusCode_(vals[i][4]);
      var dd = parseDetails_(vals[i][7]);
      return { ok: true, orderNumber: Number(num), statusCode: code, statusLabel: ORDER_STATUS[code] || ORDER_STATUS.other, edited: !!(dd && dd.edited) };
    }
  }
  return { ok: false, error: "not_found" };
}


// ---- v7: PIN login for the staff dashboard (installable app on any device) ----
// The PIN is never stored: only a salted, iterated SHA-256 hash (script properties PIN_SALT / PIN_HASH).
// The PIN is set by the owner Google account only (setPin, page ?action=setpin on the Google-login deployment).
// Wrong PINs: 5 failures lock logins for 15 minutes. Sessions: random token, only its hash is stored, 30 days, max 8 devices.
var PIN_FAIL_MAX = 5, PIN_LOCK_MS = 15 * 60 * 1000, SESS_TTL_MS = 30 * 24 * 3600 * 1000, SESS_MAX = 8;
function sha_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8).map(function (b) { return ("0" + (b & 255).toString(16)).slice(-2); }).join("");
}
function pinHash_(pin, salt) { var h = salt + ":" + pin; for (var i = 0; i < 2000; i++) h = sha_(h + salt); return h; }
function rnd_() { return (Utilities.getUuid() + Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ""); }
function sameStr_(a, b) { a = String(a); b = String(b); if (a.length !== b.length) return false; var r = 0; for (var i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
function getJson_(k, d) { try { var v = PropertiesService.getScriptProperties().getProperty(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } }
function putJson_(k, v) { PropertiesService.getScriptProperties().setProperty(k, JSON.stringify(v)); }

function setPin(pin) {
  if (!isGoogleStaff_()) throw new Error("staff_only");
  pin = String(pin || "");
  if (!/^\d{6,12}$/.test(pin)) return { ok: false, error: "pin_must_be_6_to_12_digits" };
  return withLock_(function () {
    var p = PropertiesService.getScriptProperties();
    var salt = rnd_();
    p.setProperty("PIN_SALT", salt);
    p.setProperty("PIN_HASH", pinHash_(pin, salt));
    p.deleteProperty("PIN_STATE");
    p.deleteProperty("PIN_SESSIONS"); // changing the PIN signs out every device
    return { ok: true };
  });
}
function pinStatus() { if (!isGoogleStaff_()) throw new Error("staff_only"); return { hasPin: !!PropertiesService.getScriptProperties().getProperty("PIN_HASH"), sessions: getJson_("PIN_SESSIONS", []).length }; }
function revokeAllSessions() { if (!isGoogleStaff_()) throw new Error("staff_only"); PropertiesService.getScriptProperties().deleteProperty("PIN_SESSIONS"); return { ok: true }; }

function pinLogin_(pin) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var p = PropertiesService.getScriptProperties();
    var hash = p.getProperty("PIN_HASH"), salt = p.getProperty("PIN_SALT");
    if (!hash || !salt) return { ok: false, error: "no_pin" };
    var now = Date.now();
    var st = getJson_("PIN_STATE", { fails: 0, lockUntil: 0 });
    if (st.lockUntil && now < st.lockUntil) return { ok: false, error: "locked", retryMin: Math.ceil((st.lockUntil - now) / 60000) };
    pin = String(pin || "").slice(0, 64);
    if (sameStr_(pinHash_(pin, salt), hash)) {
      putJson_("PIN_STATE", { fails: 0, lockUntil: 0 });
      var tok = rnd_();
      var list = getJson_("PIN_SESSIONS", []).filter(function (s) { return s.exp > now; });
      list.push({ h: sha_(tok), exp: now + SESS_TTL_MS });
      while (list.length > SESS_MAX) list.shift();
      putJson_("PIN_SESSIONS", list);
      return { ok: true, token: tok };
    }
    st.fails = (st.fails || 0) + 1;
    if (st.fails >= PIN_FAIL_MAX) { st.fails = 0; st.lockUntil = now + PIN_LOCK_MS; putJson_("PIN_STATE", st); return { ok: false, error: "locked", retryMin: Math.ceil(PIN_LOCK_MS / 60000) }; }
    putJson_("PIN_STATE", st);
    return { ok: false, error: "wrong", left: PIN_FAIL_MAX - st.fails };
  } finally { lock.releaseLock(); }
}
function tokenOk_(tok) {
  tok = String(tok || "");
  if (tok.length < 40 || tok.length > 128) return false;
  var h = sha_(tok), now = Date.now();
  return getJson_("PIN_SESSIONS", []).some(function (s) { return s.exp > now && sameStr_(s.h, h); });
}
function staffLogout_(tok) {
  var lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { var h = sha_(String(tok || "")); putJson_("PIN_SESSIONS", getJson_("PIN_SESSIONS", []).filter(function (s) { return s.h !== h; })); } finally { lock.releaseLock(); }
  return { ok: true };
}
function staffCall_(body) {
  if (!tokenOk_(body.token)) return { ok: false, error: "bad_token" };
  var a = Array.isArray(body.args) ? body.args : [];
  PIN_OK_ = true;
  try {
    var r;
    switch (String(body.fn)) {
      case "dashData": r = dashData(); break;
      case "pulse": r = pulse(); break;
      case "setOrderStatus": r = setOrderStatus(a[0], a[1], a[2]); break;
      case "editOrder": r = editOrder(a[0], a[1]); break;
      case "setReservationStatus": r = setReservationStatus(a[0], a[1]); break;
      case "staffRedeem": r = staffRedeem(a[0], a[1]); break;
      // v7: POS / الكاشير
      case "posData": r = posData(); break;
      case "posSale": r = posSale(a[0]); break;
      case "posVoid": r = posVoid(a[0], a[1]); break;
      case "posRecent": r = posRecent(a[0]); break;
      case "posSaleGet": r = posSaleGet(a[0]); break;
      case "posShiftOpen": r = posShiftOpen(a[0]); break;
      case "posShiftClose": r = posShiftClose(a[0], a[1]); break;
      case "posReport": r = posReport(a[0], a[1]); break;
      case "posStockList": r = posStockList(); break;
      case "posStockSave": r = posStockSave(a[0]); break;
      case "posStockAdjust": r = posStockAdjust(a[0], a[1], a[2]); break;
      case "posRecipeGet": r = posRecipeGet(a[0]); break;
      case "posRecipeSave": r = posRecipeSave(a[0], a[1], a[2]); break;
      case "posCatalogSave": r = posCatalogSave(a[0]); break;
      case "posCatalogGet": r = posCatalogGet(); break;
      case "posRedeem": r = posRedeem(a[0], a[1]); break;
      case "posPoints": r = posPoints(a[0]); break;
      case "posSettingsSet": r = posSettingsSet(a[0]); break;
      case "posCleanTest": r = posCleanTest(); break;
      case "posPurgeSale": r = posPurgeSale(a[0]); break;
      // v10: تنبيهات الموبايل
      case "posPushInfo": r = posPushInfo(); break;
      case "posPushEnable": r = posPushEnable(); break;
      case "posPushDisable": r = posPushDisable(); break;
      case "posPushTest": r = posPushTest(); break;
      case "posPurgeOrder": r = posPurgeOrder(a[0]); break;
      default: return { ok: false, error: "unknown_fn" };
    }
    return { ok: true, result: r === undefined ? null : r };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  } finally { PIN_OK_ = false; }
}
function handleStaff_(body) {
  try {
    if (body.action === "pinLogin") return json_(pinLogin_(body.pin));
    if (body.action === "staffLogout") return json_(staffLogout_(body.token));
    return json_(staffCall_(body));
  } catch (err) { return json_({ ok: false, error: String(err) }); }
}
var SETPIN_HTML = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font-family:Arial,sans-serif;padding:24px;max-width:360px;margin:auto}input,button{font-size:18px;padding:10px;width:100%;margin:6px 0;box-sizing:border-box}</style></head><body><h3>SASCOFFE dashboard PIN</h3><input id="p1" type="password" inputmode="numeric" autocomplete="new-password" placeholder="PIN (6-12 digits)"><input id="p2" type="password" inputmode="numeric" autocomplete="new-password" placeholder="Repeat PIN"><button id="go">Save PIN</button><div id="r"></div><script>document.getElementById("go").onclick=function(){var a=document.getElementById("p1").value,b=document.getElementById("p2").value,r=document.getElementById("r");if(a!==b){r.textContent="PINs do not match";return}r.textContent="...";google.script.run.withSuccessHandler(function(x){r.textContent=x.ok?"PIN saved":"Error: "+x.error;if(x.ok){document.getElementById("p1").value="";document.getElementById("p2").value=""}}).withFailureHandler(function(e){r.textContent="Error: "+e.message}).setPin(a)}</script></body></html>`;

function doGet(e) {
  try {
    var a = (e && e.parameter && e.parameter.action) || "";
    if (a === "setpin") {
      if (!isGoogleStaff_()) return json_({ ok: false, error: "staff_only" });
      return HtmlService.createHtmlOutput(SETPIN_HTML).setTitle("PIN").addMetaTag("viewport", "width=device-width, initial-scale=1");
    }
    if (a === "") {
      // Staff opening the private deployment get the dashboard; anonymous visitors only get a ping.
      if (isStaff_()) return HtmlService.createHtmlOutput(DASH_HTML).setTitle("SASCOFFE | لوحة الموظفين").addMetaTag("viewport", "width=device-width, initial-scale=1").setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
      a = "ping";
    }
    if (a === "ping") return json_({ ok: true, service: "sascoffe-loyalty", version: 12, time: new Date().toISOString() });
    if (a === "track") {
      var onum = String(e.parameter.order || "").replace(/\D/g, "").slice(0, 8);
      if (!onum) return json_({ ok: false, error: "bad_order" });
      return json_(trackOrder_(onum));
    }
    if (a === "reviews") return json_(publicReviews_(ss_()));
    if (a === "best") return json_(publicBest_(ss_()));
        if (a === "seats") return json_(publicSeats_());
    if (a === "sheetinfo") return !isStaff_() ? json_({ ok: false, error: "staff_only" }) : json_({ ok: true, sheetUrl: ss_().getUrl() });
    if (a === "points") {
      if (!isStaff_()) return json_({ ok: false, error: "staff_only" }); // v4: no public balance lookup by phone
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
  try {
    var b0 = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    if (b0.action === "pinLogin" || b0.action === "staffCall" || b0.action === "staffLogout") return handleStaff_(b0);
  } catch (pe0) {}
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
      var osh_ = ss.getSheetByName("Orders"); if (!osh_.getRange(1, 9).getValue()) osh_.getRange(1, 9).setValue("details");
      var det_ = cleanDetails_(body);
      osh_.appendRow([new Date(), next, phoneCell_(phone), String(body.name || ""), Number(body.total) || 0, "pending", "", "", det_]);
      var refRec = recordReferral_(ss, next, phone, body.referral);
      notifyNewOrder_(next, phone, String(body.name || ""), Number(body.total) || 0, det_); // v10: instant alert, never throws
      return json_({ ok: true, orderNumber: next, status: "pending", points: getPoints_(ss, phone).points, referral: refRec ? refRec.status : "" });
    }

    if (body.action === "newReservation") {
      var rid = newReservation_(ss, body);
      return json_({ ok: true, id: rid, status: "pending" });
    }

    if (body.action === "addReview") return json_(addReview_(ss, body));
    if (body.action === "refCode") return json_(refCodeAction_(ss, body));
    if (body.action === "refCheck") return json_(refCheck_(ss, body));

    if (body.action === "redeem") {
      // v2: rewards are given by staff only, from the Redemptions sheet.
      return json_({ ok: false, error: "staff_only" });
    }

    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    bump_();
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




// Public, aggregate-only seat counts per match. No names, no phones.
function publicSeats_() {
  var ss = ss_();
  var sh = resSheet_(ss);
  var last = sh.getLastRow();
  var counts = {};
  var today = Utilities.formatDate(new Date(), "Africa/Cairo", "yyyy-MM-dd");
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, 12).getValues();
    for (var i = 0; i < vals.length; i++) {
      var r = vals[i];
      var date = String(r[5] || "").replace(/[^0-9-]/g, "").slice(0, 10);
      var match = String(r[4] || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
      var st = String(r[10] || "").replace(/^\s+|\s+$/g, "").toLowerCase();
      var guests = Number(String(r[7] || "").replace(/[^0-9]/g, "")) || 0;
      if (!match || !date || date < today) continue;
      if (st.indexOf("cancel") === 0 || st.indexOf("\u0645\u0644\u063a") === 0) continue;
      var k = date + "|" + match;
      counts[k] = (counts[k] || 0) + guests;
    }
  }
  return { ok: true, counts: counts, asOf: new Date().toISOString() };
}



/*************************************************
 * v6 (growth features, additive) — reviews, best sellers, referral codes.
 *
 * New sheets (created on first use, nothing existing is touched):
 *  Reviews:   timestamp | orderNumber | phone | name | rating | comment | status
 *             status = visible (4-5 نجوم، بينشر على طول) / pending (1-3، مستني موافقة) / hidden
 *  Referrals: timestamp | orderNumber | friendPhone | code | referrerPhone | status | note
 *             status = pending / awarded / (staff يعدلها لو عايز يلغيها)
 *  RefCodes:  code | phone | created
 *
 * New read-only public actions: reviews, best (both aggregate, no phones out).
 * New POST actions: addReview, refCode, refCheck.
 * newOrder now records the referral code (if any) in Referrals.
 * confirmOrderRow_ awards the referrer 50 points once, guarded by the Referrals status cell,
 * so the existing 10-point award path is untouched.
 *************************************************/

function sheetOrCreate_(ss, name, header) {
  var sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.appendRow(header);
  return sh;
}
function reviewsSheet_(ss) { return sheetOrCreate_(ss, "Reviews", ["timestamp", "orderNumber", "phone", "name", "rating", "comment", "status"]); }
function referralsSheet_(ss) { return sheetOrCreate_(ss, "Referrals", ["timestamp", "orderNumber", "friendPhone", "code", "referrerPhone", "status", "note"]); }
function refCodesSheet_(ss) { return sheetOrCreate_(ss, "RefCodes", ["code", "phone", "created"]); }

// ---------- التقييمات ----------
function publicReviews_(ss) {
  var cc = CacheService.getScriptCache();
  var hit = cc.get("rv");
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var sh = reviewsSheet_(ss);
  var out = [];
  var last = sh.getLastRow();
  if (last > 1) {
    var vals = sh.getRange(2, 1, last - 1, 7).getValues();
    for (var i = vals.length - 1; i >= 0 && out.length < 40; i--) {
      var r = vals[i];
      if (String(r[6] || "").trim().toLowerCase() !== "visible") continue;
      var rating = Math.round(Number(r[4]) || 0);
      if (rating < 1 || rating > 5) continue;
      out.push({ name: clip_(r[3], 40), rating: rating, comment: clip_(r[5], 240), date: fmtDate_(r[0]) });
    }
  }
  var res = { ok: true, count: out.length, reviews: out };
  try { cc.put("rv", JSON.stringify(res), 300); } catch (e) {}
  return res;
}

function addReview_(ss, b) {
  var order = String(b.order || "").replace(/\D/g, "").slice(0, 8);
  var phone = normPhone_(b.phone);
  var rating = Math.round(Number(b.rating) || 0);
  if (!order) return { ok: false, error: "bad_order" };
  if (!validPhone_(phone)) return { ok: false, error: "bad_phone" };
  if (rating < 1 || rating > 5) return { ok: false, error: "bad_rating" };
  // لازم يكون طلب حقيقي بنفس رقم الموبايل — مفيش تقييمات من غير طلب
  var osh = ss.getSheetByName("Orders");
  var found = false, orderName = "";
  var ol = osh.getLastRow();
  if (ol > 1) {
    var ov = osh.getRange(2, 1, ol - 1, 4).getValues();
    for (var i = 0; i < ov.length; i++) {
      if (String(ov[i][1]) === order && normPhone_(ov[i][2]) === phone) { found = true; orderName = String(ov[i][3] || ""); break; }
    }
  }
  if (!found) return { ok: false, error: "order_not_found" };
  var sh = reviewsSheet_(ss);
  var last = sh.getLastRow();
  if (last > 1) {
    var rv = sh.getRange(2, 2, last - 1, 1).getValues();
    for (var j = 0; j < rv.length; j++) if (String(rv[j][0]) === order) return { ok: false, error: "already" };
  }
  var name = clip_(b.name, 40) || clip_(orderName, 40);
  var status = rating >= 4 ? "visible" : "pending";
  sh.appendRow([new Date(), order, phoneCell_(phone), safeText_(name, 40), rating, safeText_(b.comment, 240), status]);
  try { CacheService.getScriptCache().remove("rv"); } catch (e) {}
  return { ok: true, status: status };
}

// ---------- الأكثر مبيعاً: من أوردرات حقيقية بس (مفيش أرقام مزوّقة) ----------
function publicBest_(ss) {
  var cc = CacheService.getScriptCache();
  var hit = cc.get("bs");
  if (hit) { try { return JSON.parse(hit); } catch (e) {} }
  var sh = ss.getSheetByName("Orders");
  var counts = {}, orderCount = 0;
  var last = sh.getLastRow();
  if (last > 1) {
    var start = Math.max(2, last - 400);
    var vals = sh.getRange(start, 1, last - start + 1, 9).getValues();
    for (var i = 0; i < vals.length; i++) {
      var st = String(vals[i][5] || "").trim();
      if (st === "ملغي" || st.toLowerCase() === "cancelled") continue;
      var d = parseDetails_(vals[i][8]);
      if (!d || !d.items) continue;
      orderCount++;
      for (var k = 0; k < d.items.length; k++) {
        var nm = String(d.items[k].n || "").replace(/\s+/g, " ").replace(/^\s+|\s+$/g, "");
        var q = Number(d.items[k].q) || 0;
        if (!nm || q <= 0) continue;
        counts[nm] = (counts[nm] || 0) + q;
      }
    }
  }
  var arr = [];
  for (var key in counts) if (counts.hasOwnProperty(key)) arr.push({ n: key, q: counts[key] });
  arr.sort(function (a, b) { return b.q - a.q; });
  var res = { ok: true, orders: orderCount, items: arr.slice(0, 8) };
  try { cc.put("bs", JSON.stringify(res), 600); } catch (e) {}
  return res;
}

// ---------- كود الإحالة ----------
function codeFor_(ss, phone) {
  var sh = refCodesSheet_(ss);
  var last = sh.getLastRow();
  var vals = last > 1 ? sh.getRange(2, 1, last - 1, 2).getValues() : [];
  var used = {};
  for (var i = 0; i < vals.length; i++) {
    if (normPhone_(vals[i][1]) === phone) return String(vals[i][0]).toUpperCase();
    used[String(vals[i][0]).toUpperCase()] = true;
  }
  var cand = "SC" + phone.slice(-4);
  if (used[cand]) {
    var h = 0;
    for (var c = 0; c < phone.length; c++) h = (h * 31 + phone.charCodeAt(c)) % 10000;
    for (var t = 0; t < 10000; t++) {
      var cc2 = "SC" + ("000" + ((h + t) % 10000)).slice(-4);
      if (!used[cc2]) { cand = cc2; break; }
    }
  }
  sh.appendRow([cand, phoneCell_(phone), new Date()]);
  return cand;
}

function findReferrerByCode_(ss, code) {
  var sh = refCodesSheet_(ss);
  var last = sh.getLastRow();
  if (last < 2) return null;
  var vals = sh.getRange(2, 1, last - 1, 2).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).toUpperCase() === code) return normPhone_(vals[i][1]);
  }
  return null;
}

function countOrders_(ss, phone) {
  var sh = ss.getSheetByName("Orders");
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, 3, last - 1, 1).getValues();
  var n = 0;
  for (var i = 0; i < vals.length; i++) if (normPhone_(vals[i][0]) === phone) n++;
  return n;
}

function referralUsedBy_(ss, phone) {
  var sh = referralsSheet_(ss);
  var last = sh.getLastRow();
  if (last < 2) return false;
  var vals = sh.getRange(2, 3, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (normPhone_(vals[i][0]) === phone) return true;
  return false;
}

function refCheck_(ss, b) {
  var code = String(b.code || "").trim().toUpperCase();
  var phone = normPhone_(b.phone);
  if (!/^SC\d{4}$/.test(code)) return { ok: true, valid: false, reason: "bad_code" };
  if (!validPhone_(phone)) return { ok: true, valid: false, reason: "bad_phone" };
  var referrer = findReferrerByCode_(ss, code);
  if (!referrer) return { ok: true, valid: false, reason: "unknown_code" };
  if (referrer === phone) return { ok: true, valid: false, reason: "own_code" };
  if (referralUsedBy_(ss, phone)) return { ok: true, valid: false, reason: "used_before" };
  if (countOrders_(ss, phone) > 0) return { ok: true, valid: false, reason: "not_first" };
  return { ok: true, valid: true, percent: REFERRAL_FRIEND_PERCENT, referrerPoints: REFERRER_POINTS };
}

function refCodeAction_(ss, b) {
  var phone = normPhone_(b.phone);
  if (!validPhone_(phone)) return { ok: false, error: "bad_phone" };
  return { ok: true, code: codeFor_(ss, phone) };
}

// بيسجل كود الإحالة على الطلب. الخصم بيتطبق على الموقع، والنقط بتتحسب
// لصاحب الكود بس لما الموظف يأكد الطلب.
function recordReferral_(ss, orderNumber, friendPhone, codeIn) {
  var code = String(codeIn || "").trim().toUpperCase();
  if (!code) return null;
  if (!/^SC\d{4}$/.test(code)) return { status: "bad_code" };
  var referrer = findReferrerByCode_(ss, code);
  if (!referrer) return { status: "unknown_code" };
  if (referrer === friendPhone) return { status: "own_code" };
  if (referralUsedBy_(ss, friendPhone)) return { status: "used_before" };
  if (countOrders_(ss, friendPhone) > 1) return { status: "not_first" }; // الطلب الحالي هو الأول؟
  var sh = referralsSheet_(ss);
  sh.appendRow([new Date(), String(orderNumber), phoneCell_(friendPhone), code, phoneCell_(referrer), "pending", ""]);
  return { status: "pending" };
}

// بتتنادى من confirmOrderRow_ بعد نقاط الطلب. الخانة status هي الحارس:
// لو مش "pending" مفيش أي نقاط بتتضاف تاني.
function awardReferral_(ss, orderNumber) {
  var sh = referralsSheet_(ss);
  var last = sh.getLastRow();
  if (last < 2) return "none";
  var vals = sh.getRange(2, 1, last - 1, 7).getValues();
  for (var i = 0; i < vals.length; i++) {
    if (String(vals[i][1]) !== String(orderNumber)) continue;
    var row = i + 2;
    if (String(vals[i][5] || "").trim().toLowerCase() !== "pending") return "skip";
    var referrer = normPhone_(vals[i][4]);
    if (!validPhone_(referrer)) { sh.getRange(row, 6).setValue("bad_phone"); return "bad_phone"; }
    var pts = getPoints_(ss, referrer).points + REFERRER_POINTS;
    setPoints_(ss, referrer, pts);
    sh.getRange(row, 6).setValue("awarded");
    sh.getRange(row, 7).setValue("+" + REFERRER_POINTS + " نقطة → الرصيد: " + pts + " (" + fmt_(new Date()) + ")");
    return "awarded";
  }
  return "none";
}

/*************************************************
 * v7 (Nov 30 2026) - POS / كاشير SASCOFFE
 *
 * إضافي بالكامل: لا يغيّر أي سلوك قديم.
 *  - بيع داخل الكافيه + توصيل من الكاشير، مع طرق دفع (كاش/فودافون/إنستابي/محفظة/فيزا)
 *  - أرقام فواتير مستقلة (كاشير #1، #2 ...) منفصلة عن أرقام أوردرات الموقع
 *  - النقط: الكاشير هو الموظف اللي أكّد الدفع، فبتتضاف فوراً لرقم العميل
 *  - المخزون: خصم مكوّنات كل صنف حسب وصفة، وتنبيه للمخزون القليل
 *  - الورديات: فتح/قفل بدرج نقدية + تقرير وردية
 *  - التقارير: مبيعات حسب القناة/طريقة الدفع/الصنف/الساعة + أوردرات الموقع
 *
 * شيتات جديدة: POS_Sales, POS_Stock, POS_Recipes, POS_StockMoves, POS_Shifts,
 *               POS_Catalog, POS_Settings
 *************************************************/

var POS_SALE_HEADER = ["timestamp", "saleId", "num", "channel", "phone", "name", "items", "subtotal", "discount", "total", "pay", "shift", "status", "points", "note", "cid"];
var POS_STOCK_HEADER = ["sku", "name", "unit", "qty", "min", "cost", "updated"];
var POS_RECIPE_HEADER = ["productId", "productName", "sku", "qtyPerUnit", "updated"];
var POS_MOVES_HEADER = ["timestamp", "sku", "delta", "reason", "ref", "note"];
var POS_SHIFT_HEADER = ["shiftId", "openedAt", "closedAt", "openCash", "closeCash", "cashSales", "orders", "note"];
var POS_CAT_HEADER = ["id", "name", "category", "price", "emoji", "active", "sort"];
var POS_SETTINGS_HEADER = ["key", "value"];
var POS_POINTS_PER_SALE = POINTS_PER_ORDER;
var POS_PAY = { cash: "كاش", vodafone: "فودافون كاش", instapay: "إنستابي", wallet: "محفظة", card: "فيزا" };

function posSheet_(ss, name, header) { return sheetOrCreate_(ss, name, header); }

function posSetting_(ss, key, def) {
  var sh = posSheet_(ss, "POS_Settings", POS_SETTINGS_HEADER);
  var last = sh.getLastRow();
  if (last > 1) {
    var v = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < v.length; i++) if (String(v[i][0]) === key) return v[i][1];
  }
  return def;
}
function posSetSetting_(ss, key, val) {
  var sh = posSheet_(ss, "POS_Settings", POS_SETTINGS_HEADER);
  var last = sh.getLastRow();
  if (last > 1) {
    var v = sh.getRange(2, 1, last - 1, 2).getValues();
    for (var i = 0; i < v.length; i++) {
      if (String(v[i][0]) === key) { sh.getRange(i + 2, 2).setValue(val); return val; }
    }
  }
  sh.appendRow([key, val]);
  return val;
}

function posOpenShift_(ss) {
  var sh = posSheet_(ss, "POS_Shifts", POS_SHIFT_HEADER);
  var last = sh.getLastRow();
  if (last < 2) return null;
  var v = sh.getRange(2, 1, last - 1, 8).getValues();
  for (var i = v.length - 1; i >= 0; i--) {
    if (!String(v[i][2]).trim()) return { row: i + 2, id: String(v[i][0]), opened: fmt_(v[i][1]), openCash: Number(v[i][3]) || 0 };
  }
  return null;
}

function posNextNum_() {
  var p = PropertiesService.getScriptProperties();
  var n = Number(p.getProperty("POS_SEQ")) || 1;
  p.setProperty("POS_SEQ", String(n + 1));
  return n;
}

function posSales_(ss, limit) {
  var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
  var last = sh.getLastRow();
  if (last < 2) return [];
  var start = Math.max(2, last - (limit || 400) + 1);
  var vals = sh.getRange(start, 1, last - start + 1, 16).getValues();
  var out = [];
  for (var i = 0; i < vals.length; i++) {
    var r = vals[i];
    out.push({
      row: start + i, ts: (Object.prototype.toString.call(r[0]) === "[object Date]") ? r[0].getTime() : 0,
      saleId: String(r[1]), num: Number(r[2]) || 0, channel: String(r[3]), phone: String(r[4]), name: String(r[5]),
      items: parseDetails_(r[6]), subtotal: Number(r[7]) || 0, discount: Number(r[8]) || 0, total: Number(r[9]) || 0,
      pay: String(r[10]), shift: String(r[11]), status: String(r[12]) || "paid", points: Number(r[13]) || 0,
      note: String(r[14]), cid: String(r[15]), day: fmtDate_(r[0]), time: fmt_(r[0])
    });
  }
  return out;
}

function posCleanItems_(src) {
  var out = [];
  var arr = Object.prototype.toString.call(src) === "[object Array]" ? src.slice(0, 80) : [];
  arr.forEach(function (i) {
    if (!i) return;
    var q = Math.max(0, Math.min(999, Number(i.q) || 0));
    if (!q) return;
    out.push({
      id: String(i.id == null ? "" : i.id).slice(0, 24),
      n: clip_(i.n, 80),
      q: q,
      p: Math.max(0, Math.min(100000, Number(i.p) || 0)),
      o: clip_(i.o, 60)
    });
  });
  return out;
}

function posStockMap_(ss) {
  var sh = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
  var out = {};
  var last = sh.getLastRow();
  if (last > 1) {
    var v = sh.getRange(2, 1, last - 1, 7).getValues();
    for (var i = 0; i < v.length; i++) {
      var sku = String(v[i][0]).trim();
      if (!sku) continue;
      out[sku] = { row: i + 2, sku: sku, name: String(v[i][1]), unit: String(v[i][2]), qty: Number(v[i][3]) || 0, min: Number(v[i][4]) || 0, cost: Number(v[i][5]) || 0 };
    }
  }
  return out;
}

function posRecipeMap_(ss) {
  var sh = posSheet_(ss, "POS_Recipes", POS_RECIPE_HEADER);
  var map = {};
  var last = sh.getLastRow();
  if (last > 1) {
    var v = sh.getRange(2, 1, last - 1, 4).getValues();
    for (var i = 0; i < v.length; i++) {
      var pid = String(v[i][0]).trim(), sku = String(v[i][2]).trim(), q = Number(v[i][3]) || 0;
      if (!pid || !sku || q <= 0) continue;
      if (!map[pid]) map[pid] = [];
      map[pid].push({ sku: sku, q: q });
    }
  }
  return map;
}

// need: {sku: qty} ; sign=1 يخصم، sign=-1 يرجّع
function posApplyStock_(ss, need, ref, reason, sign) {
  var stock = posStockMap_(ss);
  var sh = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
  var moves = posSheet_(ss, "POS_StockMoves", POS_MOVES_HEADER);
  var lows = [];
  Object.keys(need).forEach(function (sku) {
    var qty = Math.round(need[sku] * 1000) / 1000;
    if (!qty) return;
    var s = stock[sku];
    if (!s) {
      moves.appendRow([new Date(), sku, -sign * qty, reason, ref, "الصنف مش متسجل في المخزون"]);
      return;
    }
    var delta = -sign * qty;
    var nq = Math.round((s.qty + delta) * 1000) / 1000;
    sh.getRange(s.row, 4).setValue(nq);
    sh.getRange(s.row, 7).setValue(new Date());
    moves.appendRow([new Date(), sku, delta, reason, ref, ""]);
    if (nq <= s.min) lows.push({ sku: sku, name: s.name, qty: nq, min: s.min, unit: s.unit });
  });
  return lows;
}

function posNeed_(ss, items) {
  var rec = posRecipeMap_(ss);
  var need = {};
  (items || []).forEach(function (i) {
    var lines = rec[String(i.id)];
    if (!lines) return;
    lines.forEach(function (l) {
      need[l.sku] = (need[l.sku] || 0) + l.q * i.q;
    });
  });
  return need;
}

function posLowStock_(ss) {
  var stock = posStockMap_(ss);
  var out = [];
  Object.keys(stock).forEach(function (k) {
    var s = stock[k];
    if (s.qty <= s.min) out.push({ sku: s.sku, name: s.name, qty: s.qty, min: s.min, unit: s.unit, cost: s.cost });
  });
  out.sort(function (a, b) { return (a.qty - a.min) - (b.qty - b.min); });
  return out;
}

function posSaleOut_(s) {
  return {
    saleId: s.saleId, num: s.num, channel: s.channel, phone: s.phone, name: s.name, items: (s.items && s.items.items) || [],
    subtotal: s.subtotal, discount: s.discount, total: s.total, pay: s.pay, payLabel: POS_PAY[s.pay] || s.pay,
    status: s.status, points: s.points, note: s.note, time: s.time, day: s.day,
    addr: (s.items && s.items.addr) || "", table: (s.items && s.items.table) || ""
  };
}

// ---------- بيانات الشاشة ----------
function posData() {
  assertStaff_();
  var ss = ss_();
  var today = Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
  var open = posOpenShift_(ss);
  var all = posSales_(ss, 300);
  var todays = all.filter(function (s) { return s.day === today && s.status !== "void"; });
  var sum = function (arr) { return Math.round(arr.reduce(function (a, s) { return a + s.total; }, 0) * 100) / 100; };
  var shiftSales = open ? todays.filter(function (s) { return s.shift === open.id; }) : [];
  return {
    now: fmt_(new Date()), ver: pulse_ver_(),
    today: {
      orders: todays.length, total: sum(todays),
      cafe: sum(todays.filter(function (s) { return s.channel === "cafe"; })),
      delivery: sum(todays.filter(function (s) { return s.channel === "delivery"; })),
      cash: sum(todays.filter(function (s) { return s.pay === "cash"; }))
    },
    shift: open ? { id: open.id, opened: open.opened, openCash: open.openCash, orders: shiftSales.length, total: sum(shiftSales), cash: sum(shiftSales.filter(function (s) { return s.pay === "cash"; })) } : null,
    recent: all.slice(-25).reverse().map(posSaleOut_),
    lowStock: posLowStock_(ss).slice(0, 20),
    payLabels: POS_PAY,
    deliveryFee: Number(posSetting_(ss, "deliveryFee", 0)) || 0,
    rewards: Object.keys(REWARDS).map(function (k) { return { id: k, label: REWARDS[k].label, cost: REWARDS[k].cost }; })
  };
}

function posRecent(limit) {
  assertStaff_();
  return posSales_(ss_(), Math.min(300, Number(limit) || 60)).reverse().map(posSaleOut_);
}

function posSaleGet(saleId) {
  assertStaff_();
  var s = posSales_(ss_(), 800).filter(function (x) { return x.saleId === String(saleId); })[0];
  if (!s) throw new Error("sale_not_found");
  return posSaleOut_(s);
}

// ---------- بيع ----------
function posSale(b) {
  assertStaff_();
  b = b || {};
  return withLock_(function () {
    var ss = ss_();
    var cid = clip_(b.cid, 60);
    if (cid) {
      var prev = posSales_(ss, 400).filter(function (s) { return s.cid === cid; })[0];
      if (prev) return { ok: true, dup: true, sale: posSaleOut_(prev), lowStock: [] };
    }
    var items = posCleanItems_(b.items);
    if (!items.length) throw new Error("no_items");
    var channel = (b.channel === "delivery") ? "delivery" : "cafe";
    var subtotal = items.reduce(function (s, i) { return s + i.p * i.q; }, 0);
    var discount = Math.max(0, Math.min(subtotal, Number(b.discount) || 0));
    var fee = (channel === "delivery") ? Math.max(0, Number(b.deliveryFee == null ? posSetting_(ss, "deliveryFee", 0) : b.deliveryFee) || 0) : 0;
    var total = Math.round((subtotal - discount + fee) * 100) / 100;
    var phone = normPhone_(b.phone || "");
    if (!validPhone_(phone)) phone = "";
    var pay = POS_PAY[String(b.pay)] ? String(b.pay) : "cash";
    var num = posNextNum_();
    var saleId = "P" + num + "-" + rnd_().slice(0, 8);
    var open = posOpenShift_(ss);
    var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
    var details = { items: items, addr: clip_(b.addr || "", 300), table: clip_(b.table || "", 20), fee: fee, reward: clip_(b.reward || "", 40) };
    sh.appendRow([new Date(), saleId, num, channel, phone ? phoneCell_(phone) : "", safeText_(b.name || "", 60), JSON.stringify(details), subtotal, discount, total, pay, open ? open.id : "", "paid", "", safeText_(b.note || "", 200), cid]);
    var row = sh.getLastRow();
    var lows = posApplyStock_(ss, posNeed_(ss, items), "#" + num, "sale", 1);
    var pts = 0;
    if (phone) {
      var cur = getPoints_(ss, phone).points;
      pts = POS_POINTS_PER_SALE;
      setPoints_(ss, phone, cur + pts);
      sh.getRange(row, 14).setValue(pts);
    }
    return {
      ok: true, dup: false,
      sale: { saleId: saleId, num: num, channel: channel, phone: phone, name: clip_(b.name || "", 60), items: items, subtotal: subtotal, discount: discount, fee: fee, total: total, pay: pay, payLabel: POS_PAY[pay], points: pts, time: fmt_(new Date()), day: Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd"), addr: details.addr, table: details.table },
      lowStock: lows
    };
  });
}

function posVoid(saleId, reason) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
    var s = posSales_(ss, 1000).filter(function (x) { return x.saleId === String(saleId); })[0];
    if (!s) throw new Error("sale_not_found");
    if (s.status === "void") return { ok: true, msg: "الفاتورة ملغية بالفعل" };
    sh.getRange(s.row, 13).setValue("void");
    sh.getRange(s.row, 15).setValue(clip_((s.note ? s.note + " | " : "") + "إلغاء: " + (reason || ""), 200));
    var items = (s.items && s.items.items) || [];
    posApplyStock_(ss, posNeed_(ss, items), "#" + s.num, "void", -1);
    if (s.phone && s.points) {
      var cur = getPoints_(ss, s.phone).points;
      setPoints_(ss, s.phone, Math.max(0, cur - s.points));
    }
    return { ok: true, msg: "تم إلغاء الفاتورة #" + s.num };
  });
}

// ---------- الوردية ----------
function posShiftOpen(openCash) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var open = posOpenShift_(ss);
    if (open) return { ok: true, already: true, shift: { id: open.id, opened: open.opened, openCash: open.openCash } };
    var sh = posSheet_(ss, "POS_Shifts", POS_SHIFT_HEADER);
    var id = "S" + Utilities.formatDate(new Date(), TZ, "yyMMdd") + "-" + String(posNextNum_());
    sh.appendRow([id, new Date(), "", Math.max(0, Number(openCash) || 0), "", 0, 0, ""]);
    return { ok: true, already: false, shift: { id: id, opened: fmt_(new Date()), openCash: Math.max(0, Number(openCash) || 0) } };
  });
}

function posPaySplit_(sales) {
  var out = {};
  sales.forEach(function (s) { out[s.pay] = Math.round(((out[s.pay] || 0) + s.total) * 100) / 100; });
  return out;
}

function posShiftClose(closeCash, note) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var open = posOpenShift_(ss);
    if (!open) return { ok: false, error: "no_open_shift" };
    var sales = posSales_(ss, 800).filter(function (s) { return s.shift === open.id && s.status !== "void"; });
    var total = sales.reduce(function (a, s) { return a + s.total; }, 0);
    var cash = sales.filter(function (s) { return s.pay === "cash"; }).reduce(function (a, s) { return a + s.total; }, 0);
    var counted = Math.max(0, Number(closeCash) || 0);
    var expected = Math.round((open.openCash + cash) * 100) / 100;
    var sh = posSheet_(ss, "POS_Shifts", POS_SHIFT_HEADER);
    sh.getRange(open.row, 3).setValue(new Date());
    sh.getRange(open.row, 5).setValue(counted);
    sh.getRange(open.row, 6).setValue(Math.round(cash * 100) / 100);
    sh.getRange(open.row, 7).setValue(sales.length);
    sh.getRange(open.row, 8).setValue(clip_(note || "", 200));
    return {
      ok: true,
      summary: { id: open.id, orders: sales.length, total: Math.round(total * 100) / 100, cash: Math.round(cash * 100) / 100, openCash: open.openCash, expected: expected, counted: counted, diff: Math.round((counted - expected) * 100) / 100, byPay: posPaySplit_(sales) }
    };
  });
}

// ---------- تقارير ----------
function posReport(from, to) {
  assertStaff_();
  var ss = ss_();
  var d1 = String(from || "").slice(0, 10) || Utilities.formatDate(new Date(), TZ, "yyyy-MM-dd");
  var d2 = String(to || "").slice(0, 10) || d1;
  var sales = posSales_(ss, 3000).filter(function (s) { return s.status !== "void" && s.day >= d1 && s.day <= d2; });

  var osh = ss.getSheetByName("Orders"), site = [];
  var ol = osh ? osh.getLastRow() : 0;
  if (ol > 1) {
    var start = Math.max(2, ol - 1200);
    osh.getRange(start, 1, ol - start + 1, 9).getValues().forEach(function (r) {
      var day = fmtDate_(r[0]);
      if (day < d1 || day > d2) return;
      var code = statusCode_(r[5]);
      if (code === "cancelled") return;
      site.push({ day: day, total: Number(r[4]) || 0, type: (parseDetails_(r[8]) || {}).type || "pickup", code: code });
    });
  }

  var byDay = {}, top = {}, hours = [];
  for (var h = 0; h < 24; h++) hours.push({ h: h, total: 0, orders: 0 });
  sales.forEach(function (s) {
    var b = byDay[s.day] || (byDay[s.day] = { day: s.day, cafe: 0, delivery: 0, site: 0, total: 0, orders: 0, discount: 0 });
    b[s.channel] = Math.round((b[s.channel] + s.total) * 100) / 100;
    b.total = Math.round((b.total + s.total) * 100) / 100;
    b.discount = Math.round((b.discount + s.discount) * 100) / 100;
    b.orders++;
    var hr = s.ts ? Number(Utilities.formatDate(new Date(s.ts), TZ, "H")) : 0;
    if (hours[hr]) { hours[hr].total = Math.round((hours[hr].total + s.total) * 100) / 100; hours[hr].orders++; }
    ((s.items && s.items.items) || []).forEach(function (i) {
      var k = i.n || "؟";
      var t = top[k] || (top[k] = { n: k, q: 0, rev: 0 });
      t.q += i.q; t.rev = Math.round((t.rev + i.q * i.p) * 100) / 100;
    });
  });
  site.forEach(function (o) {
    var b = byDay[o.day] || (byDay[o.day] = { day: o.day, cafe: 0, delivery: 0, site: 0, total: 0, orders: 0, discount: 0 });
    b.site = Math.round((b.site + o.total) * 100) / 100;
    b.total = Math.round((b.total + o.total) * 100) / 100;
    b.orders++;
  });
  var days = Object.keys(byDay).sort().map(function (k) { return byDay[k]; });
  var tot = function (f) { return Math.round(days.reduce(function (a, d) { return a + d[f]; }, 0) * 100) / 100; };
  var topArr = Object.keys(top).map(function (k) { return top[k]; }).sort(function (a, b) { return b.q - a.q; }).slice(0, 15);
  var nOrders = days.reduce(function (a, d) { return a + d.orders; }, 0);
  return {
    from: d1, to: d2,
    totals: {
      orders: nOrders, gross: tot("total"), cafe: tot("cafe"), delivery: tot("delivery"), site: tot("site"),
      discount: tot("discount"), avg: nOrders ? Math.round(tot("total") / nOrders) : 0,
      pointsGiven: sales.reduce(function (a, s) { return a + (s.points || 0); }, 0)
    },
    byPay: posPaySplit_(sales),
    days: days, hours: hours, top: topArr
  };
}

// ---------- المخزون ----------
function posStockList() {
  assertStaff_();
  var ss = ss_();
  var stock = posStockMap_(ss);
  var rec = posRecipeMap_(ss);
  var usedBy = {};
  Object.keys(rec).forEach(function (pid) {
    rec[pid].forEach(function (l) { (usedBy[l.sku] = usedBy[l.sku] || []).push(pid); });
  });
  var arr = Object.keys(stock).map(function (k) {
    var s = stock[k];
    return { sku: s.sku, name: s.name, unit: s.unit, qty: s.qty, min: s.min, cost: s.cost, low: s.qty <= s.min, usedIn: (usedBy[s.sku] || []).length };
  });
  arr.sort(function (a, b) { return (a.qty - a.min) - (b.qty - b.min); });
  return { items: arr, low: arr.filter(function (x) { return x.low; }).length };
}

function posStockSave(rows) {
  assertStaff_();
  var arr = Object.prototype.toString.call(rows) === "[object Array]" ? rows.slice(0, 300) : [];
  return withLock_(function () {
    var ss = ss_();
    var sh = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
    var stock = posStockMap_(ss);
    arr.forEach(function (r) {
      var sku = clip_(r.sku, 40);
      if (!sku) return;
      var s = stock[sku];
      var vals = [sku, clip_(r.name || (s && s.name) || sku, 80), clip_(r.unit || (s && s.unit) || "", 20), Math.max(0, Number(r.qty == null ? (s ? s.qty : 0) : r.qty) || 0), Math.max(0, Number(r.min == null ? (s ? s.min : 0) : r.min) || 0), Math.max(0, Number(r.cost == null ? (s ? s.cost : 0) : r.cost) || 0), new Date()];
      if (s) sh.getRange(s.row, 1, 1, 7).setValues([vals]);
      else { sh.appendRow(vals); stock[sku] = { row: sh.getLastRow(), sku: sku, name: vals[1], unit: vals[2], qty: vals[3], min: vals[4], cost: vals[5] }; }
    });
    return { ok: true, count: arr.length };
  });
}

function posStockAdjust(sku, delta, note) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var stock = posStockMap_(ss);
    var s = stock[clip_(sku, 40)];
    if (!s) throw new Error("sku_not_found");
    var sh = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
    var nq = Math.round((s.qty + (Number(delta) || 0)) * 1000) / 1000;
    sh.getRange(s.row, 4).setValue(nq);
    sh.getRange(s.row, 7).setValue(new Date());
    posSheet_(ss, "POS_StockMoves", POS_MOVES_HEADER).appendRow([new Date(), s.sku, Number(delta) || 0, "adjust", "", clip_(note || "", 120)]);
    return { ok: true, sku: s.sku, qty: nq, low: nq <= s.min };
  });
}

function posRecipeGet(productId) {
  assertStaff_();
  var ss = ss_();
  var sh = posSheet_(ss, "POS_Recipes", POS_RECIPE_HEADER);
  var out = [];
  var last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 5).getValues().forEach(function (r) {
      if (String(r[0]) === String(productId)) out.push({ sku: String(r[2]), q: Number(r[3]) || 0 });
    });
  }
  return { productId: String(productId), lines: out };
}

function posRecipeSave(productId, productName, lines) {
  assertStaff_();
  var arr = Object.prototype.toString.call(lines) === "[object Array]" ? lines.slice(0, 20) : [];
  return withLock_(function () {
    var ss = ss_();
    var sh = posSheet_(ss, "POS_Recipes", POS_RECIPE_HEADER);
    var last = sh.getLastRow();
    if (last > 1) {
      var v = sh.getRange(2, 1, last - 1, 1).getValues();
      for (var i = v.length - 1; i >= 0; i--) {
        if (String(v[i][0]) === String(productId)) sh.deleteRow(i + 2);
      }
    }
    var n = 0;
    arr.forEach(function (l) {
      var sku = clip_(l.sku, 40), q = Number(l.q) || 0;
      if (!sku || q <= 0) return;
      sh.appendRow([String(productId), clip_(productName || "", 80), sku, q, new Date()]);
      n++;
    });
    return { ok: true, count: n };
  });
}

// ---------- كتالوج الأصناف (نسخة على السيرفر) ----------
function posCatalogSave(list) {
  assertStaff_();
  var arr = Object.prototype.toString.call(list) === "[object Array]" ? list.slice(0, 400) : [];
  return withLock_(function () {
    var ss = ss_();
    var sh = posSheet_(ss, "POS_Catalog", POS_CAT_HEADER);
    if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
    var rows = arr.map(function (p) {
      return [String(p.id), clip_(p.name, 80), clip_(p.category, 40), Math.max(0, Number(p.price) || 0), clip_(p.emoji || "", 8), p.isAvailable === false ? "" : "1", Number(p.sortOrder) || 0];
    });
    if (rows.length) sh.getRange(2, 1, rows.length, 7).setValues(rows);
    return { ok: true, count: rows.length };
  });
}

function posCatalogGet() {
  assertStaff_();
  var ss = ss_();
  var sh = posSheet_(ss, "POS_Catalog", POS_CAT_HEADER);
  var out = [];
  var last = sh.getLastRow();
  if (last > 1) {
    sh.getRange(2, 1, last - 1, 7).getValues().forEach(function (r) {
      out.push({ id: String(r[0]), name: String(r[1]), category: String(r[2]), price: Number(r[3]) || 0, emoji: String(r[4]), active: String(r[5]) !== "", sort: Number(r[6]) || 0 });
    });
  }
  return { items: out };
}

// ---------- مكافآت من الكاشير ----------
function posRedeem(phoneIn, rewardId) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var phone = normPhone_(phoneIn);
    if (!validPhone_(phone)) return { ok: false, msg: "رقم موبايل غير صحيح" };
    var r = processRedemption_(ss, phone, rewardId);
    ss.getSheetByName("Redemptions").appendRow([new Date(), "'" + phone, (resolveReward_(rewardId) || {}).label || String(rewardId), r.status, r.note + " (كاشير)"]);
    var left = getPoints_(ss, phone).points;
    return { ok: r.ok, msg: r.ok ? "تم خصم النقط - الرصيد: " + left : r.status, points: left };
  });
}

function posPoints(phoneIn) {
  assertStaff_();
  var phone = normPhone_(phoneIn);
  if (!validPhone_(phone)) return { ok: false, error: "bad_phone" };
  return { ok: true, phone: phone, points: getPoints_(ss_(), phone).points, rewards: Object.keys(REWARDS).map(function (k) { return { id: k, label: REWARDS[k].label, cost: REWARDS[k].cost }; }) };
}

function posSettingsSet(obj) {
  assertStaff_();
  var ss = ss_();
  if (obj && obj.deliveryFee != null) posSetSetting_(ss, "deliveryFee", Math.max(0, Number(obj.deliveryFee) || 0));
  return { ok: true, deliveryFee: Number(posSetting_(ss, "deliveryFee", 0)) || 0 };
}

// ---------- فحص ذاتي (من المحرر فقط) ----------
function posSelftest() {
  var ss = ss_();
  var log = [];
  var skuTest = "__TEST_SKU__";
  posStockSave([{ sku: skuTest, name: "اختبار", unit: "حبة", qty: 100, min: 10, cost: 1 }]);
  posRecipeSave("__test__", "صنف اختبار", [{ sku: skuTest, q: 2 }]);
  PIN_OK_ = true;
  try {
    var r1 = posSale({ cid: "TEST-" + Date.now(), items: [{ id: "__test__", n: "صنف اختبار", q: 3, p: 50 }], channel: "cafe", pay: "cash", phone: "01000000000", note: "TEST" });
    log.push("sale num=" + r1.sale.num + " total=" + r1.sale.total + " points=" + r1.sale.points);
    var st = posStockMap_(ss);
    log.push("stock after sale=" + st[skuTest].qty + " (expect 94)");
    var r2 = posVoid(r1.sale.saleId, "TEST void");
    st = posStockMap_(ss);
    log.push("stock after void=" + st[skuTest].qty + " (expect 100)");
    log.push("points now=" + getPoints_(ss, "01000000000").points);
    log.push("void=" + r2.msg);
    var rep = posReport("2000-01-01", "2100-01-01");
    log.push("report orders=" + rep.totals.orders + " gross=" + rep.totals.gross);
    log.push("shift=" + JSON.stringify(posShiftOpen(0)));
  } finally {
    PIN_OK_ = false;
    var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
    for (var i = sh.getLastRow(); i >= 2; i--) {
      var note = String(sh.getRange(i, 15).getValue()), cid = String(sh.getRange(i, 16).getValue());
      if (note.indexOf("TEST") >= 0 || cid.indexOf("TEST") >= 0) sh.deleteRow(i);
    }
    var mv = posSheet_(ss, "POS_StockMoves", POS_MOVES_HEADER);
    for (var j = mv.getLastRow(); j >= 2; j--) {
      if (String(mv.getRange(j, 2).getValue()) === skuTest) mv.deleteRow(j);
    }
    var stk = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
    for (var k = stk.getLastRow(); k >= 2; k--) {
      if (String(stk.getRange(k, 1).getValue()) === skuTest) stk.deleteRow(k);
    }
    var rc = posSheet_(ss, "POS_Recipes", POS_RECIPE_HEADER);
    for (var m = rc.getLastRow(); m >= 2; m--) {
      if (String(rc.getRange(m, 1).getValue()) === "__test__") rc.deleteRow(m);
    }
    var shs = posSheet_(ss, "POS_Shifts", POS_SHIFT_HEADER);
    for (var n2 = shs.getLastRow(); n2 >= 2; n2--) {
      if (!String(shs.getRange(n2, 3).getValue()) && Number(shs.getRange(n2, 7).getValue()) === 0) shs.deleteRow(n2);
    }
    var psh = ss.getSheetByName("Points");
    for (var q = psh.getLastRow(); q >= 2; q--) {
      if (String(psh.getRange(q, 1).getValue()).replace(/\D/g, "") === "01000000000") psh.deleteRow(q);
    }
  }
  Logger.log(log.join("\n"));
  return log.join("\n");
}

function posPurgeSale(saleId) {
  assertStaff_();
  return withLock_(function () {
    var ss = ss_();
    var out = { ok: true };
    var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
    var row = 0, shift = "", num = 0;
    for (var i = sh.getLastRow(); i >= 2; i--) { if (String(sh.getRange(i, 2).getValue()) === String(saleId)) { row = i; shift = String(sh.getRange(i, 12).getValue()); num = sh.getRange(i, 3).getValue(); break; } }
    if (!row) return { ok: false, msg: "not_found" };
    posVoid(saleId, "حذف فاتورة اختبار");
    for (var j = sh.getLastRow(); j >= 2; j--) { if (String(sh.getRange(j, 2).getValue()) === String(saleId)) { sh.deleteRow(j); out.saleDeleted = true; break; } }
    if (shift) { var sf = posSheet_(ss, "POS_Shifts", POS_SHIFT_HEADER); for (var k = sf.getLastRow(); k >= 2; k--) { if (String(sf.getRange(k, 1).getValue()) === shift) { sf.deleteRow(k); out.shiftDeleted = true; } } }
    out.num = num;
    return out;
  });
}

function posCleanTest() {
  var ss = ss_();
  var removed = 0;
  var sh = posSheet_(ss, "POS_Sales", POS_SALE_HEADER);
  for (var i = sh.getLastRow(); i >= 2; i--) {
    var note = String(sh.getRange(i, 15).getValue()), cid = String(sh.getRange(i, 16).getValue());
    if (note.indexOf("TEST") >= 0 || cid.indexOf("TEST") >= 0) { sh.deleteRow(i); removed++; }
  }
  var mv2 = posSheet_(ss, "POS_StockMoves", POS_MOVES_HEADER);
  for (var j = mv2.getLastRow(); j >= 2; j--) if (String(mv2.getRange(j, 2).getValue()).indexOf("__TEST") === 0) mv2.deleteRow(j);
  var stk2 = posSheet_(ss, "POS_Stock", POS_STOCK_HEADER);
  for (var k = stk2.getLastRow(); k >= 2; k--) if (String(stk2.getRange(k, 1).getValue()).indexOf("__TEST") === 0) stk2.deleteRow(k);
  Logger.log("removed " + removed);
  return removed;
}

/*************************************************
 * v10: instant order alerts (ntfy push)
 *  A new customer order calls notifyNewOrder_, which posts to ntfy.sh.
 *  Nothing here can break the order: every network call is wrapped.
 *************************************************/
var NTFY_BASE = "https://ntfy.sh";
var STAFF_APP_URL = "https://islamyasser8798-cmyk.github.io/sascoffe/staff/";

function pushProps_() { return PropertiesService.getScriptProperties(); }
function pushTopic_() { return String(pushProps_().getProperty("PUSH_TOPIC") || "").trim(); }
function pushHook_() { return String(pushProps_().getProperty("PUSH_HOOK") || "").trim(); }
function pushNewTopic_() {
  var abc = "abcdefghjkmnpqrstuvwxyz23456789", s = "";
  for (var i = 0; i < 10; i++) s += abc.charAt(Math.floor(Math.random() * abc.length));
  return "sascoffe-" + s;
}

// Sends one alert to every configured channel. Returns what each channel answered.
function pushSend_(title, body, click) {
  var out = { ntfy: "", hook: "", ms: 0 }, t0 = Date.now();
  var topic = pushTopic_();
  if (topic) {
    var payload = JSON.stringify({
      topic: topic,
      title: title,
      message: body,
      priority: 5,
      click: click || STAFF_APP_URL,
      actions: [{ action: "view", label: "افتح اللوحة", url: click || STAFF_APP_URL, clear: true }]
    });
    // ntfy.sh free tier rate-limits per publisher IP, so a burst can answer 429.
    // One short retry recovers most of those without holding the order up for long.
    for (var attempt = 0; attempt < 2; attempt++) {
      try {
        var res = UrlFetchApp.fetch(NTFY_BASE + "/", {
          method: "post", contentType: "application/json", payload: payload, muteHttpExceptions: true
        });
        var code = res.getResponseCode();
        out.ntfy = code;
        if (code >= 200 && code < 300) break;
      } catch (e) { out.ntfy = "err:" + String((e && e.message) || e); }
      if (attempt === 0) { try { Utilities.sleep(3000); } catch (e2) {} }
    }
    // Still throttled? Park it and let a one-shot trigger try again in a minute,
    // so a burst of orders never loses an alert.
    if (!(Number(out.ntfy) >= 200 && Number(out.ntfy) < 300)) pushQueueAdd_(title, body, click);
  }
  var hook = pushHook_();
  if (hook) {
    try {
      var r2 = UrlFetchApp.fetch(hook, {
        method: "post", contentType: "application/json",
        payload: JSON.stringify({ text: title + "\n" + body }), muteHttpExceptions: true
      });
      out.hook = r2.getResponseCode();
    } catch (e2) { out.hook = "err:" + String((e2 && e2.message) || e2); }
  }
  out.ms = Date.now() - t0;
  try { pushProps_().setProperty("PUSH_LAST", JSON.stringify({ at: new Date().toISOString(), title: title, body: body, out: out })); } catch (e3) {}
  return out;
}

// Called from doPost/newOrder. Never throws, never blocks the order for long.
function notifyNewOrder_(num, phone, name, total, detailsJson) {
  try {
    var d = {};
    try { d = JSON.parse(String(detailsJson || "{}")) || {}; } catch (e0) {}
    var lines = [];
    if (name) lines.push("العميل: " + name);
    if (phone) lines.push("الموبايل: " + phone);
    if (d.type) lines.push(d.type === "delivery" ? "توصيل 🛵" : "استلام من الفرع 🏪");
    if (d.addr) lines.push(String(d.addr).slice(0, 140));
    var it = d.items || [], rows = [];
    for (var i = 0; i < it.length && i < 12; i++) rows.push("• " + it[i].n + " ×" + it[i].q);
    if (rows.length) lines.push(rows.join("\n"));
    lines.push("الإجمالي: " + total + " ج");
    return pushSend_("🔔 أوردر جديد #" + num + " — " + total + " ج", lines.join("\n"), STAFF_APP_URL);
  } catch (e) { return null; }
}

// ---- dashboard panel (called by staff/push.js) ----
function posPushInfo() {
  assertStaff_();
  var last = null;
  try { last = JSON.parse(pushProps_().getProperty("PUSH_LAST") || "null"); } catch (e) {}
  var t = pushTopic_();
  return {
    enabled: !!t,
    topic: t,
    link: t ? ("ntfy://ntfy.sh/" + t) : "",
    web: t ? (NTFY_BASE + "/" + t) : "",
    hook: !!pushHook_(),
    last: last,
    staffUrl: STAFF_APP_URL
  };
}
function posPushEnable() {
  assertStaff_();
  var t = pushTopic_() || pushNewTopic_();
  pushProps_().setProperty("PUSH_TOPIC", t);
  return posPushInfo();
}
function posPushDisable() { assertStaff_(); pushProps_().deleteProperty("PUSH_TOPIC"); return posPushInfo(); }
function posPushTest() {
  assertStaff_();
  if (!pushTopic_() && !pushHook_()) return { ok: false, error: "not_enabled" };
  return pushSend_("🔔 تجربة: تنبيه الأوردرات شغال", "إشعار تجريبي من SASCOFFE. لو وصلك، التنبيهات شغالة ✅", STAFF_APP_URL);
}

// v10: remove one order row (test cleanup / mistaken entry) and roll the counter back if it was the newest.
function posPurgeOrder(num) {
  assertStaff_();
  var ss = ss_();
  var n = Number(num) || 0, removed = 0;
  var sh = ss.getSheetByName("Orders");
  if (sh) {
    for (var i = sh.getLastRow(); i >= 2; i--) {
      if (Number(sh.getRange(i, 2).getValue()) === n) { sh.deleteRow(i); removed++; }
    }
  }
  var st = ss.getSheetByName("State"), nxt = 0;
  if (st) {
    nxt = Number(st.getRange(2, 2).getValue()) || 0;
    if (removed && nxt === n + 1) { st.getRange(2, 2).setValue(n); nxt = n; }
  }
  bump_();
  return { removed: removed, next: nxt };
}


// v10: the Apps Script dashboard loads the same alert panel as the installed PWA.
try { DASH_HTML = DASH_HTML.replace("</body>", "<script src=\"" + STAFF_APP_URL + "push.js\"></script></body>"); } catch (eDash) {}

// ---- v11: delayed retry for a throttled alert ----
function pushQueueAdd_(title, body, click) {
  try {
    var q = getJson_("PUSH_QUEUE", []);
    q.push({ t: title, b: body, c: click, at: Date.now() });
    putJson_("PUSH_QUEUE", q.slice(-5));
    ScriptApp.getProjectTriggers().forEach(function (tr) {
      if (tr.getHandlerFunction() === "pushFlushQueue_") ScriptApp.deleteTrigger(tr);
    });
    ScriptApp.newTrigger("pushFlushQueue_").timeBased().after(60 * 1000).create();
  } catch (e) {}
}
function pushFlushQueue_() {
  var q = getJson_("PUSH_QUEUE", []);
  putJson_("PUSH_QUEUE", []);
  for (var i = 0; i < q.length; i++) { try { pushSend_(q[i].t, q[i].b, q[i].c); } catch (e) {} }
}
