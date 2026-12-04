import re, urllib.request
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode("utf-8", "replace")
try:
    s = get("https://basketball.realgm.com/international/league/1/Euroleague/teams")
    links = sorted(set(re.findall(r'href="(/international/league/1/Euroleague/team/\d+/[^"/]+)"', s)))
    print("realgm teams", len(links), links[:4])
    if links:
        t = get("https://basketball.realgm.com" + links[0] + "/rosters")
        rows = re.findall(r"<tr>(.*?)</tr>", t, re.S)
        for r in rows[1:6]: print(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", "|", r))[:300])
except Exception as e:
    print("realgm failed", e)
