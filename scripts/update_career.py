"""Past EuroLeague seasons of every player (all games of the season, totals) -> data/career.json, and the head coaches -> data/coaches.json.
Past seasons do not change: they are only read again when a player is not in the file yet.
    python3 scripts/update_career.py [--all]     (run from GitHub Actions)"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from update_data import get, name_fmt, ROOT, SEASON
hub = json.load(open(os.path.join(ROOT, "data", "hub.json"))); NOW = int(SEASON[1:]); FIRST = 2007
F = ["year", "team", "gp", "gs", "min", "pts", "reb", "oreb", "ast", "stl", "blk", "tov", "pf", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pir"]
OUT = os.path.join(ROOT, "data", "career.json"); CO = os.path.join(ROOT, "data", "coaches.json")

coach = {}; kinds = {}
for c in sorted(hub["teams"]):
    try: d = get(f"/v2/competitions/E/seasons/{SEASON}/clubs/{c}/people")
    except Exception as e: print("  no people", c, e); continue
    for x in (d.get("data", d) if isinstance(d, dict) else d) or []:
        kinds[(x.get("type"), x.get("typeName"))] = kinds.get((x.get("type"), x.get("typeName")), 0) + 1
        if str(x.get("typeName") or "").lower() in ("coach", "head coach") and x.get("active", True) is not False:
            if c not in coach or (x.get("startDate") or "") >= coach[c][1]: coach[c] = (name_fmt(x["person"]["name"]), x.get("startDate") or "")
print(kinds); print(len(coach), "coaches", coach)
if len(coach) > 15: json.dump({k: v[0] for k, v in coach.items()}, open(CO, "w"), ensure_ascii=False, indent=0)

old = json.load(open(OUT)) if os.path.exists(OUT) and "--all" not in sys.argv else {}
P = old.get("players", {}) if old.get("before") == NOW else {}
ids = {p["id"] for p in hub["players"]}; bare = {i.lstrip("P").lstrip("0"): i for i in ids}
if ids - set(P):
    P = {i: [] for i in ids}
    for y in range(FIRST, NOW):
        d = get(f"/v3/competitions/E/statistics/players/traditional?seasonMode=Single&seasonCode=E{y}&statisticMode=Accumulated&limit=1000")
        l = d.get("players", []); n = 0
        if y == NOW - 1 and l: print(l[0])
        for x in l:
            i = bare.get(str(x["player"]["code"]).strip().lstrip("P").lstrip("0"))
            if not i or not x.get("gamesPlayed"): continue
            t = x["player"].get("team") or {}; v = lambda k: round(x[k] or 0)
            P[i].append([y + 1, t.get("tvCodes") or t.get("code") or "", v("gamesPlayed"), v("gamesStarted"), v("minutesPlayed"), v("pointsScored"), v("totalRebounds"), v("offensiveRebounds"), v("assists"), v("steals"), v("blocks"), v("turnovers"), v("foulsCommited"),
                         v("twoPointersMade") + v("threePointersMade"), v("twoPointersAttempted") + v("threePointersAttempted"), v("threePointersMade"), v("threePointersAttempted"), v("freeThrowsMade"), v("freeThrowsAttempted"), v("pir")]); n += 1
        print(y, len(l), "players,", n, "of them here"); time.sleep(.5)
    json.dump({"before": NOW, "f": F, "players": P}, open(OUT, "w"), separators=(",", ":"))
print(len(P), "players", sum(map(len, P.values())), "seasons", os.path.getsize(OUT) // 1024 if os.path.exists(OUT) else 0, "KB")
