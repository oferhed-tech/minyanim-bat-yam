"""Add lat/lng to app data files using OpenStreetMap Nominatim (max 1 request/second, results cached).
Usage: python3 -I geocode.py DATA_DIR CACHE.json"""
import json, sys, time, urllib.request, urllib.parse, os, re
D, CACHE = sys.argv[1], sys.argv[2]
cache = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
UA = 'minyanim-bat-yam-app/1.0 (community religious services app)'
BOX = (31.98, 32.045, 34.72, 34.79)
def clean_addr(a):
    a = re.sub(r'\s*(בת[- ]ים|,?\s*ישראל)\s*', ' ', a or '').strip(' ,')
    a = re.sub(r"^(רח'|רחוב|שד'|שדרות)\s+", lambda m: 'שדרות ' if m.group(1).startswith('שד') else '', a)
    a = re.sub(r'\[.*?\]|\(.*?\)', '', a)
    a = re.split(r',| פינת | מול | ליד ', a)[0].strip()
    return a
def geocode(addr):
    a = clean_addr(addr)
    if not a or not re.search(r'[א-ת]{2}', a): return None
    if a in cache: return cache[a]
    q = urllib.parse.urlencode({'street': a, 'city': 'בת ים', 'country': 'ישראל', 'format': 'json', 'limit': 1, 'accept-language': 'he'})
    req = urllib.request.Request('https://nominatim.openstreetmap.org/search?' + q, headers={'User-Agent': UA})
    res = None
    for attempt in range(2):
        try:
            data = json.load(urllib.request.urlopen(req, timeout=30))
            if data:
                lat, lng = float(data[0]['lat']), float(data[0]['lon'])
                if BOX[0] < lat < BOX[1] and BOX[2] < lng < BOX[3]: res = [round(lat, 6), round(lng, 6)]
            break
        except Exception as e:
            print('err', a, e); time.sleep(5)
    time.sleep(1.1)
    cache[a] = res
    json.dump(cache, open(CACHE, 'w'), ensure_ascii=False)
    return res
def fill(items):
    n = 0
    for it in items:
        if it.get('lat') is not None: continue
        r = geocode(it.get('address', ''))
        if r: it['lat'], it['lng'], it['geo'] = r[0], r[1], 'osm'; n += 1
    return n
for name in ['synagogues', 'businesses', 'gemachs', 'geniza']:
    p = os.path.join(D, name + '.json'); items = json.load(open(p))
    n = fill(items); json.dump(items, open(p, 'w'), ensure_ascii=False, indent=0)
    print(name, 'added', n, 'now with location', sum(1 for x in items if x.get('lat') is not None), '/', len(items), flush=True)
p = os.path.join(D, 'mikvaot.json'); m = json.load(open(p)); n = fill(m['items']); json.dump(m, open(p, 'w'), ensure_ascii=False, indent=0)
print('mikvaot added', n, sum(1 for x in m['items'] if x.get('lat') is not None), '/', len(m['items']))
