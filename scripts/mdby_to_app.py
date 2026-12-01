"""Convert tables scraped from mdby.org.il (tables.json, see scripts/scrape_mdby.cjs) into app data files.
Usage: python3 -I mdby_to_app.py tables.json kipa_synagogues.json OUT_DIR
Produces: synagogues.json, mikvaot.json, businesses.json, lessons.json, gemachs.json, geniza.json, institutions.json
"""
import json, re, sys, hashlib, os
T = json.load(open(sys.argv[1], encoding='utf-8'))
KIPA = json.load(open(sys.argv[2], encoding='utf-8'))
OUT = sys.argv[3]
def sid(*parts): return hashlib.md5('|'.join(parts).encode()).hexdigest()[:10]
def clean(s): return re.sub(r'\s+', ' ', (s or '').replace('\xa0', ' ')).strip()
def rows(block):
    """Rows as dicts keyed by the header row (first row inside tbody on this site)."""
    rs = [[clean(v) for _, v in r] for r in block['rows']]
    if not rs: return []
    head = rs[0]; out = []
    for r in rs[1:]:
        if not any(r): continue
        if len(r) < len(head) and 'עד' in head and r and not re.match(r'^\d', r[head.index('שעה')] if 'שעה' in head and head.index('שעה') < len(r) else ''):
            r = r[:head.index('עד')] + [''] + r[head.index('עד'):]   # "שעה לפני מנחה" spans the from/to cells
        out.append({h: (r[i] if i < len(r) else '') for i, h in enumerate(head)})
    return out
def norm(s):
    s = clean(s).replace('ביכנ"ס', '').replace('ביהכנ"ס', '').replace('בית כנסת', '').replace('ישיבת ', '')
    s = re.sub(r'\(.*?\)', '', s)
    s = re.sub(r'["\'״׳`´\-\.,]', '', s).replace(' ', '')
    s = s.replace('וו', 'ו').replace('אוהל', 'אהל').replace('יי', 'י')
    return s
import difflib
def sim(a, b): return difflib.SequenceMatcher(None, norm(a), norm(b)).ratio()
def street(a): return norm(re.sub(r'\d.*$', '', a or ''))
def num(a):
    m = re.search(r'\d+', a or ''); return m.group(0) if m else ''
def phones(s):
    return [p for p in re.findall(r'0\d{1,2}-?\d{7}|05\d-?\d{7}|0\d-\d{7}', (s or '').replace(' ', '')) ]

# ---------- synagogues ----------
syn_rows = []
for b in T['synagogues']['blocks']:
    for r in [[clean(v) for _, v in rr] for rr in b['rows']]:
        if len(r) >= 5 and r[0] and r[0] != 'שם': syn_rows.append(r)
shuls = {}
for r in syn_rows:
    name, addr, gabbai, home, tel, rav, amuta = (r + [''] * 7)[:7]
    key = norm(name) + '|' + street(addr)
    s = shuls.setdefault(key, {'name': name.rstrip('*').strip(), 'address': addr, 'gabbaim': [], 'rav': '', 'amuta': ''})
    if gabbai or tel: s['gabbaim'].append({'name': gabbai, 'phone': tel.replace('*', '').strip()})
    if rav and not s['rav']: s['rav'] = rav
    if amuta and not s['amuta']: s['amuta'] = amuta
for key in [k for k in shuls if k.endswith('|')]:
    twin = next((k for k in shuls if k != key and k.split('|')[0] == key.split('|')[0]), None)
    if twin:
        shuls[twin]['gabbaim'] += shuls[key]['gabbaim']; shuls[twin]['rav'] = shuls[twin]['rav'] or shuls[key]['rav']; del shuls[key]
