"""Advanced season numbers and shooting by distance -> data/advanced.json.
Box score rates come from data/hub.json, shot positions from the official feed (one request per game, kept in data/shots.json).
    python3 scripts/update_advanced.py [--build]     (run from GitHub Actions)"""
import json, math, os, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); from update_data import ROOT, SEASON
hub = json.load(open(os.path.join(ROOT, "data", "hub.json"))); SF = os.path.join(ROOT, "data", "shots.json")
ZN = ["At the rim, up to 1.5 m", "1.5-4 m", "4 m to the 3 point line", "All 3 pointers", "Corner 3 pointers"]


def ranked(ids, cats, quals):
    """cats = [name, format, better when high 1 / low -1 / neither 0, value(id)[, extra condition]] -> {id: [[value, rank, out of], ...]}; only the players in quals get a rank"""
    val = {i: [f[3](i) for f in cats] for i in ids}; out = {i: [] for i in ids}
    for k, f in enumerate(cats):
        cond = f[4] if len(f) > 4 else lambda i: True
        pool = [(val[i][k]) for i in ids if i in quals and val[i][k] is not None and cond(i)]
        for i in ids:
            v = val[i][k]; ok = i in quals and v is not None and cond(i)
            out[i].append([None if v is None else round(v, 3), 1 + sum((x - v) * (f[2] or 1) > 1e-9 for x in pool) if ok else None, len(pool) if ok else None])
    return out


def points(g):
    """{player: [tries and makes by zone ..., tries, distance sum in m, makes on fast breaks, after offensive rebounds, after turnovers, dunks and layups]}"""
    for i in range(3):
        try: R = json.loads(urllib.request.urlopen(urllib.request.Request(f"https://live.euroleague.net/api/Points?gamecode={g}&seasoncode={SEASON}", headers={"User-Agent": "euroleague-hub"}), timeout=30).read())["Rows"]; break
        except Exception as e: print("  retry", g, e); time.sleep(4 * (i + 1)); R = None
    if not R: return None
    out = {}
    for r in R:
        a = r["ID_ACTION"].strip()
        if a[:3] not in ("2FG", "3FG", "LAY", "DUN"): continue
        made = a.endswith("M") or a in ("DUNK", "LAYUPMD"); x, y = r["COORD_X"], r["COORD_Y"]; d = math.hypot(x, y) / 100; o = out.setdefault(r["ID_PLAYER"].strip().lstrip("P"), [0] * 15)
        z = [3] + ([4] if abs(x) >= 630 and y <= 145 else []) if a[0] == "3" else [0 if d <= 1.5 else 1 if d <= 4 else 2]
        for k in z: o[2 * k] += 1; o[2 * k + 1] += made
        o[10] += 1; o[11] = round(o[11] + d, 2)
        for k, f in enumerate(("FASTBREAK", "SECOND_CHANCE", "POINTS_OFF_TURNOVER")): o[12 + k] += r["POINTS"] if r[f] == "1" else 0
    return out


raw = json.load(open(SF)) if os.path.exists(SF) else {}
if raw.get("season") != SEASON: raw = {"season": SEASON, "games": {}}
if "--build" not in sys.argv:
    todo = [str(g["code"]) for g in hub["games"] if g["played"] and str(g["code"]) not in raw["games"]]; print(len(todo), "games to read")
    for g in todo:
        r = points(g)
        if r: raw["games"][g] = r
        time.sleep(.2)
    json.dump(raw, open(SF, "w"), separators=(",", ":"))

F = {k: n for n, k in enumerate(hub["logFields"])}; K = ["min", "pts", "reb", "oreb", "ast", "stl", "blk", "tov", "fgm", "fga", "fg3m", "fg3a", "ftm", "fta", "pf", "pir"]
S, TM, OP, gt = {}, {}, {}, {}
for r in hub["log"]:
    g = gt.setdefault((r[F["game"]], r[F["team"]]), dict.fromkeys(K, 0))
    for k in K: g[k] += r[F[k]] or 0
for r in hub["log"]:
    i = r[F["id"]]; s = S.setdefault(i, dict.fromkeys(K + ["g", "dd"], 0)); s["g"] += 1; s["dd"] += sum((r[F[k]] or 0) >= 10 for k in ("pts", "reb", "ast", "stl", "blk")) >= 2
    for k in K: s[k] += r[F[k]] or 0
    for D, t in ((TM, r[F["team"]]), (OP, r[F["opp"]])):
        z = D.setdefault(i, dict.fromkeys(K, 0)); q = gt.get((r[F["game"]], t))
        if q:
            for k in K: z[k] += q[k]
SH = {}
for g in raw["games"].values():
    for i, o in g.items():
        t = SH.setdefault(i, [0] * 15)
        for k, v in enumerate(o): t[k] += v
