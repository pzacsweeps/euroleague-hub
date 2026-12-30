"""Who plays where. Asked with every run, works only from one month before the season starts until it ends:
  transfers.json  once a week (Monday from 7:00 UK time, or as soon as possible after): the moves of the last 12 weeks
  roster.json     once a day (from 7:00): the club of every player now, so that lineups and player pages follow a move at once
python3 transfers.py nba|nfl|euroleague|soccer [--force]
Sources: ESPN transactions and rosters (NBA, NFL; rosters of soccer too), the league's own registrations (EuroLeague), soccernews.com (soccer).
{"wk": ISO week of the last update, "upd": day, "m": [...]}; NBA and NFL: [day, team, kind, text, practice squad 0/1]; EuroLeague and soccer: [day, player, position, from, to, fee, league, from-key, to-key].
roster.json {"day", "p": {player id: [team, day since when, if known]}, "left": {player id: day}}; NFL {"day", "p": [[ESPN id, name, position, team, practice squad 0/1, since]]}"""
import datetime as dt, html, json, os, re, sys, time, urllib.request
from zoneinfo import ZoneInfo
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); WEEKS = 12
# one month before the first match - the last match (month, day)
SEASON = {"nfl": ((8, 9), (2, 16)), "nba": ((9, 20), (6, 22)), "euroleague": ((8, 24), (5, 31)), "soccer": ((7, 14), (6, 1))}
OUT = {"nfl": "data", "nba": "data", "euroleague": "data", "soccer": "state"}; LG = {"epl": "eng.1", "liga": "esp.1", "seriea": "ita.1", "bund": "ger.1", "ligue1": "fra.1"}; ES = "https://site.api.espn.com/apis/site/v2/sports/"


def get(u, raw=0):
    r = urllib.request.Request(u, headers={"User-Agent": "stats-hub/1.0 (+https://github.com/pzacsweeps)"}); b = urllib.request.urlopen(r, timeout=60).read().decode("utf8", "replace"); return b if raw else json.loads(b)


def inseason(k, d):
    a, b = SEASON[k]; x = (d.month, d.day); return x >= a or x <= b


def start(k, d):
    a = SEASON[k][0]; s = dt.date(d.year, *a); return max(s if s <= d else dt.date(d.year - 1, *a), d - dt.timedelta(weeks=WEEKS)).isoformat()


def due(k, now, old):
    d = now.date(); w = "%d-%02d" % d.isocalendar()[:2]
    return w if inseason(k, d) and old.get("wk") != w and not (d.weekday() == 0 and now.hour < 7 and old.get("m")) else None


KIND = [("trade", r"Acquired|Traded|Sent"), ("out", r"Waived|Released|Terminated|Cut|Bought|Renounced|Voided"), ("in", r"Signed|Re-signed|Claimed|Agreed|Added|Converted|Extended|Promoted")]


def espn(sport, lo):
    out, page = [], 1
    while page < 40:
        d = get(f"{ES}{sport}/transactions?limit=100&page={page}"); T = d.get("transactions", [])
        for t in T:
            day = t["date"][:10]; tm = (t.get("team") or {}).get("abbreviation")
            if day < lo or not tm: continue
            for x in re.split(r"(?<=[a-zI\d)])\.\s+(?=[A-Z][\w-]*(?:ed|nt|ut|ht)\b)", t["description"].strip()):
                x = x.strip().rstrip("."); k = next((k for k, r in KIND if re.match(rf"(?:{r})\b", x)), None)
                if k == "trade" and x.startswith("Sent") and not re.search(r"exchange|trade", x): k = None
                if not k or re.search(r"\b(coach|coordinator|general manager|president)\b", x, re.I): continue
                x += "." if re.search(r"\b(Jr|Sr)$", x) else ""
                out.append([day, tm, k, x, 1 if re.search(r"(?:from|to) (?:the|their|its) practice squad|practice squad contract", x) else 0])
        if not T or min(t["date"][:10] for t in T) < lo or page >= d.get("pageCount", 1): break
        page += 1; time.sleep(.5)
    S = set(); return [r for r in out if not (tuple(r) in S or S.add(tuple(r)))]


SMALL = {"FC", "BC", "CB", "KK", "AS", "SC", "BK", "NBA", "TCU", "LDLC", "ASVEL", "USA", "UCLA", "AEK", "PAOK", "CSKA", "JL", "MHP", "II", "SK", "SLUC", "UCAM", "CSP", "BBL", "TJ", "BH", "KC", "LA"}


def nice(s):
    s = re.sub(r"\s+", " ", re.sub(r"acquista biglietti|nba g ?-?league|g ?-?league", "", s or "", flags=re.I)).strip(" -")
    return " ".join(w if w in SMALL or not w.isupper() else "-".join(p.capitalize() for p in w.split("-")) for w in s.split())


