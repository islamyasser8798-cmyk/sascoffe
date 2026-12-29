const WA_NUMBER = "201002114412";
const VODAFONE_CASH_NUMBER = "01002114412";
const INSTAPAY_NUMBER = "01094000147";
const TRANSFER_FEE = 5;
const BACKEND_URL = "https://script.google.com/macros/s/AKfycbwWUwHmEgfkv-qx6eW2KZYKD6yfB_Hb14cX1ADDUPMWAZ6P0-6x58BQK0EfI_rKozn6/exec";
const REWARDS = [
  { id: "discount10", cost: 50,  label: "خصم 10% على الطلب", emoji: "🔟" },
  { id: "freeDrink",  cost: 100, label: "مشروب مجاني",       emoji: "🥤" },
  { id: "gift",       cost: 200, label: "هدية من الكافيه",   emoji: "🎁" }
];
function normalizePhone(p){ let d = String(p||"").replace(/\D/g,""); if (d.startsWith("20") && d.length === 12) d = d.slice(2); if (d.length === 10 && d[0] === "1") d = "0" + d; return d; }
async function backendPost(payload, timeoutMs){
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeoutMs || 8000);
  try { const r = await fetch(BACKEND_URL, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify(payload), signal: ctrl.signal }); return await r.json(); }
  finally { clearTimeout(t); }
}
async function backendGet(params, timeoutMs){
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeoutMs || 8000);
  try { const r = await fetch(BACKEND_URL + "?" + new URLSearchParams(params), { signal: ctrl.signal }); return await r.json(); }
  finally { clearTimeout(t); }
}
const grandTotal = () => Math.max(0, total() - (typeof window.sascDiscount === "function" ? (window.sascDiscount() || 0) : 0));
const SUGAR = ["سادة","مظبوط","سكر زيادة"];
const ICE = ["عادي","بدون ثلج","ثلج زيادة"];