norm = lambda i: str(i).lstrip("P").lstrip("0"); SH = {norm(i): v for i, v in SH.items()}
top = max(s["g"] for s in S.values()); quals = {i for i, s in S.items() if s["min"] >= 10 * top}
d = lambda a, b, m=100: m * a / b if b and b > 0 else None
part = lambda i: S[i]["min"] / (TM[i]["min"] / 5) if TM[i]["min"] else 0
use = lambda x: x["fga"] + .44 * x["fta"] + x["tov"]; dr = lambda x: x["reb"] - x["oreb"]
ADV = [("PIR per 40 minutes", "1", 1, lambda i: d(S[i]["pir"], S[i]["min"], 40)), ("True shooting %", "%", 1, lambda i: d(S[i]["pts"], 2 * (S[i]["fga"] + .44 * S[i]["fta"]))), ("Usage %", "%", 1, lambda i: d(use(S[i]), part(i) * use(TM[i]))),
    ("Points per play used", "2", 1, lambda i: d(S[i]["pts"], use(S[i]), 1)), ("Share of team points", "%", 1, lambda i: d(S[i]["pts"], TM[i]["pts"])), ("Game score", "1", 1, lambda i: (S[i]["pts"] + .4 * S[i]["fgm"] - .7 * S[i]["fga"] - .4 * (S[i]["fta"] - S[i]["ftm"]) + .7 * S[i]["oreb"] + .3 * dr(S[i]) + S[i]["stl"] + .7 * S[i]["ast"] + .7 * S[i]["blk"] - .4 * S[i]["pf"] - S[i]["tov"]) / S[i]["g"]),
    ("Assist %", "%", 1, lambda i: d(S[i]["ast"], part(i) * TM[i]["fgm"] - S[i]["fgm"])), ("Assists per turnover", "1", 1, lambda i: d(S[i]["ast"], S[i]["tov"], 1)), ("Turnover %", "%", -1, lambda i: d(S[i]["tov"], use(S[i]))),
    ("Rebound %", "%", 1, lambda i: d(S[i]["reb"], part(i) * (TM[i]["reb"] + OP[i]["reb"]))), ("Offensive rebound %", "%", 1, lambda i: d(S[i]["oreb"], part(i) * (TM[i]["oreb"] + dr(OP[i])))), ("Defensive rebound %", "%", 1, lambda i: d(dr(S[i]), part(i) * (dr(TM[i]) + OP[i]["oreb"]))),
    ("Steals per 40 minutes", "1", 1, lambda i: d(S[i]["stl"], S[i]["min"], 40)), ("Block %", "%", 1, lambda i: d(S[i]["blk"], part(i) * (OP[i]["fga"] - OP[i]["fg3a"]))), ("Fouls per 40 minutes", "1", -1, lambda i: d(S[i]["pf"], S[i]["min"], 40)), ("Double doubles", "0", 1, lambda i: S[i]["dd"])]
h = lambda i: SH.get(norm(i)) or [0] * 15
SHO = [("Effective field goal %", "%", 1, lambda i: d(S[i]["fgm"] + .5 * S[i]["fg3m"], S[i]["fga"])), ("True shooting %", "%", 1, lambda i: d(S[i]["pts"], 2 * (S[i]["fga"] + .44 * S[i]["fta"]))), ("Average shot distance, metres", "1", 0, lambda i: d(h(i)[11], h(i)[10], 1)), ("3 pointers, share of shots", "%", 0, lambda i: d(S[i]["fg3a"], S[i]["fga"])),
    ("Free throws per 100 shots", "1", 1, lambda i: d(S[i]["fta"], S[i]["fga"])), ("Points per shot", "2", 1, lambda i: d(S[i]["pts"] - S[i]["ftm"], S[i]["fga"], 1)), ("Points on fast breaks", "0", 0, lambda i: h(i)[12]), ("Second chance points", "0", 0, lambda i: h(i)[13]), ("Points after turnovers", "0", 0, lambda i: h(i)[14])]
Z = [(n, "%", 1, (lambda k: lambda i: d(h(i)[2 * k + 1], h(i)[2 * k]))(k), (lambda k, m: lambda i: h(i)[2 * k] >= m * top)(k, m)) for k, (n, m) in enumerate(zip(ZN, (1, .5, .5, 1.5, .4)))]
r1, r2, rz = ranked(S, ADV, quals), ranked(S, SHO, quals), ranked(S, Z, quals)
out = {i: {"adv": r1[i], "shoot": r2[i], "zones": [[None if not h(i)[10] else round(100 * h(i)[2 * k] / h(i)[10], 1), *rz[i][k]] for k in range(len(ZN))]} for i in S}
f = os.path.join(ROOT, "data", "advanced.json"); json.dump({"cats": {"adv": [c[:3] for c in ADV], "shoot": [c[:3] for c in SHO], "zones": ZN}, "players": out}, open(f, "w"), separators=(",", ":"))
hit = sum(1 for i in S if h(i)[10] == S[i]["fga"]); print("advanced:", len(out), "players", len(quals), "ranked,", hit, "with the same number of shots as in the box scores,", os.path.getsize(f) // 1024, "KB")
