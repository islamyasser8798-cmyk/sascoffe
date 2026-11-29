/* SASCOFFE - مباريات اليوم (today's matches). Runs fully in the browser, no server, no manual work:
   every time the panel opens it fetches the live schedule for today + tomorrow (Cairo time).
   Sources (free, no key held by us): ESPN public scoreboard (Europe, CAF, internationals, cups)
   and TheSportsDB test key (Egyptian Premier League). */
(function(){
  "use strict";
  var TZ = "Africa/Cairo";
  var DAY_START_HOUR = 0; // calendar day in Cairo time
  var ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=400&dates=";
  var TSDB = "https://www.thesportsdb.com/api/v1/json/123/eventsday.php?l=4829&d=";
  var cache = { t: 0, events: null };
  var tab = 0, timer = null;

  // league filter (ESPN altGameNote) and display order
  var LEAGUES = [
    { re: /Egyptian/i, ar: "الدوري المصري", icon: "🇪🇬" },
    { re: /CAF Champions/i, ar: "دوري أبطال أفريقيا", icon: "🌍" },
    { re: /CAF Confederation/i, ar: "الكونفدرالية الأفريقية", icon: "🌍" },
    { re: /Africa Cup/i, ar: "كأس الأمم الأفريقية", icon: "🌍" },
    { re: /FIFA World Cup(?!.*(Women|U-))/i, ar: "كأس العالم", icon: "🏆" },
    { re: /UEFA Champions/i, ar: "دوري أبطال أوروبا", icon: "⭐" },
    { re: /UEFA Europa League|Europa League/i, ar: "الدوري الأوروبي", icon: "🟠" },
    { re: /Conference League/i, ar: "دوري المؤتمر", icon: "🟢" },
    { re: /Nations League/i, ar: "دوري الأمم", icon: "🏳️" },
    { re: /International Friendly|^Friendly/i, ar: "مباريات دولية ودية", icon: "🤝" },
    { re: /English Premier League/i, ar: "الدوري الإنجليزي", icon: "🏴" },
    { re: /^LALIGA$|^LaLiga$/i, ar: "الدوري الإسباني", icon: "🇪🇸" },
    { re: /^Serie A$/i, ar: "الدوري الإيطالي", icon: "🇮🇹" },
    { re: /^Bundesliga$/i, ar: "الدوري الألماني", icon: "🇩🇪" },
    { re: /^Ligue 1$/i, ar: "الدوري الفرنسي", icon: "🇫🇷" },
    { re: /Saudi Pro League/i, ar: "الدوري السعودي", icon: "🇸🇦" },
    { re: /Copa del Rey|FA Cup|Carabao|Coppa Italia|German Cup|Coupe de France/i, ar: "كؤوس أوروبا المحلية", icon: "🏅" }
  ];
  var BAD = /Women|U-1\d|U-2\d|NCAA|Youth|Reserve/i;

  var AR = {"Al Ahly":"الأهلي","Ahly":"الأهلي","Zamalek":"الزمالك","Pyramids":"بيراميدز","Pyramids FC":"بيراميدز","Al Masry":"المصري","Al Ittihad Alexandria":"الاتحاد السكندري","Ittihad":"الاتحاد السكندري","ENPPI":"إنبي","Enppi":"إنبي","Ceramica Cleopatra":"سيراميكا كليوباترا","Future FC":"فيوتشر","Modern Sport":"مودرن سبورت","Modern Future":"فيوتشر","El Gouna":"الجونة","Zed FC":"زد","ZED FC":"زد","Smouha":"سموحة","Tala'ea El Gaish":"طلائع الجيش","El Gaish":"طلائع الجيش","Wadi Degla":"وادي دجلة","National Bank of Egypt":"البنك الأهلي","Ismaily":"الإسماعيلي","Haras El Hodoud":"حرس الحدود","Pharco":"فاركو","El Mokawloon":"المقاولون العرب","Arab Contractors":"المقاولون العرب","Kahrabaa Ismailia":"كهرباء الإسماعيلية","Bank Ahly":"البنك الأهلي","Real Madrid":"ريال مدريد","Barcelona":"برشلونة","Atlético Madrid":"أتلتيكو مدريد","Atletico Madrid":"أتلتيكو مدريد","Liverpool":"ليفربول","Manchester City":"مان سيتي","Manchester United":"مان يونايتد","Arsenal":"آرسنال","Chelsea":"تشيلسي","Tottenham Hotspur":"توتنهام","Newcastle United":"نيوكاسل","Bayern Munich":"بايرن ميونخ","Borussia Dortmund":"دورتموند","Paris Saint-Germain":"باريس سان جيرمان","Juventus":"يوفنتوس","Inter Milan":"إنتر","Internazionale":"إنتر","AC Milan":"ميلان","Napoli":"نابولي","Roma":"روما","AS Roma":"روما","Egypt":"مصر","Morocco":"المغرب","Algeria":"الجزائر","Tunisia":"تونس","Senegal":"السنغال","Nigeria":"نيجيريا","Brazil":"البرازيل","Argentina":"الأرجنتين","France":"فرنسا","England":"إنجلترا","Spain":"إسبانيا","Germany":"ألمانيا","Portugal":"البرتغال","Al Nassr":"النصر","Al Hilal":"الهلال","Al Ittihad":"الاتحاد","Al-Ittihad":"الاتحاد","Al Ahli":"الأهلي السعودي","Mamelodi Sundowns":"صنداونز","Esperance":"الترجي","Espérance de Tunis":"الترجي","Wydad AC":"الوداد","Raja Casablanca":"الرجاء"};
  function tn(n){ return AR[n] || n; }

  function cairoParts(d){
    var f = new Intl.DateTimeFormat("en-GB",{timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d), o = {};
    f.forEach(function(p){ o[p.type]=p.value; });
    return o;
  }
  function footballDay(d){ // YYYY-MM-DD of the "football day" in Cairo
    var s = new Date(d.getTime() - DAY_START_HOUR*3600*1000), p = cairoParts(s);
    return p.year+"-"+p.month+"-"+p.day;
  }
  function addDays(ymd, n){ var a = ymd.split("-"), d = new Date(Date.UTC(+a[0],+a[1]-1,+a[2]+n)); return d.toISOString().slice(0,10); }
  function hhmm(d){ var p = cairoParts(d); return p.hour+":"+p.minute; }
  function timeAr(d){ return new Intl.DateTimeFormat("ar-EG",{timeZone:TZ,hour:"numeric",minute:"2-digit",hour12:true}).format(d); }
  function dayLabelAr(ymd){ var a = ymd.split("-"); return new Intl.DateTimeFormat("ar-EG",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long"}).format(new Date(Date.UTC(+a[0],+a[1]-1,+a[2],12))); }
  function esc(s){ return String(s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }

  function leagueOf(note){
    if (!note || BAD.test(note)) return null;
    for (var i=0;i<LEAGUES.length;i++) if (LEAGUES[i].re.test(note)) return i;
    return null;
  }
  function get(url){
    var c = new AbortController(), t = setTimeout(function(){ c.abort(); }, 9000);
    return fetch(url,{signal:c.signal}).then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); }).finally(function(){ clearTimeout(t); });
  }

  function norm(e){
    var li = leagueOf(e.note || "");
    if (li === null || !e.home || !e.away) return null;
    return { id:e.id, t:new Date(e.t), li:li, home:e.home, away:e.away, hs:e.hs, as:e.as, state:e.state, clock:e.clock||"" };
  }
  function direct(){ // fallback if matches.json is missing or stale: ask the free APIs straight from the browser
    var today = footballDay(new Date()), cal = [addDays(today,-1), today, addDays(today,1), addDays(today,2)], jobs = [];
    cal.forEach(function(d){
      jobs.push(get(ESPN+d.replace(/-/g,"")).then(function(j){ return (j.events||[]).map(fromEspn); }).catch(function(){ return null; }));
      jobs.push(get(TSDB+d).then(function(j){ return (j.events||[]).map(fromTsdb); }).catch(function(){ return null; }));
    });
    return Promise.all(jobs).then(function(res){
      var ok = res.filter(function(x){ return x; });
      if (!ok.length) throw new Error("offline");
      var out = []; ok.forEach(function(l){ l.forEach(function(e){ if (e) out.push(e); }); }); return out;
    });
  }
  function load(force){
    if (!force && cache.events && Date.now()-cache.t < 60000) return Promise.resolve(cache.events);
    return get("matches.json?_="+Math.floor(Date.now()/60000)).then(function(j){
      if (!j || !j.events || Date.now()-new Date(j.generated) > 6*3600*1000) throw new Error("stale");
      return j.events;
    }).catch(function(){ return direct(); }).then(function(raw){
      var seen = {}, all = [];
      raw.forEach(function(r){ var e = r.note !== undefined ? norm(r) : r; if (e && !seen[e.id]) { seen[e.id]=1; all.push(e); } });
      cache = { t: Date.now(), events: all };
      try { localStorage.setItem("sasc_matches", JSON.stringify(cache)); } catch(e){}
      return all;
    }).catch(function(err){
      try { var s = JSON.parse(localStorage.getItem("sasc_matches")||"null"); if (s && s.events) { s.events.forEach(function(e){ e.t = new Date(e.t); }); cache = s; return s.events; } } catch(e){}
      throw err;
    });
  }
  function fromEspn(e){
    try {
      var c = e.competitions[0], li = leagueOf(c.altGameNote || "");
      if (li === null || /Egyptian/i.test(c.altGameNote)) return null;
      var h = c.competitors.filter(function(x){return x.homeAway==="home";})[0], a = c.competitors.filter(function(x){return x.homeAway==="away";})[0];
      return { id:"e"+e.id, t:new Date(e.date), li:li, home:h.team.displayName, away:a.team.displayName, hs:h.score, as:a.score, state:c.status.type.state, clock:c.status.displayClock };
    } catch(x){ return null; }
  }
  function fromTsdb(e){
    if (!e.strTimestamp || e.strPostponed==="yes") return null;
    var st = String(e.strStatus||""), state = /FT|AET|PEN/.test(st) ? "post" : (/NS|TBD/.test(st) || !st ? "pre" : "in");
    return { id:"t"+e.idEvent, t:new Date(e.strTimestamp+"Z"), li:0, home:e.strHomeTeam, away:e.strAwayTeam, hs:e.intHomeScore, as:e.intAwayScore, state:state, clock:"" };
  }

  function ensureUI(){
    if (document.getElementById("matchesBtn")) return;
    var rb = document.getElementById("openReservationBtn");
    var b = document.createElement("button");
    b.id = "matchesBtn"; b.type = "button";
    b.setAttribute("aria-label","مباريات اليوم"); b.title = "مباريات اليوم";
    b.className = "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#392619] text-xl transition hover:bg-[#4a3020] focus:outline-none focus-visible:ring-2 focus-visible:ring-white";
    b.innerHTML = '📺<span id="matchesBadge" class="hidden absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold items-center justify-center"></span>';
    if (rb && rb.parentNode) rb.parentNode.insertBefore(b, rb); else return;
    var m = document.createElement("div");
    m.id = "matchesModal"; m.className = "hidden fixed inset-0 z-[65] bg-black/60 flex items-end sm:items-center justify-center p-3 sm:p-4"; m.setAttribute("aria-hidden","true");
    m.innerHTML =
      '<section role="dialog" aria-modal="true" aria-labelledby="matchesTitle" dir="rtl" style="background:#211811;color:#f5eee7;border:1px solid #4a3729" class="rounded-t-2xl sm:rounded-2xl p-4 w-full max-w-lg max-h-[90dvh] overflow-y-auto shadow-2xl">' +
      '<div class="flex items-start justify-between gap-3">' +
      '<div><h2 id="matchesTitle" class="font-extrabold text-xl">📺 مباريات اليوم</h2><p class="text-xs mt-1" style="color:#c2b3a5">المواعيد بتوقيت القاهرة • بتتحدث لوحدها كل يوم</p></div>' +
      '<button id="matchesClose" type="button" aria-label="إغلاق" class="w-10 h-10 shrink-0 rounded-full text-xl" style="background:#302217">✕</button></div>' +
      '<div class="flex gap-2 mt-3" id="matchesTabs"></div>' +
      '<div id="matchesBody" class="mt-3 space-y-4"></div>' +
      '<p class="text-[11px] text-center mt-4" style="color:#c2b3a5">احجز مكانك قدام الشاشة من زر "احجز مكان" • الحجز بيتأكد بعد رد الفرع على واتساب</p>' +
      '</section>';
    document.body.appendChild(m);
    b.addEventListener("click", openPanel);
    document.getElementById("matchesClose").addEventListener("click", closePanel);
    m.addEventListener("click", function(e){ if (e.target === m) closePanel(); });
    document.addEventListener("keydown", function(e){ if (e.key==="Escape" && !m.classList.contains("hidden")) closePanel(); });
    m.addEventListener("click", function(e){
      var bt = e.target.closest && e.target.closest("[data-book]");
      if (bt) book(bt.getAttribute("data-book"));
    });
    document.getElementById("matchesTabs").addEventListener("click", function(e){
      var bt = e.target.closest("[data-tab]"); if (!bt) return; tab = +bt.getAttribute("data-tab"); render();
    });
    load(false).then(updateBadge).catch(function(){});
  }

  function dayEvents(n){
    var d = addDays(footballDay(new Date()), n);
    return (cache.events||[]).filter(function(e){ return footballDay(e.t)===d; }).sort(function(a,b){ return a.li-b.li || a.t-b.t; });
  }
  function updateBadge(){
    var n = dayEvents(0).filter(function(e){ return e.state!=="post"; }).length, b = document.getElementById("matchesBadge");
    if (!b) return;
    if (n>0) { b.textContent = n; b.classList.remove("hidden"); b.classList.add("flex"); } else b.classList.add("hidden");
  }
  function render(err){
    var tabs = document.getElementById("matchesTabs"), body = document.getElementById("matchesBody"), today = footballDay(new Date());
    var names = ["اليوم","بكرة","بعد بكرة"];
    tabs.innerHTML = names.map(function(n,i){
      var on = i===tab;
      return '<button type="button" data-tab="'+i+'" class="flex-1 rounded-full py-2 text-sm font-bold" style="'+(on?"background:#f26a1b;color:#fff":"background:#302217;color:#f5eee7")+'">'+n+'</button>';
    }).join("");
    if (err) { body.innerHTML = '<p class="text-center py-8 text-sm" style="color:#ddd0c3">مقدرناش نجيب المباريات دلوقتي. تأكد من النت وجرب تاني.</p>'; return; }
    var ev = dayEvents(tab), html = '<p class="text-sm font-bold" style="color:#fdba74">'+dayLabelAr(addDays(today,tab))+'</p>';
    if (!ev.length) html += '<p class="text-center py-8 text-sm" style="color:#ddd0c3">مفيش مباريات كبيرة في اليوم ده.</p>';
    var last = -1;
    ev.forEach(function(e){
      if (e.li!==last){ last=e.li; html += '<h3 class="font-extrabold text-sm mt-2">'+LEAGUES[e.li].icon+' '+LEAGUES[e.li].ar+'</h3>'; }
      var live = e.state==="in", done = e.state==="post";
      var mid = (live||done) ? '<span class="font-extrabold text-lg tabular-nums" dir="ltr">'+esc(e.hs)+' - '+esc(e.as)+'</span>' : '<span class="font-extrabold text-base">'+timeAr(e.t)+'</span>';
      var badge = live ? '<span class="text-[10px] font-bold text-white rounded px-1.5" style="background:#dc2626">لايف '+esc(e.clock||"")+'</span>' : (done ? '<span class="text-[10px]" style="color:#c2b3a5">انتهت</span>' : '');
      var btn = done ? '' : '<button type="button" data-book="'+esc(e.id)+'" class="shrink-0 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-3 py-2">احجز مكان</button>';
      html += '<div class="rounded-xl p-3 flex items-center gap-2" style="background:#18120e;border:1px solid #4a3729">' +
        '<div class="flex-1 min-w-0"><div class="flex items-center justify-between gap-2 text-sm font-bold"><span class="truncate">'+esc(tn(e.home))+'</span><span class="text-center shrink-0 flex flex-col items-center">'+mid+badge+'</span><span class="truncate text-left">'+esc(tn(e.away))+'</span></div></div>' + btn + '</div>';
    });
    body.innerHTML = html;
  }
  function openPanel(){
    var m = document.getElementById("matchesModal");
    m.classList.remove("hidden"); m.setAttribute("aria-hidden","false"); document.body.style.overflow = "hidden";
    render();
    var body = document.getElementById("matchesBody");
    if (!cache.events) body.insertAdjacentHTML("beforeend",'<p class="text-center py-8 text-sm" style="color:#ddd0c3">جاري تحميل المباريات…</p>');
    refresh(true);
    clearInterval(timer); timer = setInterval(function(){ refresh(false); }, 60000);
  }
  function refresh(force){
    load(force).then(function(){ render(); updateBadge(); }).catch(function(){ if(!cache.events) render(true); });
  }
  function closePanel(){
    var m = document.getElementById("matchesModal");
    m.classList.add("hidden"); m.setAttribute("aria-hidden","true"); document.body.style.overflow = ""; clearInterval(timer);
  }
  function book(id){
    var e = (cache.events||[]).filter(function(x){ return x.id===id; })[0]; if (!e) return;
    closePanel();
    var rb = document.getElementById("openReservationBtn"); if (!rb) return;
    rb.click();
    var f = document.getElementById("reservationForm"), p = cairoParts(e.t);
    function set(n,v){ var i = f.elements[n]; if (i) { i.value = v; i.dispatchEvent(new Event("input",{bubbles:true})); } }
    set("match", tn(e.home)+" × "+tn(e.away));
    set("date", p.year+"-"+p.month+"-"+p.day);
    set("time", p.hour+":"+p.minute);
    try { var c = JSON.parse(localStorage.getItem("sasc_customer")||"{}"); if (c.name && !f.elements.name.value) set("name", c.name); if (c.phone && !f.elements.phone.value) set("phone", c.phone); } catch(x){}
    var g = f.elements.guests; if (g) g.focus();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensureUI); else ensureUI();
})();
