"""Closing lines for Past meetings. Two stores:
  data/closing_lines.json  finished seasons: "date|HOME|AWAY" -> [home spread, total]
  data/lines_now.json      this season: game code -> [home spread, total, date, HOME, AWAY]
put() writes the finished seasons' lines into the head-to-head files as two extra columns."""
import glob, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PAST, NOW = os.path.join(ROOT, "data", "closing_lines.json"), os.path.join(ROOT, "data", "lines_now.json")


def load(p):
    try:
        return json.load(open(p))
    except FileNotFoundError:
        return {}


def save(p, o):
    json.dump(o, open(p, "w"), separators=(",", ":"), sort_keys=True)


def ok(spread, total, lo, hi):
    """typos out: an impossible number is stored as no line"""
    return [spread if spread is not None and abs(spread) <= 30 else None, total if total and lo <= total <= hi else None]


def fold():
    """a season is over: move its lines to the finished seasons"""
    past = load(PAST)
    for v in load(NOW).values():
        past.setdefault("|".join(v[2:5]), v[:2])
    save(PAST, past); save(NOW, {})


def current(games, day):
    """this season's stored lines; if they belong to other games (a new season has started) they are filed away first"""
    now, by = load(NOW), {str(g["code"]): g for g in games}
    if any(c not in by or [day(by[c]), by[c]["home"], by[c]["away"]] != v[2:5] for c, v in now.items()):
        fold(); put(); now = {}
    return now


def put():
    past, n = load(PAST), 0
    for f in glob.glob(os.path.join(ROOT, "data", "h2h", "*.json")) + glob.glob(os.path.join(ROOT, "data", "h2h.json")):
        j = json.load(open(f)); F = [x for x in j["fields"] if x not in ("spread", "total")]
        i = [F.index(x) for x in ("date", "home", "away")]; k = len(F)
        for r in j["games"]:
            r[k:] = past.get("|".join(r[x] for x in i), [None, None]); n += r[k] is not None
        j["fields"] = F + ["spread", "total"]
        json.dump(j, open(f, "w"), separators=(",", ":"))
    print("lines written to the head-to-head files:", n)


if __name__ == "__main__":
    put()