# match Kipa records (minyan times + coordinates)
used = set(); out_syn = []
for key, s in shuls.items():
    best = None
    for k in KIPA:
        if k['id'] in used: continue
        n1, n2 = norm(s['name']), norm(k['name'])
        r = sim(s['name'], k['name'])
        contains = len(n1) > 3 and len(n2) > 3 and (n1 in n2 or n2 in n1)
        st_eq = bool(street(s['address'])) and bool(street(k['address'])) and difflib.SequenceMatcher(None, street(s['address']), street(k['address'])).ratio() >= 0.75
        num_eq = not num(k['address']) or not num(s['address']) or num(k['address']) == num(s['address'])
        uniq = len([x for x in shuls.values() if norm(x['name']) == n1]) == 1
        score = r + (0.25 if st_eq and num_eq else 0) + (0.15 if contains else 0)
        if (r >= 0.85 and (st_eq or uniq or not k['address'])) or (st_eq and num_eq and (r >= 0.6 or contains)):
            if not best or score > best[0]: best = (score, k)
    best = best[1] if best else None
    rec = {'id': 's' + sid(s['name'], s['address']), 'name': s['name'], 'address': s['address'], 'nusach': '', 'lat': None, 'lng': None,
           'gabbaim': s['gabbaim'], 'rav': s['rav'], 'phone': (s['gabbaim'][0]['phone'] if s['gabbaim'] else ''), 'notes': '', 'prayers': [], 'lessons': [],
           'access': {}, 'source': 'mdby'}
    if best:
        used.add(best['id'])
        rec.update({'nusach': best['nusach'], 'lat': best['lat'], 'lng': best['lng'], 'prayers': best['prayers'], 'kipaUpdated': best.get('sourceUpdated', '')})
        if not rec['phone'] and best.get('phone'): rec['phone'] = best['phone']
    out_syn.append(rec)
for k in KIPA:          # synagogues listed on Kipa only
    if k['id'] in used: continue
    out_syn.append({'id': k['id'], 'name': k['name'], 'address': k['address'], 'nusach': k['nusach'], 'lat': k['lat'], 'lng': k['lng'], 'gabbaim': [], 'rav': '',
                    'phone': k.get('phone', ''), 'notes': '', 'prayers': k['prayers'], 'lessons': [], 'access': {}, 'source': 'kipa', 'kipaUpdated': k.get('sourceUpdated', '')})

# ---------- lessons ----------
DAYMAP = {'א': 0, 'ב': 1, 'ג': 2, 'ד': 3, 'ה': 4, 'ו': 5, 'ש': 6}
DAYNAMES = {'ראשון': 0, 'שני': 1, 'שלישי': 2, 'רביעי': 3, 'חמישי': 4, 'שישי': 5, 'שבת': 6}
def parse_days(s):
    s = clean(s).replace("'", '').replace('׳', '').replace('יום ', '')
    if not s: return [], ''
    if 'מוצ' in s: return [6], 'מוצאי שבת'
    if s in DAYNAMES: return [DAYNAMES[s]], ''
    if 'שבת' in s and len(s) <= 5: return [6], ''
    if 'כל יום' in s or 'כל השבוע' in s: return [0, 1, 2, 3, 4, 5, 6], ''
    days = set()
    for part in re.split(r'[,\s]+|ו(?=[א-ו]\b)', s):
        m = re.match(r'^([א-ו])-([א-ו])$', part)
        if m:
            a, b = DAYMAP[m.group(1)], DAYMAP[m.group(2)]; days.update(range(a, b + 1)); continue
        if part in DAYMAP: days.add(DAYMAP[part])
        elif part in DAYNAMES: days.add(DAYNAMES[part])
    return sorted(days), ('' if days else s)
def tfix(s):
    s = clean(s); m = re.match(r'^(\d{1,2})[:.](\d{2})$', s)
    return f'{int(m.group(1)):02d}:{m.group(2)}' if m else ''
lessons = []
syn_by_name = {}
for s in out_syn: syn_by_name.setdefault(norm(s['name']), s)
def find_syn(name, addr=''):
    n = norm(name)
    if n in syn_by_name: return syn_by_name[n]
    for k, s in syn_by_name.items():
        if len(n) > 3 and (n in k or k in n): return s
    return None