const LIQ = {"ميلك شيك":"#e3c3a0","فرابيه":"#c99b72","موهيتو":"#b9d93a","عصائر":"#f4a53a","مشروبات مثلجة":"#7a4a2b","مياه ومشروبات":"#cfeaf5"};
const PRODUCT_ART = new Map([
  ["ميلك شيك|فانيليا", "manus-storage/gen/ms-vanilla.webp"],
  ["ميلك شيك|شوكولاتة", "manus-storage/gen/ms-chocolate.webp"],
  ["ميلك شيك|فراولة", "manus-storage/gen/ms-strawberry.webp"],
  ["ميلك شيك|مانجو", "manus-storage/gen/ms-mango.webp"],
  ["ميلك شيك|أوريو", "manus-storage/gen/ms-oreo.webp"],
  ["ميلك شيك|لوتس", "manus-storage/async-images/6yi3O1JMtlFRfEUQJMOEBO/image-1.webp"],
  ["ميلك شيك|كراميل", "manus-storage/async-images/6yi3O1JMtlFRfEUQJMOEBO/image-2.webp"],
  ["ميلك شيك|نوتيلا", "manus-storage/async-images/6yi3O1JMtlFRfEUQJMOEBO/image-3.webp"],
  ["فرابيه|فرابتشيتو", "manus-storage/async-images/6yi3O1JMtlFRfEUQJMOEBO/image-4.webp"],
  ["فرابيه|فرابيه قهوة", "manus-storage/async-images/6yi3O1JMtlFRfEUQJMOEBO/image-5.webp"],
  ["فرابيه|فرابيه شوكولاتة", "manus-storage/async-images/jiBb513G47iy5SLxzsAfMQ/image-1.webp"],
  ["فرابيه|فرابيه كراميل", "manus-storage/async-images/jiBb513G47iy5SLxzsAfMQ/image-2.webp"],
  ["فرابيه|فرابيه أوريو", "manus-storage/async-images/jiBb513G47iy5SLxzsAfMQ/image-3.webp"],
  ["فرابيه|فرابيه لوتس", "manus-storage/async-images/jiBb513G47iy5SLxzsAfMQ/image-4.webp"],
  ["موهيتو|موهيتو كلاسيك", "manus-storage/async-images/jiBb513G47iy5SLxzsAfMQ/image-5.webp"],
  ["موهيتو|موهيتو بلو بيري", "manus-storage/async-images/U3wDGh6Y4Gxm5F1zhtgvny/image-1.webp"],
  ["موهيتو|موهيتو فراولة", "manus-storage/async-images/U3wDGh6Y4Gxm5F1zhtgvny/image-2.webp"],
  ["موهيتو|موهيتو باشون فروت", "manus-storage/async-images/U3wDGh6Y4Gxm5F1zhtgvny/image-3.webp"],
  ["موهيتو|موهيتو مانجو", "manus-storage/async-images/U3wDGh6Y4Gxm5F1zhtgvny/image-4.webp"],
  ["موهيتو|موهيتو كيوي", "manus-storage/async-images/U3wDGh6Y4Gxm5F1zhtgvny/image-5.webp"],
  ["موهيتو|موهيتو ميكس بيري", "manus-storage/async-images/Vjag0PR89NfYzK1X1mx20A/image-1.webp"],
  ["عصائر|برتقال", "manus-storage/async-images/Vjag0PR89NfYzK1X1mx20A/image-2.webp"],
  ["عصائر|ليمون", "manus-storage/async-images/Vjag0PR89NfYzK1X1mx20A/image-3.webp"],
  ["عصائر|ليمون نعناع", "manus-storage/async-images/Vjag0PR89NfYzK1X1mx20A/image-4.webp"],
  ["عصائر|جوافة", "manus-storage/async-images/Vjag0PR89NfYzK1X1mx20A/image-5.webp"],
  ["عصائر|فراولة", "manus-storage/async-images/3IswXydCxM7w8QudJpJWqX/image-1.webp"],
  ["عصائر|مانجو", "manus-storage/async-images/3IswXydCxM7w8QudJpJWqX/image-2.webp"],
  ["عصائر|موز باللبن", "manus-storage/async-images/3IswXydCxM7w8QudJpJWqX/image-3.webp"],
  ["عصائر|أفوكادو", "manus-storage/async-images/3IswXydCxM7w8QudJpJWqX/image-4.webp"],
  ["مشروبات مثلجة|آيس أمريكانو", "manus-storage/async-images/3IswXydCxM7w8QudJpJWqX/image-5.webp"],
  ["مشروبات مثلجة|آيس لاتيه", "manus-storage/async-images/ERjzCzZ57aJHYihQMgGBPh/image-1.webp"],
  ["مشروبات مثلجة|آيس موكا", "manus-storage/async-images/ERjzCzZ57aJHYihQMgGBPh/image-2.webp"],
  ["مشروبات مثلجة|آيس سبانيش لاتيه", "manus-storage/async-images/ERjzCzZ57aJHYihQMgGBPh/image-3.webp"],
  ["مشروبات مثلجة|آيس كراميل لاتيه", "manus-storage/async-images/ERjzCzZ57aJHYihQMgGBPh/image-4.webp"],
  ["مشروبات مثلجة|آيس فانيليا لاتيه", "manus-storage/async-images/ERjzCzZ57aJHYihQMgGBPh/image-5.webp"]
,
  ["مشروبات مثلجة|آيس وايت موكا", "manus-storage/gen/iced-white-mocha.webp"],
  ["إسبريسو وقهوة|إسبريسو سنجل", "manus-storage/gen/esp-single.webp"],
  ["إسبريسو وقهوة|إسبريسو دبل", "manus-storage/gen/esp-double.webp"],
  ["إسبريسو وقهوة|أمريكانو", "manus-storage/gen/americano.webp"],
  ["إسبريسو وقهوة|كابتشينو", "manus-storage/gen/cappuccino.webp"],
  ["إسبريسو وقهوة|لاتيه", "manus-storage/gen/latte.webp"],
  ["إسبريسو وقهوة|موكا", "manus-storage/gen/mocha.webp"],
  ["إسبريسو وقهوة|فلات وايت", "manus-storage/gen/flat-white.webp"],
  ["إسبريسو وقهوة|سبانيش لاتيه", "manus-storage/gen/spanish-latte.webp"],
  ["إسبريسو وقهوة|كراميل ماكياتو", "manus-storage/gen/caramel-macchiato.webp"],
  ["مشروبات ساخنة|شاي", "manus-storage/gen/tea.webp"],
  ["مشروبات ساخنة|ينسون / نعناع", "manus-storage/gen/anise-mint.webp"],
  ["مشروبات ساخنة|صيدلية", "manus-storage/gen/saidalia.webp"],
  ["مشروبات ساخنة|هوت سيدر", "manus-storage/gen/hot-cider.webp"],
  ["مشروبات ساخنة|سحلب", "manus-storage/gen/sahlab.webp"],
  ["مشروبات ساخنة|هوت شوكليت", "manus-storage/gen/hot-chocolate.webp"],
  ["مشروبات ساخنة|نسكافيه", "manus-storage/gen/nescafe.webp"],
  ["مشروبات ساخنة|قهوة تركي سنجل", "manus-storage/gen/turkish-single.webp"],
  ["مشروبات ساخنة|تركي دبل", "manus-storage/gen/turkish-double.webp"],
  ["مشروبات ساخنة|فرنساوي", "manus-storage/gen/french.webp"],
  ["مشروبات ساخنة|بندق", "manus-storage/gen/hazelnut.webp"],
  ["مياه ومشروبات|مياه صغيرة", "manus-storage/gen/water-small.webp"],
  ["مياه ومشروبات|مياه كبيرة", "manus-storage/gen/water-large.webp"],
  ["مياه ومشروبات|مشروبات طاقة", "manus-storage/gen/energy-drink.webp"],
  ["مياه ومشروبات|مياه غازية", "manus-storage/gen/soda.webp"]
]);
function productImageFor(product){ const o = PRODUCT_ART.get(`${product.cat}|${product.name}`); return o ? o.replace("/async-images/","/thumbs/") : null; }
function cupSVG(p){
  const logo = `<text x="40" y="@Y" text-anchor="middle" font-family="Cairo,sans-serif" font-weight="800" font-size="11"><tspan fill="#e8541a">sas</tspan><tspan fill="@C">coffe</tspan></text>`;
  if (p.cat==="إسبريسو وقهوة" || p.cat==="مشروبات ساخنة") {
    return `<svg viewBox="0 0 80 96" class="w-full h-full"><path d="M33 18c-3-4 3-6 0-10M44 18c-3-4 3-6 0-10" stroke="#bbb" stroke-width="2" fill="none" stroke-linecap="round"/><rect x="15" y="20" width="50" height="5" rx="2.5" fill="#111"/><path d="M19 25h42l-1 5H20z" fill="#1b1b1b"/><path d="M19 30h42l-4.5 58a4 4 0 0 1-4 3H27.5a4 4 0 0 1-4-3z" fill="#3a2416"/><path d="M19.4 34h41.2l-.3 3H19.7z" fill="#f26a1b"/><path d="M22.6 80h34.8l-.3 3H22.9z" fill="#f26a1b"/>${logo.replace('@Y',62).replace('@C','#d9d9d9')}<text x="40" y="70" text-anchor="middle" font-size="5" fill="#ddd" font-family="sans-serif">PLAY MODE <tspan fill="#f26a1b">ON ▶</tspan></text></svg>`;
  }
  const c = LIQ[p.cat]||"#b9d93a";
  return `<svg viewBox="0 0 80 96" class="w-full h-full"><path d="M20 22a20 14 0 0 1 40 0z" fill="#fff" fill-opacity=".5" stroke="#9aa" stroke-width="1"/><path d="M26 18c4-5 12-5 16 0M38 16c4-4 10-4 12 1" stroke="#2e9e3a" stroke-width="2.5" fill="none" stroke-linecap="round"/><rect x="15" y="22" width="50" height="4" rx="2" fill="#fff" stroke="#9aa"/><path d="M18 26h44l-5 62a4 4 0 0 1-4 3H27a4 4 0 0 1-4-3z" fill="${c}" fill-opacity=".85" stroke="#9aa" stroke-width="1"/><rect x="29" y="34" width="9" height="9" rx="2" fill="#fff" fill-opacity=".35"/><rect x="42" y="46" width="9" height="9" rx="2" fill="#fff" fill-opacity=".3"/>${logo.replace('@Y',72).replace('@C','#1c1c1c')}<text x="40" y="80" text-anchor="middle" font-size="5" fill="#1c1c1c" font-family="sans-serif">PLAY MODE ON ▶</text></svg>`;
}
const products = [];
let activeCat = "الكل", query = "", cart = [], submittingOrder = false;
let favs = new Set(), favOnly = false;
try { const rawF = JSON.parse(store.get("sasc_favs") || "[]"); if (Array.isArray(rawF)) favs = new Set(rawF.map(Number)); } catch (e) { favs = new Set(); }
function saveFavs(){ store.set("sasc_favs", JSON.stringify([...favs])); }
window.sascFavMode = false;
window.toggleFavFilter = function (force) {
  favOnly = typeof force === "boolean" ? force : !favOnly;
  window.sascFavMode = favOnly;
  if (favOnly) { activeCat = "الكل"; query = ""; const s = $("#search"); if (s) s.value = ""; }
  renderFilters(); renderProducts();
  return favOnly;
};
let selectedTransferMethod = null;
const store = { get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k,v){ try{ localStorage.setItem(k,v); }catch(e){} } };
let orderType = store.get("sasc_ordertype") || "delivery";
try { cart = JSON.parse(store.get("sasc_cart") || "[]"); if (!Array.isArray(cart)) cart = []; } catch(e) { cart = []; }
function saveCart(){ store.set("sasc_cart", JSON.stringify(cart)); }
function saveCustomer(){ store.set("sasc_customer", JSON.stringify({ name: $("#cName").value, phone: $("#cPhone").value, addr: $("#cAddr").value })); }
function clearCart(){ if (!cart.length) return; cart = []; saveCart(); store.set("sasc_cartref", ""); renderCart(); }
function setOrderType(t){
  orderType = t === "pickup" ? "pickup" : "delivery";
  store.set("sasc_ordertype", orderType);
  const isDelivery = orderType === "delivery";
  $("#otDelivery").classList.toggle("active", isDelivery);
  $("#otPickup").classList.toggle("active", !isDelivery);
  const addr = $("#cAddr");
  if (addr) {
    addr.classList.toggle("hidden", !isDelivery);
    addr.placeholder = isDelivery ? "العنوان بالتفصيل" : "أي ملاحظات على الطلب (اختياري)";
  }
}
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[ch]));
const $ = s => document.querySelector(s);
const fmt = n => n.toLocaleString("ar-EG") + " ج.م";

