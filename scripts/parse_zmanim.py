"""Build public/data/zmanim.json from the 2net Or HaChaim yearly pages for Bat Yam.
Usage: python3 -I parse_zmanim.py annual.html parasha.html out.json
(download: https://calendar.2net.co.il/AnnualDayTimes.aspx?city=בת ים&methodid=3
           https://calendar.2net.co.il/parasha.aspx?city=בת ים&methodid=3)"""
import re, html, json, sys
def cells(r): return [html.unescape(re.sub(r'<[^>]+>', '', c)).strip() for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', r, re.S)]
ann = open(sys.argv[1], encoding='utf-8', errors='ignore').read()
par = open(sys.argv[2], encoding='utf-8', errors='ignore').read()
keys = ['alot','tallit','netz','netzVisible','shmaMga','shmaGra','tefilaMga','tefilaGra','chatzot','minchaGedola','minchaKetana','plag','shkia','shkiaVisible','tzeit','tzeitRT']
days = {}
for r in re.findall(r'<tr[^>]*>(.*?)</tr>', ann, re.S):
    c = cells(r)
    if len(c) < 18 or not re.match(r'\d\d/\d\d/\d{4}', c[1]): continue
    d, m, y = c[1].split('/')
    rec = {'heb': c[0]}
    for i, k in enumerate(keys):
        hh, mm = map(int, c[2 + i].split(':'))
        if i >= 10 and hh < 12: hh += 12          # afternoon columns are printed in 12h form
        if k in ('chatzot', 'minchaGedola') and hh < 9: hh += 12
        rec[k] = f'{hh:02d}:{mm:02d}'
    rec['daf'] = c[18] if len(c) > 18 else ''
    days[f'{y}-{m}-{d}'] = rec
shabbat = []
for r in re.findall(r'<tr[^>]*>(.*?)</tr>', par, re.S):
    c = cells(r)
    if len(c) < 6 or not re.search(r'\d{4}', c[2]): continue
    m = re.match(r'(\d+)(?:-(\d+))?/(\d+)/(\d{4})', c[2])
    if not m: continue
    d1, d2, mo, y = m.groups()
    shabbat.append({'heb': c[1], 'start': f'{y}-{int(mo):02d}-{int(d1):02d}', 'end': f'{y}-{int(mo):02d}-{int(d2 or d1):02d}',
                    'name': c[3], 'candles': c[4], 'havdalah': c[5], 'yomtov': c[0] == 'yomtov'})
json.dump({'city': 'בת ים', 'method': 'אור החיים', 'source': 'calendar.2net.co.il', 'days': days, 'shabbat': shabbat},
          open(sys.argv[3], 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print(len(days), 'days', len(shabbat), 'shabbat/chag rows', min(days), '→', max(days))
