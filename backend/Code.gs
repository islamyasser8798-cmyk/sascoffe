/*************************************************
 * SASCOFFE Orders & Loyalty backend (Google Apps Script)
 * Deploy: script.google.com > New project > paste this file >
 * Deploy > New deployment > type: Web app >
 *   Execute as: Me | Who has access: Anyone > Deploy.
 * First request auto-creates the "SASCOFFE Orders & Loyalty"
 * spreadsheet in the deploying Google account.
 * Site calls:
 *   GET  ?action=ping
 *   GET  ?action=points&phone=01xxxxxxxxx
 *   GET  ?action=sheetinfo           (staff: returns the sheet URL)
 *   POST {"action":"newOrder","phone","name","total","rewardCode"}
 *   POST {"action":"redeem","phone","reward":"discount10|freeDrink|gift"}
 *************************************************/

var FIRST_ORDER_NUMBER = 100;
var POINTS_PER_ORDER = 10;
var REWARDS = {
  discount10: { cost: 50,  label: "خصم 10%" },
  freeDrink:  { cost: 100, label: "مشروب مجاني" },
  gift:       { cost: 200, label: "هدية من الكافيه" }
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
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* recreate below */ }
  }
  var ss = SpreadsheetApp.create("SASCOFFE Orders & Loyalty");
  props.setProperty("SHEET_ID", ss.getId());
  var orders = ss.getSheets()[0].setName("Orders");
  orders.appendRow(["timestamp", "orderNumber", "phone", "name", "total", "rewardCode", "note"]);
  ss.insertSheet("Points").appendRow(["phone", "points", "updated"]);
  ss.insertSheet("Redemptions").appendRow(["timestamp", "phone", "reward", "code", "status", "orderNumber"]);
  var state = ss.insertSheet("State");
  state.appendRow(["key", "value"]);
  state.appendRow(["nextOrderNumber", String(FIRST_ORDER_NUMBER)]);
  return ss;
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

function doGet(e) {
  try {
    var a = (e && e.parameter && e.parameter.action) || "ping";
    if (a === "ping") return json_({ ok: true, service: "sascoffe-loyalty", time: new Date().toISOString() });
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
    var phone = normPhone_(body.phone);
    if (!validPhone_(phone)) return json_({ ok: false, error: "bad_phone" });

    if (body.action === "newOrder") {
      var st = ss.getSheetByName("State");
      var next = Number(st.getRange(2, 2).getValue()) || FIRST_ORDER_NUMBER;
      st.getRange(2, 2).setValue(next + 1);
      var rewardCode = String(body.rewardCode || "");
      var note = "";
      if (rewardCode) {
        var red = ss.getSheetByName("Redemptions");
        var rv = red.getDataRange().getValues();
        var found = false;
        for (var i = 1; i < rv.length; i++) {
          if (String(rv[i][3]) === rewardCode && String(rv[i][1]) === phone && String(rv[i][4]) === "active") {
            red.getRange(i + 1, 5).setValue("used");
            red.getRange(i + 1, 6).setValue(next);
            found = true;
            break;
          }
        }
        note = found ? "reward used: " + rewardCode : "reward code not honored: " + rewardCode;
      }
      ss.getSheetByName("Orders").appendRow([new Date(), next, phoneCell_(phone), String(body.name || ""), Number(body.total) || 0, rewardCode, note]);
      var pts = getPoints_(ss, phone).points + POINTS_PER_ORDER;
      setPoints_(ss, phone, pts);
      return json_({ ok: true, orderNumber: next, points: pts });
    }

    if (body.action === "redeem") {
      var r = REWARDS[String(body.reward || "")];
      if (!r) return json_({ ok: false, error: "bad_reward" });
      var cur = getPoints_(ss, phone).points;
      if (cur < r.cost) return json_({ ok: false, error: "not_enough_points", points: cur });
      var code = "SAS-" + String(body.reward).toUpperCase().replace(/[^A-Z0-9]/g, "") + "-" +
                 ("0000" + Math.floor(Math.random() * 10000)).slice(-4);
      setPoints_(ss, phone, cur - r.cost);
      ss.getSheetByName("Redemptions").appendRow([new Date(), phoneCell_(phone), String(body.reward), code, "active", ""]);
      return json_({ ok: true, code: code, points: cur - r.cost, reward: body.reward, label: r.label });
    }

    return json_({ ok: false, error: "unknown_action" });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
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
