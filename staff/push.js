/* SASCOFFE v10 — تنبيهات الأوردرات على الموبايل (ntfy push) */
(function () {
  var INFO = null, LOADING = false, ERR = "";

  function E(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function T(t) {
    if (window.toast) return window.toast(t);
    var m = document.getElementById("msg");
    if (!m) return;
    m.textContent = t; m.style.display = "block";
    clearTimeout(T.t); T.t = setTimeout(function () { m.style.display = "none"; }, 2800);
  }
  function srv(fn, ok, fail) {
    try {
      google.script.run.withSuccessHandler(function (r) { if (ok) ok(r); })
        .withFailureHandler(function (e) { if (fail) fail(e); })[fn]();
    } catch (e) { if (fail) fail(e); }
  }

  var CSS = "" +
    "#pnp{display:none;position:fixed;inset:0;background:#000c;z-index:70;overflow:auto;padding:14px}" +
    "#pnp .pn{background:#1d1814;border:1px solid #3a2f26;border-radius:16px;max-width:430px;margin:0 auto;padding:16px 15px;color:#f4ece4}" +
    "#pnp .hd{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}" +
    "#pnp .hd b{font-size:16px;color:#f0a24a}" +
    "#pnp .x{background:#2f261e;border:1px solid #4a3b2e;color:#e6d9cc;border-radius:10px;width:34px;height:34px;font-size:16px;cursor:pointer}" +
    "#pnp .st{border-radius:12px;padding:10px 12px;font-size:13px;line-height:1.6;margin-bottom:12px}" +
    "#pnp .st.on{background:#173a22;color:#9ff0b8;border:1px solid #245c37}" +
    "#pnp .st.off{background:#4a3414;color:#ffd08a;border:1px solid #6b4c1c}" +
    "#pnp .st.err{background:#46201c;color:#ffb3a5;border:1px solid #6d2f27}" +
    "#pnp ol{margin:0 0 12px;padding-inline-start:20px;font-size:13.5px;line-height:1.95;color:#ded2c6}" +
    "#pnp ol b{color:#f4ece4}" +
    "#pnp .tip{background:#241d17;border:1px dashed #4a3b2e;border-radius:12px;padding:9px 11px;font-size:12.5px;line-height:1.7;color:#b3a699;margin-bottom:12px}" +
    "#pnp .go{display:block;text-align:center;background:#e8872a;color:#1a1008;font-weight:bold;text-decoration:none;border-radius:12px;padding:13px;font-size:15px;margin-bottom:8px}" +
    "#pnp .btns{display:flex;gap:8px;flex-wrap:wrap}" +
    "#pnp .btns button,#pnp .btns a{flex:1 1 46%;border:0;border-radius:12px;padding:12px 10px;font-size:13.5px;font-weight:bold;cursor:pointer;text-align:center;text-decoration:none}" +
    "#pnp .b1{background:#e8872a;color:#1a1008}" +
    "#pnp .b2{background:#2f261e;color:#e6d9cc;border:1px solid #4a3b2e!important}" +
    "#pnp .b3{background:#5a2620;color:#ffd0c8}" +
    "#pnp .code{direction:ltr;text-align:center;background:#12100e;border:1px solid #3a2f26;border-radius:10px;padding:9px;font-family:monospace;font-size:15px;letter-spacing:1px;margin-bottom:8px;color:#8cc8ff}" +
    "#pnp .lbl{font-size:12px;color:#9c8f84;margin:12px 0 6px}" +
    "#pnp .last{font-size:11.5px;color:#9c8f84;margin-top:10px;line-height:1.7;direction:ltr;text-align:left}";

  function style() {
    if (document.getElementById("pnpcss")) return;
    var s = document.createElement("style");
    s.id = "pnpcss"; s.textContent = CSS;
    document.head.appendChild(s);
  }

  function box() {
    style();
    var d = document.getElementById("pnp");
    if (d) return d;
    d = document.createElement("div");
    d.id = "pnp";
    d.addEventListener("click", function (e) { if (e.target === d) close(); });
    document.body.appendChild(d);
    return d;
  }

  function close() { var d = document.getElementById("pnp"); if (d) d.style.display = "none"; }

  function open() {
    var d = box();
    d.style.display = "block";
    load(true);
  }

  function load(force) {
    if (LOADING) return;
    if (INFO && !force) { render(); return; }
    LOADING = true; ERR = "";
    render();
    srv("posPushInfo", function (r) { LOADING = false; INFO = r || null; render(); },
      function (e) { LOADING = false; ERR = (e && e.message) || "تعذر التحميل"; render(); });
  }

  function ok_(o) {
    if (!o) return false;
    var n = String(o.ntfy || ""), k = String(o.hook || "");
    return (n && n.indexOf("err") !== 0) || (k && k.indexOf("err") !== 0);
  }
  function when(iso) {
    try {
      var d = new Date(iso);
      return d.toLocaleString("ar-EG", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
    } catch (e) { return iso || ""; }
  }

  function render() {
    var d = document.getElementById("pnp");
    if (!d) return;
    var h = '<div class="pn"><div class="hd"><b>🔔 تنبيه الأوردرات على الموبايل</b><button class="x" onclick="sasPushClose()">✕</button></div>';

    if (ERR) {
      h += '<div class="st err">تعذر تحميل الإعدادات: ' + E(ERR) + '</div><div class="btns"><button class="b1" onclick="sasPushReload()">حاول تاني</button></div></div>';
      d.innerHTML = h; return;
    }
    if (LOADING && !INFO) {
      h += '<div class="st off">⏳ جاري التحميل...</div></div>';
      d.innerHTML = h; return;
    }
    if (!INFO) { h += '</div>'; d.innerHTML = h; return; }

    if (!INFO.enabled) {
      h += '<div class="st off">التنبيهات <b>مش مفعّلة</b> دلوقتي. لما تشغّلها، أي أوردر جديد هيوصل تنبيه على موبايلك حتى لو اللوحة مقفولة.</div>';
      h += '<div class="btns"><button class="b1" onclick="sasPushEnable()">🔔 تشغيل التنبيهات</button></div>';
      h += '</div>'; d.innerHTML = h; return;
    }

    h += '<div class="st on">مفعّل ✅ أي أوردر جديد بيتبعت على موبايلك في نفس اللحظة، حتى لو اللوحة أو التطبيق مقفول والموبايل مقفول.</div>';
    h += '<ol>' +
      '<li>نزّل تطبيق <b>ntfy</b> من Google Play (مجاني، بدون حساب).</li>' +
      '<li>من <b>الموبايل</b> اضغط زر «افتح تطبيق ntfy» تحت، هو يشترك في القناة لوحده.</li>' +
      '<li>في التطبيق: Settings ← <b>Instant delivery</b> ← شغّلها.</li>' +
      '<li>ارجع هنا واضغط «إرسال إشعار تجريبي».</li>' +
      '</ol>';
    h += '<div class="tip">عايز التنبيه يرن بصوت عالي؟ اضغط مطوّل على أيقونة ntfy ← Notifications ← قناة <b>Urgent</b> ← اختار نغمة عالية، وتقدر تفعّل <b>Override Do Not Disturb</b>.</div>';
    h += '<a class="go" href="' + E(INFO.link) + '">📲 افتح تطبيق ntfy واشترك</a>';
    h += '<div class="lbl">كود القناة (لو حبيت تكتبه بنفسك جوه التطبيق):</div>';
    h += '<div class="code">' + E(INFO.topic) + '</div>';
    h += '<div class="btns">' +
      '<button class="b2" onclick="sasPushCopy()">📋 نسخ الكود</button>' +
      '<button class="b1" onclick="sasPushTest()">🔔 إرسال إشعار تجريبي</button>' +
      '</div>';
    if (INFO.last && INFO.last.out) {
      var o = INFO.last.out || {};
      if (ok_(o)) {
        h += '<div class="last">آخر إرسال: ' + E(when(INFO.last.at)) + ' — ntfy: ' + E(o.ntfy || "-") + ' — ' + E(o.ms) + 'ms</div>';
      } else {
        var why = String(o.ntfy || o.hook || "").replace(/^err:/, "");
        var hint = /UrlFetchApp|الأذونات|permission|scope/i.test(why) ? "صلاحية جوجل ناقصة — محتاج موافقة مرة واحدة من صاحب الحساب." : why.slice(0, 110);
        h += '<div class="last" style="color:#ffb3a5;direction:rtl;text-align:right">⚠️ آخر إرسال فشل (' + E(when(INFO.last.at)) + '): ' + E(hint) + '</div>';
      }
    }
    h += '<div class="btns" style="margin-top:10px"><button class="b3" onclick="sasPushDisable()">إيقاف التنبيهات</button></div>';
    h += '</div>';
    d.innerHTML = h;
  }

  window.sasPushClose = close;
  window.sasPushReload = function () { INFO = null; load(true); };
  window.sasPushEnable = function () {
    srv("posPushEnable", function (r) { INFO = r; render(); T("التنبيهات اتفعّلت ✅ كمّل الخطوات"); },
      function (e) { T("خطأ: " + ((e && e.message) || e)); });
  };
  window.sasPushDisable = function () {
    if (!confirm("إيقاف تنبيهات الأوردرات؟")) return;
    srv("posPushDisable", function (r) { INFO = r; render(); T("التنبيهات اتوقفت"); },
      function (e) { T("خطأ: " + ((e && e.message) || e)); });
  };
  window.sasPushTest = function () {
    T("⏳ بنبعت إشعار تجريبي...");
    srv("posPushTest", function (r) {
      if (r && r.ok === false) { T("الإشعارات مش مفعّلة"); return; }
      if (ok_(r)) T("اتبعت ✅ شوف موبايلك"); else T("⚠️ الإرسال فشل — التفاصيل تحت");
      load(true);
    }, function (e) { T("فشل الإرسال: " + ((e && e.message) || e)); });
  };
  window.sasPushCopy = function () {
    var t = (INFO && INFO.topic) || "";
    var done = function () { T("الكود اتنسخ 📋"); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(done, function () { prompt("انسخ الكود:", t); });
    else prompt("انسخ الكود:", t);
  };

  function mount() {
    var hb = document.querySelector(".hb");
    if (!hb || document.getElementById("pbtn")) return;
    var b = document.createElement("button");
    b.id = "pbtn";
    b.className = "btn g";
    b.title = "تنبيهات الموبايل";
    b.textContent = "📲";
    b.onclick = open;
    hb.insertBefore(b, hb.firstChild);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
