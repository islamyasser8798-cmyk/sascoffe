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

  // ---- شاهد رسميًا: مصدر رسمي لكل مسابقة (روابط متحقق منها) ----
  var OFFICIAL = {
    0:  { name:"Kora Plus",        url:"https://www.koraplus.com/" },
    1:  { name:"CAF",              url:"https://www.cafonline.com/" },
    2:  { name:"CAF",              url:"https://www.cafonline.com/" },
    3:  { name:"CAF",              url:"https://www.cafonline.com/" },
    4:  { name:"FIFA",             url:"https://www.fifa.com/" },
    5:  { name:"UEFA",             url:"https://www.uefa.com/" },
    6:  { name:"UEFA",             url:"https://www.uefa.com/" },
    7:  { name:"UEFA",             url:"https://www.uefa.com/" },
    8:  { name:"UEFA",             url:"https://www.uefa.com/" },
    10: { name:"Premier League",   url:"https://www.premierleague.com/" },
    11: { name:"LALIGA",           url:"https://www.laliga.com/" },
    13: { name:"Bundesliga",       url:"https://www.bundesliga.com/" },
    14: { name:"Ligue 1",          url:"https://www.ligue1.com/" },
    15: { name:"Saudi Pro League", url:"https://www.spl.com.sa/" }
  };
  // ---- أماكن محدودة لكل ماتش ----
  var SEATS_PER_MATCH = 24;       // سعة الأماكن لكل ماتش
  var SEATS_MAX_BOOKING = 6;      // أقصى عدد أماكن في الحجز الواحد
  var SEATS_URL = "https://script.google.com/macros/s/AKfycbwWUwHmEgfkv-qx6eW2KZYKD6yfB_Hb14cX1ADDUPMWAZ6P0-6x58BQK0EfI_rKozn6/exec?action=seats";
  var seatCounts = null, seatStamp = 0;

  // ---- أسماء الفرق بالعربي: قاموس كبير + تحويل صوتي لأي فريق مش موجود ----
  var AR_RAW = {
    // الدوري المصري
    "Al Ahly":"الأهلي","Ahly":"الأهلي","Al Ahly SC":"الأهلي","Zamalek":"الزمالك","Zamalek SC":"الزمالك",
    "Pyramids":"بيراميدز","Pyramids FC":"بيراميدز","Al Masry":"المصري","Al Masry SC":"المصري","Masry":"المصري",
    "Al Ittihad Alexandria":"الاتحاد السكندري","Ittihad Alexandria":"الاتحاد السكندري","Al Ittihad Al Sakandary":"الاتحاد السكندري","Al Ittihad of Alexandria":"الاتحاد السكندري",
    "ENPPI":"إنبي","Enppi":"إنبي","Ceramica Cleopatra":"سيراميكا كليوباترا","Ceramica Cleopatra FC":"سيراميكا كليوباترا",
    "Modern Sport":"مودرن سبورت","Modern Sport FC":"مودرن سبورت","Modern Future":"مودرن فيوتشر","Future FC":"فيوتشر",
    "El Gouna":"الجونة","El Gouna FC":"الجونة","Gouna":"الجونة","Zed":"زد","Zed FC":"زد","ZED FC":"زد",
    "Smouha":"سموحة","Smouha SC":"سموحة","Tala'ea El Gaish":"طلائع الجيش","Tala'ea El Gaish SC":"طلائع الجيش","El Gaish":"طلائع الجيش",
    "Wadi Degla":"وادي دجلة","Wadi Degla SC":"وادي دجلة","National Bank of Egypt":"البنك الأهلي","National Bank":"البنك الأهلي","Bank El Ahly":"البنك الأهلي",
    "Ismaily":"الإسماعيلي","Ismaily SC":"الإسماعيلي","Haras El Hodoud":"حرس الحدود","Haras El-Hodood":"حرس الحدود",
    "Pharco":"فاركو","Pharco FC":"فاركو","El Mokawloon":"المقاولون العرب","El Mokawloon SC":"المقاولون العرب","Arab Contractors":"المقاولون العرب",
    "Kahrabaa Ismailia":"كهرباء الإسماعيلية","Baladeyet El Mahalla":"بلدية المحلة","Ghazl El Mahalla":"غازل المحلة","El Dakhleya":"الداخلية",
    "Aswan":"أسوان","Aswan SC":"أسوان","Olympic Club":"الأولمبي","El Olympi":"الأولمبي","Petrojet":"بتروجت","El Entag El Harby":"الإنتاج الحربي",
    "El Sekka El Hadid":"السكة الحديد","Tersana":"الترسانة","We Club":"وي","Wadi Degla FC":"وادي دجلة","Eastern Company":"الشرقية",
    "Suez":"السويس","Damanhour":"دمنهور","Aluminium":"الألومنيوم","Telecom Egypt":"المصرية للاتصالات","El Shams":"الشمس",
    "Sporting Alexandria":"سبورتنج الإسكندرية","Gomhoria Shebin":"جمهورية شبين","Al Nasr Cairo":"النصر القاهرة","Al Nasr":"النصر","Al Shorta":"الشرطة","Al Zawraa":"الزوراء","Al Quwa Al Jawiya":"القوة الجوية","Shabab Al Ordon":"شباب الأردن","Al Ramtha":"الرمثا","Al Hussein":"الحسين إربد",
    // أفريقيا
    "Simba SC":"سيمبا","Simba":"سيمبا","Young Africans":"يانج أفريكانز","Young Africans SC":"يانج أفريكانز","Yanga":"يانج أفريكانز",
    "Azam FC":"أزام","Azam":"أزام","Namungo":"نامونجو","Singida Black Stars":"سينجيدا بلاك ستارز","Coastal Union":"كوستال يونيون",
    "Mamelodi Sundowns":"صنداونز","Sundowns":"صنداونز","Orlando Pirates":"أورلاندو بايرتس","Kaizer Chiefs":"كايزر تشيفز",
    "Stellenbosch":"ستيلينبوش","Stellenbosch FC":"ستيلينبوش","Sekhukhune United":"سيكوخوني يونايتد","SuperSport United":"سوبر سبورت يونايتد",
    "AmaZulu":"أمازولو","Golden Arrows":"جولدن أروز","Chippa United":"تشيبا يونايتد","Cape Town City":"كيب تاون سيتي","TS Galaxy":"تي إس جالاكسي",
    "Polokwane City":"بولوكواني سيتي","Marumo Gallants":"مارومو جالانتس","Richards Bay":"ريتشاردز باي","Magesi":"ماجيسي",
    "Al Hilal":"الهلال","Al Hilal Omdurman":"الهلال السوداني","Al Merrikh":"المريخ","Al Merreikh":"المريخ","Al Hilal SC":"الهلال السوداني",
    "Al Ahli Tripoli":"الأهلي طرابلس","Al Ittihad Tripoli":"الاتحاد طرابلس","Al Nasr Benghazi":"النصر بنغازي","Al Akhdar":"الأخضر","Al Ahly Benghazi":"الأهلي بنغازي",
    "Wydad AC":"الوداد","Wydad":"الوداد","Wydad Casablanca":"الوداد","Raja CA":"الرجاء","Raja Casablanca":"الرجاء","Raja Club Athletic":"الرجاء",
    "FAR Rabat":"الجيش الملكي","AS FAR":"الجيش الملكي","Renaissance Berkane":"نهضة بركان","RS Berkane":"نهضة بركان","Maghreb de Fes":"المغرب الفاسي","MAS Fes":"المغرب الفاسي",
    "Olympique Safi":"أولمبيك آسفي","Hassania Agadir":"حسنية أكادير","Difaa El Jadida":"الدفاع الجديدي","Ittihad Tanger":"اتحاد طنجة","Moghreb Tetouan":"المغرب التطواني",
    "Chabab Mohammedia":"شباب المحمدية","Union Touarga":"اتحاد تواركة","COD Meknes":"النادي المكناسي",
    "Esperance":"الترجي","Espérance":"الترجي","Esperance de Tunis":"الترجي","Espérance de Tunis":"الترجي","Esperance Sportive de Tunis":"الترجي",
    "Club Africain":"النادي الإفريقي","CS Sfaxien":"الصفاقسي","Etoile du Sahel":"النجم الساحلي","Étoile du Sahel":"النجم الساحلي","US Monastir":"المستير","Stade Tunisien":"الملعب التونسي",
    "JS Kabylie":"شبيبة القبائل","MC Alger":"مولودية الجزائر","CR Belouizdad":"شباب بلوزداد","USM Alger":"اتحاد الجزائر","ES Setif":"وفاق سطيف","ES Sétif":"وفاق سطيف",
    "CS Constantine":"شباب قسنطينة","Paradou AC":"بارادو","MC Oran":"مولودية وهران","ASO Chlef":"أولمبيك الشلف","JS Saoura":"شبيبة الساورة",
    "Enyimba":"إنييمبا","Rangers International":"إينوغو رينجرز","Rivers United":"ريفرز يونايتد","Remo Stars":"ريمو ستارز","Shooting Stars":"شوتنج ستارز",
    "Bendel Insurance":"بيندل إنسورانس","Lobi Stars":"لوبي ستارز","Plateau United":"بلاتو يونايتد","Kano Pillars":"كانو بيلارز","Kwara United":"كوارا يونايتد",
    "ASEC Mimosas":"أسيك ميموزا","Stade d'Abidjan":"ستاد أبيدجان","Africa Sports":"أفريكا سبورتس","San Pedro":"سان بيدرو",
    "Hearts of Oak":"هارتس أوف أوك","Asante Kotoko":"أسانتي كوتوكو","Medeama":"ميديما","Dreams FC":"دريمز","Aduana Stars":"أدوانا ستارز",
    "Zesco United":"زيسكو يونايتد","Power Dynamos":"باور ديناموز","Green Buffaloes":"جرين بافالوز","Nkana":"نكانا","ZANACO":"زاناكو","Red Arrows":"ريد أروز",
    "Gor Mahia":"جور ماهيا","Tusker":"تاسكر","Bandari":"بانداري","Kakamega Homeboyz":"كاكاميجا هومبويز",
    "Rayon Sports":"رايو سبورتس","APR FC":"إيه بي آر","Vital'O":"فيتال أو","Aigle Noir":"إيجل نوار","Flambeau du Centre":"فلامبو دو سنتر",
    "Bumamuru":"بومامورو","Black Rhinos":"بلاك راينوز","KMKM":"كي إم كي إم","Azam":"أزام","Saint Eloi Lupopo":"سانت إيلوي لوبوبو","TP Mazembe":"تي بي مازيمبي",
    "AS Vita":"فيتا كلوب","AS Vita Club":"فيتا كلوب","DC Motema Pembe":"موتيما بيمبي","Al Hilal Benghazi":"الهلال بنغازي"
  };
  var AR_RAW2 = {
    // إنجلترا
    "Arsenal":"آرسنال","Aston Villa":"أستون فيلا","AFC Bournemouth":"بورنموث","Bournemouth":"بورنموث","Brentford":"برينتفورد",
    "Brighton & Hove Albion":"برايتون","Brighton":"برايتون","Burnley":"بيرنلي","Chelsea":"تشيلسي","Crystal Palace":"كريستال بالاس",
    "Everton":"إيفرتون","Fulham":"فولهام","Leeds United":"ليدز يونايتد","Leeds":"ليدز","Liverpool":"ليفربول","Manchester City":"مانشستر سيتي","Man City":"مانشستر سيتي",
    "Manchester United":"مانشستر يونايتد","Man United":"مانشستر يونايتد","Newcastle United":"نيوكاسل يونايتد","Newcastle":"نيوكاسل",
    "Nottingham Forest":"نوتنجهام فورست","Sunderland":"سندرلاند","Tottenham Hotspur":"توتنهام","Tottenham":"توتنهام","West Ham United":"وست هام","West Ham":"وست هام",
    "Wolverhampton Wanderers":"وولفرهامبتون","Wolves":"وولفرهامبتون","Ipswich Town":"إبسويتش تاون","Leicester City":"ليستر سيتي","Leicester":"ليستر",
    "Southampton":"ساوثهامبتون","Sheffield United":"شيفيلد يونايتد","Sheffield Wednesday":"شيفيلد وينزداي","Norwich City":"نورويتش سيتي",
    "Watford":"واتفورد","Middlesbrough":"ميدلسبره","Stoke City":"ستوك سيتي","Swansea City":"سوانزي سيتي","Cardiff City":"كارديف سيتي",
    "Hull City":"هال سيتي","Coventry City":"كوفنتري سيتي","Queens Park Rangers":"كوينز بارك رينجرز","QPR":"كوينز بارك رينجرز","Millwall":"ميلوول",
    "Preston North End":"بريستون","Blackburn Rovers":"بلاكبيرن روفرز","Bristol City":"بريستول سيتي","Derby County":"ديربي كاونتي","Portsmouth":"بورتسموث",
    "Wrexham":"ريكسهام","Birmingham City":"برمنجهام سيتي","Bolton Wanderers":"بولتون","Charlton Athletic":"تشارلتون أتلتيك","Reading":"ريدينج",
    "Oxford United":"أوكسفورد يونايتد","Luton Town":"لوتون تاون","West Bromwich Albion":"وست بروميتش ألبيون","Plymouth Argyle":"بليموث",
    "Barnsley":"بارنسلي","Rotherham United":"روذرهام يونايتد","Blackpool":"بلاكبول","Wigan Athletic":"ويجان أتلتيك","Huddersfield Town":"هدرسفيلد تاون",
    "Bradford City":"برادفورد سيتي","Doncaster Rovers":"دونكاستر روفرز","Grimsby Town":"جريمسبي تاون","AFC Wimbledon":"ويمبلدون","MK Dons":"ميلتون كينز دونز",
    "Salford City":"سالفورد سيتي","Notts County":"نوتس كاونتي","Chesterfield":"تشيسترفيلد","Walsall":"والسال","Crewe Alexandra":"كرو ألكسندرا",
    "Port Vale":"بورت فال","Tranmere Rovers":"ترانمير روفرز","Carlisle United":"كارلايل يونايتد","Exeter City":"إكستر سيتي","Wycombe Wanderers":"ويكومب واندررز",
    "Leyton Orient":"ليتون أورينت","Northampton Town":"نورثهامبتون تاون","Peterborough United":"بيتربره يونايتد","Burton Albion":"بيرتون ألبيون",
    "Shrewsbury Town":"شروزبري تاون","Accrington Stanley":"أكرينجتون","Morecambe":"موركامب","Fleetwood Town":"فليتوود تاون","Colchester United":"كولشستر يونايتد",
    "Swindon Town":"سويندون تاون","Cheltenham Town":"شلتنهام تاون","Newport County":"نيوبورت كاونتي","Harrogate Town":"هاروجيت تاون","Barrow":"بارو",
    "Sutton United":"ساتون يونايتد","Bromley":"بروملي","Solihull Moors":"سوليهال مورز","Forest Green Rovers":"فورست جرين روفرز","Yeovil Town":"يووفيل تاون",
    "Torquay United":"توركي يونايتد","Aldershot Town":"ألدرشوت تاون","Woking":"ووكينج","Dorking Wanderers":"دوركينج واندررز","Dagenham & Redbridge":"داجنهام",
    "Gateshead":"جيتسهيد","South Shields":"ساوث شيلدز","Darlington":"دارلينجتون","Spennymoor Town":"سبينيمور تاون","Blyth Spartans":"بليث سبارتانز",
    // إسبانيا
    "Real Madrid":"ريال مدريد","Barcelona":"برشلونة","Atletico Madrid":"أتلتيكو مدريد","Atlético Madrid":"أتلتيكو مدريد","Athletic Club":"أتلتيك بيلباو","Athletic Bilbao":"أتلتيك بيلباو",
    "Real Sociedad":"ريال سوسييداد","Villarreal":"فياريال","Real Betis":"ريال بيتيس","Sevilla":"إشبيلية","Valencia":"فالنسيا","Girona":"جيرونا","Celta Vigo":"سيلتا فيجو",
    "Rayo Vallecano":"رايو فاييكانو","Osasuna":"أوساسونا","Mallorca":"مايوركا","Getafe":"خيتافي","Alaves":"ألافيس","Alavés":"ألافيس","Espanyol":"إسبانيول",
    "Las Palmas":"لاس بالماس","Leganes":"ليجانيس","Leganés":"ليجانيس","Valladolid":"بلد الوليد","Elche":"إلتشي","Levante":"ليفانتي","Racing Santander":"راسينج سانتاندير",
    "Real Zaragoza":"ريال سرقسطة","Sporting Gijon":"سبورتنج خيخون","Sporting Gijón":"سبورتنج خيخون","Deportivo La Coruna":"ديبورتيفو لاكورونيا","Deportivo La Coruña":"ديبورتيفو لاكورونيا",
    "Cadiz":"قادش","Cádiz":"قادش","Granada":"جرناطة","Almeria":"ألميريا","Almería":"ألميريا","Malaga":"ملقا","Málaga":"ملقا","Huesca":"هويسكا","Eibar":"إيبار",
    "Albacete":"ألباسيتي","Burgos":"بورجوس","Mirandes":"ميرانديس","Mirandés":"ميرانديس","Tenerife":"تنريفي","Oviedo":"أوفييدو","Castellon":"كاستيون","Cordoba":"قرطبة","Córdoba":"قرطبة",
    "Eldense":"إلدنسي","Cartagena":"قرطاجنة","Racing Ferrol":"راسينج فيرول","Real Oviedo":"ريال أوفييدو","Real Sporting":"سبورتنج خيخون",
    // إيطاليا
    "Juventus":"يوفنتوس","Inter Milan":"إنتر ميلان","Internazionale":"إنتر ميلان","Inter":"إنتر ميلان","AC Milan":"ميلان","Milan":"ميلان",
    "Napoli":"نابولي","Roma":"روما","AS Roma":"روما","Lazio":"لاتسيو","Atalanta":"أتالانتا","Fiorentina":"فيورنتينا","Bologna":"بولونيا","Torino":"تورينو",
    "Udinese":"أودينيزي","Genoa":"جنوى","Empoli":"إمبولي","Verona":"هيلاس فيرونا","Hellas Verona":"هيلاس فيرونا","Cagliari":"كالياري","Lecce":"ليتشي",
    "Parma":"بارما","Como":"كومو","Venezia":"فينيسيا","Monza":"مونزا","Sassuolo":"ساسولو","Pisa":"بيزا","Cremonese":"كريمونيزي","Sampdoria":"سامبدوريا",
    "Palermo":"باليرمو","Bari":"باري","Brescia":"بريشيا","Spezia":"سبيزيا","Catanzaro":"كاتانزارو","Modena":"مودينا","Salernitana":"ساليرنيتانا",
    "Frosinone":"فروزينوني","Cosenza":"كوزنسا","Reggiana":"ريدجيانا","Juve Stabia":"يوفي ستابيا","Mantova":"مانتوفا","Sudtirol":"سودتيرول","Cesena":"تشيزينا","Carrarese":"كاراريزي",
    // ألمانيا
    "Bayern Munich":"بايرن ميونخ","Bayern München":"بايرن ميونخ","Borussia Dortmund":"بوروسيا دورتموند","Dortmund":"دورتموند","RB Leipzig":"لايبزيج","Leipzig":"لايبزيج",
    "Bayer Leverkusen":"باير ليفركوزن","Leverkusen":"ليفركوزن","Eintracht Frankfurt":"آينتراخت فرانكفورت","VfB Stuttgart":"شتوتجارت","Stuttgart":"شتوتجارت",
    "Borussia Monchengladbach":"بوروسيا مونشنجلادباخ","Borussia Mönchengladbach":"بوروسيا مونشنجلادباخ","VfL Wolfsburg":"فولفسبورج","Wolfsburg":"فولفسبورج",
    "SC Freiburg":"فرايبورج","Freiburg":"فرايبورج","Werder Bremen":"فيردر بريمن","Mainz 05":"ماينز","Mainz":"ماينز","Augsburg":"أوجسبورج","Hoffenheim":"هوفنهايم",
    "Union Berlin":"يونيون برلين","Bochum":"بوخوم","Heidenheim":"هايدنهايم","St. Pauli":"سانت باولي","Holstein Kiel":"هولشتاين كيل","Hamburger SV":"هامبورج","Hamburg":"هامبورج",
    "Schalke 04":"شالكه","Hertha Berlin":"هيرتا برلين","Hertha BSC":"هيرتا برلين","Fortuna Dusseldorf":"فورتونا دوسلدورف","Fortuna Düsseldorf":"فورتونا دوسلدورف",
    "Cologne":"كولن","FC Koln":"كولن","1. FC Köln":"كولن","Nurnberg":"نورمبرج","Nürnberg":"نورمبرج","Hannover 96":"هانوفر","Karlsruher SC":"كارلسروه",
    "Paderborn":"بادربورن","Greuther Furth":"جرويتر فورت","Greuther Fürth":"جرويتر فورت","Elversberg":"إلفرسبيرج","Magdeburg":"ماجديبورج","Darmstadt":"دارمشتات",
    "Eintracht Braunschweig":"براونشفايخ","Preussen Munster":"مونستر","Preußen Münster":"مونستر","Ulm":"أولم","Jahn Regensburg":"ريجنسبرج",
    // فرنسا
    "Paris Saint-Germain":"باريس سان جيرمان","Paris SG":"باريس سان جيرمان","PSG":"باريس سان جيرمان","Marseille":"مارسيليا","Olympique Marseille":"مارسيليا",
    "Monaco":"موناكو","AS Monaco":"موناكو","Lille":"ليل","Lyon":"ليون","Olympique Lyonnais":"ليون","Nice":"نيس","Lens":"لانس","Rennes":"رين","Strasbourg":"ستراسبورج",
    "Nantes":"نانت","Toulouse":"تولوز","Montpellier":"مونبلييه","Reims":"رينس","Brest":"بريست","Auxerre":"أوكسير","Le Havre":"لوهافر","Angers":"أنجيه",
    "Saint-Etienne":"سانت إتيان","Saint-Étienne":"سانت إتيان","Lorient":"لوريان","Metz":"ميتز","Paris FC":"باريس إف سي","Guingamp":"جانجان","Bastia":"باستيا","Caen":"كان",
    "Ajaccio":"أجاكسيو","Amiens":"أميان","Annecy":"أنسي","Clermont":"كليرمون","Dunkerque":"دونكيرك","Grenoble":"جرينوبل","Laval":"لافال","Martigues":"مارتيج",
    "Pau":"بو","Red Star":"ريد ستار","Rodez":"روديز","Troyes":"تروا","Valenciennes":"فالنسيان"
  };
  var AR_RAW3 = {
    // السعودية والخليج
    "Al Nassr":"النصر السعودي","Al-Nassr":"النصر السعودي","Al Hilal Saudi":"الهلال السعودي","Al Ittihad Jeddah":"الاتحاد السعودي","Al-Ittihad":"الاتحاد السعودي",
    "Al Ahli":"الأهلي السعودي","Al Ahli Jeddah":"الأهلي السعودي","Ahli":"الأهلي السعودي","Al Ahly Cairo":"الأهلي",
    "Al Ahli Saudi":"الأهلي السعودي","Al-Ahli":"الأهلي السعودي","Al Shabab":"الشباب","Al Shabab Saudi":"الشباب","Al Ettifaq":"الاتفاق","Al Taawoun":"التعاون",
    "Al Fateh":"الفتح","Al Fayha":"الفيحاء","Al Riyadh":"الرياض","Al Khaleej":"الخليج","Al Wehda":"الوحدة","Al Raed":"الرائد","Damac":"ضمك","Al Okhdood":"الأخدود",
    "Al Qadsiah":"القادسية","Al Kholood":"الخلود","Neom SC":"نيوم","NEOM":"نيوم","Al Najma":"النجمة","Al Hazem":"الحزم","Al Orobah":"العروبة","Al Adalah":"العدالة",
    "Al Arabi":"العربي","Al Sadd":"السد","Al Duhail":"الدحيل","Al Rayyan":"الريان","Al Gharafa":"الغرافة","Qatar SC":"قطر","Umm Salal":"أم صلال","Al Ahli Doha":"الأهلي القطري",
    "Al Ain":"العين","Al Wasl":"الوصل","Shabab Al Ahli":"شباب الأهلي","Al Jazira":"الجزيرة","Al Wahda":"الوحدة الإماراتي","Sharjah":"الشارقة","Al Nasr Dubai":"النصر الإماراتي",
    "Al Kuwait":"الكويت","Kuwait SC":"الكويت","Al Arabi Kuwait":"العربي الكويتي","Al Faisaly":"الفيصلي","Al Wehdat":"الوحدات","Al Faisaly Jordan":"الفيصلي الأردني",
    // البرتغال
    "Benfica":"بنفيكا","Porto":"بورتو","FC Porto":"بورتو","Sporting CP":"سبورتنج لشبونة","Sporting Lisbon":"سبورتنج لشبونة","Braga":"براجا","Vitoria Guimaraes":"فيتوريا جيماريش","Vitória Guimarães":"فيتوريا جيماريش",
    "Boavista":"بوافيستا","Rio Ave":"ريو آفي","Famalicao":"فاماليكاو","Famalicão":"فاماليكاو","Estoril":"إستوريل","Arouca":"أروكا","Moreirense":"موريرينسي",
    "Gil Vicente":"جيل فيسنتي","Casa Pia":"كازا بيا","Estrela Amadora":"إستريلا أمادورا","Santa Clara":"سانتا كلارا","Nacional":"ناسيونال","Farense":"فارينسي",
    "AVS":"إيه في إس","Vizela":"فيزيلا","Portimonense":"بورتيمونينسي","Chaves":"شافيس","Leixoes":"ليشويش","Leixões":"ليشويش","Tondela":"تونديلا",
    "Academico de Viseu":"أكاديميكو فيزيو","Académico de Viseu":"أكاديميكو فيزيو","Penafiel":"بينافييل","Uniao de Leiria":"يونياو ليريا","União de Leiria":"يونياو ليريا","Alverca":"ألفيركا",
    // هولندا وبلجيكا
    "Ajax":"أياكس","PSV":"بي إس في","PSV Eindhoven":"بي إس في آيندهوفن","Feyenoord":"فينورد","AZ Alkmaar":"أز ألكمار","AZ":"أز ألكمار","Twente":"توينتي",
    "Utrecht":"أوترخت","Sparta Rotterdam":"سبارتا روتردام","Go Ahead Eagles":"جو أهيد إيجلز","NEC":"إن إي سي","NEC Nijmegen":"إن إي سي نيميخن","Heerenveen":"هيرينفين",
    "Fortuna Sittard":"فورتونا سيتارد","Heracles":"هيراكليس","Groningen":"جرونينجن","Zwolle":"زفوله","PEC Zwolle":"زفوله","Almere City":"ألمير سيتي","Willem II":"فيليم الثاني",
    "NAC Breda":"ناك بريدا","RKC Waalwijk":"آر كيه سي فالفايك","Cambuur":"كامبور","Excelsior":"إكسلسيور","Den Bosch":"دن بوش","Vitesse":"فيتيسي","De Graafschap":"دي جرافشاب",
    "Emmen":"إيمن","Helmond Sport":"هلموند سبورت","Club Brugge":"كلوب بروج","Anderlecht":"أندرلخت","Genk":"جينك","Gent":"خنت","Antwerp":"أنتويرب",
    "Standard Liege":"ستاندرد لييج","Standard Liège":"ستاندرد لييج","Union Saint-Gilloise":"يونيون سان جيلواز","Mechelen":"مكلين","Cercle Brugge":"سيركل بروج",
    "Charleroi":"شارلروا","Westerlo":"فيسترلو","Sint-Truiden":"سينت ترويدن","OH Leuven":"أو إتش لوفين","Dender":"دندر","Beerschot":"بيرشوت","Kortrijk":"كورتريك",
    "Zulte Waregem":"زولتي فاريجيم","Eupen":"أوبن","RWDM":"آر دبليو دي إم","Beveren":"بيفيرين",
    // اسكتلندا
    "Celtic":"سلتيك","Rangers":"رينجرز","Hearts":"هارتس","Hibernian":"هيبرنيان","Aberdeen":"أبردين","Dundee United":"دندي يونايتد","Dundee":"دندي",
    "Motherwell":"مذرويل","St Mirren":"سانت ميرين","Kilmarnock":"كيلمارنوك","Ross County":"روس كاونتي","St Johnstone":"سانت جونستون","Livingston":"ليفينجستون",
    "Falkirk":"فالكيرك","Partick Thistle":"بارتيك ثيسل","Dunfermline":"دنفرملاين","Raith Rovers":"راث روفرز","Queens Park":"كوينز بارك","Ayr United":"أير يونايتد","Greenock Morton":"جرينوك مورتون",
    // تركيا واليونان
    "Galatasaray":"جالطة سراي","Fenerbahce":"فنربخشة","Fenerbahçe":"فنربخشة","Besiktas":"بشكتاش","Beşiktaş":"بشكتاش","Trabzonspor":"طرابزون سبور",
    "Basaksehir":"باشاك شهير","Istanbul Basaksehir":"باشاك شهير","Adana Demirspor":"أضنة ديمير سبور","Antalyaspor":"أنطاليا سبور","Konyaspor":"قونية سبور",
    "Kayserispor":"قيصري سبور","Alanyaspor":"ألانيا سبور","Sivasspor":"سيواس سبور","Samsunspor":"سامسون سبور","Rizespor":"ريزا سبور","Gaziantep":"غازي عنتاب",
    "Kasimpasa":"قاسم باشا","Kasımpaşa":"قاسم باشا","Hatayspor":"هاتاي سبور","Goztepe":"جوزتبه","Göztepe":"جوزتبه","Eyupspor":"أيوب سبور","Bodrum":"بودروم",
    "Kocaelispor":"كوجالي سبور","Genclerbirligi":"جنجلر بيرليجي","Bursaspor":"بورصة سبور",
    "Olympiacos":"أولمبياكوس","Panathinaikos":"باناثينايكوس","AEK Athens":"أيك أثينا","AEK":"أيك أثينا","PAOK":"باوك","Aris":"آريس","Panetolikos":"بانيتوليكوس",
    "OFI":"أو إف آي","Asteras Tripolis":"أستيراس تريبوليس","Atromitos":"أتروميتوس","Volos":"فولوس","Levadiakos":"ليفادياكوس","Kallithea":"كالييثيا","Lamia":"لاميا","Panserraikos":"بانسيرايكوس",
    // أوروبا الشرقية
    "Red Star Belgrade":"النجم الأحمر","Crvena Zvezda":"النجم الأحمر","Partizan":"بارتيزان","Dinamo Zagreb":"دينامو زغرب","GNK Dinamo":"دينامو زغرب",
    "Hajduk Split":"هايدوك سبليت","Rijeka":"رييكا","Osijek":"أوسييك","Shakhtar Donetsk":"شاختار دونيتسك","Dynamo Kyiv":"دينامو كييف","Zorya":"زوريا",
    "Dnipro-1":"دنيبرو-1","Oleksandriya":"أوليكساندريا","Slavia Prague":"سلافيا براج","Sparta Prague":"سبارتا براج","Viktoria Plzen":"فيكتوريا بلزن","Viktoria Plzeň":"فيكتوريا بلزن",
    "Banik Ostrava":"بانيك أوسترافا","Slovan Bratislava":"سلوفان براتيسلافا","Spartak Trnava":"سبارتاك ترنافا","Ferencvaros":"فرينكفاروش","Ferencváros":"فرينكفاروش",
    "Lech Poznan":"ليخ بوزنان","Lech Poznań":"ليخ بوزنان","Legia Warsaw":"ليجيا وارسو","Legia Warszawa":"ليجيا وارسو","Rakow":"راكوف","Raków":"راكوف","Jagiellonia":"ياجيلونيا",
    "Dinamo Bucharest":"دينامو بوخارست","FCSB":"إف سي إس بي","Steaua":"ستيوا","CFR Cluj":"سي إف آر كلوج","Rapid Bucharest":"رابيد بوخارست","Universitatea Craiova":"جامعة كرايوفا",
    "Ludogorets":"لودوجوريتس","CSKA Sofia":"سسكا صوفيا","Levski Sofia":"ليفسكي صوفيا","Qarabag":"قره باغ","Qarabağ":"قره باغ","Sabah":"صبا","Neftchi":"نفتشي",
    "Astana":"أستانا","Kairat":"كايرات","Sheriff Tiraspol":"شريف تيراسبول","Maccabi Tel Aviv":"مكابي تل أبيب","Maccabi Haifa":"مكابي حيفا",
    "Hapoel Beer Sheva":"هبوعيل بئر السبع","Maccabi Petah Tikva":"مكابي بيتح تكفا","Beitar Jerusalem":"بيتار القدس","Rigas FS":"ريجا","Flora Tallinn":"فلورا تالين",
    "Zalgiris":"زالجيريس","Shamrock Rovers":"شامروك روفرز","Shelbourne":"شيلبورن","The New Saints":"ذا نيو سينتس","Lincoln Red Imps":"لينكولن ريد إمبس",
    "Vikingur":"فيكينجور","Breidablik":"بريدابليك","KI Klaksvik":"كي آي كلوكسفيك","B36":"بي 36","Zrinjski":"زرينيسكي","Borac Banja Luka":"بوراتس بانيا لوكا",
    "Sutjeska":"سوتيسكا","Buducnost":"بودجورنيكا","Decic":"ديسيتش","Ballkani":"بلقاني","Prishtina":"بريشتينا","Struga":"ستروجا","Shkendija":"شكينديا",
    "Vardar":"فاردار","Egnatia":"إجناتيا","Partizani":"بارتيزاني","KF Tirana":"تيرانا","Petrocub":"بيتروكوب","Milsami":"ميلسامي","Dacia":"داسيا",
    // اسكندنافيا وسويسرا والنمسا
    "Copenhagen":"كوبنهاجن","FC Copenhagen":"كوبنهاجن","Midtjylland":"ميتيولاند","Brondby":"بروندبي","Brøndby":"بروندبي","Nordsjaelland":"نوردشيلاند",
    "Silkeborg":"سيلكيبورج","Randers":"راندرس","AGF":"أيه جي إف","Viborg":"فيبورج","Malmo FF":"مالمو","Malmö FF":"مالمو","AIK":"أيه آي كيه",
    "Djurgarden":"يورجوردين","Djurgården":"يورجوردين","Hammarby":"هاماربي","IFK Goteborg":"غوتبورج","IFK Göteborg":"غوتبورج","Elfsborg":"إلفسبورج","Hacken":"هاكن","Häcken":"هاكن",
    "Rosenborg":"روزنبورج","Bodo/Glimt":"بودو جليمت","Bodø/Glimt":"بودو جليمت","Molde":"مولده","Brann":"بران","Viking":"فيكينج","Tromso":"ترومسو","Tromsø":"ترومسو",
    "Lillestrom":"ليلستروم","Lillestrøm":"ليلستروم","Valerenga":"فاليرينجا","Vålerenga":"فاليرينجا","Fredrikstad":"فريدريكستاد","HJK Helsinki":"إتش جيه كيه هلسنكي",
    "KuPS":"كوبس","Inter Turku":"إنتر توركو","Young Boys":"يونج بويز","Basel":"بازل","Zurich":"زيوريخ","Zürich":"زيوريخ","Servette":"سيرفيت","Lugano":"لوجانو",
    "Luzern":"لوزيرن","St. Gallen":"سانت جالن","Sion":"سيون","Grasshoppers":"جراسهوبرز","Thun":"تون","Lausanne":"لوزان","Salzburg":"سالزبورج","Sturm Graz":"شتورم جراتس",
    "Rapid Wien":"رابيد فيينا","Austria Wien":"أوستريا فيينا","LASK":"لاسك","Wolfsberger":"فولفسبيرجر","Hartberg":"هارتبرج","Altach":"ألتاخ","Blau-Weiss Linz":"بلاو فايس لينتس",
    "Austria Klagenfurt":"أوستريا كلاجنفورت","Ried":"ريد"
  };
  var AR_RAW4 = {
    // منتخبات
    "Egypt":"مصر","Morocco":"المغرب","Algeria":"الجزائر","Tunisia":"تونس","Libya":"ليبيا","Sudan":"السودان","Mauritania":"موريتانيا",
    "Senegal":"السنغال","Nigeria":"نيجيريا","Cameroon":"الكاميرون","Ghana":"غانا","Ivory Coast":"كوت ديفوار","Cote d'Ivoire":"كوت ديفوار","Côte d'Ivoire":"كوت ديفوار",
    "Mali":"مالي","Burkina Faso":"بوركينا فاسو","Guinea":"غينيا","Guinea-Bissau":"غينيا بيساو","DR Congo":"الكونغو الديمقراطية","Congo DR":"الكونغو الديمقراطية",
    "Congo":"الكونغو","South Africa":"جنوب أفريقيا","Angola":"أنجولا","Zambia":"زامبيا","Tanzania":"تنزانيا","Uganda":"أوغندا","Kenya":"كينيا",
    "Ethiopia":"إثيوبيا","Cape Verde":"الرأس الأخضر","Cabo Verde":"الرأس الأخضر","Benin":"بنين","Togo":"توجو","Gabon":"الجابون","Equatorial Guinea":"غينيا الاستوائية",
    "Sierra Leone":"سيراليون","Liberia":"ليبيريا","Gambia":"جامبيا","Mozambique":"موزمبيق","Zimbabwe":"زيمبابوي","Namibia":"ناميبيا","Botswana":"بوتسوانا",
    "Malawi":"مالاوي","Rwanda":"رواندا","Burundi":"بوروندي","Niger":"النيجر","Chad":"تشاد","Central African Republic":"أفريقيا الوسطى","Madagascar":"مدغشقر",
    "Comoros":"جزر القمر","Seychelles":"سيشل","Eswatini":"إسواتيني","Lesotho":"ليسوتو","Somalia":"الصومال","Djibouti":"جيبوتي","Eritrea":"إريتريا",
    "South Sudan":"جنوب السودان","Sao Tome and Principe":"ساو تومي","Mauritius":"موريشيوس",
    "France":"فرنسا","England":"إنجلترا","Spain":"إسبانيا","Germany":"ألمانيا","Portugal":"البرتغال","Italy":"إيطاليا","Netherlands":"هولندا","Belgium":"بلجيكا",
    "Croatia":"كرواتيا","Serbia":"صربيا","Poland":"بولندا","Denmark":"الدنمارك","Sweden":"السويد","Norway":"النرويج","Switzerland":"سويسرا","Austria":"النمسا",
    "Turkey":"تركيا","Türkiye":"تركيا","Greece":"اليونان","Czechia":"التشيك","Czech Republic":"التشيك","Slovakia":"سلوفاكيا","Hungary":"المجر","Romania":"رومانيا",
    "Bulgaria":"بلغاريا","Ukraine":"أوكرانيا","Russia":"روسيا","Scotland":"اسكتلندا","Wales":"ويلز","Republic of Ireland":"إيرلندا","Ireland":"إيرلندا",
    "Northern Ireland":"إيرلندا الشمالية","Iceland":"أيسلندا","Finland":"فنلندا","Albania":"ألبانيا","Bosnia and Herzegovina":"البوسنة والهرسك","Bosnia-Herzegovina":"البوسنة والهرسك",
    "Montenegro":"الجبل الأسود","North Macedonia":"مقدونيا الشمالية","Slovenia":"سلوفينيا","Kosovo":"كوسوفو","Armenia":"أرمينيا","Georgia":"جورجيا",
    "Azerbaijan":"أذربيجان","Kazakhstan":"كازاخستان","Israel":"إسرائيل","Cyprus":"قبرص","Malta":"مالطا","Luxembourg":"لوكسمبورج","Estonia":"إستونيا",
    "Latvia":"لاتفيا","Lithuania":"ليتوانيا","Moldova":"مولدوفا","Belarus":"بيلاروسيا","Andorra":"أندورا","San Marino":"سان مارينو","Gibraltar":"جبل طارق",
    "Faroe Islands":"جزر فارو",
    "Brazil":"البرازيل","Argentina":"الأرجنتين","Uruguay":"أوروجواي","Colombia":"كولومبيا","Chile":"تشيلي","Peru":"بيرو","Ecuador":"الإكوادور",
    "Paraguay":"باراجواي","Bolivia":"بوليفيا","Venezuela":"فنزويلا","Mexico":"المكسيك","United States":"أمريكا","USA":"أمريكا","Canada":"كندا",
    "Costa Rica":"كوستاريكا","Panama":"بنما","Honduras":"هندوراس","Guatemala":"جواتيمالا","El Salvador":"السلفادور","Jamaica":"جامايكا","Haiti":"هايتي",
    "Trinidad and Tobago":"ترينيداد وتوباجو","Cuba":"كوبا","Dominican Republic":"الدومينيكان","Curacao":"كوراساو","Curaçao":"كوراساو","Suriname":"سورينام",
    "Guyana":"جيانا","Nicaragua":"نيكاراجوا","Belize":"بليز","Puerto Rico":"بورتوريكو",
    "Japan":"اليابان","South Korea":"كوريا الجنوبية","Korea Republic":"كوريا الجنوبية","North Korea":"كوريا الشمالية","Korea DPR":"كوريا الشمالية",
    "Iran":"إيران","IR Iran":"إيران","Saudi Arabia":"السعودية","Qatar":"قطر","United Arab Emirates":"الإمارات","UAE":"الإمارات","Iraq":"العراق",
    "Syria":"سوريا","Lebanon":"لبنان","Jordan":"الأردن","Palestine":"فلسطين","Kuwait":"الكويت","Bahrain":"البحرين","Oman":"عمان","Yemen":"اليمن",
    "Uzbekistan":"أوزبكستان","Australia":"أستراليا","New Zealand":"نيوزيلندا","China":"الصين","India":"الهند","Indonesia":"إندونيسيا","Thailand":"تايلاند",
    "Vietnam":"فيتنام","Malaysia":"ماليزيا","Singapore":"سنغافورة","Philippines":"الفلبين","Tajikistan":"طاجيكستان","Turkmenistan":"تركمانستان",
    "Kyrgyzstan":"قيرغيزستان","Afghanistan":"أفغانستان","Myanmar":"ميانمار","Cambodia":"كمبوديا","Laos":"لاوس","Mongolia":"منغوليا","Hong Kong":"هونج كونج",
    "Chinese Taipei":"تايبيه الصينية","Bangladesh":"بنغلاديش","Pakistan":"باكستان","Nepal":"نيبال","Sri Lanka":"سريلانكا","Maldives":"المالديف",
    "Bhutan":"بوتان","Brunei":"بروناي","Guam":"جوام","Fiji":"فيجي","Papua New Guinea":"بابوا غينيا الجديدة","Tahiti":"تاهيتي","Solomon Islands":"جزر سليمان","Vanuatu":"فانواتو","Samoa":"ساموا"
  };
  (function(){ [AR_RAW2, AR_RAW3, AR_RAW4].forEach(function(o){ for (var k in o) if (o.hasOwnProperty(k) && !AR_RAW[k]) AR_RAW[k] = o[k]; }); })();

  var AR_MAP = {};
  function foldAcc(s){ s = String(s == null ? "" : s); return s.normalize ? s.normalize("NFD").replace(/[\u0300-\u036f]/g, "") : s; }
  function nk(s){
    return foldAcc(s).toLowerCase()
      .replace(/[øØ]/g,"o").replace(/[æÆ]/g,"ae").replace(/[åÅ]/g,"a").replace(/[đĐ]/g,"d").replace(/[łŁ]/g,"l").replace(/ß/g,"ss")
      .replace(/&/g," and ").replace(/[’'`´.]/g,"").replace(/[^a-z0-9\u0600-\u06FF]+/g," ").replace(/\s+/g," ").trim();
  }
  for (var _ak in AR_RAW) if (AR_RAW.hasOwnProperty(_ak)) AR_MAP[nk(_ak)] = AR_RAW[_ak];

  var DROPW = /^(fc|sc|cf|afc|ac|club|calcio|cd|ca|as|us|ss|cs|kf|sk|fk|nk|sv|vfl|vfb|tsv|fsv|bk|if|aik|the|team|reserves|academy)$/;
  function coreName(s){ return nk(s).split(" ").filter(function(w){ return w && !DROPW.test(w); }).join(" "); }

  var WORD_AR = {united:"يونايتد",city:"سيتي",town:"تاون",rovers:"روفرز",wanderers:"واندررز",athletic:"أتلتيك",athletico:"أتلتيكو",albion:"ألبيون",county:"كاونتي",
    forest:"فورست",hotspur:"هوتسبر",palace:"بالاس",villa:"فيلا",north:"نورث",south:"ساوث",east:"إيست",west:"ويست",real:"ريال",sporting:"سبورتينج",
    sport:"سبورت",sports:"سبورتس",club:"كلوب",olympic:"أولمبيك",olympique:"أولمبيك",union:"يونيون",universidad:"يونيفرسيداد",deportivo:"ديبورتيفو",
    atletico:"أتلتيكو",racing:"راسينج",inter:"إنتر",internacional:"إنترناسيونال",juniors:"جونيورز",junior:"جونيور",de:"دي",du:"دو",del:"ديل",da:"دا",
    dos:"دوس",das:"داس",do:"دو",la:"لا",le:"لو",les:"ليه",el:"إل",al:"ال",and:"اند",of:"أوف",st:"سانت",saint:"سانت",sankt:"سانكت",san:"سان",
    santa:"سانتا",sao:"ساو",borussia:"بوروسيا",dynamo:"دينامو",dinamo:"دينامو",spartak:"سبارتاك",sparta:"سبارتا",slavia:"سلافيا",rapid:"رابيد",
    red:"ريد",star:"ستار",stars:"ستارز",white:"وايت",black:"بلاك",blue:"بلو",green:"جرين",golden:"جولدن",royal:"رويال",kings:"كينجز",young:"يونج",
    africa:"أفريقيا",africain:"أفريكان",esperance:"الترجي",township:"تاونشيب",bayers:"بايرز",lions:"لاينز",eagles:"إيجلز",warriors:"ووريورز"};
  var DIGS = [["tch","تش"],["sch","ش"],["sh","ش"],["ch","تش"],["kh","خ"],["gh","غ"],["th","ث"],["dh","ذ"],["ph","ف"],["ck","ك"],["qu","كو"],
    ["oo","و"],["ee","ي"],["ea","يا"],["ou","و"],["ow","و"],["ai","اي"],["ay","اي"],["ey","ي"],["ei","ي"],["au","او"],["aw","او"],["ie","ي"],["oa","و"],["ue","و"],["ui","و"]];
  var LET = {a:"ا",b:"ب",c:"ك",d:"د",e:"",f:"ف",g:"ج",h:"ه",i:"ي",j:"ج",k:"ك",l:"ل",m:"م",n:"ن",o:"و",p:"ب",q:"ق",r:"ر",s:"س",t:"ت",u:"و",v:"ف",w:"و",x:"كس",y:"ي",z:"ز"};
  function translitWord(w){
    var s = String(w || "").toLowerCase().replace(/[^a-z]/g, "");
    if (!s) return "";
    var out = "", i = 0;
    while (i < s.length){
      var hit = false;
      for (var j = 0; j < DIGS.length; j++){ var d = DIGS[j][0]; if (s.substr(i, d.length) === d){ out += DIGS[j][1]; i += d.length; hit = true; break; } }
      if (hit) continue;
      out += (LET[s.charAt(i)] || ""); i++;
    }
    out = out.replace(/اا+/g,"ا").replace(/يي+/g,"ي").replace(/وو+/g,"و").replace(/هه+/g,"ه");
    out = out.replace(/^لل/, "ل").replace(/^أا/, "أ");
    if (/^[aeiou]/.test(s)) out = out.replace(/^ا/,"أ").replace(/^و/,"أو").replace(/^ي/,"إي");
    return out || w;
  }
  function translit(s){
    return String(s || "").split(/\s+/).map(function(w){
      var k = nk(w);
      if (WORD_AR[k]) return WORD_AR[k];
      if (DROPW.test(k)) return "";
      return translitWord(w);
    }).filter(Boolean).join(" ").replace(/(^|\s)ال\s+/g, "$1ال").replace(/\s+/g," ").trim();
  }
  function arName(n){
    var s = String(n == null ? "" : n).trim();
    if (!s) return "";
    if (/[\u0600-\u06FF]/.test(s)) return s;
    var k = nk(s), v = AR_MAP[k];
    if (v) return v;
    var c = coreName(s);
    if (c && AR_MAP[c]) return AR_MAP[c];
    var alt = c.replace(/^(al|el) /, "");
    if (alt && alt !== c && AR_MAP[alt]) return AR_MAP[alt];
    var w2 = c.replace(/\s+(sc|fc|cf|ac|club|afc|cd)$/, "");
    if (w2 && w2 !== c && AR_MAP[w2]) return AR_MAP[w2];
    return translit(s);
  }
  function tn(n){ return arName(n); }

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
  function arNum(n){ return Number(n).toLocaleString("ar-EG"); }
  function watchFor(e){
    var o = OFFICIAL[e.li];
    if (o) return o;
    var m = /^e(\d+)$/.exec(String(e.id||""));
    if (m) return { name:"ESPN", url:"https://www.espn.com/soccer/match/_/gameId/"+m[1] };
    return { name:"ESPN", url:"https://www.espn.com/soccer/" };
  }
  function seatKey(e){ return footballDay(e.t)+"|"+tn(e.home)+" × "+tn(e.away); }
  function loadSeats(force){
    if (!force && seatStamp && Date.now()-seatStamp < 60000) return Promise.resolve(seatCounts);
    return fetch(SEATS_URL+"&_="+Math.floor(Date.now()/60000), {cache:"no-store"})
      .then(function(r){ if(!r.ok) throw new Error(r.status); return r.json(); })
      .then(function(j){ seatCounts = (j && j.ok && j.counts) ? j.counts : null; seatStamp = Date.now(); return seatCounts; })
      .catch(function(){ seatCounts = null; seatStamp = Date.now(); return null; });
  }
  function seatsLeft(e){
    if (!seatCounts) return null;
    var used = Number(seatCounts[seatKey(e)] || 0);
    return Math.max(0, SEATS_PER_MATCH - used);
  }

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
    var rb = document.getElementById("matchesAnchor") || document.getElementById("openReservationBtn");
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
      '<p class="text-[11px] text-center mt-4 leading-5" style="color:#c2b3a5">احجز مكانك قدام الشاشة من زر "احجز مكان" • الأماكن محدودة: '+arNum(SEATS_PER_MATCH)+' مكان لكل ماتش • "شاهد رسميًا" بيفتح المصدر الرسمي للمسابقة • الحجز بيتأكد بعد رد الفرع على واتساب</p>' +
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
    loadSeats(false);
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
      var left = seatsLeft(e), full = left !== null && left <= 0, side = '';
      if (!done) {
        side += full
          ? '<span class="block shrink-0 rounded-xl px-2 py-2 text-center text-xs font-bold" style="background:#3a2a20;color:#e7c9b8">اكتمل العدد</span>'
          : '<button type="button" data-book="'+esc(e.id)+'" class="block w-full shrink-0 rounded-xl bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-2 py-2">احجز مكان</button>';
        side += '<span class="block text-[10px] text-center mt-1" style="color:'+(full?'#f87171':'#9ec99a')+'">'+(left!==null ? 'متبقي '+arNum(left)+' من '+arNum(SEATS_PER_MATCH) : arNum(SEATS_PER_MATCH)+' مكان')+'</span>';
        var w = watchFor(e);
        side += '<a href="'+esc(w.url)+'" target="_blank" rel="noopener noreferrer" title="المصدر الرسمي: '+esc(w.name)+'" class="block shrink-0 rounded-xl text-center text-[11px] font-bold px-2 py-1.5 mt-1" style="background:#302217;color:#fdba74;border:1px solid #4a3729">شاهد رسميًا ↗</a>';
      }
      html += '<div class="rounded-xl p-3 flex items-center gap-2" style="background:#18120e;border:1px solid #4a3729">' +
        '<div class="flex-1 min-w-0"><div class="flex items-center justify-between gap-2 text-sm font-bold"><span class="truncate">'+esc(tn(e.home))+'</span><span class="text-center shrink-0 flex flex-col items-center">'+mid+badge+'</span><span class="truncate text-left">'+esc(tn(e.away))+'</span></div></div>' +
        '<div class="shrink-0 w-[104px]">' + side + '</div></div>';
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
    Promise.all([load(force).catch(function(){ return null; }), loadSeats(force)])
      .then(function(){ render(); updateBadge(); })
      .catch(function(){ if(!cache.events) render(true); });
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
    var g = f.elements.guests, left = seatsLeft(e);
    if (g) {
      var cap = left !== null ? Math.max(1, Math.min(SEATS_MAX_BOOKING, left)) : SEATS_MAX_BOOKING;
      g.max = String(cap); g.value = ""; g.placeholder = "من 1 إلى " + arNum(cap);
      var lab = g.closest("label");
      if (lab && lab.firstChild && lab.firstChild.nodeType === 3) lab.firstChild.nodeValue = "عدد الأماكن ";
      g.focus();
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ensureUI); else ensureUI();
})();
