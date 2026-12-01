// זמני היום לבת ים לפי שיטת אור החיים (מתוך public/data/zmanim.json, שנבנה מלוח calendar.2net.co.il).
// מחוץ לטווח הלוח: חישוב אסטרונומי משוער של זריחה, שקיעה וצאת הכוכבים בלבד.

const LAT = 32.0167, LNG = 34.75;
let table = { days: {}, shabbat: [] };

export async function loadZmanim() {
  try { table = await (await fetch('data/zmanim.json')).json(); } catch (e) { console.warn('zmanim table missing', e); }
}

const TZ = 'Asia/Jerusalem';
const fmtParts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' });
export function jlm(date = new Date()) {
  const o = {}; fmtParts.formatToParts(date).forEach(p => (o[p.type] = p.value));
  return { y: +o.year, m: +o.month, d: +o.day, min: (+o.hour % 24) * 60 + +o.minute, wd: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(o.weekday) };
}
const pad = n => String(n).padStart(2, '0');
export function keyOf(y, m, d) { return `${y}-${pad(m)}-${pad(d)}`; }
/** Date key (YYYY-MM-DD, Israel time) n days from today, plus weekday. */
export function dayFromToday(n) {
  const t = jlm(); const u = new Date(Date.UTC(t.y, t.m - 1, t.d + n));
  return { key: keyOf(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate()), wd: u.getUTCDay(), date: u, offset: n };
}
export function shiftKey(key, n) {
  const [y, m, d] = key.split('-').map(Number); const u = new Date(Date.UTC(y, m - 1, d + n));
  return { key: keyOf(u.getUTCFullYear(), u.getUTCMonth() + 1, u.getUTCDate()), wd: u.getUTCDay(), date: u };
}
export const toMin = s => { const m = /^(\d{1,2}):(\d{2})$/.exec(s || ''); return m ? +m[1] * 60 + +m[2] : null; };
export const fmt = m => m == null ? '--:--' : `${pad(Math.floor((((m % 1440) + 1440) % 1440) / 60))}:${pad((((m % 60) + 60) % 60))}`;

function sun(y, m, d, rising, zenith) {
  const rad = Math.PI / 180, N = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5), lh = LNG / 15;
  const t = N + ((rising ? 6 : 18) - lh) / 24, M = 0.9856 * t - 3.289;
  let L = M + 1.916 * Math.sin(M * rad) + 0.020 * Math.sin(2 * M * rad) + 282.634; L = ((L % 360) + 360) % 360;
  let RA = Math.atan(0.91764 * Math.tan(L * rad)) / rad; RA = ((RA % 360) + 360) % 360;
  RA = (RA + (Math.floor(L / 90) * 90 - Math.floor(RA / 90) * 90)) / 15;
  const sinDec = 0.39782 * Math.sin(L * rad), cosDec = Math.cos(Math.asin(sinDec));
  const cosH = (Math.cos(zenith * rad) - sinDec * Math.sin(LAT * rad)) / (cosDec * Math.cos(LAT * rad));
  if (cosH > 1 || cosH < -1) return null;
  const H = (rising ? 360 - Math.acos(cosH) / rad : Math.acos(cosH) / rad) / 15;
  const UT = (((H + RA - 0.06571 * t - 6.622) - lh) % 24 + 24) % 24;
  return jlm(new Date(Date.UTC(y, m - 1, d) + UT * 36e5)).min;
}

export const ZMANIM_ROWS = [
  ['alot', 'עלות השחר'], ['tallit', 'זמן טלית ותפילין'], ['netz', 'זריחה מישורית'], ['netzVisible', 'זריחה הנראית'],
  ['shmaMga', 'סוף זמן ק״ש מג״א'], ['shmaGra', 'סוף זמן ק״ש גר״א'], ['tefilaMga', 'סוף זמן תפילה מג״א'], ['tefilaGra', 'סוף זמן תפילה גר״א'],
  ['chatzot', 'חצות היום והלילה'], ['minchaGedola', 'מנחה גדולה'], ['minchaKetana', 'מנחה קטנה'], ['plag', 'פלג המנחה'],
  ['shkia', 'שקיעה מישורית'], ['shkiaVisible', 'שקיעה הנראית'], ['tzeit', 'צאת הכוכבים'], ['tzeitRT', 'צאת הכוכבים לר״ת'],
];

