"""Advanced season numbers and shot positions from the official feed -> data/advanced.json."""
import json, os, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from update_data import get, ROOT, SEASON
for k in ("advanced", "misc", "scoring"):
    try:
        d = get(f"/v3/competitions/E/statistics/players/{k}?seasonMode=Single&seasonCode={SEASON}&statisticMode=PerGame&limit=1000", 2); print(k, d.get("total"), len(d["players"]), d["players"][0])
    except Exception as e: print(k, e)
for g in (1, 150):
    r = json.loads(urllib.request.urlopen(urllib.request.Request(f"https://live.euroleague.net/api/Points?gamecode={g}&seasoncode={SEASON}", headers={"User-Agent": "euroleague-hub"}), timeout=30).read())
    print(g, len(r["Rows"]), r["Rows"][:3], sorted({x.get("ZONE") for x in r["Rows"]}), sorted({x.get("ID_ACTION") for x in r["Rows"]}))