for b in T['info/lessons-men']['blocks']:
    ctx = [c['t'] for c in b['ctx']]
    if len(ctx) < 2: continue
    shul, addrline = ctx[-2], ctx[-1]
    if b['ctx'][-2]['tag'] != 'H3': shul, addrline = ctx[-1], ''
    addr = addrline.split(',')[0].strip()
    s = find_syn(shul, addr)
    for r in rows(b):
        days, dnote = parse_days(r.get('יום', ''))
        t = tfix(r.get('שעה', ''))
        lessons.append({'id': 'l' + sid(shul, json.dumps(r, ensure_ascii=False)), 'audience': 'men', 'title': r.get('נושא', '') or 'שיעור', 'rabbi': r.get('שם הרב', ''),
                        'days': days, 'dayText': dnote, 'time': t, 'timeText': '' if t else r.get('שעה', ''), 'until': tfix(r.get('עד', '')),
                        'note': r.get('הערות', ''), 'winter': r.get('בחורף', ''), 'synId': s['id'] if s else None, 'place': shul, 'address': addr})
AUD = {'שיעורי נשים ונערות': 'women', 'נשים ונערות': 'women', 'נוער': 'youth', 'ילדים': 'kids', 'ילדות': 'girls'}
for b in T['info/lessons-women']['blocks']:
    ctx = [c['t'] for c in b['ctx']]
    sec = next((AUD[c] for c in reversed(ctx) if c in AUD), None) or next((v for k, v in AUD.items() if any(k in c for c in ctx)), 'women')
    dayname = next((c for c in reversed(ctx) if c.startswith('יום') or c in ('שבת', 'מוצאי שבת', 'מוצ"ש')), '')
    for r in rows(b):
        days, dnote = parse_days(r.get('יום', dayname))
        if not days: days, dnote = parse_days(dayname)
        place = r.get('בית הכנסת', '') or r.get('מקום', '')
        s = find_syn(place) if place else None
        t = tfix(r.get('שעה', ''))
        lessons.append({'id': 'l' + sid(sec, dayname, json.dumps(r, ensure_ascii=False)), 'audience': sec, 'title': r.get('נושא', '') or 'שיעור',
                        'rabbi': r.get('שם הרב/הרבנית', '') or r.get('שם הרב', '') or r.get('שם המעביר/ה', ''), 'days': days, 'dayText': dnote,
                        'time': t, 'timeText': '' if t else r.get('שעה', ''), 'until': tfix(r.get('עד', '')), 'note': r.get('הערות', ''), 'winter': r.get('בחורף', ''),
                        'synId': s['id'] if s else None, 'place': place, 'address': s['address'] if s else ''})

# ---------- mikvaot ----------
mk = []
txt = T['mikve']['text']
for m in re.finditer(r'מקווה טהרה - ([^\n]+)\n+כתובת:\n([^\n]+)\n+טלפון:\n([^\n]+)(?:\n+טבילת כלים:\n([^\n]+))?', txt):
    mk.append({'id': 'm' + sid('w', m.group(1)), 'kind': 'women', 'name': clean(m.group(1)), 'address': clean(m.group(2)), 'phone': clean(m.group(3)),
               'kelim': clean(m.group(4) or ''), 'hours': '', 'lat': None, 'lng': None, 'notes': '', 'access': {}})
notice = re.search(r'📌\s*([^\n]+)', txt)
appt = re.search(r'(05\d-\d{7})', txt)
for b in T['info/mikve']['blocks']:
    rs = rows(b)
    kind = 'men' if rs and 'זמני פתיחה' in rs[0] else 'kelim'
    for r in rs:
        mk.append({'id': 'm' + sid(kind, r.get('שם', '')), 'kind': kind, 'name': r.get('שם', ''), 'address': r.get('כתובת', ''), 'phone': r.get('טלפון', ''),
                   'hours': r.get('זמני פתיחה', '') or r.get('פירוט', ''), 'kelim': '', 'lat': None, 'lng': None, 'notes': '', 'access': {}})
