"""Closing handicap and total (Pinnacle, minutes before tip-off) of this season's EuroLeague games, from the
public record at github.com/oddsoreven/oddsoreven. A game is only taken if its final score matches ours.
    python3 scripts/update_lines.py             (home team's side: -5.5 = home favoured by 5.5)"""
import json, os, urllib.error, urllib.request
import lines as L

hub = json.load(open(os.path.join(L.ROOT, "data", "hub.json")))
URL = "https://raw.githubusercontent.com/oddsoreven/oddsoreven/HEAD/data/euroleague/{s}/R{r:02d}/grades.json"
DAY = lambda g: (g.get("local") or g.get("day") or g["utc"])[:10]
now = L.current(hub["games"], DAY)
todo = {}
for g in hub["games"]:
    if g.get("played") and None in now.get(str(g["code"]), [None])[:2]:
        todo.setdefault(g["round"], []).append(g)
new = 0
for r in sorted(todo):
    try:
        with urllib.request.urlopen(URL.format(s=hub["season"], r=r), timeout=30) as f:
            d = json.load(f)
    except (urllib.error.URLError, ValueError, TimeoutError) as e:
        if getattr(e, "code", 0) != 404:
            print(f"  round {r}: {e}")
        continue
    for g in todo[r]:
        x = d.get(f"{hub['season']}-R{r:02d}-{g['home']}-{g['away']}") or {}
        f = x.get("final") or {}
        if (f.get("home"), f.get("away")) != (g["hs"], g["as"]):
            continue
        v = L.ok((x.get("close") or {}).get("line"), (x.get("total_close") or {}).get("line"), 120, 230)
        if v != [None, None] and v != now.get(str(g["code"]), [None, None])[:2]:
            now[str(g["code"])] = v + [DAY(g), g["home"], g["away"]]; new += 1
L.save(L.NOW, now)
print(f"{new} new, {len(now)} stored")