const CAT_ICONS = {
  "الكل": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
  "ميلك شيك": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 9.5h10l-1.2 9.6a1.7 1.7 0 0 1-1.7 1.5h-4.2a1.7 1.7 0 0 1-1.7-1.5L7 9.5Z"/><path d="M8.2 9.5a3.8 3.8 0 0 1 7.6 0"/><path d="M13.6 6.4 16 3"/></svg>',
  "فرابيه": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6.8 8.5h10.4l-1.2 10.4a1.7 1.7 0 0 1-1.7 1.5H9.7a1.7 1.7 0 0 1-1.7-1.5L6.8 8.5Z"/><path d="M7.4 8.5c1.4 1.9 2.9 1.9 4.3 0s2.9-1.9 4.3 0"/><path d="M12 8.5V4"/></svg>',
  "موهيتو": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.2 7.5h9.6l-1.2 11.2a1.7 1.7 0 0 1-1.7 1.5h-3.8a1.7 1.7 0 0 1-1.7-1.5L7.2 7.5Z"/><path d="M12 7.5c0-2.2 1.6-3.8 3.8-3.8"/><circle cx="14.6" cy="11.6" r="1.4"/></svg>',
  "عصائر": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.6 8.5h8.8l-1.1 10.4a1.7 1.7 0 0 1-1.7 1.5h-3.2a1.7 1.7 0 0 1-1.7-1.5L7.6 8.5Z"/><path d="M9.4 8.5a2.6 2.6 0 0 1 5.2 0"/><path d="M12 4.5V3"/></svg>',
  "مشروبات مثلجة": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 8.5h10l-1.2 10.4a1.7 1.7 0 0 1-1.7 1.5h-4.2a1.7 1.7 0 0 1-1.7-1.5L7 8.5Z"/><path d="M9.6 11.6h2.2v2.2H9.6zM12.9 14.2h2.2v2.2h-2.2z"/><path d="M12 8.5 14.5 5"/></svg>',
  "إسبريسو وقهوة": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4.5 10h11v3.6a4 4 0 0 1-4 4h-3a4 4 0 0 1-4-4V10Z"/><path d="M15.5 11h2a2.5 2.5 0 0 1 0 5h-2"/><path d="M4 20.5h13"/></svg>',
  "مشروبات ساخنة": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9h9v5.5a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4V9Z"/><path d="M15 10.5h2.2a2.2 2.2 0 0 1 0 4.4H15"/><path d="M9.5 6c-.8-.8-.8-1.6 0-2.4M12.5 6c-.8-.8-.8-1.6 0-2.4"/></svg>',
  "مياه ومشروبات": '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 3h4v2.6l1.6 2.2V19a1.8 1.8 0 0 1-1.8 1.8h-3.6A1.8 1.8 0 0 1 8.4 19V7.8L10 5.6V3Z"/><path d="M8.6 12h6.8"/></svg>'
};
const CAT_FALLBACK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 8v4l2.5 1.5"/></svg>';
function renderFilters(){
  const cats = ["الكل", ...new Set(products.map(p => p.cat))];
  $("#filters").innerHTML = cats.map(c =>
    `<button type="button" data-category="${escapeHtml(c)}" aria-pressed="${c===activeCat}" class="cat-tile ${c===activeCat?'active':''}">${CAT_ICONS[c] || CAT_FALLBACK}<span>${escapeHtml(c)}</span></button>`).join("");
}
function scrollToMenu(){
  const menu = document.getElementById("menu");
  if (!menu) return;
  const header = document.querySelector("header");
  const headerH = header ? header.getBoundingClientRect().height : 0;
  const top = menu.getBoundingClientRect().top + window.scrollY - headerH - 12;
  try { window.scrollTo({ top: Math.max(0, top), behavior: "smooth" }); }
  catch (err) { window.scrollTo(0, Math.max(0, top)); }
}
$("#filters").addEventListener("click", e => {
  const button = e.target.closest("[data-category]");
  if (button) {
    if (favOnly) window.toggleFavFilter(false);
    setCat(button.dataset.category);
    requestAnimationFrame(scrollToMenu);
    setTimeout(scrollToMenu, 260);
  }
});
$("#grid").addEventListener("click", e => {
  const fav = e.target.closest("[data-fav]");
  if (!fav) return;
  const id = Number(fav.dataset.fav);
  if (favs.has(id)) favs.delete(id); else favs.add(id);
  saveFavs();
  const on = favs.has(id);
  fav.classList.toggle("on", on);
  fav.setAttribute("aria-pressed", on);
  const svg = fav.querySelector("svg");
  if (svg) svg.setAttribute("fill", on ? "currentColor" : "none");
  if (favOnly) renderProducts();
});
function setCat(c){ activeCat=c; renderFilters(); renderProducts(); }

function renderProducts(){
  const list = products.filter(p => (activeCat==="الكل"||p.cat===activeCat) && p.name.includes(query.trim()) && (!favOnly || favs.has(p.id)));
  $("#empty").textContent = favOnly ? "لسه مفيش مشروبات في المفضلة ❤️ — دوس على القلب على أي مشروب" : "لا توجد نتائج مطابقة 😕";
  $("#empty").classList.toggle("hidden", list.length>0);
  $("#grid").innerHTML = list.map(p => {
    let sel = "";
    if (p.variants?.length) sel += select(`v${p.id}`, "الفئة", p.variants.map(v=>`${v[0]} – ${v[1]} ج`), p.variants.map((v,i)=>i));
    if (p.opt==="sugar") sel += select(`o${p.id}`, "السكر", SUGAR);
    if (p.opt==="ice") sel += select(`o${p.id}`, "الثلج", ICE);
    const image = productImageFor(p);
    return `<article class="product-card rounded-2xl flex min-w-0 flex-col">
      <div class="product-card-media">
        <button type="button" data-fav="${p.id}" aria-pressed="${favs.has(p.id)}" aria-label="أضف ${escapeHtml(p.name)} للمفضلة" class="fav-btn ${favs.has(p.id)?'on':''}">
          <svg viewBox="0 0 24 24" fill="${favs.has(p.id)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20s-7-4.4-7-9.2A4.2 4.2 0 0 1 12 8a4.2 4.2 0 0 1 7 2.8C19 15.6 12 20 12 20Z"/></svg>
        </button>
        ${image ? `<img src="${image}" alt="${escapeHtml(p.name)}" loading="lazy" decoding="async">` : `<div class="h-20 w-16">${cupSVG(p)}</div>`}
      </div>
      <div class="product-card-content">
        <div class="flex min-w-0 items-start justify-between gap-2">
          <div class="min-w-0 flex-1"><h3 class="product-title text-sm font-extrabold text-[#fff3e5] sm:text-base">${escapeHtml(p.name)}</h3><p class="mt-1 text-[10px] text-[#c9b4a1] sm:text-xs">${escapeHtml(p.cat)}</p></div>
          <span class="product-price" id="pr${p.id}">${p.variants?.length? "من "+Math.min(...p.variants.map(v=>v[1]))+" ج.م" : p.price+" ج.م"}</span>
        </div>
        ${sel}
        <input id="n${p.id}" placeholder="ملاحظات (اختياري)" aria-label="ملاحظات على ${escapeHtml(p.name)}" class="w-full rounded-lg border px-2.5 py-1.5 text-xs bg-white">
        <button type="button" onclick="addToCart(${p.id})" class="product-add-button w-full py-2 text-sm">أضف للسلة <span aria-hidden="true">＋</span></button>
      </div>
    </article>`;
  }).join("");
}
function select(id, label, labels, vals){
  vals = vals || labels;
  return `<label class="text-xs text-stone-600">${label}
    <select id="${id}" class="mt-1 w-full border rounded-lg px-2 py-1.5 bg-white text-sm">
    ${labels.map((l,i)=>`<option value="${vals[i]}">${escapeHtml(l)}</option>`).join("")}</select></label>`;
}

