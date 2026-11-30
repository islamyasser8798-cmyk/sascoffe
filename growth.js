/* ===== SASCOFFE growth features =====
   عرض اليوم + العد التنازلي، الأكثر مبيعاً، اقتراحات السلة، كود الإحالة،
   تقييمات العملاء، وإشعار "طلبك جاهز".
   كل حاجة هنا بتشتغل من غير سيرفر، ما عدا التقييمات (بتظهر لما الـ backend يدعمها). */
(function () {
  "use strict";

  const G = {
    dealDiscount: 25,          // نسبة خصم عرض اليوم
    dealMaxQty: 2,             // أقصى كمية من عرض اليوم في الطلب الواحد
    dealPool: [41, 31, 16, 5, 13, 20, 44, 3],
    bestsellers: [6, 5, 15, 31, 40, 14],
    upsellPool: [57, 46, 52, 38, 23],
    referralPct: 10,           // خصم صاحب الكود
    referrerPoints: 10,        // نقاط صاحب الكود (بتتضاف من الفرع)
    reviewsEnabled: false      // بتتحول true لو الـ backend رد على reviews
  };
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

  /* ---------- توست صغير ---------- */
  let toastTimer = null;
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
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.opacity = "0"; }, 2200);
  }

  /* ---------- تاريخ القاهرة ---------- */
  function dayKey(d) {
    try {
      return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date());
    } catch (e) {
      return new Date().toISOString().slice(0, 10);
    }
  }
  function dayNumber(key) { return Math.floor(Date.parse(key + "T00:00:00Z") / DAY_MS); }
  function msToMidnight() {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).formatToParts(new Date());
    const pick = (t) => Number((parts.find((p) => p.type === t) || {}).value || 0);
    const secs = pick("hour") * 3600 + pick("minute") * 60 + pick("second");
    return Math.max(0, DAY_MS - secs * 1000);
  }
  function two(n) { return String(n).padStart(2, "0"); }
  function countdownText(ms) {
    const total = Math.floor(ms / 1000);
    return two(Math.floor(total / 3600)) + ":" + two(Math.floor((total % 3600) / 60)) + ":" + two(total % 60);
  }

  /* ---------- منتجات ---------- */
  function byId(id) { return products.find((p) => p.id === id) || null; }
  function pickDeal() {
    const pool = G.dealPool.map(byId).filter(Boolean);
    if (!pool.length) return null;
    return pool[dayNumber(dayKey()) % pool.length];
  }
  function dealPrice(p) { return Math.max(1, Math.round(p.price * (1 - G.dealDiscount / 100))); }
  function dealKey(p) { return "deal|" + dayKey() + "|" + p.id; }
  function cartHasDealToday() {
    const today = dayKey();
    return cart.some((i) => String(i.key).indexOf("deal|" + today + "|") === 0);
  }

  function pushItem(item) {
    cart.push(item);
    saveCart();
    renderCart();
  }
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
    if (opts.deal) { price = dealPrice(p); labels.length = 0; labels.push("عرض اليوم -" + G.dealDiscount + "%"); }
    const key = (opts.deal ? dealKey(p) : "g|" + p.id + "|" + (variantIndex == null ? "" : variantIndex)) + "|" + labels.join(",");
    const existing = cart.find((i) => i.key === key);
    if (existing) existing.qty++;
    else pushItem({ key: key, productId: p.id, variantIndex: variantIndex, sugar: sugar, ice: ice, note: "", name: p.name, price: price, opts: labels.slice(), qty: 1 });
    if (existing) { saveCart(); renderCart(); }
    const badge = $q("#cartCount");
    if (badge && badge.animate) badge.animate([{ transform: "scale(1.5)" }, { transform: "scale(1)" }], { duration: 250 });
  }

  /* ---------- عرض اليوم ---------- */
  let dealTimer = null;
  function renderDeal() {
    const box = $q("#dealCard");
    if (!box) return;
    const p = pickDeal();
    if (!p) { $q("#dealSection").classList.add("hidden"); return; }
    const price = dealPrice(p);
    const image = productImageFor(p);
    const art = image
      ? '<img src="' + esc(image) + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async" class="h-24 w-24 shrink-0 rounded-2xl object-cover">'
      : '<div class="h-24 w-20 shrink-0">' + cupSVG(p) + "</div>";
    box.innerHTML =
      '<div class="flex items-center gap-3">' +
        art +
        '<div class="min-w-0 flex-1">' +
          '<p class="text-[11px] font-bold text-orange-400">🔥 عرض اليوم — خصم ' + G.dealDiscount + '%</p>' +
          '<h3 class="mt-0.5 truncate text-lg font-extrabold text-[#fff3e5]">' + esc(p.name) + "</h3>" +
          '<p class="text-[11px] text-[#c9b4a1]">' + esc(p.cat) + "</p>" +
          '<p class="mt-1 flex items-baseline gap-2"><span class="text-xl font-extrabold text-orange-400">' + money(price) + '</span>' +
            '<span class="text-sm text-stone-500 line-through">' + money(p.price) + "</span></p>" +
        "</div>" +
      "</div>" +
      '<div class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#2a1a10] border border-orange-500/30 px-3 py-2">' +
        '<span class="text-[11px] text-orange-200">⏳ العرض ينتهي خلال</span>' +
        '<span id="dealCountdown" class="text-base font-extrabold tabular-nums text-orange-300" dir="ltr">--:--:--</span>' +
      "</div>" +
      '<button type="button" id="dealAddBtn" class="mt-3 w-full rounded-xl bg-orange-600 py-2.5 text-sm font-extrabold text-white hover:bg-orange-700">أضف عرض اليوم للسلة 🔥</button>' +
      '<p class="mt-1.5 text-center text-[10px] text-stone-500">أقصى ' + G.dealMaxQty + " للطلب الواحد • العرض بيتجدد كل يوم</p>";
    $q("#dealSection").classList.remove("hidden");
    $q("#dealAddBtn").addEventListener("click", () => {
      const today = cart.filter((i) => String(i.key).indexOf("deal|" + dayKey() + "|") === 0).reduce((s, i) => s + i.qty, 0);
      if (today >= G.dealMaxQty) { toast("أقصى " + G.dealMaxQty + " من عرض اليوم في الطلب الواحد"); return; }
      addSafe(p.id, { deal: true });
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
    if (left <= 1000) { clearInterval(dealTimer); renderDeal(); renderBestsellers(); }
  }

  /* ---------- الأكثر مبيعاً ---------- */
  function renderBestsellers() {
    const box = $q("#bestGrid");
    if (!box) return;
    const list = G.bestsellers.map(byId).filter(Boolean);
    if (!list.length) { $q("#bestSection").classList.add("hidden"); return; }
    box.innerHTML = list.map((p) => {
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
    box.querySelectorAll("[data-best]").forEach((b) => b.addEventListener("click", () => {
      addSafe(Number(b.dataset.best));
      toast("اتضاف للسلة ☕");
    }));
    $q("#bestSection").classList.remove("hidden");
  }

  /* ---------- اقتراحات السلة ---------- */
  function renderUpsell() {
    const box = $q("#upsellStrip");
    if (!box) return;
    if (!cart.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    const inCart = new Set(cart.map((i) => i.productId));
    const mainCat = cart.length ? (byId(cart[0].productId) || {}).cat : null;
    const candidates = G.upsellPool.map(byId).filter((p) => p && !inCart.has(p.id));
    candidates.sort((a, b) => (b.cat !== mainCat ? 1 : 0) - (a.cat !== mainCat ? 1 : 0));
    const list = candidates.slice(0, 3);
    if (!list.length) { box.classList.add("hidden"); box.innerHTML = ""; return; }
    box.innerHTML = '<p class="mb-1.5 text-[11px] font-extrabold text-orange-200">✨ أضف مع طلبك</p>' +
      '<div class="flex gap-2 overflow-x-auto no-scroll pb-1">' + list.map((p) =>
        '<button type="button" data-upsell="' + p.id + '" class="shrink-0 rounded-xl border border-[#6b4c37] bg-[#2a1a10] px-2.5 py-1.5 text-right">' +
          '<span class="block text-[11px] font-bold text-[#fff3e5]">' + esc(p.name) + "</span>" +
          '<span class="block text-[10px] text-orange-300">+ ' + money(p.price) + "</span>" +
        "</button>").join("") + "</div>";
    box.querySelectorAll("[data-upsell]").forEach((b) => b.addEventListener("click", () => {
      addSafe(Number(b.dataset.upsell));
      toast("اتضاف للسلة ☕");
    }));
    box.classList.remove("hidden");
  }

  /* ---------- كود الإحالة ---------- */
  function customerPhone() {
    const raw = ($q("#cPhone") && $q("#cPhone").value) || "";
    const digits = normalizePhone(raw);
    return /^01[0125]\d{8}$/.test(digits) ? digits : "";
  }
  function ownCode() {
    const phone = customerPhone();
    return phone ? "SC" + phone.slice(-4) : "";
  }
  function appliedRef() { return store.get(REF_KEY) || ""; }
  function setAppliedRef(code) { if (code) store.set(REF_KEY, code); else store.del(REF_KEY); }
  function referralDiscount() {
    if (!appliedRef()) return 0;
    return Math.round(total() * G.referralPct / 100);
  }

  function renderRefBox() {
    const box = $q("#refBox");
    if (!box) return;
    box.classList.remove("hidden");
    const applied = appliedRef();
    const mine = ownCode();
    if (applied) {
      box.innerHTML = '<div class="flex items-center justify-between gap-2 rounded-xl bg-[#142a18] border border-green-500/40 px-3 py-2">' +
        '<span class="text-xs font-bold text-green-200">🎁 كود ' + esc(applied) + " متطبق — خصم " + G.referralPct + "%</span>" +
        '<button type="button" id="refClear" class="text-[11px] font-bold text-green-300 underline">إزالة</button></div>';
      const clear = $q("#refClear");
      if (clear) clear.addEventListener("click", () => { setAppliedRef(""); renderCart(); toast("اتشال كود الإحالة"); });
      return;
    }
    box.innerHTML = '<div class="rounded-xl border border-[#6b4c37] bg-[#2a1a10] px-3 py-2">' +
      '<p class="text-[11px] font-bold text-orange-200">🎁 عندك كود من صاحبك؟ خصم ' + G.referralPct + "% على طلبك</p>" +
      '<div class="mt-1.5 flex gap-2">' +
        '<input id="refInput" placeholder="مثال: SC4412" maxlength="8" class="min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-sm" dir="ltr">' +
        '<button type="button" id="refApply" class="shrink-0 rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white">تطبيق</button>' +
      "</div></div>";
    const apply = $q("#refApply");
    const input = $q("#refInput");
    const submit = () => {
      const code = String(input.value || "").trim().toUpperCase().replace(/\s/g, "");
      if (!/^SC\d{4}$/.test(code)) { toast("الكود بيتكون من SC و٤ أرقام"); return; }
      if (mine && code === mine) { toast("ده كودك انت — ابعت الكود لصاحبك"); return; }
      setAppliedRef(code);
      renderCart();
      toast("اتطبق كود الإحالة — خصم " + G.referralPct + "%");
    };
    if (apply) apply.addEventListener("click", submit);
    if (input) input.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); submit(); } });
  }

  function renderReferralCard() {
    const box = $q("#refCardBody");
    if (!box) return;
    const mine = ownCode();
    if (!mine) {
      box.innerHTML = '<p class="text-sm text-[#c9b4a1]">اكتب رقم موبايلك في السلة وأول ما تطلب هيظهرلك كودك الخاص، وكل صاحبك يطلب بيه تاخد انت وهو خصم.</p>';
      $q("#refSection").classList.remove("hidden");
      return;
    }
    const shareText = "☕ جرب SASCOFFE في فيصل — اطلب من الموقع وطلبك يوصلك.\nاستخدم كودي " + mine + " وخد خصم " + G.referralPct + "% على طلبك:\nhttps://islamyasser8798-cmyk.github.io/sascoffe/";
    const waUrl = "https://wa.me/?text=" + encodeURIComponent(shareText);
    box.innerHTML =
      '<p class="text-sm text-[#c9b4a1]">ابعت كودك لأصحابك. صاحبك ياخد خصم ' + G.referralPct + '% على أول طلب، وانت تاخد ' + G.referrerPoints + " نقاط ولاء لما الفرع يأكد طلبه.</p>" +
      '<div class="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#2a1a10] border border-orange-500/30 px-3 py-2.5">' +
        '<span class="text-[11px] text-orange-200">كودك</span>' +
        '<span class="text-lg font-extrabold tracking-widest text-orange-300" dir="ltr">' + esc(mine) + "</span>" +
      "</div>" +
      '<div class="mt-2 grid grid-cols-2 gap-2">' +
        '<button type="button" id="refCopy" class="rounded-xl bg-[#392619] py-2.5 text-sm font-bold text-amber-200">📋 انسخ الكود</button>' +
        '<a href="' + esc(waUrl) + '" target="_blank" rel="noopener noreferrer" class="rounded-xl bg-green-600 py-2.5 text-center text-sm font-bold text-white">📲 شارك على واتساب</a>' +
      "</div>";
    const copy = $q("#refCopy");
    if (copy) copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(mine); copy.textContent = "✅ اتنسخ"; setTimeout(() => { copy.textContent = "📋 انسخ الكود"; }, 1600); }
      catch (e) { window.prompt("كودك:", mine); }
    });
    $q("#refSection").classList.remove("hidden");
  }

  /* ---------- التقييمات ---------- */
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
    let data = null;
    try { data = await backendGet({ action: "reviews" }, 7000); } catch (e) { data = null; }
    if (data && data.ok && Array.isArray(data.reviews)) {
      G.reviewsEnabled = true;
      store.set(REVIEWS_CACHE, JSON.stringify({ at: Date.now(), reviews: data.reviews.slice(0, 40) }));
      renderReviews(data.reviews);
      return;
    }
    // مفيش دعم من السيرفر: نعرض آخر نسخة محفوظة لو موجودة
    try {
      const cached = JSON.parse(store.get(REVIEWS_CACHE) || "null");
      if (cached && Array.isArray(cached.reviews) && cached.reviews.length) renderReviews(cached.reviews, true);
    } catch (e) {}
  }
  function renderReviews(list, stale) {
    const box = $q("#reviewsList");
    const section = $q("#reviewsSection");
    if (!box || !section) return;
    const items = list.filter((r) => Number(r.rating) >= 4 && String(r.status || "").toLowerCase() !== "hidden").slice(0, 9);
    if (!items.length) { section.classList.add("hidden"); return; }
    const avg = list.reduce((s, r) => s + (Number(r.rating) || 0), 0) / Math.max(1, list.length);
    const head = $q("#reviewsHead");
    if (head) head.innerHTML = '<span class="text-2xl font-extrabold text-orange-300">' + avg.toFixed(1) + "</span>" +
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
    if (!G.reviewsEnabled) { toast("التقييمات هتفتح قريب ☕"); return; }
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
          [1, 2, 3, 4, 5].map((n) => '<button type="button" data-star="' + n + '" aria-label="' + n + ' من ٥" class="text-3xl leading-none text-stone-600">★</button>').join("") +
        "</div>" +
        '<textarea id="reviewComment" rows="3" maxlength="200" placeholder="إيه اللي عجبك؟ (اختياري)" class="mt-3 w-full rounded-lg border px-3 py-2 text-sm"></textarea>' +
        '<input id="reviewName" maxlength="40" placeholder="اسمك (اختياري)" class="mt-2 w-full rounded-lg border px-3 py-2 text-sm">' +
        '<p id="reviewMsg" class="mt-2 hidden text-xs"></p>' +
        '<button type="button" id="reviewSend" class="mt-3 w-full rounded-xl bg-orange-600 py-2.5 font-extrabold text-white">ابعت التقييم</button>' +
      "</div>";
    document.body.appendChild(modal);
    let rating = 5;
    const paint = () => {
      modal.querySelectorAll("[data-star]").forEach((b) => {
        b.classList.toggle("text-amber-300", Number(b.dataset.star) <= rating);
        b.classList.toggle("text-stone-600", Number(b.dataset.star) > rating);
      });
    };
    paint();
    modal.querySelectorAll("[data-star]").forEach((b) => b.addEventListener("click", () => { rating = Number(b.dataset.star); paint(); }));
    const close = () => modal.remove();
    modal.querySelector("[data-close]").addEventListener("click", close);
    modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
    const nameField = $q("#reviewName");
    try { const c = JSON.parse(store.get("sasc_customer") || "{}"); if (c.name && nameField) nameField.value = c.name; } catch (e) {}
    $q("#reviewSend").addEventListener("click", async () => {
      const btn = $q("#reviewSend");
      const msg = $q("#reviewMsg");
      btn.disabled = true;
      btn.textContent = "بنبعت…";
      const payload = {
        action: "addReview",
        order: String(orderNumber || ""),
        phone: customerPhone(),
        rating: rating,
        comment: String(($q("#reviewComment") || {}).value || "").trim().slice(0, 200),
        name: String(($q("#reviewName") || {}).value || "").trim().slice(0, 40)
      };
      let data = null;
      try { data = await backendPost(payload, 9000); } catch (e) { data = null; }
      if (data && data.ok) {
        store.set(REVIEW_KEY, dayKey());
        modal.innerHTML = '<div class="w-full max-w-sm rounded-2xl bg-[#211811] border border-[#4a3729] p-6 text-center" role="dialog" aria-modal="true">' +
          '<p class="text-3xl">🙏</p><p class="mt-2 font-extrabold text-orange-300">شكرًا لتقييمك!</p>' +
          '<p class="mt-1 text-sm text-[#c9b4a1]">رأيك بيساعدنا نبقى أحسن، وأحسن التقييمات بتظهر على الموقع.</p>' +
          '<button type="button" class="mt-4 w-full rounded-xl bg-orange-600 py-2.5 font-bold text-white" onclick="this.closest(\'#reviewModal\').remove()">تمام</button></div>';
        return;
      }
      btn.disabled = false;
      btn.textContent = "ابعت التقييم";
      if (msg) { msg.classList.remove("hidden"); msg.className = "mt-2 text-xs text-red-300"; msg.textContent = "مش عارفين نبعت التقييم دلوقتي — جرب تاني بعد شوية."; }
    });
  }

  /* ---------- إشعار "طلبك جاهز" ---------- */
  function notifySupported() { return "Notification" in window && window.isSecureContext; }
  function notifyButtonHtml() {
    if (!notifySupported()) return "";
    if (Notification.permission === "granted") return '<p class="mt-1.5 text-[11px] text-green-300">🔔 الإشعارات مفعّلة — هنبهك أول ما طلبك يبقى جاهز</p>';
    if (Notification.permission === "denied") return "";
    return '<button type="button" id="notifyEnable" class="mt-2 w-full rounded-lg border border-orange-500/40 bg-[#2a1a10] px-3 py-1.5 text-[11px] font-bold text-orange-200">🔔 فعّل إشعار "طلبك جاهز"</button>';
  }
  function wireNotifyButton() {
    const btn = $q("#notifyEnable");
    if (!btn) return;
    btn.addEventListener("click", async () => {
      try {
        const res = await Notification.requestPermission();
        if (res === "granted") { toast("تمام — هنبهك أول ما طلبك يبقى جاهز 🔔"); btn.outerHTML = notifyButtonHtml(); }
        else toast("مفعّلتش الإشعارات — عادي، هنبعتلك واتساب");
      } catch (e) { toast("المتصفح مش بيسمح بالإشعارات"); }
    });
  }
  window.sascOnTrack = function (data) {
    const box = $q("#trackResult");
    if (!box || !data || !data.ok) return;
    const code = data.statusCode;
    if ((code === "ready" || code === "delivered") && box.querySelector(".track-actions") === null) {
      const actions = document.createElement("div");
      actions.className = "track-actions mt-2 flex flex-wrap gap-2";
      if (code === "ready") {
        actions.innerHTML = '<a href="https://wa.me/' + WA_NUMBER + '?text=' + encodeURIComponent("أنا في الطريق لاستلام طلبي #" + data.orderNumber + " ☕") + '" target="_blank" rel="noopener noreferrer" class="rounded-lg bg-green-600 px-3 py-1.5 text-xs font-bold text-white">📲 أنا في الطريق</a>';
      }
      if (G.reviewsEnabled && store.get(REVIEW_KEY) !== dayKey()) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "rounded-lg bg-orange-600 px-3 py-1.5 text-xs font-bold text-white";
        b.textContent = "⭐ قيّم تجربتك";
        b.addEventListener("click", () => openReviewModal(data.orderNumber));
        actions.appendChild(b);
      }
      if (actions.childNodes.length) box.appendChild(actions);
    }
    if (code === "ready" && notifySupported() && Notification.permission === "granted") {
      if (store.get(NOTIFY_KEY) !== String(data.orderNumber)) {
        store.set(NOTIFY_KEY, String(data.orderNumber));
        try { new Notification("طلبك جاهز ☕", { body: "طلب #" + data.orderNumber + " من SASCOFFE جاهز للاستلام", icon: "icon-192.png", tag: "sasc-ready-" + data.orderNumber }); } catch (e) {}
      }
    }
  };

  /* ---------- هوكس للعرض والسلة ---------- */
  window.sascDiscount = function () { return referralDiscount(); };
  window.sascReferralCode = function () { return appliedRef(); };
  window.sascOrderExtras = function () {
    const out = [];
    const p = pickDeal();
    if (p && cartHasDealToday()) out.push("🔥 عرض اليوم: " + p.name + " (-" + G.dealDiscount + "%)");
    const ref = appliedRef();
    if (ref) {
      out.push("🎁 كود إحالة: " + ref + " (خصم " + G.referralPct + "%)");
      out.push("➖ خصم الإحالة: -" + money(referralDiscount()));
    }
    return out;
  };
  window.sascRenderCartExtras = function () {
    const row = $q("#discountRow");
    const disc = referralDiscount();
    if (row) {
      if (disc > 0) {
        row.classList.remove("hidden");
        row.classList.add("flex");
        const label = $q("#discountLabel"), value = $q("#discountValue");
        if (label) label.textContent = "🎁 خصم الإحالة (" + appliedRef() + ")";
        if (value) value.textContent = "-" + money(disc);
      } else {
        row.classList.add("hidden");
        row.classList.remove("flex");
      }
    }
    const grandRow = $q("#grandRow");
    if (grandRow) {
      if (disc > 0) { grandRow.classList.remove("hidden"); grandRow.classList.add("flex"); const gv = $q("#grandTotal"); if (gv) gv.textContent = money(grandTotal()); }
      else { grandRow.classList.add("hidden"); grandRow.classList.remove("flex"); }
    }
    renderUpsell();
    renderRefBox();
  };
  window.sascOnOrderPlaced = function (orderNumber) {
    setAppliedRef("");
    // نشيل أصناف عرض اليوم القديمة من السلة المحفوظة
    renderCart();
    if (orderNumber && G.reviewsEnabled) {
      setTimeout(() => { if (store.get(REVIEW_KEY) !== dayKey()) toast("⭐ لو حابب، قيّم طلبك من قسم تتبع الطلب"); }, 9000);
    }
  };

  /* ---------- بطاقة نقاط الولاء على الصفحة ---------- */
  function loyaltyBase() {
    return '<p class="text-xs leading-5 text-[#c9b4a1]">كل طلب = 10 نقاط بتتحسب بعد تأكيد الطلب • 50 نقطة = خصم 10% • 100 = مشروب مجاني • 200 = هدية من الكافيه</p>';
  }
  function drawLoyalty(points) {
    const body = $q("#loyaltyPageBody");
    if (!body) return;
    if (points == null) { body.innerHTML = loyaltyBase(); return; }
    const pts = Number(points) || 0;
    const steps = [{ cost: 50, label: "خصم 10%" }, { cost: 100, label: "مشروب مجاني" }, { cost: 200, label: "هدية من الكافيه" }];
    const next = steps.filter((s) => pts < s.cost)[0] || null;
    const prev = steps.filter((s) => pts >= s.cost).slice(-1)[0];
    const floor = prev ? prev.cost : 0;
    const pct = next ? Math.min(100, Math.round(((pts - floor) / Math.max(1, next.cost - floor)) * 100)) : 100;
    body.innerHTML = '<div class="flex items-baseline justify-between gap-2">' +
      '<span class="text-lg font-extrabold text-orange-300">' + pts.toLocaleString("ar-EG") + " نقطة</span>" +
      (next ? '<span class="text-[11px] text-[#c9b4a1]">فاضل ' + (next.cost - pts).toLocaleString("ar-EG") + " نقطة على " + next.label + "</span>" : '<span class="text-[11px] text-green-300">وصلت لأعلى مكافأة 🎉</span>') +
      "</div>" +
      '<div class="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#392619]"><div class="h-full rounded-full bg-orange-500" style="width:' + pct + '%"></div></div>';
  }
  function renderLoyaltyCard() {
    const phone = customerPhone();
    let cached = null;
    try { cached = JSON.parse(store.get("sasc_points") || "null"); } catch (e) {}
    if (phone && cached && cached.phone === phone) drawLoyalty(cached.points);
    else drawLoyalty(null);
  }
  async function refreshLoyalty() {
    const phone = customerPhone();
    if (!phone) { drawLoyalty(null); return; }
    const lastOrder = String(store.get("sasc_lastorder") || "").replace(/\D/g, "");
    let data = null;
    try { data = await backendGet(lastOrder ? { action: "points", phone: phone, order: lastOrder } : { action: "points", phone: phone }, 7000); } catch (e) { data = null; }
    if (data && data.ok) {
      store.set("sasc_points", JSON.stringify({ at: Date.now(), phone: phone, points: Number(data.points) || 0 }));
      drawLoyalty(data.points);
    } else { renderLoyaltyCard(); }
  }

  /* ---------- تشغيل ---------- */
  function purgeStaleDeals() {
    const today = dayKey();
    const before = cart.length;
    const kept = cart.filter((i) => String(i.key).indexOf("deal|") !== 0 || String(i.key).indexOf("deal|" + today + "|") === 0);
    if (kept.length !== before) { cart = kept; saveCart(); renderCart(); }
  }
  function init() {
    purgeStaleDeals();
    renderDeal();
    renderBestsellers();
    renderUpsell();
    renderRefBox();
    renderReferralCard();
    loadReviews();
    const trackWrap = $q("#trackExtra");
    if (trackWrap) { trackWrap.innerHTML = notifyButtonHtml(); wireNotifyButton(); }
    // كود الإحالة بيتحدث مع رقم الموبايل
    const phone = $q("#cPhone");
    if (phone) phone.addEventListener("input", () => { renderReferralCard(); renderLoyaltyCard(); });
    const lBtn = $q("#loyaltyPageBtn");
    if (lBtn) lBtn.addEventListener("click", () => {
      const ph = $q("#cPhone");
      if (!customerPhone()) { toggleCart(true); if (ph) ph.focus(); toast("اكتب رقم موبايلك في السلة عشان نطلع نقاطك"); return; }
      refreshLoyalty();
      toggleCart(true);
      try { checkPoints(); } catch (e) {}
    });
    renderLoyaltyCard();
    if (customerPhone()) refreshLoyalty();
    // كل دقيقة نراجع لو اليوم اتغير
    setInterval(() => {
      if (window.__sascDay !== dayKey()) { window.__sascDay = dayKey(); renderDeal(); purgeStaleDeals(); }
    }, 60000);
    window.__sascDay = dayKey();
  }

  function start() {
    if (window.__sascInit) return;
    window.__sascInit = true;
    init();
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
  window.addEventListener("sasc:points", (e) => { try { const d = e.detail || {}; if (d.ok) drawLoyalty(d.points); } catch (err) {} });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", whenReady);
  else whenReady();
})();
