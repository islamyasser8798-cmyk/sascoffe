#!/usr/bin/env python3
"""Builds matches.json for the SASCOFFE site (runs in GitHub Actions, no API key).
Sources: ESPN public scoreboard (Europe, CAF, internationals, cups) + TheSportsDB (Egyptian Premier League)."""
import json, urllib.request, datetime, sys

ESPN = "https://site.api.espn.com/apis/site/v2/sports/soccer/all/scoreboard?limit=400&dates="
TSDB = "https://www.thesportsdb.com/api/v1/json/123/eventsday.php?l=4829&d="

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "sascoffe-matches/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)

now = datetime.datetime.now(datetime.timezone.utc)
cairo_today = (now + datetime.timedelta(hours=2)).date()  # Cairo is UTC+2 (+3 in summer); window is padded anyway
days = [cairo_today + datetime.timedelta(days=i) for i in (-1, 0, 1, 2, 3)]
events, seen, ok = [], set(), 0
for d in days:
    try:
        for e in get(ESPN + d.strftime("%Y%m%d")).get("events", []):
            c = e["competitions"][0]
            h = [x for x in c["competitors"] if x["homeAway"] == "home"][0]
            a = [x for x in c["competitors"] if x["homeAway"] == "away"][0]
            k = "e" + e["id"]
            if k in seen: continue
            seen.add(k)
            events.append({"id": k, "t": e["date"], "note": c.get("altGameNote", ""), "home": h["team"]["displayName"], "away": a["team"]["displayName"],
                           "hs": h.get("score"), "as": a.get("score"), "state": c["status"]["type"]["state"], "clock": c["status"].get("displayClock", "")})
        ok += 1
    except Exception as ex:
        print("espn fail", d, ex, file=sys.stderr)
    try:
        for e in get(TSDB + d.isoformat()).get("events") or []:
            if not e.get("strTimestamp") or e.get("strPostponed") == "yes": continue
            st = str(e.get("strStatus") or "")
            state = "post" if any(s in st for s in ("FT", "AET", "PEN")) else ("pre" if (not st or "NS" in st or "TBD" in st) else "in")
            k = "t" + e["idEvent"]
            if k in seen: continue
            seen.add(k)
            events.append({"id": k, "t": e["strTimestamp"] + "Z", "note": "Egyptian Premier League", "home": e["strHomeTeam"], "away": e["strAwayTeam"],
                           "hs": e.get("intHomeScore"), "as": e.get("intAwayScore"), "state": state, "clock": ""})
        ok += 1
    except Exception as ex:
        print("tsdb fail", d, ex, file=sys.stderr)
if ok == 0:
    sys.exit("all sources failed; keeping the old file")
# keep only what the site can use (drops lower leagues, women, youth) to keep the file small
import re
KEEP = re.compile(r"Egyptian|CAF Champions|CAF Confederation|Africa Cup|FIFA World Cup|UEFA Champions|Europa League|Conference League|Nations League|International Friendly|^English Premier League$|^LALIGA$|^Serie A$|^Bundesliga$|^Ligue 1$|^Saudi Pro League$|Copa del Rey|FA Cup|Carabao|Coppa Italia|German Cup|Coupe de France", re.I)
BAD = re.compile(r"Women|U-1\d|U-2\d|NCAA|Youth|Reserve|WWCQ|Club Friendly|(First|Second|Third|Fourth|Fifth|Sixth|Seventh|Eighth) Round|Preliminary", re.I)
events = [e for e in events if KEEP.search(e["note"]) and (not BAD.search(e["note"]) or e["note"].startswith("CAF"))]
events.sort(key=lambda e: e["t"])
out = {"generated": now.strftime("%Y-%m-%dT%H:%M:%SZ"), "events": events}
with open("matches.json", "w", encoding="utf-8") as f:
    json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
print("events:", len(events))