function addToCart(pid){
  const p = products.find(x=>x.id===pid);
  if (!p) return;
  let price = p.price, opts = [], variantIndex = null, sugar = null, ice = null;
  if (p.variants?.length){ variantIndex = +$("#v"+pid).value; const v = p.variants[variantIndex]; price = v[1]; opts.push(`${v[0]} (${v[1]} ج)`); }
  if (p.opt==="sugar") { sugar = $("#o"+pid).value; opts.push("سكر: "+sugar); }
  if (p.opt==="ice") { ice = $("#o"+pid).value; opts.push("ثلج: "+ice); }
  const note = $("#n"+pid).value.trim();
  if (note) opts.push("ملاحظة: "+note);
  const safePart = value => encodeURIComponent(value || "").replace(/'/g,"%27");
  const key = `${p.id}|${variantIndex ?? ""}|${safePart(sugar)}|${safePart(ice)}|${safePart(note)}`;
  const ex = cart.find(i=>i.key===key);
  if (ex) ex.qty++; else cart.push({key, productId:p.id, variantIndex, sugar, ice, note, name:p.name, price, opts, qty:1});
  $("#n"+pid).value = "";
  saveCart();
  renderCart();
  const b = $("#cartCount"); b.animate([{transform:"scale(1.5)"},{transform:"scale(1)"}],{duration:250});
}
function changeQty(key, d){
  const i = cart.find(x=>x.key===key); if(!i) return;
  i.qty += d; if (i.qty<=0) cart = cart.filter(x=>x!==i);
  saveCart();
  renderCart();
}
const total = () => cart.reduce((s,i)=>s+i.price*i.qty,0);

function renderCart(){
  $("#cartCount").textContent = cart.reduce((s,i)=>s+i.qty,0).toLocaleString("ar-EG");
  $("#total").textContent = fmt(total());
  $("#transferSubtotal").textContent = cart.length ? fmt(grandTotal()) : "—";
  $("#transferTotal").textContent = cart.length ? fmt(grandTotal() + TRANSFER_FEE) : "أضف منتجات للسلة أولًا";
  $("#copyTransferDetailsButton").disabled = cart.length === 0;
  $("#cartItems").innerHTML = cart.length ? cart.map(i=>`
    <div class="paper rounded-xl p-3">
      <div class="flex justify-between font-bold"><span>${escapeHtml(i.name)}</span><span>${fmt(i.price*i.qty)}</span></div>
      ${i.opts.length?`<p class="text-xs text-stone-500 mt-1">${i.opts.map(escapeHtml).join(" • ")}</p>`:""}
      <div class="flex items-center gap-3 mt-2">
        <button onclick="changeQty('${i.key.replace(/'/g,"\\'")}',-1)" class="w-8 h-8 rounded-full bg-stone-200 font-bold">−</button>
        <span class="font-bold">${i.qty.toLocaleString("ar-EG")}</span>
        <button onclick="changeQty('${i.key.replace(/'/g,"\\'")}',1)" class="w-8 h-8 rounded-full bg-orange-600 text-white font-bold">+</button>
      </div>
    </div>`).join("") : `<p class="text-center text-stone-500 py-10">السلة فارغة ☕</p>`;
  if (typeof window.sascRenderCartExtras === "function") { try { window.sascRenderCartExtras(); } catch (e) {} }
  const invBtn = $("#invoiceButton"); if (invBtn) invBtn.disabled = !cart.length;
}

function selectTransferMethod(method){
  const details = $("#transferDetails");
  const sameMethod = selectedTransferMethod === method && !details.classList.contains("hidden");
  selectedTransferMethod = sameMethod ? null : method;
  details.classList.toggle("hidden", sameMethod);
  for (const [id, key] of [["#vfCashButton", "vodafone"], ["#instaPayButton", "instapay"]]) {
    $(id).setAttribute("aria-expanded", String(selectedTransferMethod === key));
  }
  if (sameMethod) return;
  const isVodafone = method === "vodafone";
  $("#transferMethodHeading").textContent = `بيانات التحويل عبر ${isVodafone ? "فودافون كاش" : "إنستاباي"}`;
  $("#transferAccountLabel").textContent = isVodafone ? "رقم الفرع للتحويل" : "رقم إنستاباي للتحويل";
  $("#transferAccountNumber").textContent = isVodafone ? VODAFONE_CASH_NUMBER : INSTAPAY_NUMBER;
  $("#copyTransferDetailsButton").textContent = "نسخ بيانات التحويل";
}

$("#vfCashButton").addEventListener("click", () => selectTransferMethod("vodafone"));
$("#instaPayButton").addEventListener("click", () => selectTransferMethod("instapay"));

$("#copyTransferDetailsButton").addEventListener("click", async () => {
  if (!cart.length || !selectedTransferMethod) return;
  const subtotal = total();
  const transferTotal = subtotal + TRANSFER_FEE;
  const methodName = selectedTransferMethod === "vodafone" ? "فودافون كاش" : "إنستاباي";
  const accountNumber = selectedTransferMethod === "vodafone" ? VODAFONE_CASH_NUMBER : INSTAPAY_NUMBER;
  const details = `طريقة التحويل: ${methodName}\nقيمة الطلب: ${subtotal.toLocaleString("ar-EG")} ج.م\nرسوم التحويل: ${TRANSFER_FEE.toLocaleString("ar-EG")} ج.م\nإجمالي التحويل: ${transferTotal.toLocaleString("ar-EG")} ج.م\nرقم التحويل: ${accountNumber}`;
  try {
    await navigator.clipboard.writeText(details);
    const button = $("#copyTransferDetailsButton");
    button.textContent = "تم نسخ بيانات التحويل";
    setTimeout(() => { button.textContent = "نسخ بيانات التحويل"; }, 1800);
  } catch {
    window.prompt("انسخ بيانات التحويل:", details);
  }
});

function toggleCart(open){
  $("#drawer").classList.toggle("-translate-x-full", !open);
  $("#overlay").classList.toggle("hidden", !open);
}

/* ===== ملخص السلة المضغوط + بيانات التسليم ===== */
function toggleCheckout(force){
  const panel = $("#checkoutPanel"); if (!panel) return;
  const open = typeof force === "boolean" ? force : panel.classList.contains("hidden");
  panel.classList.toggle("hidden", !open);
  const btn = $("#checkoutToggle"), chev = $("#checkoutChevron");
  if (btn) btn.setAttribute("aria-expanded", String(open));
  if (chev) chev.textContent = open ? "▴" : "▾";
  if (open) setTimeout(() => { try { panel.scrollTop = 0; } catch (e) {} }, 0);
}

/* ===== فاتورة الطلب ===== */
function invoiceRef(){
  let ref = store.get("sasc_cartref");
  if (!ref) {
    const d = new Date(), p = n => String(n).padStart(2, "0");
    ref = `SAS-${String(d.getFullYear()).slice(2)}${p(d.getMonth()+1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
    store.set("sasc_cartref", ref);
  }
  return ref;
}
function openInvoice(){
  if (!cart.length) { alert("السلة فارغة!"); return; }
  const name = ($("#cName") ? $("#cName").value : "").trim();
  const phone = ($("#cPhone") ? $("#cPhone").value : "").trim();
  const addr = ($("#cAddr") ? $("#cAddr").value : "").trim();
  const isDelivery = orderType === "delivery";
  const sub = total();
  const disc = typeof window.sascDiscount === "function" ? (window.sascDiscount() || 0) : 0;
  const grand = grandTotal();
  const payName = selectedTransferMethod === "vodafone" ? "فودافون كاش" : selectedTransferMethod === "instapay" ? "إنستاباي" : (isDelivery ? "الدفع عند الاستلام" : "الدفع في الفرع");
  const nowD = new Date();
  const when = `${nowD.toLocaleString("ar-EG", { day: "numeric" })} ${nowD.toLocaleString("ar-EG", { month: "long" })} · ${nowD.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}`;
  const rows = cart.map(i => `<tr>
      <td class="inv-name">${escapeHtml(i.name)}${i.opts.length ? `<span class="inv-opts">${i.opts.map(escapeHtml).join(" • ")}</span>` : ""}</td>
      <td class="inv-c">${i.qty.toLocaleString("ar-EG")}</td>
      <td class="inv-c">${i.price.toLocaleString("ar-EG")}</td>
      <td class="inv-c inv-b">${(i.price * i.qty).toLocaleString("ar-EG")}</td>
    </tr>`).join("");
  const metaRows = [
    ["رقم الفاتورة", `<span dir="ltr">#${invoiceRef()}</span>`],
    ["التاريخ", when],
    ["نوع الطلب", isDelivery ? "توصيل" : "استلام من الفرع"],
    ["طريقة الدفع", payName],
    name ? ["الاسم", escapeHtml(name)] : null,
    phone ? ["الموبايل", `<span dir="ltr">${escapeHtml(phone)}</span>`] : null,
    (isDelivery && addr) ? ["العنوان", escapeHtml(addr)] : null,
    (!isDelivery && addr) ? ["ملاحظات", escapeHtml(addr)] : null
  ].filter(Boolean);
  const metaHtml = metaRows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  $("#invoiceBody").innerHTML = `
    <div class="inv-head">
      <img src="logo-3d.jpg" alt="SASCOFFE" class="inv-logo">
      <h2 id="invoiceTitle" class="inv-title">فاتورة</h2>
    </div>
    <div class="inv-body">
      <dl class="inv-meta">${metaHtml}</dl>
      <hr class="inv-sep">
      <p class="inv-cap">تفاصيل الطلب</p>
      <table>
        <thead><tr><th>الصنف</th><th class="inv-c">الكمية</th><th class="inv-c">السعر</th><th class="inv-c">الإجمالي</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
      <hr class="inv-sep">
      <div class="inv-totals">
        <div><span>قيمة الطلب</span><span class="inv-b">${fmt(sub)}</span></div>
        ${disc > 0 ? `<div><span>الخصم</span><span class="inv-b" style="color:#15803d!important">− ${fmt(disc)}</span></div>` : ""}
        <div class="inv-grand"><span>الإجمالي</span><span>${fmt(grand)}</span></div>
      </div>
      ${selectedTransferMethod ? `<p class="inv-note">التحويل الإلكتروني: ${fmt(grand + TRANSFER_FEE)} شامل رسوم تحويل ${fmt(TRANSFER_FEE)}.</p>` : ""}
      <p class="inv-note">الأسعار بالجنيه المصري. الفاتورة بتتأكد من الفرع بعد استلام الطلب.</p>
    </div>
    <div class="inv-foot">شكراً لطلبك من SASCOFFE ☕<br>01002114412 · SASCOFFE .. PLAY MODE ON</div>`;
  $("#invoiceModal").classList.remove("hidden");
  document.body.style.overflow = "hidden";
}
function closeInvoice(){
  $("#invoiceModal").classList.add("hidden");
  document.body.style.overflow = "";
}
document.addEventListener("keydown", e => {
  const m = $("#invoiceModal");
  if (e.key === "Escape" && m && !m.classList.contains("hidden")) closeInvoice();
});

async function sendOrder(){
  if (submittingOrder) return;
  const name = $("#cName").value.trim(), phone = $("#cPhone").value.trim(), addr = $("#cAddr").value.trim();
  if (!cart.length) return alert("السلة فارغة!");
  if (!name || !phone) return alert("من فضلك اكتب الاسم ورقم الموبايل");
  if (orderType === "delivery" && !addr) return alert("من فضلك اكتب العنوان بالتفصيل");
  const phoneDigits = phone.replace(/[\s\-()]/g, "");
  if (!/^(?:\+?20)?0?1[0125]\d{8}$/.test(phoneDigits)) return alert("اكتب رقم موبايل صحيح (11 رقم يبدأ بـ 01)");
  submittingOrder = true;
  const button = $("#sendOrderButton");
  if (button) { button.disabled = true; button.textContent = "جارٍ تجهيز الطلب…"; }
  try {
    let orderInfo = null;
    try {
      const res = await backendPost({ action: "newOrder", phone: normalizePhone(phone), name, total: grandTotal(), type: orderType, addr, pay: (selectedTransferMethod === "vodafone" ? "فودافون كاش" : selectedTransferMethod === "instapay" ? "إنستاباي" : "الدفع عند الاستلام"), items: cart.map(i => ({ n: i.name, q: i.qty, o: (i.opts || []).join("، "), p: i.price })), referral: (typeof window.sascReferralCode === "function" ? window.sascReferralCode() : "") });
      if (res && res.ok) orderInfo = res;
    } catch (e) { orderInfo = null; } // backend down: the order still goes through WhatsApp without a number
    const payName = selectedTransferMethod === "vodafone" ? "فودافون كاش" : selectedTransferMethod === "instapay" ? "إنستاباي" : (orderType === "delivery" ? "الدفع عند الاستلام" : "الدفع في الفرع");
    const nowD = new Date();
    const when = `${nowD.toLocaleString("ar-EG", { day: "numeric" })} ${nowD.toLocaleString("ar-EG", { month: "long" })} · ${nowD.toLocaleTimeString("ar-EG", { hour: "numeric", minute: "2-digit" })}`;
    const arNum = n => Number(n).toLocaleString("ar-EG");
    const padL = (v, w) => { const t = String(v); return t.length >= w ? t : " ".repeat(w - t.length) + t; };
    const nameW = Math.min(18, Math.max(8, ...cart.map(i => i.name.length)));
    const itemLines = [];
    cart.forEach(i => {
      const nm = i.name.length > nameW ? i.name.slice(0, nameW - 1) + "…" : i.name;
      itemLines.push(`${padL(arNum(i.price * i.qty), 7)} ${padL(arNum(i.price), 5)} ${padL(arNum(i.qty), 3)}  ${padL(nm, nameW)}`);
      if (i.opts && i.opts.length) itemLines.push(`${" ".repeat(17)}↳ ${i.opts.join("، ")}`);
    });
    const table = ["```",
      `${padL("الإجمالي", 7)} ${padL("السعر", 5)} ${padL("الكمية", 3)}  ${padL("الصنف", nameW)}`,
      ...itemLines,
      "```"].join("\n");
    const discNow = typeof window.sascDiscount === "function" ? (window.sascDiscount() || 0) : 0;
    const message = [
      "*SASCOFFE* ☕ *فاتورة طلب*",
      `#${invoiceRef()}`,
      when,
      "━━━━━━━━━━━━",
      `*نوع الطلب:* ${orderType === "delivery" ? "توصيل" : "استلام من الفرع"}`,
      `*طريقة الدفع:* ${payName}`,
      `*الاسم:* ${name}`,
      `*الموبايل:* ${phone}`,
      (orderType === "delivery" && addr) ? `*العنوان:* ${addr}` : "",
      (orderType !== "delivery" && addr) ? `*ملاحظات:* ${addr}` : "",
      orderInfo ? `*رقم الطلب:* #${orderInfo.orderNumber}` : "",
      "━━━━━━━━━━━━",
      "*تفاصيل الطلب*",
      table,
      ...(typeof window.sascOrderExtras === "function" ? window.sascOrderExtras() : []),
      `*قيمة الطلب:* ${fmt(total())}`,
      discNow > 0 ? `*الخصم:* − ${fmt(discNow)}` : "",
      `*الإجمالي:* ${fmt(grandTotal())}`,
      selectedTransferMethod ? `التحويل الإلكتروني: ${fmt(grandTotal() + TRANSFER_FEE)} شامل رسوم تحويل ${fmt(TRANSFER_FEE)}.` : "",
      "━━━━━━━━━━━━",
      "شكراً لطلبك من SASCOFFE ☕",
      "01002114412 · SASCOFFE .. PLAY MODE ON"
    ].filter(Boolean).join("\n");
    const whatsappUrl = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`;
    cart = [];
    saveCart();
    store.set("sasc_cartref", "");
    renderCart();
    toggleCart(false);
    const whatsappTab = window.open(whatsappUrl, "_blank");
    if (whatsappTab) whatsappTab.opener = null;
    else window.location.assign(whatsappUrl);
    if (typeof window.sascOnOrderPlaced === "function") { try { window.sascOnOrderPlaced(orderInfo ? orderInfo.orderNumber : null); } catch (e) {} }
    if (orderInfo) {
      store.set("sasc_lastorder", String(orderInfo.orderNumber));
      const trackField = $("#trackInput");
      if (trackField) { trackField.value = orderInfo.orderNumber; trackStart = Date.now(); setTimeout(() => trackOrder(true), 20000); }
      alert(`✅ اتسجل طلبك رقم #${orderInfo.orderNumber}\n📦 تابع حالة طلبك من قسم "تتبع طلبك" برقم ${orderInfo.orderNumber}\n⭐ نقاطك هتتحسب بعد ما الموظف يأكد طلبك\n(كل طلب = 10 نقاط • 50 = خصم 10% • 100 = مشروب مجاني • 200 = هدية)`);
    }
  } finally {
    submittingOrder = false;
    if (button) { button.disabled = false; button.textContent = "إرسال الطلب عبر واتساب 📲"; }
  }
}

