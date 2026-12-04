import re, urllib.request, time
UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"}
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=30).read().decode("utf-8", "replace")
s = get("https://www.basketball-reference.com/international/euroleague/2027.html")
hs = sorted(set(re.findall(r'href="(/international/[^"]+)"', s)))
print(len(hs)); print([h for h in hs if 'team' in h][:8]); print(hs[:15])
t = [h for h in hs if '/teams/' in h]
if t:
    time.sleep(4); p = get("https://www.basketball-reference.com" + t[0])
    print(t[0], re.findall(r'<table[^>]*id="([^"]+)"', p)[:10]); print(re.findall(r'data-stat="pos"[^>]*>([^<]*)<', p)[:10])
    print(re.findall(r'data-stat="player"[^>]*>(?:<a[^>]*>)?([^<]*)<', p)[:6])
