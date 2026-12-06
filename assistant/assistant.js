/* ============================================================================
   SASCOFFE — «ساس» المساعد الذكي على الموقع
   كل معلومة بيقولها بتيجي من knowledge.js (منيو وأسعار الموقع نفسه) — مفيش سعر
   أو ميعاد أو عرض بيتألف من دماغه. الطلب بيطلع فاتورة مصورة بنفس شكل فاتورة
   الداشبورد (staff/index.html) + واتساب الفرع برسالة جاهزة.
   الصوت: سماع بالعربي المصري + رد بصوت الجهاز، ولو الجهاز مش بيدعم عربي يرجع
   للنص لوحده. ملف المهارات الكامل: assistant/skills.md
   ========================================================================== */
(function () {
  "use strict";
  if (window.__sasAssistant) return;
  window.__sasAssistant = true;
  var KB = window.SAS_KB;
  if (!KB) { console.warn("[SAS] knowledge.js مش محمّل"); return; }

  var WA = KB.brand.wa, WA_DISPLAY = KB.brand.waDisplay;

  /* ------------------------------ أدوات نص ------------------------------ */
  function toEnDigits(s) {
    return String(s == null ? "" : s).replace(/[٠-٩]/g, function (d) { return String("٠١٢٣٤٥٦٧٨٩".indexOf(d)); });
  }
  function norm(s) {
    s = toEnDigits(s).toLowerCase();
    s = s.replace(/[\u064B-\u065F\u0670\u0640]/g, "");
    s = s.replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه");
    s = s.replace(/[^\w\u0621-\u064A0-9\s]/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }
  function fmt(n) { return Number(n).toLocaleString("ar-EG") + " ج.م"; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function now() { return new Date(); }
  function stamp(d) {
    var p = function (n) { return String(n).padStart(2, "0"); };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + "-" + p(d.getHours()) + p(d.getMinutes());
  }
  function arWhen(d) {
    return d.toLocaleString("ar-EG", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" });
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }

  /* --------------------------- فهرس المنيو --------------------------- */
  var ITEMS = [];
  KB.menu.forEach(function (c) {
    c.items.forEach(function (it) {
      ITEMS.push({ cat: c.cat, n: it.n, p: it.p, opt: it.opt, v: it.v, key: norm(it.n) });
    });
  });

  /* كلمات الناس بتقولها وإحنا بنفهمها → اسم الصنف على المنيو */
  var ALIAS = {
    "تركي": ["قهوة تركي سنجل", "تركي دبل"],
    "قهوه تركي": ["قهوة تركي سنجل", "تركي دبل"],
    "تركي دبل": ["تركي دبل"],
    "تركي سنجل": ["قهوة تركي سنجل"],
    "نسكافيه": ["نسكافيه"], "نسكافه": ["نسكافيه"],
    "شاي": ["شاي"], "ينسون": ["ينسون / نعناع"], "نعناع": ["ينسون / نعناع"],
    "صيدليه": ["صيدلية"], "سحلب": ["سحلب"], "سيدر": ["هوت سيدر"],
    "هوت شوكليت": ["هوت شوكليت"], "شوكولاته سخنه": ["هوت شوكليت"],
    "شوكولاته": ["شوكولاتة", "هوت شوكليت"],
    "كابتشينو": ["كابتشينو"], "كابوتشينو": ["كابتشينو"], "لاتيه": ["لاتيه"],
    "امريكانو": ["أمريكانو"], "امريكان": ["أمريكانو"],
    "اسبريسو": ["إسبريسو سنجل", "إسبريسو دبل"],
    "موكا": ["موكا", "آيس موكا", "آيس وايت موكا"],
    "فلات وايت": ["فلات وايت"],
    "سبانيش لاتيه": ["سبانيش لاتيه", "آيس سبانيش لاتيه"],
    "كراميل ماكياتو": ["كراميل ماكياتو"],
    "كراميل": ["كراميل", "آيس كراميل لاتيه", "فرابيه كراميل"],
    "فانيليا": ["فانيليا", "آيس فانيليا لاتيه"],
    "اوريو": ["أوريو", "فرابيه أوريو"], "لوتس": ["لوتس", "فرابيه لوتس"],
    "نوتيلا": ["نوتيلا"], "فراوله": ["فراولة", "موهيتو فراولة"],
    "مانجو": ["مانجو", "موهيتو مانجو"], "موز": ["موز باللبن"],
    "افوكادو": ["أفوكادو"], "برتقان": ["برتقال"], "برتقال": ["برتقال"],
    "ليمون": ["ليمون", "ليمون نعناع"], "جوافه": ["جوافة"],
    "مياه": ["مياه صغيرة", "مياه كبيرة"], "ميه": ["مياه صغيرة", "مياه كبيرة"],
    "مايه": ["مياه صغيرة", "مياه كبيرة"],
    "مياه غازيه": ["مياه غازية"], "بيبسي": ["مياه غازية"], "كولا": ["مياه غازية"],
    "ريد بولو": ["مشروبات طاقة"], "ريد بول": ["مشروبات طاقة"], "ريدبول": ["مشروبات طاقة"], "طاقه": ["مشروبات طاقة"],
    "ايس لاتيه": ["آيس لاتيه"], "ايس": ["آيس أمريكانو", "آيس لاتيه", "آيس موكا"],
    "فرابتشيتو": ["فرابتشيتو"],
    "فرابيه": ["فرابيه قهوة", "فرابيه شوكولاتة", "فرابيه كراميل", "فرابيه أوريو", "فرابيه لوتس"],
    "موهيتو": ["موهيتو كلاسيك", "موهيتو بلو بيري", "موهيتو فراولة", "موهيتو باشون فروت", "موهيتو مانجو", "موهيتو كيوي", "موهيتو ميكس بيري"],
    "ميلك شيك": ["فانيليا", "شوكولاتة", "فراولة", "مانجو", "أوريو", "لوتس", "كراميل", "نوتيلا"],
    "latte": ["لاتيه"], "cappuccino": ["كابتشينو"], "espresso": ["إسبريسو سنجل", "إسبريسو دبل"],
    "americano": ["أمريكانو"], "mocha": ["موكا"], "tea": ["شاي"],
    "water": ["مياه صغيرة", "مياه كبيرة"], "mojito": ["موهيتو كلاسيك"],
    "frappe": ["فرابتشيتو"], "milkshake": ["فانيليا", "شوكولاتة", "أوريو"]
  };
  /* كلمات بتدل على قسم كامل */
  var CAT_WORDS = [
    { cat: "ميلك شيك", re: /(ميلك شيك|ميلكشيك|milkshake|شيك)/ },
    { cat: "فرابيه", re: /(فرابيه|فراب|فرابتشيتو|frappe)/ },
    { cat: "موهيتو", re: /(موهيتو|mojito)/ },
    { cat: "عصائر", re: /(عصير|عصائر|juice|فريش)/ },
    { cat: "مشروبات مثلجة", re: /(مثلج|ايس|cold)/ },
    { cat: "إسبريسو وقهوة", re: /(قهوه|اسبريسو|espresso|coffee|كوفي)/ },
    { cat: "مشروبات ساخنة", re: /(ساخن|سخن|هوت|hot)/ },
    { cat: "مياه ومشروبات", re: /(مياه|ميه|مايه|ازايز|water|غازيه)/ }
  ];

  function byName(name) {
    for (var i = 0; i < ITEMS.length; i++) if (ITEMS[i].n === name) return ITEMS[i];
    return null;
  }
  function scoreItem(it, nq) {
    if (!nq) return 0;
    if (it.key === nq) return 100;
    if (it.key.indexOf(nq) === 0) return 88;
    if ((" " + nq + " ").indexOf(" " + it.key + " ") >= 0) return 86;
    if (it.key.indexOf(nq) >= 0) return 74;
    var qt = nq.split(" ").filter(function (t) { return t.length > 1; });
    var kt = it.key.split(" "), hit = 0;
    qt.forEach(function (t) { if (kt.indexOf(t) >= 0) hit++; });
    if (hit) return 30 + hit * 12 + (hit === qt.length ? 12 : 0) + (hit >= 2 && hit >= kt.length * 0.6 ? 18 : 0);
    return 0;
  }
  /* بيرجع أصناف مطابقة مرتبة بالأقوى */
  /* بنشيل «ال» التعريف من الكلمات عشان «اللاتيه» = «لاتيه» */
  function noAl(nq) {
    return nq.split(" ").map(function (t) { return t.replace(/^(وال|بال|كال|فال|لل|ال)/, ""); }).join(" ");
  }
  function matchItems(text) {
    var nq = norm(text);
    if (!nq) return [];
    var nq2 = noAl(nq);
    var hits = {}, add = function (name, sc) {
      var it = byName(name); if (!it) return;
      if (!hits[it.n] || hits[it.n].score < sc) hits[it.n] = { it: it, score: sc };
    };
    ITEMS.forEach(function (it) {
      var sc = Math.max(scoreItem(it, nq), scoreItem(it, nq2));
      if (sc) add(it.n, sc);
    });
    var bestDirect = 0;
    Object.keys(hits).forEach(function (k) { if (hits[k].score > bestDirect) bestDirect = hits[k].score; });
    if (bestDirect < 60) {
      Object.keys(ALIAS).forEach(function (k) {
        var nk = norm(k);
        if (!nk) return;
        if (nq === nk || nq2 === nk) { ALIAS[k].forEach(function (n) { add(n, 96); }); return; }
        if ((" " + nq + " ").indexOf(" " + nk + " ") >= 0 || (" " + nq2 + " ").indexOf(" " + nk + " ") >= 0) {
          var sc2 = 70 + Math.round(20 * nk.length / Math.max(nk.length, nq.length));
          ALIAS[k].forEach(function (n) { add(n, sc2); });
        }
      });
    }
    var out = Object.keys(hits).map(function (k) { return hits[k]; });
    out.sort(function (a, b) { return b.score - a.score || a.it.p - b.it.p; });
    return out;
  }
  function categoryOf(text) {
    var nq = norm(text);
    for (var i = 0; i < CAT_WORDS.length; i++) if (CAT_WORDS[i].re.test(nq)) return CAT_WORDS[i].cat;
    return null;
  }
  function itemsOf(cat) {
    for (var i = 0; i < KB.menu.length; i++) if (KB.menu[i].cat === cat) return KB.menu[i].items;
    return [];
  }
  function priceLine(it) {
    if (it.v && it.v.length) return it.v.map(function (v) { return v.l + ": " + fmt(v.p); }).join(" · ");
    return fmt(it.p);
  }

  /* ---------------------------- حالة الشات ---------------------------- */
  var S = {
    order: null,        // { lines:[{n,p,q,o}], type, addr, name, phone, ref, when }
    last: [],           // آخر أصناف اتكلمنا عنها
    choice: null,       // اختيار معلّق: {kind:"item"|"cat", options:[]}
    asked: {}           // حاجات اتسألت خلاص
  };

  var QTY_WORDS = { "واحد": 1, "واحده": 1, "اتنين": 2, "اثنين": 2, "تنين": 2, "تلاته": 3, "ثلاثه": 3, "اربعه": 4, "خمسه": 5, "سته": 6, "سبعه": 7, "تمانه": 8, "تسعه": 9, "عشره": 10 };

  function newOrder() {
    return { lines: [], type: null, addr: "", name: "", phone: "", ref: "SAS-" + stamp(now()), when: now() };
  }
  function orderTotal(o) {
    return o.lines.reduce(function (a, l) { return a + Number(l.p) * Number(l.q); }, 0);
  }
  function lineOptText(it, o) { return o || ""; }

  /* بيقرا من الجملة أصناف + كميات */
  function parseOrderItems(text) {
    var t = norm(text);
    var chunks = t.split(/[,،+]|\s+و\s+|\s+مع\s+/).map(function (s) { return s.trim(); }).filter(Boolean);
    var out = [];
    chunks.forEach(function (ch) {
      var q = 0, m = ch.match(/(\d+)/);
      if (m) { q = parseInt(m[1], 10); ch = ch.replace(m[1], " "); }
      if (!q) {
        Object.keys(QTY_WORDS).forEach(function (w) {
          if (!q && new RegExp("(^|\\s)" + w + "(\\s|$)").test(ch)) { q = QTY_WORDS[w]; ch = ch.replace(w, " "); }
        });
      }
      var hits = matchItems(ch).filter(function (h) { return h.score >= 60; });
      if (!hits.length) return;
      var best = hits[0];
      /* لو الصنف له أكتر من نسخة (زي القهوة التركي) بنسيب المستخدم يختار */
      if (hits.length > 1 && hits[1].score >= best.score - 6 && best.score < 95) {
        out.push({ ask: hits.slice(0, 4).map(function (h) { return h.it; }), q: q || 1 });
        return;
      }
      out.push({ item: best.it, q: q || 1 });
    });
    return out;
  }

  function addLine(it, q) {
    var o = S.order;
    for (var i = 0; i < o.lines.length; i++) {
      if (o.lines[i].n === it.n) { o.lines[i].q += q; return o.lines[i]; }
    }
    var line = { n: it.n, p: it.p, q: q, o: "" };
    o.lines.push(line);
    return line;
  }
  function cartLines() {
    var o = S.order;
    return o.lines.map(function (l) {
      return "• " + l.n + " × " + l.q.toLocaleString("ar-EG") + " — " + fmt(l.p * l.q);
    }).join("\n");
  }
  function cartSummary() {
    var o = S.order;
    return "طلبك لحد دلوقتي:\n" + cartLines() + "\n\nالمجموع: *" + fmt(orderTotal(o)) + "*";
  }

  /* ------------------------- نصوص جاهزة ------------------------- */
  var CAT_CHIPS = KB.menu.map(function (c) { return { t: c.cat, send: "عايز أشوف " + c.cat }; });

  function menuOverview() {
    var lines = KB.menu.map(function (c) {
      return "• " + c.cat + " — " + c.items.length.toLocaleString("ar-EG") + " صنف";
    }).join("\n");
    return "المنيو عندنا " + ITEMS.length.toLocaleString("ar-EG") + " صنف في " + KB.menu.length.toLocaleString("ar-EG") + " أقسام:\n" + lines +
      "\n\nتحب تشوف قسم منهم؟ أو اكتب اسم أي حاجة وأنا أقولك سعرها.";
  }
  function catList(cat) {
    var its = itemsOf(cat);
    if (!its.length) return null;
    var lines = its.map(function (it) { return "• " + it.n + " — " + priceLine(it); }).join("\n");
    return cat + ":\n" + lines;
  }
  function priceAnswer(it) {
    var t = it.n + ": *" + priceLine(it) + "*";
    if (it.v && it.v.length) t += "\n(فيه أكتر من فئة، قولّي تحب أنهي واحدة)";
    return t;
  }
  function bestsellers() {
    var box = document.querySelector("#bestGrid");
    if (!box) return null;
    var names = [].slice.call(box.querySelectorAll("*")).map(function (e) { return (e.textContent || "").trim(); })
      .filter(function (s) { return s && s.length < 40 && byName(s); });
    var uniq = [];
    names.forEach(function (n) { if (uniq.indexOf(n) < 0) uniq.push(n); });
    return uniq.slice(0, 4);
  }
  function liveDeal() {
    var card = document.querySelector("#dealCard");
    var sec = document.querySelector("#dealSection");
    if (!card || !sec || sec.classList.contains("hidden")) return null;
    var txt = (card.textContent || "").replace(/\s+/g, " ").trim();
    var hit = ITEMS.filter(function (it) { return txt.indexOf(it.n) >= 0; })[0];
    var pct = (txt.match(/(\d+)\s*%/) || [])[1] || KB.deal.percent;
    return { item: hit ? hit.n : null, pct: pct, text: txt };
  }
  function waLink(msg) { return "https://wa.me/" + WA + "?text=" + encodeURIComponent(msg); }
  function handoffText(why) {
    return (why || "الموضوع ده محتاج حد من الفرع يرد عليك بنفسه.") +
      "\n\nكلمنا على واتساب " + WA_DISPLAY + " وهنرد عليك على طول، أو من الزرار اللي تحت.";
  }
  function handoffMsg(userText) {
    return "*استفسار من مساعد الموقع*\n" + (userText ? "العميل كتب: " + userText + "\n" : "") +
      "عايز حد من الفرع يرد عليّ.";
  }

  /* --------------------------- تدفق الطلب --------------------------- */
  var STOP = /(خلاص|تمام كده|كفايه|كفايه كده|مفيش|بس كده|خلصت|مش عايز حاجه|لا شكرا|كده كفايه)/;
  var YES = /(تمام|اكد|أكد|ايوه|ايوة|ايووه|ماشي|موافق|يلا|confirm|ok|اوك|اوكي|صح)/;
  var NO = /(لا|مش عايز|الغاء|الغي|بلاش|خلاص لا)/;

  function askType() {
    S.order.stage = "type";
    return {
      text: "تمام ✨ طلبك جاهز كده:\n\n" + cartSummary() + "\n\nتحب يبقى *توصيل* ولا *استلام من الفرع*؟",
      chips: [{ t: "توصيل 🛵", send: "توصيل" }, { t: "استلام من الفرع 🏪", send: "استلام" }]
    };
  }
  function askAddr() {
    S.order.stage = "addr";
    return { text: "ماشي، توصيل 🛵\nاكتبلي العنوان بالتفصيل (المنطقة، الشارع، رقم العمارة، وعلامة مميزة لو فيه).\n\nالتوصيل حسب المنطقة والفرع بيحدد المدة والسعر على واتساب." };
  }
  function askContact() {
    S.order.stage = "contact";
    return { text: "آخر حاجة: اكتبلي *اسمك* و*رقم موبايلك* في رسالة واحدة." };
  }
  function orderReview() {
    var o = S.order;
    o.stage = "review";
    var t = "راجع طلبك:\n\n" + cartLines() +
      "\n\nالمجموع: *" + fmt(orderTotal(o)) + "*" +
      (o.type === "delivery" ? "\nالتوصيل: حسب المنطقة (الفرع بيحدد السعر والمدة)" : "\nاستلام من الفرع") +
      "\nالاسم: " + o.name + "\nالموبايل: " + o.phone +
      (o.addr ? "\n" + (o.type === "delivery" ? "العنوان: " : "ملاحظات: ") + o.addr : "") +
      "\n\nأأكد الطلب وأطلعلك الفاتورة المصورة؟";
    return { text: t, chips: [{ t: "أكد الطلب ✅", send: "تمام أكد" }, { t: "أضيف حاجة", send: "أضيف حاجة" }, { t: "ألغي", send: "ألغي الطلب" }] };
  }
  function orderStep(text, nq) {
    var o = S.order;
    if (/^(الغاء|الغي|بلاش|ألغي|الغى)/.test(nq) || /الغي الطلب/.test(nq)) {
      S.order = null;
      return { text: "خلاص، لغيت الطلب. لو حبيت تبدأ من جديد أنا موجود ☕" };
    }
    /* اختيار توصيل/استلام أثناء مرحلة الإضافة: نكمل التدفق قبل أي رد معلوماتي */
    if (o.stage === "items" && o.lines.length) {
      if (/(توصيل|دليفري|دليفرى|delivery|لحد البيت)/.test(nq)) { o.type = "delivery"; return askAddr(); }
      if (/(استلام|في الفرع|هاجي|هاستلم|pickup|من الفرع|بنفسي)/.test(nq)) { o.type = "pickup"; return askContact(); }
    }
    if (o.stage !== "type") {
      var ir2 = infoReply(nq, text);
      if (ir2) { ir2.text = ir2.text + "\n\n(طلبك محفوظ 👍 كمل لما تحب)"; return ir2; }
      if (/(المنيو|منيو|القائمه)/.test(nq)) return { text: menuOverview(), chips: CAT_CHIPS.slice(0, 4) };
    }
    if (o.stage === "items") {
      /* لو قال «توصيل» أو «استلام» وهو لسه بيضيف: نكمل التدفق بدل ما نرد معلومة */
      if (/(توصيل|دليفري|دليفرى|delivery|لحد البيت)/.test(nq) && o.lines.length) { o.type = "delivery"; return askAddr(); }
      if (/(استلام|في الفرع|هاجي|هاستلم|pickup|من الفرع|بنفسي)/.test(nq) && o.lines.length) { o.type = "pickup"; return askContact(); }
      if (STOP.test(nq)) { if (!o.lines.length) { S.order = null; return { text: "مفيش حاجة في الطلب لسه. تحب تشوف المنيو؟", chips: CAT_CHIPS.slice(0, 3) }; } return askType(); }
      if (/^(اضيف|هضيف|زود|عايز اضيف)/.test(nq)) return { text: "زود اللي تحبه، واكتبه بالكمية (مثال: 2 لاتيه)." };
      var parsed = parseOrderItems(text);
      if (!parsed.length) {
        return { text: "معلش، مش لاقي الصنف ده في منيو SASCOFFE. اكتب اسم حاجة من المنيو أو قولّي «المنيو» أشوفك الأقسام.", chips: CAT_CHIPS.slice(0, 3) };
      }
      var asked = null;
      parsed.forEach(function (p) {
        if (p.ask) { asked = { items: p.ask, q: p.q }; return; }
        addLine(p.item, p.q);
      });
      if (asked) {
        S.choice = { kind: "item", options: asked.items };
        S.choiceQty = asked.q;
        return {
          text: "فيه أكتر من حاجة بالاسم ده، تحب أنهي واحدة؟",
          chips: asked.items.map(function (it) { return { t: it.n + " · " + priceLine(it), send: it.n }; })
        };
      }
      return orderItemsReply();
    }
    if (o.stage === "type") {
      if (/(توصيل|دليفري|دليفرى|delivery|لحد البيت|عندي)/.test(nq)) { o.type = "delivery"; return askAddr(); }
      if (/(استلام|في الفرع|هاجي|هاستلم|pickup|من الفرع|بنفسي)/.test(nq)) { o.type = "pickup"; return askContact(); }
      return { text: "قولّي بس: *توصيل* ولا *استلام من الفرع*؟", chips: [{ t: "توصيل 🛵", send: "توصيل" }, { t: "استلام 🏪", send: "استلام" }] };
    }
    if (o.stage === "addr") {
      if (text.length < 4) return { text: "اكتب العنوان بالتفصيل أكتر شوية 🙏 (المنطقة والشارع ورقم العمارة)" };
      o.addr = text.trim();
      return askContact();
    }
    if (o.stage === "contact") {
      var ph = (toEnDigits(text).match(/01\d{9}/) || [])[0];
      if (!ph) return { text: "محتاج رقم موبايلك عشان الفرع يطمن على الطلب 🙏 (11 رقم يبدأ بـ 01)" };
      o.phone = ph;
      var nm = text.replace(ph, " ").replace(/(اسمي|انا|أنا|الاسم|رقمي|رقم|موبايلي|تليفوني|هو|:)/g, " ").replace(/\s+/g, " ").trim();
      o.name = nm || "عميل";
      return orderReview();
    }
    if (o.stage === "review") {
      if (NO.test(nq) && !YES.test(nq)) { S.order = null; return { text: "خلاص، لغيت الطلب. لو حبيت تبدأ من جديد قولّي." }; }
      if (/(اضيف|هضيف|زود|تعديل)/.test(nq)) { o.stage = "items"; return { text: "اتفضل، زود اللي تحبه." }; }
      if (YES.test(nq)) return finishOrder();
      return { text: "أأكد الطلب؟ اكتب «تمام» وأنا أطلعلك الفاتورة المصورة.", chips: [{ t: "أكد الطلب ✅", send: "تمام أكد" }, { t: "ألغي", send: "ألغي الطلب" }] };
    }
    return { text: "قولّي تحب تعمل إيه؟" };
  }
  function orderItemsReply() {
    return {
      text: "تمام، زودته ☕\n\n" + cartSummary() + "\n\nتحب تضيف حاجة تانية؟ لو خلصت قولّي «خلاص».",
      chips: [{ t: "خلاص", send: "خلاص" }, { t: "المنيو", send: "المنيو" }, { t: "ألغي", send: "ألغي الطلب" }]
    };
  }
  function startOrder(text) {
    S.order = newOrder();
    S.order.stage = "items";
    var parsed = parseOrderItems(text);
    var asked = null;
    parsed.forEach(function (p) {
      if (p.ask) { asked = p; return; }
      addLine(p.item, p.q);
    });
    if (asked) {
      S.choice = { kind: "item", options: asked.ask };
      S.choiceQty = asked.q;
      return { text: "فيه أكتر من حاجة بالاسم ده، تحب أنهي واحدة؟", chips: asked.ask.map(function (it) { return { t: it.n + " · " + priceLine(it), send: it.n }; }) };
    }
    if (!S.order.lines.length) {
      return { text: "أهلاً ☕ تحب تطلب إيه؟ اكتب الأصناف بالكمية (مثال: لاتيه و 2 موهيتو بلو بيري)، أو قولّي «المنيو» وأنا أوريك الأقسام.", chips: CAT_CHIPS.slice(0, 4) };
    }
    return orderItemsReply();
  }

  /* ------------------------ فهم السؤال والرد ------------------------ */
  var R = {
    greet: function () {
      return { text: pick(["أهلاً بيك في SASCOFFE ☕ أنا *ساس*، مساعدك على الموقع. أسألني عن أي حاجة في المنيو أو الأسعار، أو قولّي «عايز أطلب» وأنا أجهزلك الطلب.",
        "أهلاً ☕ أنا *ساس* من SASCOFFE. تحب تشوف المنيو، ولا أسألك تحب تشرب إيه؟"]) , chips: [{ t: "المنيو", send: "المنيو" }, { t: "عرض اليوم 🔥", send: "عرض اليوم" }, { t: "عايز أطلب", send: "عايز أطلب" }] };
    },
    hours: function () {
      return { text: "بنفتح *" + KB.hours.daily + "* 🕘\n\nوفي أي وقت تحب تطلب، الموقع شغال 24 ساعة والطلب بيوصلنا على واتساب." };
    },
    location: function () {
      return { text: "مكاننا: *" + KB.address.text + "* 📍\n\n[افتح الموقع على الخريطة](" + KB.address.map + ")\nلو محتاج وصف أدق، كلمنا على واتساب " + WA_DISPLAY + "." };
    },
    delivery: function () {
      return { text: "بنوصّل 🛵 — " + KB.delivery.rule + ".\nالفرع بيأكدلك المدة والسعر على واتساب قبل التحضير، ومفيش رقم توصيل ثابت أقوله من عندي.\n\n" + KB.delivery.note + "." };
    },
    pay: function () {
      return { text: "الدفع:\n• " + KB.pay.cash + "\n• فودافون كاش على *" + KB.pay.vodafone + "*\n• إنستاباي على *" + KB.pay.instapay + "*\n\n" + KB.pay.note + "." };
    },
    loyalty: function () {
      var t = KB.loyalty.tiers.map(function (x) { return "• " + x.pts.toLocaleString("ar-EG") + " نقطة = " + x.label; }).join("\n");
      return { text: "نظام النقاط ⭐\n" + KB.loyalty.note + ":\n" + t + "\n\nرصيدك بيتأكد من الفرع، ولو حابب تعرف رصيدك اسألنا على واتساب " + WA_DISPLAY + "." };
    },
    deal: function () {
      var d = liveDeal();
      if (d && d.item) return { text: "عرض اليوم 🔥\n*" + d.item + "* بخصم " + d.pct + "%\n" + KB.deal.note + ".\n\nعايزه في طلبك؟", chips: [{ t: "ضيفه للطلب", send: "عايز " + d.item }] };
      if (d) return { text: "فيه عرض شغال دلوقتي على الصفحة الرئيسية 🔥 — " + KB.deal.note + ".\nشوف كارت «عرض اليوم» فوق وأنا أحسبهولك في الطلب." };
      return { text: "مفيش عرض شغال دلوقتي غير نظام النقاط ⭐ — " + KB.loyalty.note + ".\nأول ما ينزل عرض هتلاقيه على الصفحة الرئيسية وأقدر أحسبهولك في الطلب." };
    },
    beans: function () {
      var b = KB.beans, p = b.prices;
      return { text: "بن SASCOFFE 🫘 محمص طازج:\n• سادة: ربع كيلو " + fmt(p.plain.q) + " · نص كيلو " + fmt(p.plain.h) + " · كيلو " + fmt(p.plain.kg) +
        "\n• محوج: ربع كيلو " + fmt(p.spiced.q) + " · نص كيلو " + fmt(p.spiced.h) + " · كيلو " + fmt(p.spiced.kg) +
        "\n\nالتحميص: " + b.roasts.join(" / ") + "\nالطحن: " + b.grinds.join(" / ") +
        "\n\n[صفحة المتجر](" + b.page + ") — والتوصيل والدفع زي المنيو." };
    },
    matches: function () {
      var m = KB.matches;
      return { text: "بينزل عندنا المباريات على شاشات SASCOFFE ⚽\n• بنحجزلك مكان، " + m.seats.toLocaleString("ar-EG") + " مكان للمباراة، وأقصى " + m.maxPerBooking.toLocaleString("ar-EG") + " أفراد في الحجز الواحد.\n• " + m.rule + ".\n\nالحجز من أيقونة ⚽ «مباريات اليوم» في الهيدر، وبيتأكد لما الفرع يرد عليك." };
    },
    radio: function () {
      return { text: "فيه *راديو SAS* 🎵 — بلاي ليست أغاني مصرية نضيفة تسمعها وانت قاعد، من أيقونة النوتة في الهيدر أو من القائمة." };
    },
    about: function () {
      return { text: "أنا *ساس*، مساعد SASCOFFE على الموقع ☕\nبرد على أسئلة المنيو والأسعار والمواعيد والتوصيل والعروض، وبجهزلك طلبك وفاتورته على واتساب الفرع.\n\n" + "لو محتاج حد من الفرع نفسه، أقدر أوصلك بيهم على واتساب " + WA_DISPLAY + "." };
    },
    thanks: function () { return { text: pick(["تحت أمرك في أي وقت ☕", "العفو 🙏 نورت SASCOFFE"]), chips: [{ t: "عايز أطلب", send: "عايز أطلب" }] }; },
    bye: function () { return { text: "تشرفنا ☕ مستنينك في SASCOFFE .. PLAY MODE ON" }; },
    human: function (raw) {
      return { text: handoffText(), wa: waLink(handoffMsg(raw)) };
    },
    complaint: function (raw) {
      return { text: "آسف إن ده حصل 🙏 كلامك مهم جدًا لينا، وبحب أوديه لحد من الفرع يرد عليك بنفسه.\n\n" + "ابعتلنا على واتساب " + WA_DISPLAY + " وأنا بجهزلك الرسالة.", wa: waLink("*شكوى من مساعد الموقع*\n" + raw) };
    },
    recommend: function () {
      var best = bestsellers();
      var d = liveDeal();
      var t = "";
      if (best && best.length) t += "الأكثر طلبًا عندنا دلوقتي: *" + best.join("* · *") + "* 🔥\n";
      if (d && d.item) t += "وعرض اليوم: *" + d.item + "* بخصم " + d.pct + "% 🔥\n";
      if (!t) t = "مش بحب أقولك «الأكثر طلبًا» من غير أرقام حقيقية، بس أقدر أقولك الأقسام اللي بتمشي عندنا: ميلك شيك، فرابيه، وقهوة ساقعة ❄️\n";
      return { text: t + "\nتحب أرشحلك حاجة على مزاجك؟ قولّي بتحب القهوة ولا الحلو ولا الساقع.", chips: [{ t: "قهوة", send: "عايز حاجة قهوة" }, { t: "حلو", send: "عايز حاجة حلوة" }, { t: "ساقع", send: "عايز حاجة ساقعة" }] };
    },
    menu: function () { return { text: menuOverview(), chips: CAT_CHIPS.slice(0, 4) }; }
  };

  /* كل الأسئلة العامة (مواعيد/مكان/توصيل/دفع/نقاط/عروض/بن/مباريات/راديو/شكوى)
     في مكان واحد، عشان تشتغل جوه تدفق الطلب برضه. */
  function infoReply(nq, text) {
    if (/(موظف|حد بشري|بني ادم|كلمني|مشرف|مسؤول|مسئول|اتكلم مع حد)/.test(nq)) return R.human(text);
    if (/(شكوي|زعلان|مشكله|غلط|بارد|متاخر|استنيت|مش راضي|سيء|وحش|تعويض)/.test(nq)) return R.complaint(text);
    if (/(مواعيد|امتي|بتقفل|بتفتح|فاتح|مفتوح|قافل|ساعات العمل|open|close)/.test(nq)) return R.hours();
    if (/(توصيل|دليفري|دليفرى|بتوصلو|بتوصلوا|توصلوا|الشحن|delivery)/.test(nq)) return R.delivery();
    if (/(فين|عنوان|مكانكم|مكانكو|لوكيشن|خريطه|موقعكم|فرعكم|location|map)/.test(nq)) return R.location();
    if (/(فودافون كاش|انستاباي|instapay|فيزا|دفع|اقدر ادفع|الدفع|payment|كاش)/.test(nq)) return R.pay();
    if (/(نقاط|نقط|ولاء|رصيدي|خصم دائم|loyalty)/.test(nq)) return R.loyalty();
    if (/(عرض اليوم|عروض|اوفير|برومو|خصم|ديسكاونت|offer|deal)/.test(nq)) return R.deal();
    if (/((^|\s)بن(\s|$)|متجر|كيلو|ساده|محوج|حبوب|مطحون|coffee beans|roast)/.test(nq)) return R.beans();
    if (/(مباريات|ماتش|ماتشات|بث|الدوري|match|football)/.test(nq)) return R.matches();
    if (/(راديو|موسيقي|اغاني|بلاي ليست|radio|spotify)/.test(nq)) return R.radio();
    if (/(حجز|طاوله|احجز|reservation)/.test(nq)) return { text: "حجز الطاولات والمباريات من الموقع نفسه 🪑\n• المباريات: أيقونة ⚽ «مباريات اليوم» في الهيدر، " + KB.matches.seats.toLocaleString("ar-EG") + " مكان للمباراة وأقصى " + KB.matches.maxPerBooking.toLocaleString("ar-EG") + " في الحجز.\n• غير كده، كلمنا على واتساب " + WA_DISPLAY + " ونحجزلك.", wa: waLink("عايز أحجز طاولة في SASCOFFE") };
    if (/(انت مين|مين انت|بوت|روبوت|ذكاء اصطناعي|شات جي بي تي|ai|مساعد)/.test(nq)) return R.about();
    if (/(السلام عليكم|^اهلا|^أهلا|^هاي|^هلا|^سلام$|صباح الخير|مساء الخير|^hi|^hello|^hey)/.test(nq)) return R.greet();
    if (/(شكرا|متشكر|تسلم|شكرًا|thanks|thank)/.test(nq)) return R.thanks();
    if (/(مع السلامه|باي|bye|يلا سلام|سلام عليكم ورحمه)/.test(nq)) return R.bye();
    return null;
  }

  function priceIntent(nq) { return /(بكام|سعر|السعر|بكام ده|كام بقى|كام بقي|بكام بقى|how much)/.test(nq) || /(^|\s)كام(\s|$)/.test(nq); }
  function orderIntent(nq) { return /(اطلب|هطلب|اوردر|اوردار|طلب جديد|عايز اطلب|عاوز اطلب|ممكن اطلب|هاخد طلب)/.test(nq); }
  function wantIntent(nq) { return /^(عايز|عاوز|ممكن|هاخد|اديني|أنا عايز|انا عايز|هطلب)/.test(nq); }

  function answer(raw) {
    var text = String(raw == null ? "" : raw).trim();
    var nq = norm(text);
    if (!nq) return { text: "اكتبلي سؤالك وأنا أرد عليك 🙏" };

    /* اختيار معلّق لصنف مش واضح */
    if (S.choice && S.choice.kind === "item") {
      var ch = matchItems(text).filter(function (h) { return S.choice.options.some(function (o) { return o.n === h.it.n; }); })[0];
      if (ch) {
        var q = S.choiceQty || 1; S.choice = null;
        if (S.order) { addLine(ch.it, q); return orderItemsReply(); }
        S.last = [ch.it];
        return { text: priceAnswer(ch.it) };
      }
    }
    /* داخل تدفق طلب */
    if (S.order && S.order.stage) return orderStep(text, nq);

    var ir = infoReply(nq, text);
    if (ir) return ir;

    /* الساقع قبل قائمة الأقسام: «عندكم ايه ساقع؟» */
    if (/(ساقع|ساقعه|بارد|بارده|مثلج|مثلجه|ايس|cold)/.test(nq) && !/(المنيو|منيو|القائمه|menu)/.test(nq)) {
      return {
        text: "الساقع عندنا ٣ أقسام ❄️\n\n" + catList("مشروبات مثلجة") + "\n\n" + catList("عصائر") + "\n\n" + catList("موهيتو"),
        chips: [{ t: "عايز أطلب", send: "عايز أطلب" }]
      };
    }

    /* المنيو والأسعار */
    if (/(المنيو|منيو|القائمه|menu|عندكم ايه|عندكو ايه|ايه عندكم|في ايه|الاكل|المشروبات)/.test(nq)) return R.menu();

    var hits = matchItems(text);
    var cat = categoryOf(text);

    if (priceIntent(nq)) {
      if (hits.length) { S.last = [hits[0].it]; return { text: priceAnswer(hits[0].it) }; }
      if (cat) { var cl = catList(cat); if (cl) return { text: cl }; }
      return { text: "أسعار كل حاجة على المنيو معروضة في الموقع، ولو قلتلي اسم الصنف أقولك سعره على طول." };
    }
    var browse = /(اشوف|أشوف|شوف|وريني|اعرف|أعرف|قوليلي|عندكم|عندكو|موجود|فيه عندكم)/.test(nq);
    if (browse) {
      if (hits.length && hits[0].score >= 80) { S.last = [hits[0].it]; return { text: priceAnswer(hits[0].it), chips: [{ t: "عايز أطلبه", send: "عايز " + hits[0].it.n }] }; }
      if (cat) { var cb = catList(cat); if (cb) return { text: cb, chips: [{ t: "عايز أطلب", send: "عايز أطلب" }] }; }
      if (hits.length) { S.last = [hits[0].it]; return { text: priceAnswer(hits[0].it), chips: [{ t: "عايز أطلبه", send: "عايز " + hits[0].it.n }] }; }
    }
    if (orderIntent(nq)) return startOrder(text);
    if (!browse && wantIntent(nq) && hits.length) return startOrder(text);

    if (/(ترشح|اقترح|تنصح|ايه الحلو|ايه احسن|اجيب ايه|اخد ايه|recommend)/.test(nq)) return R.recommend();
    if (/(قهوة|حلو|ساقع|ساقع|بارد)/.test(nq) && hits.length === 0) {
      if (/قهوة/.test(nq)) return { text: catList("إسبريسو وقهوة") + "\n\nوعندنا ساقع كمان: آيس لاتيه " + fmt(byName("آيس لاتيه").p) + " ❄️" };
      if (/حلو/.test(nq)) return { text: catList("ميلك شيك") };
      return { text: catList("مشروبات مثلجة") };
    }
    if (hits.length) {
      S.last = [hits[0].it];
      if (hits.length > 1 && hits[1].score >= hits[0].score - 6) {
        S.choice = { kind: "item", options: hits.slice(0, 4).map(function (h) { return h.it; }) };
        return { text: "قصدك أنهي واحدة؟", chips: S.choice.options.map(function (it) { return { t: it.n + " · " + priceLine(it), send: it.n }; }) };
      }
      var it = hits[0].it;
      return { text: it.n + " من قسم " + it.cat + ": *" + priceLine(it) + "*" + (it.opt !== "none" ? "\n(وبنسألك على السكر/الثلج وانت بتطلب)" : "") + "\n\nتحب أضيفه لطلبك؟", chips: [{ t: "أيوه ضيفه", send: "عايز " + it.n }, { t: "المنيو", send: "المنيو" }] };
    }
    if (cat) { var cl2 = catList(cat); if (cl2) return { text: cl2, chips: [{ t: "عايز أطلب", send: "عايز أطلب" }] }; }

    /* مش فاهم */
    return {
      text: "معلش، مش متأكد إني فهمت 🙏 أقدر أساعدك في: المنيو والأسعار، المواعيد، التوصيل، الدفع، النقاط، عروض، متجر البن، المباريات، أو تجهيز طلب.\nولو محتاج حاجة تانية كلمنا على واتساب " + WA_DISPLAY + ".",
      chips: [{ t: "المنيو", send: "المنيو" }, { t: "المواعيد", send: "المواعيد" }, { t: "عايز أطلب", send: "عايز أطلب" }, { t: "عرض اليوم", send: "عرض اليوم" }],
      wa: waLink(handoffMsg(text))
    };
  }

  /* --------------------------- الفاتورة المصورة ---------------------------
     نفس تخطيط فاتورة الداشبورد (staff/index.html → invMarkup) عشان الفرع يبقى
     عنده فورمات واحد: 760px، هيدر أسود باللوجو، جدول أصناف، إجمالي برتقالي. */
  function invOrder() {
    var o = S.order;
    return {
      number: o.ref,
      name: o.name || "عميل",
      phone: o.phone || "",
      label: "بانتظار تأكيد الفرع",
      when: o.when || now(),
      d: {
        type: o.type,
        addr: o.addr,
        pay: o.type === "delivery" ? "الدفع عند الاستلام" : "الدفع في الفرع",
        items: o.lines.map(function (l) { return { n: l.n, q: l.q, p: l.p, o: l.o || "" }; })
      }
    };
  }
  function arNum(x) {
    return String(x).replace(/[0-9]/g, function (d) { return "٠١٢٣٤٥٦٧٨٩"[d]; });
  }
  function invMarkup(o, logo) {
    var d = o.d || {}, it = d.items || [];
    var sum = it.reduce(function (a, i) { return a + (Number(i.p) || 0) * (Number(i.q) || 0); }, 0);
    var row = function (k, v) {
      return '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:7px 0;border-bottom:1px solid #efe6db"><span style="color:#8a7767;font-size:14px;white-space:nowrap">' + esc(k) + '</span><b style="font-size:15px;text-align:left">' + esc(v) + '</b></div>';
    };
    var rowRaw = function (k, html) {
      return '<div style="display:flex;justify-content:space-between;align-items:baseline;gap:16px;padding:7px 0;border-bottom:1px solid #efe6db"><span style="color:#8a7767;font-size:14px;white-space:nowrap">' + esc(k) + '</span><b style="font-size:15px;text-align:left">' + html + '</b></div>';
    };
    var kv = rowRaw("رقم الطلب", '<span dir="ltr" style="unicode-bidi:isolate">#' + esc(o.number) + '</span>') + row("التاريخ", arWhen(o.when || now())) +
      row("العميل", o.name || "") + row("الموبايل", o.phone || "");
    if (d.type) kv += row("نوع الطلب", d.type === "delivery" ? "توصيل" : "استلام من الفرع");
    if (d.type === "delivery") kv += row("مدة التوصيل", "الفرع بيحددها");
    if (d.addr) kv += row(d.type === "delivery" ? "العنوان" : "طاولة/ملاحظة", d.addr);
    if (d.pay) kv += row("الدفع", d.pay);
    kv += row("الحالة", o.label || "");
    var rows = it.map(function (i) {
      var line = (Number(i.p) || 0) * (Number(i.q) || 0);
      return '<tr><td style="padding:9px 4px;border-bottom:1px solid #f2ebe3;text-align:right;font-weight:bold;font-size:15px">' + esc(i.n) +
        (i.o ? '<div style="font-weight:normal;font-size:12px;color:#8a7767;margin-top:2px">' + esc(i.o) + '</div>' : '') + '</td>' +
        '<td style="padding:9px 4px;border-bottom:1px solid #f2ebe3;text-align:center;font-size:14px">' + esc(arNum(i.q)) + '</td>' +
        '<td style="padding:9px 4px;border-bottom:1px solid #f2ebe3;text-align:center;font-size:14px">' + esc(arNum(i.p)) + '</td>' +
        '<td style="padding:9px 4px;border-bottom:1px solid #f2ebe3;text-align:left;font-weight:bold;font-size:15px">' + arNum(line) + '</td></tr>';
    }).join("");
    var table = it.length
      ? '<table style="width:100%;border-collapse:collapse;margin-top:14px"><tr><th style="text-align:right;font-size:13px;color:#6b5a4b;background:#f6efe7;padding:8px 4px">الصنف</th><th style="font-size:13px;color:#6b5a4b;background:#f6efe7;padding:8px 4px">الكمية</th><th style="font-size:13px;color:#6b5a4b;background:#f6efe7;padding:8px 4px">السعر</th><th style="text-align:left;font-size:13px;color:#6b5a4b;background:#f6efe7;padding:8px 4px">الإجمالي</th></tr>' + rows + '</table>'
      : '<div style="color:#8a7767;font-size:14px;padding:14px 0">تفاصيل الأصناف غير متاحة</div>';
    var feeRow = d.type === "delivery"
      ? '<div style="display:flex;justify-content:space-between;padding:7px 0"><span style="color:#8a7767;font-size:14px">التوصيل</span><b style="font-size:15px">حسب المنطقة (الفرع)</b></div>'
      : '<div style="display:flex;justify-content:space-between;padding:7px 0"><span style="color:#8a7767;font-size:14px">التوصيل</span><b style="font-size:15px">استلام من الفرع</b></div>';
    return '<div style="width:760px;background:#fff;color:#1a120c;font-family:Tahoma,Arial,sans-serif" dir="rtl">' +
      '<div style="background:#000;padding:16px 26px;display:flex;align-items:center;justify-content:space-between">' +
        '<div>' + (logo ? '<img src="' + logo + '" width="130" style="width:130px;height:auto;display:block" alt="SASCOFFE">' : '<div style="color:#f0a24a;font-size:28px;font-weight:bold;letter-spacing:1px">SASCOFFE</div><div style="color:#fdba74;font-size:12px;letter-spacing:2px;margin-top:2px">PLAY MODE ON</div>') + '</div>' +
        '<div style="text-align:left"><div style="color:#fff;font-size:18px;font-weight:bold">فاتورة طلب</div><div style="color:#d9cdc1;font-size:13px;margin-top:2px"><span dir="ltr" style="unicode-bidi:isolate">#' + esc(o.number) + '</span></div></div>' +
      '</div>' +
      '<div style="padding:16px 26px 22px">' + kv + table +
        '<div style="margin-top:16px;display:flex;justify-content:space-between;padding:7px 0"><span style="color:#8a7767;font-size:14px">مجموع الأصناف</span><b style="font-size:15px">' + arNum(sum) + ' ج</b></div>' + feeRow +
        '<div style="border-top:1px solid #e2d5c4;margin-top:8px;padding-top:10px;display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:20px">الإجمالي</b><b style="font-size:22px;color:#f26a1b">' + arNum(sum) + ' ج</b></div>' +
        '<div style="font-size:12px;color:#8a7767;margin-top:6px">الإجمالي قبل التوصيل — الفرع بيحدد سعر التوصيل حسب المنطقة.</div>' +
        '<div style="border-top:1px solid #e2d5c4;margin-top:16px;padding-top:12px;text-align:center"><div style="font-size:14px;font-weight:bold">شكراً لزيارتكم SASCOFFE</div><div style="font-size:12px;color:#8a7767;margin-top:4px">01002114412 · SASCOFFE .. PLAY MODE ON</div></div>' +
      '</div></div>';
  }
  function logoData() {
    if (window.__sasLogoP) return window.__sasLogoP;
    var base = (KB.brand.site || location.href).replace(/[^/]*$/, "");
    window.__sasLogoP = fetch(base + "logo-3d.jpg", { cache: "force-cache" })
      .then(function (r) { return r.blob(); })
      .then(function (b) { return new Promise(function (res, rej) { var fr = new FileReader(); fr.onload = function () { res(fr.result); }; fr.onerror = rej; fr.readAsDataURL(b); }); })
      .catch(function () { return ""; });
    return window.__sasLogoP;
  }
  /* نفس مسار الداشبورد: SVG + foreignObject → canvas ×2 → PNG */
  function invFile(o) {
    return logoData().then(function (logo) {
      return new Promise(function (res, rej) {
        try {
          var host = document.createElement("div");
          host.style.cssText = "position:fixed;left:-10000px;top:0;width:760px;background:#fff";
          host.innerHTML = invMarkup(o, logo);
          document.body.appendChild(host);
          var W = 760, H = Math.ceil(host.offsetHeight) || 900;
          var xhtml = host.innerHTML.replace(/<(img|br|hr|input)([^>]*?)\s*\/?>/g, "<$1$2/>");
          var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject x="0" y="0" width="' + W + '" height="' + H + '"><div xmlns="http://www.w3.org/1999/xhtml">' + xhtml + '</div></foreignObject></svg>';
          host.remove();
          var img = new Image();
          img.onload = function () {
            try {
              var c = document.createElement("canvas");
              c.width = W * 2; c.height = H * 2;
              var x = c.getContext("2d");
              x.fillStyle = "#ffffff"; x.fillRect(0, 0, c.width, c.height);
              x.scale(2, 2); x.drawImage(img, 0, 0, W, H);
              c.toBlob(function (b) {
                if (!b) return rej(new Error("no blob"));
                res({ file: new File([b], "SASCOFFE-" + o.number + ".png", { type: "image/png" }), dataUrl: c.toDataURL("image/png") });
              }, "image/png");
            } catch (e) { rej(e); }
          };
          img.onerror = function () { rej(new Error("svg load")); };
          img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
        } catch (e) { rej(e); }
      });
    });
  }
  function waOrderMsg(o) {
    var d = o.d, lines = d.items.map(function (i) {
      return "• " + i.n + " × " + i.q + " — " + (i.p * i.q) + " ج";
    }).join("\n");
    var sum = d.items.reduce(function (a, i) { return a + i.p * i.q; }, 0);
    return [
      "*SASCOFFE* ☕ *طلب من مساعد الموقع*",
      "#" + o.number,
      arWhen(o.when || now()),
      "━━━━━━━━━━━━",
      "*نوع الطلب:* " + (d.type === "delivery" ? "توصيل" : "استلام من الفرع"),
      "*طريقة الدفع:* " + d.pay,
      "*الاسم:* " + o.name,
      "*الموبايل:* " + o.phone,
      (d.type === "delivery" && d.addr) ? "*العنوان:* " + d.addr : "",
      (d.type !== "delivery" && d.addr) ? "*ملاحظات:* " + d.addr : "",
      "━━━━━━━━━━━━",
      "*تفاصيل الطلب*",
      lines,
      "*الإجمالي:* " + sum + " ج",
      d.type === "delivery" ? "التوصيل بيتحدد حسب المنطقة." : "",
      "━━━━━━━━━━━━",
      "شكراً لطلبك من SASCOFFE ☕",
      "01002114412 · SASCOFFE .. PLAY MODE ON"
    ].filter(Boolean).join("\n");
  }
  function finishOrder() {
    var o = S.order;
    o.stage = "done";
    var inv = invOrder();
    var msg = waOrderMsg(inv);
    S.order = null;
    return {
      text: "تمام ✅ دي فاتورتك من SASCOFFE.\n\nحمّلها أو ابعتها للفرع على واتساب بالزرار اللي تحت، والفرع يأكدلك الطلب وميعاد التوصيل.",
      invoice: { order: inv, msg: msg, wa: waLink(msg) }
    };
  }

  /* ------------------------------- الصوت -------------------------------
     سماع: Web Speech API (ar-EG). رد: صوت الجهاز العربي لو موجود.
     لو الجهاز مفيهوش صوت عربي → المساعد يرد نص بس ويقول للمستخدم.
     لو حبيت صوت أعلى جودة بعدين: حط endpoint في window.SAS_TTS قبل تحميل
     الملف، والمساعد هيبعت النص هناك ويشغل الـ audio الراجع. */
  /* قاعدة الخصوصية: أي صوت بيروح لخدمة خارجية بياخد نص عام بس.
     ممنوع يتسرب اسم، رقم موبايل، عنوان، رقم طلب، أو ملاحظات طلب.
     صوت الجهاز محلي، فمفيش أي خروج للشبكة هناك. */
  function piiFree(t) {
    var s = String(t || "");
    if (/(الاسم\s*:|الموبايل\s*:|العنوان\s*:|رقم الطلب|فاتورتك|راجع طلبك|طلبك جاهز|SAS-\d|wa\.me)/.test(s)) return "";
    s = s.replace(/\d{5,}/g, " ");
    return s.replace(/\s+/g, " ").trim();
  }

  /* حزمة الصوت: ردود جاهزة متسجلة بصوت نيون مصري (بدون سيرفر ولا حساب).
     assistant/voice/q0..q19.mp3 + manifest.json فيه توقيت كل رد جوه الجزء بتاعه.
     لتغيير الصوت لاحقًا: تولّد الحزمة تاني بنفس الأسماء وتستبدل الملفين،
     من غير أي تعديل في الكود. */
  var PACK = (function () {
    var url = (window.SAS_TTS && window.SAS_TTS.pack) || "assistant/voice/manifest.json";
    var base = url.replace(/[^/]*$/, "");
    var man = null, started = false, cur = null, curIdx = -1, stopAt = 0;
    var cache = {};
    function hash(t) {
      var h = 5381;
      for (var i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) >>> 0;
      return h.toString(16);
    }
    function srcOf(i) {
      var p = man && man.parts && man.parts[i];
      if (p && p.file) return String(p.file).replace(/^\//, "");
      if (man && man.file) return String(man.file).replace(/^\//, "");
      return base + "q" + i + ".mp3";
    }
    function tick() {
      if (cur && stopAt && cur.currentTime >= stopAt) { try { cur.pause(); } catch (e) {} }
    }
    function get(i) {
      if (cache[i]) return cache[i];
      var a = new Audio(srcOf(i));
      a.preload = "auto";
      try { a.setAttribute("playsinline", ""); } catch (e) {}
      a.addEventListener("timeupdate", tick);
      cache[i] = a;
      return a;
    }
    function preload(i) {
      if (!man) return;
      if (man.parts && !man.parts[i]) return;
      try { var a = get(i); if (a.readyState < 1) a.load(); } catch (e) {}
    }
    function trim(keep) {
      for (var k in cache) {
        if (+k === keep) continue;
        try { cache[k].pause(); } catch (e) {}
        delete cache[k];
      }
    }
    function load() {
      if (started) return;
      started = true;
      try {
        fetch(url, { cache: "force-cache" }).then(function (r) { return r.json(); })
          .then(function (m) { if (m && m.clips) { man = m; preload(0); } })
          .catch(function () {});
      } catch (e) {}
    }
    return {
      load: load,
      get ready() { return !!man; },
      play: function (text, onFail) {
        load();
        if (!man) return false;
        var span = man.clips[hash(text)];
        if (!span) return false;
        /* الحزمة ممكن تكون ملف واحد [بداية, مدة] أو أجزاء [رقم الجزء, بداية, مدة] */
        var i = 0, st = 0, dur = 0;
        if (span.length >= 3) { i = span[0] | 0; st = +span[1] || 0; dur = +span[2] || 0; }
        else { st = +span[0] || 0; dur = +span[1] || 0; }
        try {
          if (cur && curIdx !== i) { try { cur.pause(); } catch (e) {} }
          cur = get(i); curIdx = i;
          stopAt = st + dur;
          var go = function () {
            try { cur.currentTime = st + 0.02; } catch (e) {}
            try { var pr = cur.play(); if (pr && pr.catch) pr.catch(function () {}); } catch (e) {}
          };
          if (cur.readyState >= 1) go();
          else {
            cur.addEventListener("loadedmetadata", go, { once: true });
            try { cur.load(); } catch (e) {}
          }
          if (onFail) {
            cur.addEventListener("error", function () { try { onFail(); } catch (e) {} }, { once: true });
          }
          preload(i + 1);
          trim(i);
          return true;
        } catch (e) { return false; }
      },
      stop: function () { if (cur) { try { cur.pause(); } catch (e) {} } },
      playing: function () { return !!(cur && !cur.paused && cur.currentTime > 0 && cur.readyState >= 2); }
    };
  })();

  var VOICE = (function () {
    var synth = window.speechSynthesis || null;
    var pref = null, on = true;
    var NAMES = { m: "ar-EG-ShakirNeural", f: "ar-EG-SalmaNeural" };
    var LABEL = { m: "صوت رجالي", f: "صوت ست" };
    var who = "m";
    try { on = localStorage.getItem("sas_assistant_voice") !== "off"; } catch (e) {}
    try { who = localStorage.getItem("sas_voice_who") === "f" ? "f" : "m"; } catch (e) {}
    function setWho(v) {
      who = v === "f" ? "f" : "m";
      try { localStorage.setItem("sas_voice_who", who); } catch (e) {}
      pref = pickVoice();
      if (window.SAS_TTS) window.SAS_TTS.voice = NAMES[who];
    }
    function pickVoice() {
      if (!synth) return null;
      var vs = synth.getVoices() || [];
      var ar = vs.filter(function (v) { return /^ar/i.test(v.lang); });
      if (!ar.length) return null;
      var maleRe = /shakir|naayf|maged|hamed|ali|omar/i, femRe = /salma|hoda|zariyah|amany|laila/i;
      var rank = function (v) {
        var s = 0;
        if (who === "m" && maleRe.test(v.name)) s += 30;
        if (who === "f" && femRe.test(v.name)) s += 30;
        if (who === "m" && femRe.test(v.name)) s -= 10;
        if (who === "f" && maleRe.test(v.name)) s -= 10;
        if (/^ar[-_]EG/i.test(v.lang)) s += 50;
        if (/salma|shakir|hoda|naayf|maged/i.test(v.name)) s += 20;
        if (/google/i.test(v.name)) s += 12;
        if (/microsoft/i.test(v.name)) s += 8;
        if (v.localService) s += 5;
        return s;
      };
      ar.sort(function (a, b) { return rank(b) - rank(a); });
      return ar[0];
    }
    if (window.SAS_TTS && !window.SAS_TTS.voice) window.SAS_TTS.voice = NAMES[who];
    if (synth) {
      pref = pickVoice();
      try { synth.addEventListener("voiceschanged", function () { pref = pickVoice(); }); } catch (e) {}
    }
    function clean(t) {
      return String(t || "")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`#>]/g, "")
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, "")
        .replace(/[\uFE0F\u200b\u200e\u200f]/g, "")
        .replace(/\s+/g, " ")
        .trim();
    }
    return {
      get available() { return !!(synth && (pref || pickVoice())); },
      get enabled() { return on; },
      get who() { return who; },
      get label() { return LABEL[who]; },
      toggleWho: function () { setWho(who === "m" ? "f" : "m"); return who; },
      set enabled(v) {
        on = !!v;
        try { localStorage.setItem("sas_assistant_voice", on ? "on" : "off"); } catch (e) {}
        if (!on && synth) synth.cancel();
      },
      say: function (text) {
        if (!on) return false;
        var clean_ = clean(text);
        if (!clean_) return false;
        if (window.SAS_TTS && window.SAS_TTS.endpoint) {
          var up = piiFree(clean_);
          if (!up) up = "تمام، راجع التفاصيل على الشاشة.";
          try {
            fetch(window.SAS_TTS.endpoint, {
              method: "POST", headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ text: up, voice: window.SAS_TTS.voice || NAMES[who] })
            }).then(function (r) { return r.blob(); }).then(function (b) {
              var a = new Audio(URL.createObjectURL(b)); a.play().catch(function () {});
            }).catch(function () {});
            return true;
          } catch (e) {}
        }
        var device = function () {
          if (!synth) return false;
          var v = pref || pickVoice();
          if (!v) return false;
          try {
            synth.cancel();
            var u = new SpeechSynthesisUtterance(clean_);
            u.voice = v; u.lang = v.lang || "ar-EG"; u.rate = 0.97; u.pitch = 1;
            synth.speak(u);
            return true;
          } catch (e) { return false; }
        };
        if (PACK.play(clean_, function () { device(); })) {
          /* لو ملف الجزء ناقص أو الشبكة وقعت، صوت الجهاز يشتغل بدل ما يبقى ساكت */
          return true;
        }
        return device();
      },
      stop: function () { if (synth) synth.cancel(); PACK.stop(); }
    };
  })();

  try { PACK.load(); } catch (e) {}

  var SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;

  /* -------------------------------- الشكل -------------------------------- */
  var CSS = ""
    + ".sas-fab{position:fixed;z-index:9990;inset-inline-start:14px;bottom:calc(env(safe-area-inset-bottom,0px) + 5.6rem);display:flex;align-items:center;gap:.45rem;padding:.6rem .85rem;border-radius:999px;border:1px solid rgba(201,162,39,.55);background:linear-gradient(135deg,#2a1a10,#150e09);color:#f7d488;font:800 .82rem/1 Tahoma,Arial,sans-serif;box-shadow:0 10px 26px rgba(0,0,0,.45);cursor:pointer}"
    + ".sas-fab:hover{border-color:#f2c14e}"
    + ".sas-fab svg{width:1.15rem;height:1.15rem}"
    + ".sas-fab .sas-dot{position:absolute;top:-2px;inset-inline-end:-2px;width:.6rem;height:.6rem;border-radius:999px;background:#f26a1b;border:2px solid #150e09}"
    + ".sas-fab.o1{gap:.5rem;padding:.62rem .92rem;border-radius:999px;border:1px solid rgba(242,193,78,.34);background:rgba(18,12,8,.88);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);color:#f3e2bd;font:600 .82rem/1 Tahoma,Arial,sans-serif;letter-spacing:.01em;box-shadow:0 8px 20px rgba(0,0,0,.38)}"
    + ".sas-fab.o1:hover{border-color:rgba(242,193,78,.55)}"
    + ".sas-fab.o1 svg{width:1rem;height:1rem;opacity:.8}"
    + ".sas-fab.o2{gap:.55rem;padding-block:.32rem;padding-inline-start:.32rem;padding-inline-end:.85rem;border-radius:999px;border:1px solid rgba(242,193,78,.26);background:rgba(18,12,8,.9);color:#f6e7c6;font:600 .8rem/1 Tahoma,Arial,sans-serif;box-shadow:0 8px 20px rgba(0,0,0,.4)}"
    + ".sas-fab.o2 .sas-av{width:2.05rem;height:2.05rem;border-radius:999px;object-fit:cover;border:1px solid rgba(242,193,78,.55);display:block}"
    + ".sas-fab.o3{padding:.55rem .8rem;border-radius:999px;background:radial-gradient(120% 140% at 50% 50%,rgba(12,8,5,.92),rgba(12,8,5,0) 78%);color:#f2c14e;font:600 .9rem/1.1 Tahoma,Arial,sans-serif;letter-spacing:.02em}"
    + ".sas-fab.o3 span{border-bottom:1px solid rgba(242,193,78,.55);padding-bottom:.22rem}"
    + ".sas-fab.o4{direction:ltr;gap:.44rem;padding:.26rem .8rem .26rem .3rem;border-radius:999px;border:1px solid rgba(242,168,60,.85);background:linear-gradient(135deg,#2a1a10,#150e09);color:#f8ebd4;font:800 .84rem/1 Tahoma,Arial,sans-serif;box-shadow:0 0 0 1px rgba(242,168,60,.22),0 0 20px rgba(242,150,50,.42),0 10px 26px rgba(0,0,0,.55)}.sas-fab.o4:hover{border-color:rgba(242,193,78,.95)}.sas-fab.o4 .sas-mascot{width:2.35rem;height:2.35rem;display:block;flex:none}.sas-fab.o4 .sas-dot{position:absolute;top:.06rem;left:.58rem;right:auto;inset-inline-start:auto;inset-inline-end:auto;width:.42rem;height:.42rem;border-radius:999px;background:#f26a1b;border:1.5px solid #150e09}.sas-fab.o4 .sas-lbl{display:inline-flex;align-items:center;gap:.2rem}.sas-fab.o4 .sas-lt{color:#f26a1b;font-weight:800;letter-spacing:.02em}.sas-fab.o4 .sas-ar{color:#f8ebd4}.sas-fab.o4 .sas-bub{position:relative;display:inline-flex;gap:2.5px;align-items:center;justify-content:center;border:1.5px solid #f2c14e;border-radius:999px;padding:.17rem .38rem;height:1.12rem;box-sizing:border-box;flex:none}.sas-fab.o4 .sas-bub i{width:2.5px;height:2.5px;border-radius:999px;background:#f2c14e;display:block}.sas-fab.o4 .sas-bub:after{content:'';position:absolute;left:-.2rem;bottom:.16rem;width:.32rem;height:.32rem;background:#1a1108;border-left:1.5px solid #f2c14e;border-bottom:1.5px solid #f2c14e;transform:rotate(42deg);border-radius:0 0 0 .1rem}.sas-fab.o4 .sas-bub .sas-bdot{position:absolute;top:-.14rem;right:-.12rem;width:.26rem;height:.26rem;background:#f26a1b;border:0;border-radius:999px}"
    + ".sas-scrim{position:fixed;inset:0;z-index:9989;background:rgba(8,5,3,.62);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}"
    + ".sas-wrap{position:fixed;z-index:9991;inset-inline-start:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 1rem);width:min(390px,calc(100vw - 24px));height:min(640px,calc(100vh - 7rem));display:none;flex-direction:column;border-radius:1.1rem;overflow:hidden;background:#150e09;border:1px solid rgba(201,162,39,.45);box-shadow:0 24px 60px rgba(0,0,0,.6);font-family:Tahoma,Arial,sans-serif;direction:rtl}"
    + ".sas-wrap.open{display:flex}"
    + ".sas-head{display:flex;align-items:center;gap:.55rem;padding:.6rem .7rem;background:linear-gradient(135deg,#221510,#150e09);border-bottom:1px solid rgba(201,162,39,.3)}"
    + ".sas-head img{width:2rem;height:2rem;border-radius:.6rem;object-fit:cover;background:#000}"
    + ".sas-head .sas-t{flex:1;min-width:0}"
    + ".sas-head b{display:block;color:#f7e3b5;font-size:.86rem}"
    + ".sas-head small{display:block;color:#9c8a77;font-size:.66rem;margin-top:1px}"
    + ".sas-ico{display:grid;place-items:center;width:1.9rem;height:1.9rem;border-radius:.55rem;border:1px solid #4a3729;background:#241811;color:#e8dccf;cursor:pointer;font-size:.85rem;line-height:1}"
    + ".sas-ico.on{background:rgba(242,106,27,.18);border-color:#f26a1b;color:#ffb27a}"
    + ".sas-body{flex:1;overflow-y:auto;padding:.7rem .65rem;display:flex;flex-direction:column;gap:.5rem;background:radial-gradient(120% 60% at 50% 0%,rgba(242,106,27,.07),transparent 60%)}"
    + ".sas-msg{max-width:88%;padding:.55rem .7rem;border-radius:.9rem;font-size:.82rem;line-height:1.6;white-space:pre-wrap;word-break:break-word}"
    + ".sas-bot{align-self:flex-start;background:#241811;color:#f2e8dc;border:1px solid #3d2b1d;border-start-start-radius:.25rem}"
    + ".sas-bot a{color:#f7b267;text-decoration:underline}"
    + ".sas-user{align-self:flex-end;background:linear-gradient(135deg,#f26a1b,#c2410c);color:#fff;border-start-end-radius:.25rem}"
    + ".sas-bot b{color:#f7d488}"
    + ".sas-chips{display:flex;flex-wrap:wrap;gap:.35rem;padding:0 .65rem .45rem}"
    + ".sas-chip{padding:.35rem .6rem;border-radius:999px;border:1px solid #5a4028;background:#201509;color:#f0d3a6;font-size:.72rem;font-weight:700;cursor:pointer}"
    + ".sas-chip:active{background:#2f1f10}"
    + ".sas-foot{display:flex;align-items:center;gap:.35rem;padding:.5rem .55rem;border-top:1px solid rgba(201,162,39,.25);background:#150e09}"
    + ".sas-in{flex:1;min-width:0;border:1px solid #3d2b1d;border-radius:.7rem;background:#201509;color:#f5eee7;padding:.55rem .65rem;font:inherit;font-size:.82rem;outline:none}"
    + ".sas-in:focus{border-color:#c9a227}"
    + ".sas-send,.sas-mic{display:grid;place-items:center;width:2.3rem;height:2.3rem;border-radius:.7rem;border:0;cursor:pointer;font-size:.95rem}"
    + ".sas-send{background:linear-gradient(135deg,#f26a1b,#c2410c);color:#fff}"
    + ".sas-mic{background:#241811;color:#f0d3a6;border:1px solid #4a3729}"
    + ".sas-mic.rec{background:#7f1d1d;color:#fff;animation:sas-pulse 1s infinite}"
    + ".sas-mic[disabled]{opacity:.35;cursor:not-allowed}"
    + "@keyframes sas-pulse{50%{opacity:.55}}"
    + ".sas-typing{align-self:flex-start;color:#9c8a77;font-size:.72rem;padding:.2rem .3rem}"
    + ".sas-inv{align-self:stretch;border:1px solid #4a3729;border-radius:.8rem;overflow:hidden;background:#fff}"
    + ".sas-inv img{display:block;width:100%;height:auto}"
    + ".sas-inv .sas-inv-loading{padding:.9rem;text-align:center;color:#6b5a4b;font-size:.75rem;background:#f6efe7}"
    + ".sas-inv-btns{display:flex;gap:.35rem;padding:.45rem;background:#150e09;border-top:1px solid #4a3729}"
    + ".sas-btn{flex:1;text-align:center;padding:.5rem .4rem;border-radius:.6rem;font-size:.74rem;font-weight:800;cursor:pointer;border:0;text-decoration:none}"
    + ".sas-btn.ghost{background:#241811;color:#f0d3a6;border:1px solid #4a3729}"
    + ".sas-btn.wa{background:#128c7e;color:#fff}"
    + ".sas-note{font-size:.66rem;color:#7d6c5c;text-align:center;padding:0 .6rem .45rem}"
    + "@media (max-width:520px){.sas-wrap{inset-inline-start:8px;width:calc(100vw - 16px);height:calc(100vh - 6rem)}.sas-fab{padding:.55rem .75rem}}";

  function injectCSS() {
    if (document.getElementById("sas-css")) return;
    var s = document.createElement("style");
    s.id = "sas-css"; s.textContent = CSS;
    document.head.appendChild(s);
  }

  var el = {}, built = false;
  function build() {
    if (built) return;
    built = true;
    injectCSS();
    /* شكل زر المساعد — بدّل الرقم ده بس: 1 = حبة زجاج داكن + علامة كلام رفيعة، 2 = لوجو الكافيه + «كلّم ساس»، 3 = نص بس */
    var FAB_OPTION = 4;
    var FAB_HTML = {
      4: '<i class="sas-dot"></i><svg class="sas-mascot" viewBox="0 0 80 80" fill="none"><!-- straw --><path d="M54 18 L59 3" stroke="#cf8a52" stroke-width="3.6" stroke-linecap="round"/><!-- waving arm --><path d="M62 53 C69 50 73 43.5 73.5 35.5" stroke="#cf8a52" stroke-width="3.8" stroke-linecap="round"/><circle cx="73.8" cy="33.6" r="3" fill="#f4dcb4"/><!-- other arm --><path d="M18 54 C11.5 56.5 8.5 60 7.8 65" stroke="#cf8a52" stroke-width="3.6" stroke-linecap="round"/><!-- cup body: wide and rounded --><path d="M12 26 H68 L62.5 65.5 C62.1 69 59.2 71.5 55.7 71.5 H24.3 C20.8 71.5 17.9 69 17.5 65.5 Z" fill="#f9eeda" stroke="#cf8a52" stroke-width="2.2" stroke-linejoin="round"/><!-- sleeve band --><path d="M14.4 44.5 H65.6 L64 59.5 H16 Z" fill="#b8703c"/><!-- SASCOFFE cup art on the sleeve --><path d="M32.5 48.6 h15 l-1.4 8.2 h-12.2 z" fill="#f9eeda"/><path d="M47.9 50 h2.3 a2.3 2.3 0 0 1 0 4.6 h-2.3" stroke="#f9eeda" stroke-width="1.35"/><path d="M30.6 47.2 h18.8" stroke="#f9eeda" stroke-width="1.8" stroke-linecap="round"/><path d="M31.2 58.6 h17.6" stroke="#f9eeda" stroke-width="1.5" stroke-linecap="round"/><path d="M36.4 45.4 q1.8 -2.2 0 -4.4" stroke="#f9eeda" stroke-width="1.3" stroke-linecap="round"/><!-- domed lid --><path d="M15.4 24 C15.4 17.6 21.4 12.6 28.8 12.6 H51.2 C58.6 12.6 64.6 17.6 64.6 24 Z" fill="#eddbb9" stroke="#cf8a52" stroke-width="2.2" stroke-linejoin="round"/><rect x="11.4" y="23.6" width="57.2" height="5" rx="2.5" fill="#f9eeda" stroke="#cf8a52" stroke-width="1.8"/><!-- visor --><rect x="18.6" y="29.4" width="42.8" height="16.4" rx="8.2" fill="#170f08"/><circle cx="31.6" cy="36.4" r="5.4" fill="#5fe6f3" opacity=".38"/><circle cx="48.4" cy="36.4" r="5.4" fill="#5fe6f3" opacity=".38"/><circle cx="31.6" cy="36.4" r="3.6" fill="#8bf3fc"/><circle cx="48.4" cy="36.4" r="3.6" fill="#8bf3fc"/><path d="M34 41.4 q6 3.6 12 0" stroke="#8bf3fc" stroke-width="2.2" stroke-linecap="round"/></svg><span class="sas-lbl"><b class="sas-lt">sas</b><span class="sas-ar">اسأل</span></span><span class="sas-bub"><i></i><i></i><i></i><i class="sas-bdot"></i></span>',
      0: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.6 9.6 0 0 1-2.9-.4L4 21l1.5-4.1A8.2 8.2 0 0 1 3 11.5 8.4 8.4 0 0 1 12 3a8.4 8.4 0 0 1 9 8.5Z"/></svg><span>اسأل ساس</span><i class="sas-dot"></i>',
      1: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 11.6a7.9 7.9 0 0 1-8.4 7.9 9 9 0 0 1-2.6-.35L5 20.8l1.3-3.7a7.6 7.6 0 0 1-1.6-4.6 7.9 7.9 0 0 1 8.4-7.9 7.9 7.9 0 0 1 7.4 8Z"/></svg><span>اسأل ساس</span>',
      2: '<img class="sas-av" src="' + (KB.brand.site.replace(/[^/]*$/, "")) + 'logo-3d.jpg" alt="SASCOFFE"><span>كلّم ساس</span>',
      3: '<span>كلّم ساس</span>'
    };
    var fab = document.createElement("button");
    fab.className = "sas-fab" + (FAB_OPTION ? " o" + FAB_OPTION : ""); fab.type = "button";
    fab.setAttribute("aria-label", "اسأل مساعد SASCOFFE");
    fab.innerHTML = FAB_HTML[FAB_OPTION] || FAB_HTML[1];
    document.body.appendChild(fab);

    var wrap = document.createElement("div");
    wrap.className = "sas-wrap";
    wrap.setAttribute("role", "dialog");
    wrap.setAttribute("aria-label", "مساعد SASCOFFE");
    wrap.innerHTML =
      '<div class="sas-head">' +
        '<img src="' + (KB.brand.site.replace(/[^/]*$/, "")) + 'logo-3d.jpg" alt="SASCOFFE">' +
        '<div class="sas-t"><b>ساس</b><small>مساعد ساس كوفي · بيرد من منيو الموقع</small></div>' +
        '<button class="sas-ico sas-vbtn" type="button" title="تشغيل/قفل الصوت" aria-label="تشغيل أو قفل الصوت">🔊</button>' +
        '<button class="sas-ico sas-gbtn" type="button" title="تبديل الصوت: رجالي / ست" aria-label="تبديل نوع الصوت">👨</button>' +
        '<button class="sas-ico sas-close" type="button" title="إغلاق" aria-label="إغلاق">✕</button>' +
      '</div>' +
      '<div class="sas-body" id="sas-body" aria-live="polite"></div>' +
      '<div class="sas-chips" id="sas-chips"></div>' +
      '<div class="sas-foot">' +
        '<input class="sas-in" id="sas-in" type="text" placeholder="اكتب سؤالك…" aria-label="اكتب سؤالك" autocomplete="off">' +
        '<button class="sas-mic" id="sas-mic" type="button" title="اتكلم" aria-label="اتكلم">🎙️</button>' +
        '<button class="sas-send" id="sas-send" type="button" aria-label="إرسال">➤</button>' +
      '</div>';
    document.body.appendChild(wrap);
    el.fab = fab; el.wrap = wrap;
    el.body = wrap.querySelector("#sas-body");
    el.chips = wrap.querySelector("#sas-chips");
    el.input = wrap.querySelector("#sas-in");
    el.mic = wrap.querySelector("#sas-mic");
    el.vbtn = wrap.querySelector(".sas-vbtn");
    el.gbtn = wrap.querySelector(".sas-gbtn");
    if (el.gbtn) {
      el.gbtn.textContent = VOICE.who === "m" ? "👨" : "👩";
      el.gbtn.addEventListener("click", function () {
        var w = VOICE.toggleWho();
        el.gbtn.textContent = w === "m" ? "👨" : "👩";
        el.gbtn.title = VOICE.label;
        VOICE.say(w === "m" ? "الصوت بقى رجالي" : "الصوت بقى صوت ست");
      });
    }
    el.close = wrap.querySelector(".sas-close");
    el.vbtn.classList.toggle("on", VOICE.enabled);
    el.vbtn.textContent = VOICE.enabled ? "🔊" : "🔇";
    if (!SR) { el.mic.disabled = true; el.mic.title = "المتصفح ده مش بيدعم الإدخال بالصوت"; }

    fab.addEventListener("click", function () { open(); });
    el.close.addEventListener("click", function () { close(); });
    el.vbtn.addEventListener("click", function () {
      VOICE.enabled = !VOICE.enabled;
      el.vbtn.classList.toggle("on", VOICE.enabled);
      el.vbtn.textContent = VOICE.enabled ? "🔊" : "🔇";
      if (VOICE.enabled) {
        if (!VOICE.available) { addBot("جهازك مفيهوش صوت عربي متاح، فهكمل معاك نص 🙏"); }
        else VOICE.say("الصوت شغال");
      } else VOICE.stop();
    });
    el.input.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); submit(el.input.value); } });
    wrap.querySelector("#sas-send").addEventListener("click", function () { submit(el.input.value); });
    el.mic.addEventListener("click", function () { toggleMic(); });
  }

  /* ------------------------------- الشات ------------------------------- */
  function scrollDown() { try { el.body.scrollTop = el.body.scrollHeight; } catch (e) {} }
  function md(t) {
    /* تحويل بسيط للروابط والخط العريض */
    var s = esc(t);
    s = s.replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    s = s.replace(/\*([^*\n]+)\*/g, "<b>$1</b>");
    return s;
  }
  function addUser(text) {
    var d = document.createElement("div");
    d.className = "sas-msg sas-user"; d.textContent = text;
    el.body.appendChild(d); scrollDown();
  }
  function addBot(text) {
    var d = document.createElement("div");
    d.className = "sas-msg sas-bot"; d.innerHTML = md(text);
    el.body.appendChild(d); scrollDown();
    return d;
  }
  function setChips(list) {
    el.chips.innerHTML = "";
    if (!list || !list.length) return;
    list.slice(0, 6).forEach(function (c) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "sas-chip"; b.textContent = c.t;
      b.addEventListener("click", function () { submit(c.send || c.t); });
      el.chips.appendChild(b);
    });
  }
  function typing(on) {
    var t = el.body.querySelector(".sas-typing");
    if (on && !t) {
      t = document.createElement("div"); t.className = "sas-typing"; t.textContent = "ساس بيكتب…";
      el.body.appendChild(t); scrollDown();
    } else if (!on && t) t.remove();
  }
  function addInvoiceCard(inv) {
    var wrap = document.createElement("div");
    wrap.className = "sas-inv";
    wrap.innerHTML = '<div class="sas-inv-loading">بنجهز صورة الفاتورة…</div>';
    el.body.appendChild(wrap); scrollDown();
    invFile(inv.order).then(function (r) {
      wrap.innerHTML = '<img alt="فاتورة SASCOFFE #' + esc(inv.order.number) + '" src="' + r.dataUrl + '">' +
        '<div class="sas-inv-btns">' +
          '<a class="sas-btn ghost" download="SASCOFFE-' + esc(inv.order.number) + '.png" href="' + r.dataUrl + '">⬇️ حمّل الصورة</a>' +
          '<button class="sas-btn wa" type="button">📲 ابعت على واتساب</button>' +
        '</div>';
      wrap.querySelector(".sas-btn.wa").addEventListener("click", function () {
        var text = inv.msg;
        var fallback = function () {
          var a = document.createElement("a");
          a.href = inv.wa; a.target = "_blank"; a.rel = "noopener";
          document.body.appendChild(a); a.click(); a.remove();
        };
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [r.file] })) {
          navigator.share({ files: [r.file], text: text }).catch(function (e) {
            if (e && e.name === "AbortError") return;
            fallback();
          });
        } else {
          /* المتصفحات اللي مش بتدعم مشاركة الصور: ننزل الصورة + نفتح واتساب بالتفاصيل */
          var dl = wrap.querySelector("a[download]");
          if (dl) dl.click();
          fallback();
        }
      });
      scrollDown();
    }).catch(function () {
      wrap.innerHTML = '<div class="sas-inv-loading">معلش، صورة الفاتورة مش رضيت تتولد على المتصفح ده. ابعت التفاصيل على واتساب وأنا معاك.</div>' +
        '<div class="sas-inv-btns"><a class="sas-btn wa" target="_blank" rel="noopener noreferrer" href="' + esc(inv.wa) + '">📲 ابعت على واتساب</a></div>';
      scrollDown();
    });
  }
  function respond(text, spoken) {
    var res;
    try { res = answer(text); } catch (e) { console.error("[SAS]", e); res = { text: "معلش حصلت مشكلة عندي 🙏 جرب تسألني تاني." }; }
    typing(false);
    addBot(res.text);
    if (res.wa) {
      var a = document.createElement("a");
      a.className = "sas-btn wa"; a.style.cssText = "align-self:flex-start;flex:none;padding:.45rem .7rem;margin-top:.15rem;display:inline-block";
      a.href = res.wa; a.target = "_blank"; a.rel = "noopener noreferrer";
      a.textContent = "📲 كلمنا على واتساب " + WA_DISPLAY;
      el.body.appendChild(a);
    }
    setChips(res.chips);
    if (res.invoice) addInvoiceCard(res.invoice);
    if (spoken !== false) VOICE.say(res.text);
    scrollDown();
    return res;
  }
  function submit(raw, spoken) {
    var text = String(raw == null ? "" : raw).trim();
    if (!text) return;
    build();
    addUser(text);
    el.input.value = "";
    setChips([]);
    typing(true);
    var delay = 260 + Math.min(600, text.length * 8);
    setTimeout(function () { respond(text, spoken !== false); }, delay);
  }

  /* ------------------------------ المايك ------------------------------ */
  var rec = null, listening = false;
  function toggleMic() {
    if (!SR) return;
    if (listening) { try { rec.stop(); } catch (e) {} return; }
    try {
      rec = new SR();
      rec.lang = "ar-EG";
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onstart = function () { listening = true; el.mic.classList.add("rec"); el.input.placeholder = "بسمعك… اتكلم"; };
      rec.onerror = function (e) {
        listening = false; el.mic.classList.remove("rec"); el.input.placeholder = "اكتب سؤالك…";
        if (e && (e.error === "not-allowed" || e.error === "service-not-allowed")) addBot("المتصفح مش سامح بالمايك 🙏 اقدر أرد عليك بالكتابة عادي.");
        else if (e && e.error === "no-speech") addBot("مسمعتش حاجة 🙏 جرب تاني أو اكتب سؤالك.");
      };
      rec.onend = function () { listening = false; el.mic.classList.remove("rec"); el.input.placeholder = "اكتب سؤالك…"; };
      rec.onresult = function (ev) {
        var t = ev.results && ev.results[0] && ev.results[0][0] ? ev.results[0][0].transcript : "";
        if (t) submit(t, true);
      };
      rec.start();
    } catch (e) {
      listening = false; el.mic.classList.remove("rec");
      addBot("الصوت مش متاح على المتصفح ده 🙏 اقدر أساعدك بالكتابة.");
    }
  }

  /* ------------------------------ الفتح/القفل ------------------------------ */
  var greeted = false;
  function open() {
    build();
    el.wrap.classList.add("open");
    if (!document.getElementById("sas-scrim")) {
      var sc = document.createElement("div");
      sc.id = "sas-scrim"; sc.className = "sas-scrim";
      sc.addEventListener("click", function () { close(); });
      document.body.appendChild(sc);
    }
    el.fab.style.display = "none";
    if (!greeted) {
      greeted = true;
      addBot("أهلاً بيك في SASCOFFE ☕ أنا *ساس*، مساعدك على الموقع.\nاسألني عن أي حاجة في المنيو أو الأسعار، أو قولّي «عايز أطلب» وأنا أجهزلك الطلب وفاتورته على واتساب.");
      setChips([{ t: "المنيو", send: "المنيو" }, { t: "عرض اليوم 🔥", send: "عرض اليوم" }, { t: "المواعيد", send: "المواعيد" }, { t: "عايز أطلب", send: "عايز أطلب" }]);
      if (!VOICE.available && VOICE.enabled) {
        /* نصيحة لطيفة مرة واحدة */
        var n = document.createElement("div");
        n.className = "sas-note";
        n.textContent = "الصوت العربي مش متاح على الجهاز ده — المساعد هيشتغل بالكتابة.";
        el.body.appendChild(n);
      }
    }
    setTimeout(function () { try { el.input.focus({ preventScroll: true }); } catch (e) {} }, 120);
  }
  function close() {
    if (el.wrap) el.wrap.classList.remove("open");
    var sc2 = document.getElementById("sas-scrim");
    if (sc2) sc2.remove();
    if (el.fab) el.fab.style.display = "";
    VOICE.stop();
  }
  window.sasAssistant = { open: open, close: close, ask: submit, answer: answer, invoice: invOrder, file: invFile, kb: KB };

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", build);
  else build();
})();