/* ===== تتبع الطلب ===== */
const TRACK_TONE = {
  pending:    { icon: "⏳", tone: "wait" },
  confirmed:  { icon: "✅", tone: "ok" },
  preparing:  { icon: "👨‍🍳", tone: "ok" },
  ready:      { icon: "🏪", tone: "ok" },
  delivering: { icon: "🛵", tone: "ok" },
  delivered:  { icon: "🎉", tone: "ok" },
  cancelled:  { icon: "❌", tone: "bad" },
  other:      { icon: "📦", tone: "wait" }
};
const TRACK_CLASSES = {
  wait: "bg-[#2a1a10] text-orange-200 border-orange-500/40",
  ok: "bg-[#142a18] text-green-200 border-green-500/40",
  bad: "bg-[#2a1414] text-red-200 border-red-500/40"
};
function trackBox(box, tone, text){
  box.className = "mt-2 rounded-xl border px-3 py-2 text-sm " + (TRACK_CLASSES[tone] || TRACK_CLASSES.wait);
  box.textContent = text;
  box.classList.remove("hidden");
}
let trackTimer = null, trackStart = 0;
async function trackOrder(silent){
  clearTimeout(trackTimer);
  if (silent === true && document.hidden) { if (Date.now() - trackStart < 900000) trackTimer = setTimeout(() => trackOrder(true), 20000); return; }
  const input = $("#trackInput"), box = $("#trackResult"), button = $("#trackButton");
  const num = String(input.value || "").replace(/\D/g, "").slice(0, 8);
  if (!num) { trackBox(box, "wait", "اكتب رقم الطلب الأول (مثال: 103)"); input.focus(); return; }
  input.value = num;
  button.disabled = true;
  if (silent !== true) { trackStart = Date.now(); trackBox(box, "wait", "⏳ بنجيب حالة طلبك…"); }
  let data = null;
  try { data = await backendGet({ action: "track", order: num }); } catch (e) { data = null; }
  button.disabled = false;
  if (!data || !data.ok) {
    if (silent === true) { if (Date.now() - trackStart < 900000) trackTimer = setTimeout(() => trackOrder(true), 20000); return; }
    if (data && data.error === "not_found") trackBox(box, "bad", `مفيش طلب برقم ${num}. اتأكد من الرقم اللي وصلك بعد إرسال الطلب، أو كلمنا على واتساب.`);
    else trackBox(box, "wait", "تتبع الطلبات مش متاح دلوقتي — جرب تاني بعد شوية أو كلمنا على واتساب.");
    return;
  }
  const meta = TRACK_TONE[data.statusCode] || TRACK_TONE.other;
  box.className = "mt-2 rounded-xl border px-3 py-2 text-sm " + (TRACK_CLASSES[meta.tone] || TRACK_CLASSES.wait);
  box.innerHTML = `<p class="font-extrabold">${meta.icon} طلب #${escapeHtml(String(data.orderNumber))}</p><p class="mt-0.5">${escapeHtml(data.statusLabel || "")}</p>${data.edited ? '<p class="mt-0.5">✏️ تم تعديل طلبك من الكافيه</p>' : ""}`;
  box.classList.remove("hidden");
  try { window.dispatchEvent(new CustomEvent("sasc:track", { detail: data })); } catch (e) {}
  if (data.statusCode !== "delivered" && data.statusCode !== "cancelled" && Date.now() - trackStart < 900000) trackTimer = setTimeout(() => trackOrder(true), 20000);
}

