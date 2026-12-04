import re, urllib.request, time
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode("utf-8", "replace")
s = get("https://www.basketball-reference.com/international/teams/")
i = s.index('id="teams_elg"'); t = s[i:s.index('</table>', i)]
hs = re.findall(r'href="(/international/teams/[^"]+)"', t); print(len(hs), hs[:4])
time.sleep(4); p = get("https://www.basketball-reference.com" + hs[0]); print(hs[0], len(p))
ys = sorted(set(re.findall(r'href="(/international/teams/[^"]+/\d{4}\.html)"', p)))[-3:]; print(ys)
if ys:
    time.sleep(4); q = get("https://www.basketball-reference.com" + ys[-1])
    print(re.findall(r'<table[^>]*id="([^"]+)"', q)[:12]); print(re.findall(r'data-stat="pos"[^>]*>([^<]*)<', q)[:10])
    print(sorted(set(re.findall(r'data-stat="([a-z_]+)"', q)))[:60])