def person(n):
    a, _, b = n.partition(","); return re.sub(r"\b(Mc)([a-z])", lambda m: m[1] + m[2].upper(), nice(f"{b.strip()} {a.strip()}"))


def words(s): return {w for w in re.findall(r"[a-z]+", re.sub(r"[^\x00-\x7f]", "", s.lower())) if len(w) > 3 and w not in ("basket", "basketball", "club", "tel", "istanbul", "team")}


def euroleague(lo, today):
    y = today.year - (today.month < 7); L = [x for x in get(f"https://api-live.euroleague.net/v2/competitions/E/seasons/E{y}/people?limit=3000")["data"] if x["type"] == "J"]
    I, O = [], []
    for x in L:
        c = x["club"]; row = dict(p=x["person"]["code"], n=person(x["person"]["name"]), pos=x.get("positionName") or "", c=c["code"], cn=c["abbreviatedName"] or c["name"], last=nice(x.get("lastTeam")))
        s, e = x["startDate"][:10], (x.get("endDate") or "9999")[:10]
        if s >= lo: I.append((s, row))
        if not x["active"] and lo <= e <= today.isoformat(): O.append((e, row))
    out, used = [], set()
    for d, r in I:
        m = next((i for i, (e, q) in enumerate(O) if i not in used and q["p"] == r["p"] and q["c"] != r["c"] and abs((dt.date.fromisoformat(e) - dt.date.fromisoformat(d)).days) <= 45), None)
        if m is not None: used.add(m); q = O[m][1]; out.append([d, r["n"], r["pos"], q["cn"], r["cn"], "", "", q["c"], r["c"]])
        elif not (words(r["last"]) & words(r["cn"])): out.append([d, r["n"], r["pos"], r["last"], r["cn"], "", "", "", r["c"]])
    return out + [[e, q["n"], q["pos"], q["cn"], "", "", "", q["c"], ""] for i, (e, q) in enumerate(O) if i not in used]


def soccer(lo):
    sys.path.insert(0, os.path.join(ROOT, "scripts"))
    txt = lambda s: html.unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]*>", " ", s))).strip(); out = []
    for lg, p in {"epl": "english-premier-league", "liga": "spanish-la-liga", "seriea": "italian-serie-a", "bund": "german-bundesliga", "ligue1": "french-ligue-1"}.items():
        s = get(f"https://www.soccernews.com/soccer-transfers/{p}-transfers/", 1); n = 0
        for r in re.findall(r'<tr class="sn-transfer-row">(.*?)</tr>', s, re.S):
            c = {k: v for k, v in re.findall(r'<td class="table-(\w+)"[^>]*>(.*?)</td>', r, re.S)}; m = re.match(r"(\d\d)-(\d\d)-(\d\d)", txt(c.get("when", "")))
            if not m: continue
            d = f"20{m[3]}-{m[2]}-{m[1]}"; pl, _, pos = c["player"].partition("<br"); fee = txt(c.get("price", ""))
            if d >= lo: out.append([d, txt(pl), txt("<br" + pos), txt(c["from"]), txt(c["to"]), "" if fee in ("Unknown", "-", "N/A") else fee, lg, "", ""]); n += 1
        print(lg, n); time.sleep(3)
    T = teams(); S = set(); res = []
    for r in out:
        a, b = known(r[3], T), known(r[4], T)
        if not (a or b) or a and a == b or tuple(r[:5]) in S or r[0] > (dt.date.today() + dt.timedelta(days=10)).isoformat(): continue
        S.add(tuple(r[:5])); m = re.match(r"([\d,.]+) EUR", r[5]); v = int(re.sub(r"\D", "", m[1])) if m else 0
        r[5] = "" if r[5] == "No amount" else (f"€{v / 1e6:.1f}m".replace(".0m", "m") if v >= 1e6 else f"€{v // 1000}k") if v else r[5]
        r[6], r[7], r[8] = (b or a)[0], a[1] if a else "", b[1] if b else ""; res.append(r)
    return res


def teams():
    """league, team row of the hub (short name, abbreviation, full name, id)"""
    return [(k, t) for k in LG for t in json.load(open(os.path.join(ROOT, "data", k + ".json")))["teams"]]


def known(n, T):
    """(league, id) of a club of the five leagues, or None: every word of the name has to belong to it"""
    from odds import AL, club, nk
    x = nk(n); x = AL.get(x, x); w = set(x.split()) - {"fc", "cf", "ac", "sc", "as", "afc", "sv", "tsg", "vfb", "vfl", "rc", "ogc", "aj", "ssc", "us", "losc", "rcd", "ud", "cd", "de", "calcio"}
    if not w: return None
    k, t = T[club(n, [t for _, t in T])]; own = set(nk(t[0]).split()) | set(nk(t[2]).split()) | set(nk(t[3]).split()); return (k, t[3]) if w <= own else None