async function checkPoints(){
  // v5: مفيش استعلام عام لرصيد النقاط برقم الموبايل (حماية بيانات العملاء).
  // الرصيد بيتأكد من الفرع أو واتساب، والمكافآت بتتسلم من الموظف.
  const box = $("#loyaltyResult");
  box.classList.remove("hidden");
  const phone = normalizePhone($("#cPhone").value);
  const valid = /^01[0125]\d{8}$/.test(phone);
  box.innerHTML = pointsHtml({ points: null, phone: valid ? phone : "" });
  try { window.dispatchEvent(new CustomEvent("sasc:pointsInfo")); } catch (e) {}
}

function pointsHtml(data){
  const pts = data && data.points != null ? Number(data.points) : null;
  const list = REWARDS;
  const rows = list.map(r => `<div class="flex items-center justify-between gap-2 bg-white rounded-lg px-2 py-1.5 border border-stone-200">
      <span class="text-xs font-bold">${r.emoji} ${escapeHtml(r.label)} <span class="text-stone-500 font-normal">(${Number(r.cost).toLocaleString("ar-EG")} نقطة)</span></span>
      <span class="text-xs font-bold text-stone-400">بتتسلم من الفرع</span>
    </div>`).join("");
  const balance = pts == null
    ? `<p class="text-xs text-stone-500">رصيدك بيتأكد من الفرع أو من واتساب — مفيش عرض للرصيد على الموقع لحماية بياناتك.</p>`
    : `<p class="font-extrabold">⭐ رصيدك: ${pts.toLocaleString("ar-EG")} نقطة</p>`;
  const wa = `<a href="https://wa.me/${WA_NUMBER}?text=${encodeURIComponent("عايز أعرف رصيد نقاطي في SASCOFFE")}" target="_blank" rel="noopener noreferrer" class="mt-1 inline-block rounded-lg bg-green-600 px-3 py-1.5 text-[11px] font-bold text-white">💬 اسأل عن رصيدك على واتساب</a>`;
  return balance + `<div class="space-y-1.5 mt-1.5">` + rows + `</div>` + wa +
    `<p class="text-[11px] text-stone-500 pt-1">كل طلب مؤكد = 10 نقاط. المكافأة بتستلمها من الموظف في الفرع — اذكر رقم موبايلك وهو يخصمها لك.</p>`;
}