const cache = new Map();
/** All zmanim for a date key, in minutes from midnight. source: 'table' (Or HaChaim) or 'calc' (approximate). */
export function zmanimFor(key) {
  if (cache.has(key)) return cache.get(key);
  const row = table.days[key];
  let z;
  if (row) {
    z = { source: 'table', heb: row.heb, daf: row.daf };
    for (const [k] of ZMANIM_ROWS) z[k] = toMin(row[k]);
  } else {
    const [y, m, d] = key.split('-').map(Number);
    const netz = sun(y, m, d, true, 90.833), shkia = sun(y, m, d, false, 90.833);
    z = { source: 'calc', netz, netzVisible: netz, shkia, shkiaVisible: shkia, tzeit: sun(y, m, d, false, 96), heb: hebDate(key) };
  }
  // Shabbat / Yom Tov rows that touch this date
  z.erev = table.shabbat.find(s => s.start === key && s.candles) || null;   // candle lighting this evening
  z.motzei = table.shabbat.find(s => s.end === key && s.havdalah) || null;  // havdalah this evening
  z.candles = z.erev ? toMin(z.erev.candles) : (z.shkia != null ? z.shkia - 19 : null);
  z.havdalah = z.motzei ? toMin(z.motzei.havdalah) : (z.tzeit != null ? z.tzeit + 20 : null);
  cache.set(key, z);
  return z;
}
export function tableRange() { const k = Object.keys(table.days).sort(); return k.length ? [k[0], k[k.length - 1]] : null; }
export function upcomingShabbat(fromKey) { return table.shabbat.find(s => s.end >= fromKey && !s.yomtov) || null; }
export function upcomingChag(fromKey) { return table.shabbat.find(s => s.end >= fromKey && s.yomtov) || null; }

const hebFmt = (() => { try { return new Intl.DateTimeFormat('he-u-ca-hebrew', { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }); } catch { return null; } })();
export function hebDate(key) {
  const row = table.days[key]; if (row) return row.heb;
  if (!hebFmt) return '';
  const [y, m, d] = key.split('-').map(Number); return hebFmt.format(new Date(Date.UTC(y, m - 1, d, 12)));
}
export function gregDate(key, opts = { day: 'numeric', month: 'long' }) {
  const [y, m, d] = key.split('-').map(Number);
  return new Intl.DateTimeFormat('he-IL', { timeZone: 'UTC', ...opts }).format(new Date(Date.UTC(y, m - 1, d, 12)));
}

/** Israel summer time on that date? (decides שעון קיץ / חורף minyanim) */
export function isSummer(key) {
  const [y, m, d] = key.split('-').map(Number);
  try {
    const name = new Intl.DateTimeFormat('en-US', { timeZone: TZ, timeZoneName: 'shortOffset' }).formatToParts(new Date(Date.UTC(y, m - 1, d, 10))).find(p => p.type === 'timeZoneName').value;
    return /\+3/.test(name);
  } catch { return m >= 4 && m <= 10; }
}

// ---------- prayer times ----------
const REF = { sunrise: 'netzVisible', sunset: 'shkiaVisible', tzeit: 'tzeit', candles: 'candles', havdalah: 'havdalah' };
export function prayerMinutes(p, z) {
  if (!p.mode || p.mode === 'fixed') return toMin(p.time);
  const base = z[REF[p.mode]]; return base == null ? null : base + (+p.offset || 0);
}
const REF_LABEL = { sunrise: 'הנץ', sunset: 'השקיעה', tzeit: 'צאת הכוכבים', candles: 'הדלקת נרות', havdalah: 'צאת השבת' };
export function relLabel(p) {
  if (!p.mode || p.mode === 'fixed') return '';
  const o = +p.offset || 0, ref = REF_LABEL[p.mode];
  if (o === 0) return p.mode === 'sunrise' ? 'בנץ החמה (ותיקין)' : p.mode === 'tzeit' ? 'בצאת הכוכבים' : `ב${ref}`;
  return `${Math.abs(o)} דק׳ ${o < 0 ? 'לפני' : 'אחרי'} ${ref}`;
}
export const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const DAYS_SHORT = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'ש׳'];
export function daysLabel(days, note) {
  const ds = [...new Set(days || [])].filter(d => d >= 0 && d <= 6).sort();
  if (!ds.length) return note || '—';
  if (ds.length === 7) return 'כל יום';
  const nm = d => (d === 6 ? 'שבת' : DAYS_SHORT[d]);
  if (ds.length === 1) return ds[0] === 6 ? 'שבת' : ds[0] === 5 ? 'יום שישי' : 'יום ' + DAYS[ds[0]];
  const contiguous = ds.every((d, i) => i === 0 || d === ds[i - 1] + 1);
  if (contiguous && ds.length > 2) return `${nm(ds[0])}–${nm(ds[ds.length - 1])}`;
  return ds.map(nm).join(', ');
}
export function seasonOk(p, key) { return !p.season || p.season === 'all' || (p.season === 'summer') === isSummer(key); }
export function shabbatList(fromKey, n) { return table.shabbat.filter(s => s.end >= fromKey).slice(0, n); }
