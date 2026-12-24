"""Head-to-head history for the Matchup page: every EuroLeague game (all phases: regular season,
Top 16, play-in, playoffs, Final Four) from 2000-01 up to last season, from the EuroLeague API.
Writes data/h2h.json: [date, season, phase, round, homeCode, awayCode, hs, as].
The current season is left out: the hub's own results cover it.
    python3 scripts/update_h2h.py            (run from GitHub Actions)"""
import json, os, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api-live.euroleague.net/v2/competitions/E/seasons/E{y}/games"
CUR = int(os.environ.get("EL_SEASON", "E2026")[1:])


def get(url, tries=4):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 euroleague-hub", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            if i == tries - 1:
                print("  gave up", url, e); return []
            time.sleep(3 * (i + 1))


rows, first = [], None
for y in range(2000, CUR):
    d = get(API.format(y=y))
    d = d.get("data", d) if isinstance(d, dict) else d
    n = 0
    for g in d or []:
        if not g.get("played"):
            continue
        h, a = g.get("local") or {}, g.get("road") or {}
        hs, as_ = h.get("score"), a.get("score")
        if hs is None or as_ is None:
            continue
        rows.append([(g.get("localDate") or g.get("utcDate") or "")[:10], f"{y}-{str(y+1)[2:]}",
                     (g.get("phaseType") or {}).get("code", "RS"), g.get("round"),
                     h["club"]["code"], a["club"]["code"], int(hs), int(as_)])
        n += 1
    if n and first is None:
        first = y
    print(f"E{y}: {n} games")
rows.sort()
json.dump({"from": f"{first}-{str(first+1)[2:]}", "through": f"{CUR-1}-{str(CUR)[2:]}", "source": "EuroLeague",
           "fields": ["date", "season", "phase", "round", "home", "away", "hs", "as"], "games": rows},
          open(os.path.join(ROOT, "data", "h2h.json"), "w"), separators=(",", ":"))
print(len(rows), "games")
import lines          # closing lines go back in as two extra columns
lines.fold(); lines.put()