const reservationModal = $("#reservationModal");
const reservationForm = $("#reservationForm");
const openReservationBtn = $("#openReservationBtn");
const reservationStatus = $("#reservationStatus");
const reservationWhatsAppFallback = $("#reservationWhatsAppFallback");
let previousBodyOverflow = "";

function closeReservation(){
  reservationModal.classList.add("hidden");
  reservationModal.setAttribute("aria-hidden", "true");
  document.body.style.overflow = previousBodyOverflow;
  openReservationBtn.focus();
}

openReservationBtn.addEventListener("click", () => {
  const now = new Date();
  const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  $("#reservationDate").min = localToday;
  // Reset the seats field to the normal table-booking range (a match booking narrows it to 6).
  const guestsInput = reservationForm.elements.guests;
  if (guestsInput) {
    guestsInput.max = "30";
    guestsInput.placeholder = "من 1 إلى 30";
    const guestsLabel = guestsInput.closest("label");
    if (guestsLabel && guestsLabel.firstChild && guestsLabel.firstChild.nodeType === 3) guestsLabel.firstChild.nodeValue = "عدد الأشخاص ";
  }
  reservationStatus.textContent = "";
  reservationStatus.classList.add("hidden");
  reservationWhatsAppFallback.classList.add("hidden");
  reservationWhatsAppFallback.removeAttribute("href");
  reservationModal.classList.remove("hidden");
  reservationModal.setAttribute("aria-hidden", "false");
  previousBodyOverflow = document.body.style.overflow;
  document.body.style.overflow = "hidden";
  $("#reservationName").focus();
});

$("#closeReservationBtn").addEventListener("click", closeReservation);
reservationModal.addEventListener("click", event => {
  if (event.target === reservationModal) closeReservation();
});
document.addEventListener("keydown", event => {
  if (reservationModal.classList.contains("hidden")) return;
  if (event.key === "Escape") { closeReservation(); return; }
  if (event.key !== "Tab") return;
  const focusable = [...reservationModal.querySelectorAll('button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href]')]
    .filter(element => !element.classList.contains("hidden"));
  const first = focusable[0], last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
  else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
});

reservationForm.addEventListener("submit", event => {
  event.preventDefault();
  if (!reservationForm.reportValidity()) return;
  const fields = new FormData(reservationForm);
  const name = String(fields.get("name")).trim();
  const phone = String(fields.get("phone")).trim();
  const match = String(fields.get("match")).trim();
  const date = String(fields.get("date")).trim();
  const time = String(fields.get("time")).trim();
  const guests = String(fields.get("guests")).trim();
  const drinks = String(fields.get("drinks")).trim();
  const notes = String(fields.get("notes") || "").trim();
  const message = [
    "🏟️ *طلب حجز لمشاهدة مباراة - SASCOFFE*",
    `👤 الاسم: ${name}`,
    `📞 رقم الموبايل: ${phone}`,
    `⚽ المباراة: ${match}`,
    `📅 التاريخ: ${date}`,
    `🕒 الوقت: ${time}`,
    `👥 عدد الأشخاص: ${guests}`,
    `☕ المشروبات: ${drinks}`,
    notes ? `📝 ملاحظات: ${notes}` : ""
  ].filter(Boolean).join("\n");
  // Log the reservation in the staff sheet (pending until staff confirm). WhatsApp flow below is unchanged.
  try { backendPost({ action: "newReservation", name, phone, match, date, time, guests, drinks, notes }).catch(() => {}); } catch (e) {}
  const whatsappUrl = `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(message)}`;
  reservationWhatsAppFallback.href = whatsappUrl;
  reservationStatus.classList.remove("hidden");
  const whatsappTab = window.open(whatsappUrl, "_blank");
  if (whatsappTab) {
    whatsappTab.opener = null;
    reservationStatus.textContent = "اتفتح واتساب برسالة الحجز. ابعتها للفرع، والحجز يتأكد بعد ما يرد عليك.";
    reservationWhatsAppFallback.classList.add("hidden");
    reservationForm.reset();
  } else {
    reservationStatus.textContent = "المتصفح منع فتح واتساب تلقائيًا. اضغط الزر التالي لإرسال طلبك؛ الحجز يتأكد بعد رد الفرع.";
    reservationWhatsAppFallback.classList.remove("hidden");
  }
});

reservationWhatsAppFallback.addEventListener("click", () => {
  reservationForm.reset();
  reservationWhatsAppFallback.classList.add("hidden");
});

