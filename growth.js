/* ===== SASCOFFE growth features (staged) =====
   كل حاجة هنا بتتفتح من مفتاح واحد في STAGE تحت. المفاتيح المقفولة معناها:
   الكود جاهز بس مفيش عرض أو خصم شغّال لحد ما الفرع يحدد شروطه.

   شغّال دلوقتي: اقتراحات السلة + بطاقة شرح نقاط الولاء + متابعة الطلب وإشعاره.
   مقفول (مستني شروط): عرض اليوم، كود الإحالة، الأكثر مبيعاً، التقييمات.

   معاينة من غير أي خصم حقيقي: زوّد ?preview=1 على لينك الموقع.
   في وضع المعاينة زر إرسال الطلب متوقف. */
(function () {
  "use strict";

  const STAGE = {
    deal: true,         // شغّال: 20% على مشروب واحد بيتغير كل يوم، أقصى 2 للطلب
    referral: true,     // شغّال: 10% للصاحب على أول طلب + 50 نقطة لصاحب الكود بعد تأكيد الموظف
    bestsellers: true,  // شغّال: من أوردرات حقيقية (بيظهر بعد 5 أوردرات)
    reviews: true,      // شغّال: 4-5 نجوم بتتنشر، الأقل بيراجعها الموظف
    upsell: true,
    loyaltyInfo: true,
    orderReady: true
  };

  // شروط العرض لما يتفتح (بتتظبط من الفرع)
  const DEAL = { percent: 20, pool: [41, 31, 16, 5, 13, 20, 44, 3], maxQty: 2 };
  // شروط الإحالة لما تتفتح
  const REFERRAL = { friendPercent: 10, referrerPoints: 50 };

  const PREVIEW = /(^|[?&])preview=1(&|$)/.test(location.search);
  const previewOn = (key) => PREVIEW && Object.prototype.hasOwnProperty.call(STAGE, key);
  const on = (key) => STAGE[key] === true || previewOn(key);

  const TZ = "Africa/Cairo";
  const DAY_MS = 86400000;
  const REF_KEY = "sasc_referral";
  const REVIEW_KEY = "sasc_reviewed";
  const NOTIFY_KEY = "sasc_notify_order";
  const REVIEWS_CACHE = "sasc_reviews_cache";

  const $q = (s) => document.querySelector(s);
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
    del(k) { try { localStorage.removeItem(k); } catch (e) {} }
  };
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => Number(n || 0).toLocaleString("ar-EG") + " ج.م";

  function toast(text) {
    let el = $q("#sascToast");
    if (!el) {
      el = document.createElement("div");
      el.id = "sascToast";
      el.className = "fixed inset-x-4 z-[90] text-center text-sm font-bold rounded-xl px-4 py-2.5 shadow-2xl transition-opacity duration-300";
      el.style.bottom = "calc(env(safe-area-inset-bottom,0px) + 5.5rem)";
      el.style.background = "#f26a1b";
      el.style.color = "#fff";
      document.body.appendChild(el);
    }
    el.textContent = text;
    el.style.opacity = "1";
    el.style.pointerEvents = "none";
    clearTimeout(window.__sascToastT);
    window.__sascToastT = setTimeout(() => { el.style.opacity = "0"; }, 2400);
  }

  function dayKey(d) {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date()); }
    catch (e) { return new Date().toISOString().slice(0, 10); }
  }
  function dayNumber(key) { return Math.floor(Date.parse(key + "T00:00:00Z") / DAY_MS); }
  function msToMidnight() {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
    const pick = (t) => Number((parts.find((p) => p.type === t) || {}).value || 0);
    return Math.max(0, DAY_MS - (pick("hour") * 3600 + pick("minute") * 60 + pick("second")) * 1000);
  }
  const two = (n) => String(n).padStart(2, "0");
  const countdownText = (ms) => { const t = Math.floor(ms / 1000); return two(Math.floor(t / 3600)) + ":" + two(Math.floor((t % 3600) / 60)) + ":" + two(t % 60); };

  function byId(id) { return products.find((p) => p.id === id) || null; }

  function pushItem(item) { cart.push(item); saveCart(); renderCart(); }
  function addSafe(pid, opts) {
    const p = byId(pid);
    if (!p) return;
    opts = opts || {};
    let price = p.price, variantIndex = null;
    const labels = [];
    if (p.variants && p.variants.length) { variantIndex = 0; price = p.variants[0][1]; labels.push(p.variants[0][0] + " (" + p.variants[0][1] + " ج)"); }
    let sugar = null, ice = null;
    if (p.opt === "sugar") { sugar = "مظبوط"; labels.push("سكر: مظبوط"); }
    if (p.opt === "ice") { ice = "عادي"; labels.push("ثلج: عادي"); }
    const key = "g|" + p.id + "|" + (variantIndex == null ? "" : variantIndex) + "|" + labels.join(",");
    const existing = cart.find((i) => i.key === key);
    if (existing) { existing.qty++; saveCart(); renderCart(); }
    else pushItem({ key: key, productId: p.id, variantIndex: variantIndex, sugar: sugar, ice: ice, note: "", name: p.name, price: price, opts: labels.slice(), qty: 1 });
    const badge = $q("#cartCount");
    if (badge && badge.animate) badge.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 250 });
  }

  function previewBadge(text) {
    return '<span class="ms-1 rounded-full bg-[#3a2a14] px-2 py-0.5 text-[10px] font-bold text-amber-300">' + esc(text) + "</span>";
  }

  /* ---------- عرض اليوم (مقفول لحد ما تتحدد شروطه) ---------- */
  let dealTimer = null;
  const PREVIEW_DEAL_POOL = [41, 31, 16, 5, 13, 20];
  function dealPercent() { return Number(DEAL.percent) || (previewOn("deal") ? 20 : 0); }
  function dealProduct() {
    const pool = ((DEAL.pool && DEAL.pool.length ? DEAL.pool : (previewOn("deal") ? PREVIEW_DEAL_POOL : [])) || []).map(byId).filter(Boolean);
    if (!pool.length) return null;
    return pool[dayNumber(dayKey()) % pool.length];
  }
  function renderDeal() {
    const section = $q("#dealSection");
    if (!section) return;
    if (!on("deal")) { section.classList.add("hidden"); return; }
    const p = dealProduct();
    const pct = dealPercent();
    if (!p || pct <= 0) {
      section.classList.add("hidden");
      return;
    }
    const price = Math.max(1, Math.round(p.price * (1 - pct / 100)));
    const image = productImageFor(p);
    const art = image ? '<img src="' + esc(image) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async" class="h-24 w-24 shrink-0 rounded-2xl object-cover">' : '<div class="h-24 w-20 shrink-0">' + cupSVG(p) + "</div>";
    $q("#dealCard").innerHTML =
      '<div class="flex items-center gap-3">' + art +
        '<div class="min-w-0 flex-1">' +
          '<p class="text-[11px] font-bold text-orange-400">🔥 عرض اليوم — خصم ' + pct + "%" + (previewOn("deal") ? previewBadge("معاينة") : "") + "</p>" +
          '<h3 class="mt-0.5 truncate text-lg font-extrabold text-[#fff3e5]">' + esc(p.name) + "</h3>" +
          '<p class="text-[11px] text-[#c9b4a1]">' + esc(p.cat) + "</p>" +
          '<p class="mt-1 flex items-baseline gap-2"><span class="text-xl font-extrabold text-orange-400">' + money(price) + "</span>" +
          '<span class="text-sm text-stone-500 line-through">' + money(p.price) + "</span></p>" +
        "</div></div>" +
      '<div class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#2a1a10] border border-orange-500/30 px-3 py-2">' +
        '<span class="text-[11px] text-orange-200">⏳ العرض ينتهي خلال</span>' +
        '<span id="dealCountdown" class="text-base font-extrabold tabular-nums text-orange-300" dir="ltr">--:--:--</span></div>' +
      '<button type="button" id="dealAddBtn" class="mt-3 w-full rounded-xl bg-orange-600 py-2.5 text-sm font-extrabold text-white hover:bg-orange-700">أضف عرض اليوم للسلة 🔥</button>' +
      '<p class="mt-1.5 text-center text-[10px] text-stone-500">أقصى ' + (DEAL.maxQty || 2) + " للطلب الواحد • العرض بيتجدد كل يوم</p>";
    section.classList.remove("hidden");
    $q("#dealAddBtn").addEventListener("click", () => {
      if (PREVIEW) { toast("وضع المعاينة — العرض مش شغال فعليًا"); return; }
      const today = cart.filter((i) => String(i.key).indexOf("deal|" + dayKey() + "|") === 0).reduce((s, i) => s + i.qty, 0);
      if (today >= (DEAL.maxQty || 2)) { toast("أقصى " + (DEAL.maxQty || 2) + " من عرض اليوم في الطلب الواحد"); return; }
      const key = "deal|" + dayKey() + "|" + p.id;
      const ex = cart.find((i) => i.key === key);
      if (ex) { ex.qty++; saveCart(); renderCart(); }
      else pushItem({ key: key, productId: p.id, variantIndex: null, sugar: p.opt === "sugar" ? "مظبوط" : null, ice: p.opt === "ice" ? "عادي" : null, note: "", name: p.name, price: price, opts: ["عرض اليوم -" + pct + "%"], qty: 1 });
      toast("اتضاف عرض اليوم للسلة 🔥");
      toggleCart(true);
    });
    tickDeal();
    clearInterval(dealTimer);
    dealTimer = setInterval(tickDeal, 1000);
  }
  function tickDeal() {
    const el = $q("#dealCountdown");
    if (!el) return;
    const left = msToMidnight();
    el.textContent = countdownText(left);
    if (left <= 1000) { clearInterval(dealTimer); renderDeal(); }
  }

  /* ---------- الأكثر مبيعاً (مقفول لحد ما تيجي أرقام أوردرات حقيقية) ---------- */
  const BEST_MIN_ORDERS = 5;
  let bestData = null;
  async function loadBest() {
    if (!on("bestsellers")) return;
    try { bestData = await backendGet({ action: "best" }, 8000); } catch (e) { bestData = null; }
    renderBestsellers();
  }
  function renderBestsellers() {
    const section = $q("#bestSection");
    if (!section) return;
    if (!on("bestsellers")) { section.classList.add("hidden"); return; }
    let list = [];
    const BEST_CURATED = [3, 41, 31, 5]; // اختيارات الفرع لحد ما تكمل 5 أوردرات حقيقية
    if (previewOn("bestsellers") && !STAGE.bestsellers) list = BEST_CURATED.map(byId).filter(Boolean);
    else if (bestData && bestData.ok && bestData.orders >= BEST_MIN_ORDERS) {
      list = (bestData.items || []).filter((it) => it.q >= 2).map((it) => { const m = products.filter((p) => p.name === it.n); return m.length === 1 ? m[0] : null; }).filter(Boolean).slice(0, 4);
    }
    if (!list.length) list = BEST_CURATED.map(byId).filter(Boolean);
    if (!list.length) { section.classList.add("hidden"); return; }
    $q("#bestGrid").innerHTML = list.map((p) => {
      const image = productImageFor(p);
      return '<article class="product-card rounded-2xl flex min-w-0 flex-col">' +
        '<div class="product-card-media">' + (image ? '<img src="' + esc(image) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' : '<div class="h-20 w-16">' + cupSVG(p) + "</div>") + "</div>" +
        '<div class="product-card-content">' +
          '<h3 class="product-title text-sm font-extrabold text-[#fff3e5]">' + esc(p.name) + "</h3>" +
          '<p class="mt-1 text-[10px] text-[#c9b4a1]">' + esc(p.cat) + "</p>" +
          '<p class="product-price mt-1">' + (p.variants && p.variants.length ? "من " + Math.min.apply(null, p.variants.map((v) => v[1])) : p.price) + " ج.م</p>" +
          '<button type="button" data-best="' + p.id + '" class="product-add-button mt-2 w-full py-2 text-sm">أضف للسلة <span aria-hidden="true">＋</span></button>' +
        "</div></article>";
    }).join("");
    $q("#bestGrid").querySelectorAll("[data-best]").forEach((b) => b.addEventListener("click", () => { addSafe(Number(b.dataset.best)); toast("اتضاف للسلة ☕"); }));
    section.classList.remove("hidden");
  }

  /* ---------- اقتراحات السلة ---------- */
  const UPSELL_POOL = [57, 46, 52, 38, 23];
  function renderUpsell() {
    const box = $q("#upsellStrip");
    if (!box) return;
    if (!on("upsell") || !cart.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const inCart = new Set(cart.map((i) => i.productId));
    const mainCat = cart.length ? (byId(cart[0].productId) || {}).cat : null;
    const candidates = UPSELL_POOL.map(byId).filter((p) => p && !inCart.has(p.id));
    candidates.sort((a, b) => (b.cat !== mainCat ? 1 : 0) - (a.cat !== mainCat ? 1 : 0));
    const list = candidates.slice(0, 3);
    if (!list.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    box.innerHTML = '<p class="mb-1.5 text-[11px] font-extrabold text-orange-200">✨ كمّل طلبك</p>' +
      '<div class="flex gap-2 overflow-x-auto no-scroll pb-1">' + list.map((p) =>
        '<button type="button" data-upsell="' + p.id + '" class="shrink-0 rounded-xl border border-[#6b4c37] bg-[#2a1a10] px-2.5 py-1.5 text-right">' +
          '<span class="block text-[11px] font-bold text-[#fff3e5]">' + esc(p.name) + "</span>" +
          '<span class="block text-[10px] text-orange-300">+ ' + money(p.price) + "</span></button>").join("") + "</div>";
    box.querySelectorAll("[data-upsell]").forEach((b) => b.addEventListener("click", () => { addSafe(Number(b.dataset.upsell)); toast("اتضاف للسلة ☕"); }));
    box.classList.remove("hidden");
  }

  /* ---------- كود الإحالة (مقفول لحد ما تتحدد قيمته) ---------- */
  function customerPhone() {
    const raw = ($q("#cPhone") && $q("#cPhone").value) || "";
    const digits = normalizePhone(raw);
    return /^01[0125]\d{8}$/.test(digits) ? digits : "";
  }
  const CODE_KEY = "sasc_owncode";
  const ownCode = () => { const p = customerPhone(); if (!p) return ""; try { const c = JSON.parse(store.get(CODE_KEY) || "null"); if (c && c.phone === p && /^SC\d{4}$/.test(c.code)) return c.code; } catch (e) {} return ""; };
  async function registerOwnCode() {
    const p = customerPhone();
    if (!p || ownCode()) return;
    let d = null;
    try { d = await backendPost({ action: "refCode", phone: p }, 9000); } catch (e) { d = null; }
    if (d && d.ok && /^SC\d{4}$/.test(d.code)) { store.set(CODE_KEY, JSON.stringify({ phone: p, code: d.code })); renderReferralCard(); }
  }
  const appliedRef = () => store.get(REF_KEY) || "";
  const setAppliedRef = (c) => { if (c) store.set(REF_KEY, c); else store.del(REF_KEY); };
  function friendPercent() { return Number(REFERRAL.friendPercent) || (previewOn("referral") ? 10 : 0); }
  function dealInCart() { return cart.some((i) => String(i.key).indexOf("deal|" + dayKey() + "|") === 0); }
  function referralDiscount() {
    if (!on("referral") || !appliedRef() || friendPercent() <= 0) return 0;
    if (dealInCart()) return 0; // مفيش جمع بين عرض اليوم وكود الإحالة
    return Math.round(total() * friendPercent() / 100);
  }
  function renderRefBox() {
    const box = $q("#refBox");
    if (!box) return;
    if (!on("referral") || friendPercent() <= 0) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    box.classList.remove("hidden");
    const applied = appliedRef();
    const mine = ownCode();
    if (applied) {
      box.innerHTML = '<div class="flex items-center justify-between gap-2 rounded-xl bg-[#142a18] border border-green-500/40 px-3 py-2">' +
        '<span class="text-xs font-bold text-green-200">🎁 كود ' + esc(applied) + " متطبق — خصم " + friendPercent() + "%</span>" +
        '<button type="button" id="refClear" class="text-[11px] font-bold text-green-300 underline">إزالة</button></div>';
      const clear = $q("#refClear");
      if (clear) clear.addEventListener("click", () => { setAppliedRef(""); renderCart(); toast("اتشال كود الإحالة"); });
      return;
    }
    box.innerHTML = '<div class="rounded-xl border border-[#6b4c37] bg-[#2a1a10] px-3 py-2">' +
      '<p class="text-[11px] font-bold text-orange-200">🎁 عندك كود من صاحبك؟ خصم ' + friendPercent() + "% على طلبك</p>" +
      '<div class="mt-1.5 flex gap-2">' +
        '<input id="refInput" placeholder="مثال: SC4412" maxlength="8" class="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-sm" dir="ltr">' +
        '<button type="button" id="refApply" class="shrink-0 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white">تطبيق</button>' +
      "</div></div>";
    const apply = $q("#refApply"), input = $q("#refInput");
    const submit = async () => {
      const code = String(input.value || "").trim().toUpperCase().replace(/\s/g, "");
      if (!/^SC\d{4}$/.test(code)) { toast("الكود بيتكون من SC و٤ أرقام"); return; }
      if (mine && code === mine) { toast("ده كودك انت — ابعت الكود لصاحبك"); return; }
      const ph = customerPhone();
      if (!ph) { toast("اكتب رقم موبايلك الأول عشان نتأكد من الكود"); return; }
      if (PREVIEW) { setAppliedRef(code); renderCart(); return; }
      apply.disabled = true;
      let d = null;
      try { d = await backendPost({ action: "refCheck", code: code, phone: ph }, 9000); } catch (e) { d = null; }
      apply.disabled = false;
      if (!d || !d.ok) { toast("مش عارفين نتأكد من الكود دلوقتي — جرب تاني"); return; }
      if (!d.valid) {
        const why = { unknown_code: "الكود ده مش موجود", own_code: "ده كودك انت", used_before: "الكود اتستخدم قبل كده على الرقم ده", not_first: "الكود لأول طلب بس", bad_phone: "رقم الموبايل مش صحيح" };
        toast(why[d.reason] || "الكود مش صالح"); return;
      }
      setAppliedRef(code);
      renderCart();
      toast("اتطبق كود الإحالة — خصم " + friendPercent() + "%");
    };
    if (apply) apply.addEventListener("click", submit);
    if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  }
  function renderReferralCard() {
    const section = $q("#refSection");
    if (!section) return;
    if (!on("referral") || friendPercent() <= 0) { section.classList.add("hidden"); return; }
    const mine = ownCode();
    const box = $q("#refCardBody");
    if (!mine) {
      box.innerHTML = '<p class="text-sm text-[#c9b4a1]">اكتب رقم موبايلك في السلة وأول ما تطلب هيظهرلك كودك الخاص.</p>';
      section.classList.remove("hidden");
      return;
    }
    const shareText = "☕ جرب SASCOFFE في فيصل — اطلب من الموقع:\nhttps://islamyasser8798-cmyk.github.io/sascoffe/\nكودي " + mine;
    box.innerHTML =
      '<p class="text-sm text-[#c9b4a1]">ابعت كودك لأصحابك' + (friendPercent() ? " — صاحبك ياخد خصم " + friendPercent() + "% على أول طلب" : "") +
      (REFERRAL.referrerPoints ? "، وانت تاخد " + REFERRAL.referrerPoints + " نقاط لما الفرع يأكد طلبه" : "") + ".</p>" +
      '<div class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#2a1a10] border border-orange-500/30 px-3 py-2.5">' +
        '<span class="text-[11px] text-orange-200">كودك</span>' +
        '<span class="text-lg font-extrabold tracking-widest text-orange-300" dir="ltr">' + esc(mine) + "</span></div>" +
      '<div class="mt-2 grid grid-cols-2 gap-2">' +
        '<button type="button" id="refCopy" class="rounded-xl bg-[#392619] py-2.5 text-sm font-bold text-amber-200">📋 انسخ الكود</button>' +
        '<a href="https://wa.me/?text=' + encodeURIComponent(shareText) + '" target="_blank" rel="noopener noreferrer" class="rounded-xl bg-green-600 py-2.5 text-center text-sm font-bold text-white">📲 شارك على واتساب</a></div>';
    const copy = $q("#refCopy");
    if (copy) copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(mine); copy.textContent = "✅ اتنسخ"; setTimeout(() => { copy.textContent = "📋 انسخ الكود"; }, 1600); }
      catch (e) { window.prompt("كودك:", mine); }
    });
    section.classList.remove("hidden");
  }

  /* ---------- التقييمات (مقفولة لحد ما يبقى فيه باك-إند + مراجعة) ---------- */
  function stars(n) {
    const full = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
    return "★★★★★".slice(0, full) + "☆☆☆☆☆".slice(0, 5 - full);
  }
  function reviewName(r) {
    const name = String(r.name || "").trim();
    if (!name) return "عميل SASCOFFE";
    const parts = name.split(/\s+/);
    return parts.length > 1 ? parts[0] + " " + parts[1].charAt(0) + "." : parts[0];
  }
  async function loadReviews() {
    if (!on("reviews")) { $q("#reviewsSection") && $q("#reviewsSection").classList.add("hidden"); return; }
    let data = null;
    try { data = await backendGet({ action: "reviews" }, 7000); } catch (e) { data = null; }
    if (data && data.ok && Array.isArray(data.reviews)) {
      STAGE.reviews = true;
      store.set(REVIEWS_CACHE, JSON.stringify({ at: Date.now(), reviews: data.reviews.slice(0, 40) }));
      renderReviews(data.reviews);
      return;
    }
    try {
      const cached = JSON.parse(store.get(REVIEWS_CACHE) || "null");
      if (cached && Array.isArray(cached.reviews) && cached.reviews.length) renderReviews(cached.reviews);
    } catch (e) {}
  }
  function renderReviews(list) {
    const box = $q("#reviewsList"), section = $q("#reviewsSection");
    if (!box || !section) return;
    const items = list.filter((r) => Number(r.rating) >= 4 && String(r.status || "").toLowerCase() !== "hidden").slice(0, 9);
    if (!items.length) { section.classList.add("hidden"); return; }
    const avg = list.reduce((s, r) => s + (Number(r.rating) || 0), 0) / Math.max(1, list.length);
    $q("#reviewsHead").innerHTML = '<span class="text-2xl font-extrabold text-orange-300">' + avg.toFixed(1) + "</span>" +
      '<span class="text-sm text-amber-300" dir="ltr">' + stars(avg) + "</span>" +
      '<span class="text-xs text-[#c9b4a1]">من ' + list.length.toLocaleString("ar-EG") + " تقييم</span>";
    box.innerHTML = items.map((r) =>
      '<article class="rounded-2xl border border-[#4a3729] bg-[#1a120c] p-3">' +
        '<div class="flex items-center justify-between gap-2"><span class="text-sm font-extrabold text-[#fff3e5]">' + esc(reviewName(r)) + "</span>" +
        '<span class="text-xs text-amber-300" dir="ltr">' + stars(r.rating) + "</span></div>" +
        (r.comment ? '<p class="mt-1.5 text-xs leading-5 text-[#ddd0c3]">' + esc(r.comment) + "</p>" : "") +
        (r.item ? '<p class="mt-1.5 text-[10px] text-stone-500">' + esc(r.item) + "</p>" : "") +
      "</article>").join("");
    section.classList.remove("hidden");
  }
  function openReviewModal(orderNumber) {
    if (!on("reviews")) { toast("التقييمات هتفتح قريب ☕"); return; }
    let modal = $q("#reviewModal");
    if (modal) modal.remove();
    modal = document.createElement("div");
    modal.id = "reviewModal";
    modal.className = "fixed inset-0 z-[80] flex items-end justify-center bg-black/60 p-3 sm:items-center";
    modal.innerHTML =
      '<div class="w-full max-w-sm rounded-2xl bg-[#211811] border border-[#4a3729] p-4" role="dialog" aria-modal="true" aria-labelledby="reviewTitle">' +
        '<div class="flex items-center justify-between"><h2 id="reviewTitle" class="text-lg font-extrabold text-orange-300">قيّم تجربتك ⭐</h2>' +
        '<button type="button" data-close class="text-2xl leading-none text-stone-400">✕</button></div>' +
        (orderNumber ? '<p class="mt-1 text-xs text-[#c9b4a1]">طلب #' + esc(orderNumber) + "</p>" : "") +
        '<div class="mt-3 flex justify-center gap-1.5" id="rateStars">' +
          [1, 2, 3, 4, 5].map((n) => '<button type="button" data-star="' + n + '" aria-label="' + n + ' من ٥" class="text-3xl leading-none text-stone-600">★</button>').join("") + "</div>" +
        '<textarea id="reviewComment" rows="3" maxlength="200" placeholder="إيه اللي عجبك؟ (اختياري)" class="mt-3 w-full rounded-lg border px-3 py-2 text-sm"></textarea>' +
        '<input id="reviewName" maxlength="40" placeholder="اسمك (اختياري)" class="mt-2 w-full rounded-lg border px-3 py-2 text-sm">' +
        '<p id="reviewMsg" class="mt-2 hidden text-xs"></p>' +
        '<button type="button" id="reviewSend" class="mt-3 w-full rounded-xl bg-orange-600 py-2.5 font-extrabold text-white">ابعت التقييم</button></div>';
    document.body.appendChild(modal);
    let rating = 5;
    const paint = () => modal.querySelectorAll("[data-star]").forEach((b) => {
      b.classList.toggle("text-amber-300", Number(b.dataset.star) <= rating);
      b.classList.toggle("text-stone-600", Number(b.dataset.star) > rating);
    });
    paint();
    modal.querySelectorAll("[data-star]").forEach((b) => b.addEventListener("click", () => { rating = Number(b.dataset.star); paint(); }));
    const close = () => modal.remove();
    modal.querySelector("[data-close]").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    try { const c = JSON.parse(store.get("sasc_customer") || "{}"); if (c.name && $q("#reviewName")) $q("#reviewName").value = c.name; } catch (e) {}
    $q("#reviewSend").addEventListener("click", async () => {
      const btn = $q("#reviewSend"), msg = $q("#reviewMsg");
      btn.disabled = true; btn.textContent = "بنبعت…";
      let data = null;
      try {
        data = await backendPost({ action: "addReview", order: String(orderNumber || ""), phone: customerPhone(), rating: rating, comment: String(($q("#reviewComment") || {}).value || "").trim().slice(0, 200), name: String(($q("#reviewName") || {}).value || "").trim().slice(0, 40) }, 9000);
      } catch (e) { data = null; }
      if (data && data.ok) {
        store.set(REVIEW_KEY, dayKey());
        modal.innerHTML = '<div class="w-full max-w-sm rounded-2xl bg-[#211811] border border-[#4a3729] p-6 text-center" role="dialog" aria-modal="true">' +
          '<p class="text-3xl">🙏</p><p class="mt-2 font-extrabold text-orange-300">شكرًا لتقييمك!</p>' +
          '<p class="mt-1 text-sm text-[#c9b4a1]">رأيك بيساعدنا نبقى أحسن.</p>' +
          '<button type="button" class="mt-4 w-full rounded-xl bg-orange-600 py-2.5 font-bold text-white" onclick="this.closest(\'#reviewModal\').remove()">تمام</button></div>';
        return;
      }
      btn.disabled = false; btn.textContent = "ابعت التقييم";
      if (msg) { msg.classList.remove("hidden"); msg.className = "mt-2 text-xs text-red-300"; msg.textContent = "مش عارفين نبعت التقييم دلوقتي — جرب تاني بعد شوية."; }
    });
  }

  /* ---------- إشعار "طلبك جاهز" (تنبيه متصفح، مش إرسال تلقائي) ---------- */
  const notifySupported = () => "Notification" in window && window.isSecureContext;
  function notifyButtonHtml() {
    if (!notifySupported()) return "";
    if (Notification.permission === "granted") return '<p class="mt-1.5 text-[11px] text-green-300">🔔 التنبيه مفعّل على المتصفح — بيظهر لما الصفحه تكون مفتوحة وحالة طلبك تتغير</p>';
    if (Notification.permission === "denied") return "";
    return '<button type="button" id="notifyEnable" class="mt-2 w-full rounded-lg border border-orange-500/40 bg-[#2a1a10] px-3 py-1.5 text-[11px] font-bold text-orange-200">🔔 نبهني على المتصفح لما حالة طلبي تتغير</button>';
  }
  function wireNotifyButton() {
    const btn = $q("#notifyEnable");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      try {
        const res = await Notification.requestPermission();
        if (res === "granted") { toast("تمام — هنبّهك على المتصفح لما الحالة تتغير 🔔"); btn.outerHTML = notifyButtonHtml(); }
        else toast("مفعّلتش التنبيه — عادي، تقدر تتابع من هنا في أي وقت");
      } catch (e) { toast("المتصفح مش بيسمح بالتنبيهات"); }
    });
  }
  window.sascOnTrack = function (data) {
    const box = $q("#trackResult");
    if (!box || !data || !data.ok) return;
    const code = data.statusCode;
    if ((code === "ready" || code === "delivered") && !box.querySelector(".track-actions")) {
      const actions = document.createElement("div");
      actions.className = "track-actions mt-2 flex flex-wrap gap-2";
      if (code === "ready") {
        actions.innerHTML = '<a href="https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent("أنا في الطريق لاستلام طلبي #" + data.orderNumber + " ☕") + '" target="_blank" rel="noopener noreferrer" class="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white">📲 أنا في الطريق</a>';
      }
      if (on("reviews") && store.get(REVIEW_KEY) !== dayKey()) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white";
        b.textContent = "⭐ قيّم تجربتك";
        b.addEventListener("click", () => openReviewModal(data.orderNumber));
        actions.appendChild(b);
      }
      if (actions.childNodes.length) box.appendChild(actions);
    }
    if (code === "ready" && notifySupported() && Notification.permission === "granted" && store.get(NOTIFY_KEY) !== String(data.orderNumber)) {
      store.set(NOTIFY_KEY, String(data.orderNumber));
      try { new Notification("طلبك جاهز ☕", { body: "طلب #" + data.orderNumber + " من SASCOFFE جاهز للاستلام", icon: "icon-192.png", tag: "sasc-ready-" + data.orderNumber }); } catch (e) {}
    }
  };

  /* ---------- هوكس للسلة والطلب ---------- */
  window.sascDiscount = () => referralDiscount();
  window.sascReferralCode = () => (on("referral") ? appliedRef() : "");
  window.sascOrderExtras = function () {
    const out = [];
    const p = dealProduct();
    if (on("deal") && dealPercent() > 0 && p && cart.some((i) => String(i.key).indexOf("deal|" + dayKey() + "|") === 0)) out.push("🔥 عرض اليوم: " + p.name + " (-" + dealPercent() + "%)");
    if (referralDiscount() > 0) {
      out.push("🎁 كود إحالة: " + appliedRef() + " (خصم " + friendPercent() + "%)");
      out.push("➖ خصم الإحالة: -" + money(referralDiscount()));
    }
    return out;
  };
  window.sascRenderCartExtras = function () {
    const row = $q("#discountRow"), disc = referralDiscount();
    if (row) {
      if (disc > 0) {
        row.classList.remove("hidden"); row.classList.add("flex");
        if ($q("#discountLabel")) $q("#discountLabel").textContent = "🎁 خصم الإحالة (" + appliedRef() + ")";
        if ($q("#discountValue")) $q("#discountValue").textContent = "-" + money(disc);
      } else { row.classList.add("hidden"); row.classList.remove("flex"); }
    }
    const grandRow = $q("#grandRow");
    if (grandRow) {
      if (disc > 0) { grandRow.classList.remove("hidden"); grandRow.classList.add("flex"); if ($q("#grandTotal")) $q("#grandTotal").textContent = money(grandTotal()); }
      else { grandRow.classList.add("hidden"); grandRow.classList.remove("flex"); }
    }
    renderUpsell();
    renderRefBox();
  };
  window.sascOnOrderPlaced = function () {
    setAppliedRef("");
    renderCart();
    registerOwnCode();
  };

  /* ---------- بطاقة نقاط الولاء (شرح بس، مفيش استعلام عام برقم الموبايل) ---------- */
  function renderLoyaltyCard() {
    const body = $q("#loyaltyPageBody");
    if (!body) return;
    if (!on("loyaltyInfo")) { $q("#loyaltySection") && $q("#loyaltySection").classList.add("hidden"); return; }
    body.innerHTML = '<p class="text-xs leading-5 text-[#c9b4a1]">كل طلب مؤكد = <b class="text-orange-300">10 نقاط</b> بتتضاف بعد ما الموظف يأكد الطلب • ' +
      '<b class="text-orange-300">50 نقطة</b> = خصم 10% • <b class="text-orange-300">100 نقطة</b> = مشروب مجاني • <b class="text-orange-300">200 نقطة</b> = هدية من الكافيه</p>' +
      '<p class="mt-1.5 text-[11px] text-stone-500">رصيدك بيتأكد من الفرع أو من واتساب — مفيش عرض للرصيد على الموقع لحماية بياناتك.</p>' +
      '<a href="https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent("عايز أعرف رصيد نقاطي في SASCOFFE") + '" target="_blank" rel="noopener noreferrer" class="mt-2 inline-block rounded-lg bg-green-600 px-3 py-1.5 text-[11px] font-bold text-white">💬 اسأل عن رصيدك على واتساب</a>';
  }

  /* ---------- وضع المعاينة: منع أي طلب حقيقي ---------- */
  function lockCheckoutForPreview() {
    if (!PREVIEW) return;
    const btn = $q("#sendOrderButton");
    if (btn) { btn.disabled = true; btn.textContent = "وضع المعاينة — الإرسال متوقف"; btn.style.opacity = ".6"; }
    const banner = document.createElement("div");
    banner.className = "max-w-5xl mx-auto px-4 mt-2";
    banner.innerHTML = '<p class="rounded-xl border border-amber-500/40 bg-[#2a1a10] px-3 py-2 text-center text-[11px] font-bold text-amber-300">وضع معاينة — الشاشات دي مش منشورة للعملاء، والإرسال متوقف</p>';
    document.body.insertBefore(banner, document.body.firstChild);
  }

  function start() {
    if (window.__sascInit) return;
    window.__sascInit = true;
    renderDeal();
    renderBestsellers();
    loadBest();
    renderUpsell();
    renderRefBox();
    renderReferralCard();
    renderLoyaltyCard();
    loadReviews();
    const trackWrap = $q("#trackExtra");
    if (trackWrap) { trackWrap.innerHTML = notifyButtonHtml(); wireNotifyButton(); }
    const phone = $q("#cPhone");
    if (phone) phone.addEventListener("input", () => { renderReferralCard(); });
    lockCheckoutForPreview();
    setInterval(() => {
      if (window.__sascDay !== dayKey()) { window.__sascDay = dayKey(); renderDeal(); }
    }, 60000);
    window.__sascDay = dayKey();
  }
  function whenReady() {
    if (typeof products !== "undefined" && products.length) { start(); return; }
    let tries = 0;
    const t = setInterval(() => {
      tries++;
      if (typeof products !== "undefined" && products.length) { clearInterval(t); start(); }
      else if (tries > 120) clearInterval(t);
    }, 150);
  }
  window.addEventListener("sasc:products", start);
  window.addEventListener("sasc:track", (e) => { try { window.sascOnTrack(e.detail); } catch (err) {} });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", whenReady);
  else whenReady();
})();