mikvaot = {'general': {
    'summer': {'weekday': 'מהשקיעה עד 22:00', 'friday': 'מכניסת השבת למשך שעה', 'motzash': 'חצי שעה לאחר צאת השבת, עד 22:00', 'close': '22:00'},
    'winter': {'weekday': 'מהשקיעה עד 21:00', 'friday': 'מכניסת השבת למשך שעה', 'motzash': 'חצי שעה לאחר צאת השבת, עד 21:00', 'close': '21:00'},
    'appointmentPhone': appt.group(1) if appt else '', 'notice': clean(notice.group(1)) if notice else '',
    'menDisclaimer': 'למועצה הדתית אין אחריות על מקוואות הגברים והכלים.'}, 'items': mk}

# ---------- businesses ----------
biz = []
for r in rows({'rows': [[['', 'שם העסק'], ['', 'כתובת'], ['', 'טלפון'], ['', 'קטגוריה'], ['', 'רמת כשרות'], ['', 'סוג']]] + T['kashrut/businesses']['blocks'][0]['rows']}):
    if not r.get('שם העסק'): continue
    biz.append({'id': 'b' + sid(r['שם העסק'], r['כתובת']), 'name': r['שם העסק'], 'address': re.sub(r'\s*בת[- ]ים\s*$', '', r['כתובת']).strip(), 'phone': r['טלפון'],
                'category': r['קטגוריה'].replace('איטליז', 'אטליז').replace('גלידריה', 'גלידרייה'), 'level': r['רמת כשרות'], 'kind': r['סוג'], 'lat': None, 'lng': None})

# ---------- gemachs, geniza, institutions ----------
gm = [{'id': 'g' + sid(json.dumps(r, ensure_ascii=False)), 'type': r.get('סוג', ''), 'name': r.get('שם הארגון', ''), 'phone': r.get('טלפון', ''),
       'address': r.get('כתובת', ''), 'details': r.get('פירוט', ''), 'lat': None, 'lng': None} for b in T['info/gmahim']['blocks'] for r in rows(b)]
gz = [{'id': 'z' + sid(r.get('שם מקום', '')), 'name': r.get('שם מקום', ''), 'address': r.get('כתובת', ''), 'lat': None, 'lng': None} for b in T['eruvin']['blocks'] for r in rows(b)]
inst = []
for b in T['info/kolelim']['blocks']:
    sec = (b['ctx'][-1]['t'] if b['ctx'] else '')
    for r in rows(b):
        vals = [v for v in r.values() if v]
        if not vals: continue
        inst.append({'id': 'i' + sid(sec, json.dumps(r, ensure_ascii=False)), 'section': sec, 'fields': r})

os.makedirs(OUT, exist_ok=True)
for name, data in [('synagogues', out_syn), ('lessons', lessons), ('mikvaot', mikvaot), ('businesses', biz), ('gemachs', gm), ('geniza', gz), ('institutions', inst)]:
    json.dump(data, open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
print('synagogues', len(out_syn), '(matched with times:', sum(1 for s in out_syn if s['prayers'] and s['source'] == 'mdby'), ', kipa-only:', sum(1 for s in out_syn if s['source'] == 'kipa'), ')')
print('lessons', len(lessons), {a: sum(1 for l in lessons if l['audience'] == a) for a in set(l['audience'] for l in lessons)}, 'linked to shul:', sum(1 for l in lessons if l['synId']))
print('mikvaot', {k: sum(1 for m in mk if m['kind'] == k) for k in ('women', 'men', 'kelim')}, 'businesses', len(biz), 'gemachs', len(gm), 'geniza', len(gz), 'institutions', len(inst))