$("#search").addEventListener("input", e => { query = e.target.value; renderProducts(); });
try { const c = JSON.parse(store.get("sasc_customer") || "{}"); if (c.name) $("#cName").value = c.name; if (c.phone) $("#cPhone").value = c.phone; if (c.addr && String(c.addr).trim().length >= 4) $("#cAddr").value = c.addr; } catch(e) {}
["#cName", "#cPhone", "#cAddr"].forEach(sel => $(sel).addEventListener("input", saveCustomer));
setOrderType(orderType);
renderCart();
try { const lastOrder = store.get("sasc_lastorder"); if (lastOrder && $("#trackInput")) $("#trackInput").value = lastOrder; } catch(e) {}
fetch("products.json", { headers: { "Accept": "application/json" } })
  .then(response => { if (!response.ok) throw new Error("catalog unavailable"); return response.json(); })
  .then(data => {
    products.splice(0, products.length, ...data.products.filter(p => p.isAvailable).map(p => ({
      id: p.id, name: p.name, cat: p.category, price: p.price, opt: p.optionType,
      emoji: p.emoji, variants: (p.variants || []).map(v => [v.label, v.price])
    })));
    renderFilters(); renderProducts();
    try { window.dispatchEvent(new Event("sasc:products")); } catch (e) {}
  })
  .catch(() => { $("#empty").textContent = "تعذر تحميل قائمة المنتجات حاليًا. حاول تحديث الصفحة."; $("#empty").classList.remove("hidden"); });

/* ===== فيديوهات الإعلانات ===== */
const adVideos = [...document.querySelectorAll(".ad-video")];
if ("IntersectionObserver" in window) {
  const adObserver = new IntersectionObserver(entries => {
    entries.forEach(en => {
      const v = en.target;
      if (en.isIntersecting) { v.preload = "auto"; if (v.muted) v.play().catch(() => {}); }
      else v.pause();
    });
  }, { threshold: 0.35 });
  adVideos.forEach(v => adObserver.observe(v));
}
adVideos.forEach(v => v.addEventListener("click", () => {
  if (v.muted) {
    adVideos.forEach(o => { if (o !== v) o.muted = true; });
    v.muted = false; v.currentTime = 0; v.play().catch(() => {});
  } else { v.muted = true; }
}));

/* ===== تثبيت كتطبيق (PWA) ===== */
let deferredPrompt = null;
const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
if (!standalone) $("#installBtn").classList.remove("hidden");
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferredPrompt = e; });
window.addEventListener("appinstalled", () => { $("#installBtn").classList.add("hidden"); $("#installBar").classList.add("hidden"); });
const inApp = /FBAN|FBAV|Instagram|Line\/|Snapchat|TikTok|; wv\)/i.test(navigator.userAgent);
function hideInstallBar(permanent){
  const bar = $("#installBar"); if (bar) bar.classList.add("hidden");
  if (permanent) { try{ localStorage.setItem("sasc_install_done","1"); }catch(e){} }
}
function dismissBar(){ hideInstallBar(true); }
(function(){
  if (standalone) return;
  let done = false; try{ done = localStorage.getItem("sasc_install_done")==="1"; }catch(e){}
  if (done) return;                       // اتقفلت قبل كده: متظهرش تاني
  if (window.scrollY > 300) return;       // متغطيش على المنتجات
  setTimeout(()=>{
    if (window.scrollY > 300) return;
    if (inApp) $("#installBarText").innerHTML = "⚠️ افتح الرابط في <b class='text-orange-400'>Chrome أو Safari</b> من قائمة ⋮ عشان تقدر تثبّت التطبيق";
    $("#installBar").classList.remove("hidden");
    setTimeout(()=>hideInstallBar(true), 9000);   // تقفل لوحدها بعد ٩ ثواني
  }, 3500);
  window.addEventListener("scroll", ()=>{
    const bar = $("#installBar");
    if (bar && !bar.classList.contains("hidden") && window.scrollY > 300) hideInstallBar(true);
  }, { passive: true });
})();
function installApp(){
  if (deferredPrompt){ deferredPrompt.prompt(); deferredPrompt = null; $("#installBar").classList.add("hidden"); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $("#installSteps").innerHTML = ios
    ? `<ol class="list-decimal pr-5"><li>افتح الصفحة من متصفح <b>Safari</b></li><li>اضغط زر المشاركة <b>⬆️</b></li><li>اختار <b>إضافة إلى الشاشة الرئيسية</b></li></ol>`
    : `<ol class="list-decimal pr-5"><li>افتح الصفحة من <b>Chrome</b></li><li>اضغط القائمة <b>⋮</b> فوق</li><li>اختار <b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b></li></ol>`;
  $("#installModal").classList.remove("hidden");
}
try { if ("serviceWorker" in navigator && location.protocol.startsWith("http")) navigator.serviceWorker.register("sw.js").catch(()=>{}); } catch(e){}

// Juice cup branding overrides: keep Manus originals untouched, use locally branded images.
[["عصائر|برتقال","assets/juice/orange.webp"],["عصائر|ليمون","assets/juice/lemon.webp"],["عصائر|ليمون نعناع","assets/juice/lemon-mint.webp"],["عصائر|جوافة","assets/juice/guava.webp"],["عصائر|فراولة","assets/juice/strawberry.webp"],["عصائر|مانجو","assets/juice/mango.webp"],["عصائر|موز باللبن","assets/juice/banana-milk.webp"],["عصائر|أفوكادو","assets/juice/avocado.webp"]].forEach(([k,v])=>PRODUCT_ART.set(k,v));

// Cup branding overrides: every cup or glass that had no printed logo now uses a locally branded image (Manus originals untouched).
[["ميلك شيك|لوتس","assets/cups/lotus-shake.webp"],["ميلك شيك|نوتيلا","assets/cups/nutella-shake.webp"],["فرابيه|فرابتشيتو","assets/cups/frappe-classic.webp"],["فرابيه|فرابيه قهوة","assets/cups/frappe-coffee.webp"],["فرابيه|فرابيه كراميل","assets/cups/frappe-caramel.webp"],["فرابيه|فرابيه لوتس","assets/cups/frappe-lotus.webp"],["موهيتو|موهيتو كلاسيك","assets/cups/mojito-classic.webp"],["موهيتو|موهيتو فراولة","assets/cups/mojito-strawberry.webp"],["موهيتو|موهيتو باشون فروت","assets/cups/mojito-passion.webp"],["موهيتو|موهيتو مانجو","assets/cups/mojito-mango.webp"],["موهيتو|موهيتو كيوي","assets/cups/mojito-kiwi.webp"],["موهيتو|موهيتو ميكس بيري","assets/cups/mojito-mixberry.webp"],["مشروبات مثلجة|آيس لاتيه","assets/cups/iced-latte.webp"],["مشروبات مثلجة|آيس موكا","assets/cups/iced-mocha.webp"],["مشروبات مثلجة|آيس سبانيش لاتيه","assets/cups/iced-spanish.webp"],["مشروبات مثلجة|آيس كراميل لاتيه","assets/cups/iced-caramel.webp"],["مشروبات مثلجة|آيس فانيليا لاتيه","assets/cups/iced-vanilla.webp"],["مشروبات ساخنة|شاي","assets/cups/tea.webp"]].forEach(([k,v])=>PRODUCT_ART.set(k,v));

// Matches panel (loaded separately)
(function(){var s=document.createElement("script");s.src="matches.js?v=4";s.defer=true;document.head.appendChild(s);})();

/* فتح لوحة مباريات اليوم من القائمة الجانبية (الزر بتبنيها matches.js في الهيدر) */
window.openMatches = function(){
  const b = document.getElementById("matchesBtn");
  if (b) { b.click(); return; }
  const m = document.getElementById("matchesModal");
  if (m) { m.classList.remove("hidden"); m.setAttribute("aria-hidden","false"); }
};
