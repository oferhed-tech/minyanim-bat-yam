"""Convert scraped Kipa records (kipa.json) into public/data/synagogues.json for the app."""
import json, re, sys, html, hashlib
src = json.load(open(sys.argv[1], encoding='utf-8'))
WEEK = [0, 1, 2, 3, 4]
def slot(label):
    # returns (type, days, special)
    t = None
    for k in ('שחרית', 'מנחה', 'ערבית'):
        if label.startswith(k): t = k
    if label.startswith('תפילה בערב שבת'): return 'קבלת שבת', [5], None
    if t is None: return None, None, None
    rest = label[len(t):].strip()
    if rest == 'בחול': return t, WEEK + ([5] if t == 'שחרית' else []), 'weekday'
    if rest == 'בשני וחמישי': return t, [1, 4], None
    if rest == 'ביום שישי': return t, [5], None
    if rest == 'בשבת': return t, [6], None
    if rest == 'בראש חודש': return t, [], 'רח'
    return t, WEEK, None
def timing(v):
    m = re.match(r'(\d\d:\d\d)\s*(?:\((.*)\))?', v)
    if not m: return None
    clock, rel = m.group(1), (m.group(2) or '').replace('  ', ' ').strip()
    if not rel: return {'mode': 'fixed', 'time': clock}
    if 'בצאת הכוכבים' in rel: return {'mode': 'tzeit', 'offset': 0}
    if rel == 'בכניסת שבת': return {'mode': 'candles', 'offset': 0}
    n = re.match(r'(\d+) דקות (לפני|אחרי) (שקיעה|זריחה|כניסת שבת|יציאת שבת)', rel)
    if not n: return {'mode': 'fixed', 'time': clock}
    off = int(n.group(1)) * (-1 if n.group(2) == 'לפני' else 1)
    mode = {'שקיעה': 'sunset', 'זריחה': 'sunrise', 'כניסת שבת': 'candles', 'יציאת שבת': 'havdalah'}[n.group(3)]
    return {'mode': mode, 'offset': off}
out = []
for r in src:
    name = html.unescape(r['name']).replace('בית כנסת ', '', 1).strip().strip('"').replace('´', "'")
    addr = re.sub(r'\s+', ' ', r['address'].replace(', בת ים, ישראל', '').replace(' בת ים', '')).strip()
    addr = re.sub(r'^(רח )', '', addr)
    lat, lng = r['lat'], r['lng']
    loc_ok = bool(lat) and abs(lat - 32.013186) > 1e-6 and 31.99 < lat < 32.04
    t = r['times']; prayers = []; i = 0
    while i < len(t):
        if i + 1 < len(t) and re.match(r'\d\d:\d\d', t[i + 1]):
            typ, days, special = slot(t[i]); tm = timing(t[i + 1]); i += 2
            season = 'all'
            if i < len(t) and t[i] in ('שעון חורף', 'שעון קיץ'):
                season = 'winter' if t[i] == 'שעון חורף' else 'summer'; i += 1
            if not typ or not tm: continue
            p = {'type': typ, 'days': days, 'season': season, **tm}
            if special == 'רח': p['note'] = 'ראש חודש'
            if special == 'weekday': p['_wk'] = True
            if p not in prayers: prayers.append(p)
        else: i += 1
    # A Friday-specific entry replaces Friday in the generic weekday entries of the same type.
    for p in prayers:
        if p.pop('_wk', None):
            if any(q['type'] == p['type'] and q['days'] == [5] for q in prayers):
                p['days'] = [d for d in p['days'] if d != 5]
        if p['days'] == [1, 4]: p['note'] = 'שני וחמישי'
    for k, p in enumerate(prayers): p['id'] = f'p{k+1}'
    sid = 'k' + hashlib.md5(r['src'].encode()).hexdigest()[:10]
    nus = '' if r['nusach'] in ('Facebook', '') else r['nusach']
    out.append({'id': sid, 'name': name, 'nusach': nus, 'address': addr, 'lat': lat if loc_ok else None, 'lng': lng if loc_ok else None,
                'phone': r['phone'], 'notes': '', 'prayers': prayers, 'source': 'kipa', 'sourceUpdated': r['updated'], 'sourceUrl': r['src']})
out.sort(key=lambda s: s['name'])
json.dump(out, open(sys.argv[2], 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(out), 'synagogues,', sum(len(s['prayers']) for s in out), 'prayers,', sum(1 for s in out if s['lat']), 'with exact location')
