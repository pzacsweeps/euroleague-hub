"""Head coaches (official feed) -> data/coaches.json.      python3 scripts/update_coaches.py   (run from GitHub Actions)"""
import json, os, sys, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from update_data import get, name_fmt, ROOT, SEASON
hub = json.load(open(os.path.join(ROOT, "data", "hub.json")))
CO = os.path.join(ROOT, "data", "coaches.json")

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