# ---------- the club of every player now ----------
def rosters(k, old, today, gone):
    was = old.get("p") or {}; now = {}; bad = 0
    if k == "euroleague":
        y = int(today[:4]) - (today[5:7] < "07")
        for x in get(f"https://api-live.euroleague.net/v2/competitions/E/seasons/E{y}/people?limit=3000")["data"]:
            if x["type"] == "J" and x["active"]: now[x["person"]["code"]] = [x["club"]["code"], x["startDate"][:10]]
            elif x["type"] == "J" and x.get("endDate"): gone[x["person"]["code"]] = max(gone.get(x["person"]["code"], ""), x["endDate"][:10])
        for i in list(gone): i in now and gone.pop(i)
        return now if len(now) > 200 else None
    if k == "nfl":
        rows = []; prev = {r[0]: r for r in old.get("p") or []}
        for t in get(ES + "football/nfl/teams?limit=40")["sports"][0]["leagues"][0]["teams"]:
            t = t["team"]
            try: G = get(f"{ES}football/nfl/teams/{t['id']}/roster")["athletes"]
            except Exception as e: print("roster", t["displayName"], e); return None
            for g in G:
                for a in g["items"]:
                    n, p = a["fullName"], (a.get("position") or {}).get("abbreviation", ""); o = prev.get(a["id"]); rows.append([a["id"], n, p, t["displayName"], int(g.get("position") == "practiceSquad"), "" if not prev else o[5] if o and o[3] == t["displayName"] else today])
            time.sleep(.2)
        return rows if len(rows) > 1500 else None
    if k == "nba": S = [("basketball/nba", t["team"]["id"], t["team"]["abbreviation"]) for t in get(ES + "basketball/nba/teams?limit=40")["sports"][0]["leagues"][0]["teams"]]
    else:
        sys.path.insert(0, os.path.join(ROOT, "scripts")); from odds import club; S = []
        for lg, e in LG.items():
            T = json.load(open(os.path.join(ROOT, "data", lg + ".json")))["teams"]; E = [t["team"] for t in get(f"{ES}soccer/{e}/teams?limit=40")["sports"][0]["leagues"][0]["teams"]]; M = {t["id"]: T[club(t["displayName"], T)][3] for t in E}
            if len(set(M.values())) != len(T): print("clubs do not match", lg, sorted(set(t[3] for t in T) - set(M.values()))); return None
            S += [(f"soccer/{e}", i, x) for i, x in M.items()]
    for sp, i, key in S:
        try: A = get(f"{ES}{sp}/teams/{i}/roster").get("athletes", [])
        except Exception as e: print("roster", key, e); A = []
        if len(A) < 8: bad += 1; now.update({p: v for p, v in was.items() if v[0] == key and p not in now}); continue
        for a in A: o = was.get(a["id"]); now[a["id"]] = [key] if not was else (o if o and o[0] == key else [key, today])
        time.sleep(.2)
    print("rosters:", len(now), "players,", bad, "teams not read"); return now if bad < len(S) / 4 else None


def main(k, force):
    now = dt.datetime.now(ZoneInfo("Europe/London")); today = now.date().isoformat(); F = lambda n: os.path.join(ROOT, OUT[k], n + ".json"); J = lambda n: json.load(open(F(n))) if os.path.exists(F(n)) else {}
    W = lambda n, x: json.dump(x, open(F(n), "w"), ensure_ascii=False, separators=(",", ":")); done = []
    old = J("roster")
    if force or inseason(k, now.date()) and old.get("day") != today and (now.hour >= 7 or not old):
        gone = {}; p = rosters(k, old, today, gone)
        if p:
            if k != "euroleague":       # on a roster yesterday, on none today: left today
                ids = {r[0] for r in p} if k == "nfl" else set(p); was = {r[0] for r in old.get("p", [])} if k == "nfl" else set(old.get("p", {}))
                gone = {i: d for i, d in {**{i: today for i in was - ids}, **old.get("left", {})}.items() if i not in ids}
            W("roster", {"day": today, "p": p, "left": gone}); done.append("roster")
    old = J("transfers"); w = due(k, now, old)
    if w or force:
        lo = start(k, now.date())
        try: M = espn("basketball/nba", lo) if k == "nba" else espn("football/nfl", lo) if k == "nfl" else euroleague(lo, now.date()) if k == "euroleague" else soccer(lo)
        except Exception as e: print("transfers not read:", repr(e)[:200]); M = []
        if M: M.sort(key=lambda r: r[0], reverse=True); W("transfers", {"wk": w or old.get("wk", ""), "upd": today, "m": M}); done.append("transfers"); print("transfers:", len(M))
        else: print("transfers: nothing read, the old list stays")
    print("updated:", done or "nothing due")
    if os.environ.get("GITHUB_OUTPUT"): open(os.environ["GITHUB_OUTPUT"], "a").write(f"moved={'true' if done else 'false'}\n")


if __name__ == "__main__": main(sys.argv[1], "--force" in sys.argv)
