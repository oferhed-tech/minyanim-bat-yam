import './styles.css';
import '@fontsource/heebo/400.css';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/frank-ruhl-libre/700.css';
import '@fontsource/frank-ruhl-libre/900.css';
import '@fontsource/rubik/500.css';
import '@fontsource/rubik/600.css';
import { Capacitor } from '@capacitor/core';
import { Geolocation } from '@capacitor/geolocation';
import { App as CapApp } from '@capacitor/app';
import * as Z from './zmanim.js';
import * as store from './store.js';

const TYPES = ['שחרית', 'מנחה', 'ערבית', 'מנחה וערבית', 'קבלת שבת'];
const NUSACHIM = ['ספרד', 'אשכנז', 'עדות המזרח', 'מרוקו', 'ירושלמי', 'תימן בלדי', 'תימן שאמי', 'חב"ד', 'חסידי', 'יוצאי לוב (טריפוליטאים)', 'תוניס', 'לפי החזן'];
const $ = id => document.getElementById(id);

const S = {
  list: [], meta: {}, view: 'minyanim', day: 0, type: 'הכל', q: '', near: false, pos: null,
  lDay: 0, lAud: 'הכל', lQ: '', nusach: 'הכל', shulQ: '', shulNear: false, zKey: null, user: null, openId: null,
  prefs: { size: 1, contrast: false },
};
try { Object.assign(S.prefs, JSON.parse(localStorage.getItem('mby-prefs') || '{}')); } catch {}

// ---------- tiny DOM helper (all user/data text goes through textContent) ----------
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v; // only for our own static SVG icons
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : String(c)); }
  return e;
}
const ICON = {
  nav: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11l18-8-8 18-2-8-8-2z"/></svg>',
  map: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  locate: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4z"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
  chev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',
  candle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3c1.5 2 1.5 3.5 0 5-1.5-1.5-1.5-3 0-5z"/><rect x="9" y="10" width="6" height="11" rx="1"/></svg>',
};
const icon = name => h('span', { class: 'ic', html: ICON[name] });

// ---------- navigation links ----------
function hasLoc(s) { return typeof s.lat === 'number' && typeof s.lng === 'number'; }
function wazeUrl(s) {
  return hasLoc(s) ? `https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(`${s.address || s.name}, בת ים`)}&navigate=yes`;
}
function gmapsUrl(s) {
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hasLoc(s) ? `${s.lat},${s.lng}` : `${s.address || s.name}, בת ים`)}`;
}
function navButtons(s, size = '') {
  return h('div', { class: 'navbtns ' + size },
    h('a', { class: 'nb waze', href: wazeUrl(s), target: '_blank', rel: 'noopener', 'aria-label': `ניווט ל${s.name} ב-Waze` }, icon('nav'), h('span', { text: 'Waze' })),
    h('a', { class: 'nb gmaps', href: gmapsUrl(s), target: '_blank', rel: 'noopener', 'aria-label': `ניווט ל${s.name} בגוגל מפות` }, icon('map'), h('span', { text: 'מפות' })));
}

// ---------- distance ----------
function dist(s) {
  if (!S.pos || !hasLoc(s)) return null;
  const R = 6371e3, r = Math.PI / 180, dLat = (s.lat - S.pos.lat) * r, dLng = (s.lng - S.pos.lng) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(S.pos.lat * r) * Math.cos(s.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
const distLabel = m => m == null ? null : m < 1000 ? `${Math.round(m / 10) * 10} מ׳` : `${(m / 1000).toFixed(1)} ק״מ`;
async function locate() {
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
    S.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    return true;
  } catch (e) {
    toast('לא הצלחנו לקבל את המיקום. אפשרו גישה למיקום בהגדרות הטלפון ונסו שוב.');
    return false;
  }
}

// ---------- toast & prefs ----------
let toastT;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), 3800); }
function applyPrefs() {
  document.documentElement.style.fontSize = `${100 * S.prefs.size}%`;
  document.documentElement.dataset.contrast = S.prefs.contrast ? 'high' : '';
  try { localStorage.setItem('mby-prefs', JSON.stringify(S.prefs)); } catch {}
}

// ---------- schedule computation ----------
function entriesFor(dayKey, wd) {
  const z = Z.zmanimFor(dayKey), out = [];
  for (const s of S.list) {
    const seen = new Set();
    for (const p of s.prayers || []) {
      if (!(p.days || []).includes(wd) || !Z.seasonOk(p, dayKey)) continue;
      const m = Z.prayerMinutes(p, z); if (m == null) continue;
      const k = p.type + m; if (seen.has(k)) continue; seen.add(k);
      out.push({ s, p, m, d: dist(s) });
    }
  }
  return out;
}
const typeMatch = (p, t) => t === 'הכל' || p.type === t || (p.type === 'מנחה וערבית' && (t === 'מנחה' || t === 'ערבית'));
function textMatch(s, q) { return !q || [s.name, s.address, s.nusach, s.hood].some(v => (v || '').includes(q)); }

// ---------- header ----------
function renderHeader() {
  const t = Z.dayFromToday(0);
  $('heb-today').textContent = Z.hebDate(t.key);
  $('greg-today').textContent = `יום ${Z.DAYS[t.wd]}, ${Z.gregDate(t.key, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

// ---------- view: minyanim ----------
function renderMinyanim() {
  const root = $('view-minyanim'); root.replaceChildren();
  const day = Z.dayFromToday(S.day), today = S.day === 0, now = Z.jlm().min;
  const all = entriesFor(day.key, day.wd);

  // hero: the next minyan in the city (today only)
  if (today) {
    const up = all.filter(e => e.m >= now).sort((a, b) => a.m - b.m || (a.d ?? 1e9) - (b.d ?? 1e9));
    const pick = S.near && S.pos ? (up.filter(e => e.m - now <= 45).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9))[0] || up[0]) : up[0];
    if (pick) {
      const mins = pick.m - now;
      root.append(h('article', { class: 'hero' },
        h('div', { class: 'hero-top' },
          h('span', { class: 'eyebrow', text: S.near && S.pos ? 'המניין הקרוב אליך' : 'המניין הבא בעיר' }),
          h('span', { class: 'countdown', text: mins <= 0 ? 'מתחיל עכשיו' : mins < 60 ? `בעוד ${mins} דק׳` : `בעוד ${Math.floor(mins / 60)} ש׳ ${mins % 60 ? (mins % 60) + ' דק׳' : ''}` })),
        h('div', { class: 'hero-main' },
          h('div', { class: 'hero-time' }, h('strong', { text: Z.fmt(pick.m) }), h('span', { class: 'pill gold', text: pick.p.type })),
          h('div', { class: 'hero-shul' },
            h('button', { class: 'linkish', type: 'button', text: pick.s.name, onclick: () => openShul(pick.s.id) }),
            h('span', { class: 'muted', text: [pick.s.address, distLabel(pick.d)].filter(Boolean).join(' · ') }))),
        navButtons(pick.s, 'big')));
    }
  }

  // controls
  const days = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'בחירת יום' });
  for (let i = 0; i < 7; i++) {
    const d = Z.dayFromToday(i);
    days.append(h('button', { class: 'chip day', type: 'button', 'aria-pressed': String(S.day === i), onclick: () => { S.day = i; renderMinyanim(); } },
      h('b', { text: i === 0 ? 'היום' : i === 1 ? 'מחר' : Z.DAYS[d.wd] }), h('small', { text: Z.gregDate(d.key, { day: 'numeric', month: 'numeric' }) })));
  }
  const types = h('div', { class: 'seg', role: 'group', 'aria-label': 'סוג תפילה' },
    ['הכל', 'שחרית', 'מנחה', 'ערבית', ...(day.wd === 5 ? ['קבלת שבת'] : [])].map(t =>
      h('button', { type: 'button', 'aria-pressed': String(S.type === t), text: t, onclick: () => { S.type = t; renderMinyanim(); } })));
  const search = h('label', { class: 'search' }, icon('search'),
    h('input', { id: 'q-min', type: 'search', placeholder: 'חיפוש בית כנסת, רחוב או נוסח', value: S.q, 'aria-label': 'חיפוש', oninput: e => { S.q = e.target.value.trim(); renderMinList(); } }));
  const nearBtn = h('button', { class: 'chip near', type: 'button', 'aria-pressed': String(S.near), onclick: async () => {
    if (!S.near && !S.pos && !(await locate())) return;
    S.near = !S.near; renderMinyanim();
  } }, icon('locate'), h('span', { text: 'קרוב אליי' }));
  root.append(h('div', { class: 'controls' }, days, h('div', { class: 'row-wrap' }, types, nearBtn), search));
  const listBox = h('div', { id: 'min-list' }); root.append(listBox);
  if (S.type === 'קבלת שבת' && day.wd !== 5) S.type = 'הכל';
  renderMinList();

  function renderMinList() {
    listBox.replaceChildren();
    let rows = all.filter(e => typeMatch(e.p, S.type) && textMatch(e.s, S.q));
    if (!S.list.length) return listBox.append(emptyState('טוען נתונים…', ''));
    if (!rows.length) return listBox.append(emptyState(`לא נמצאו מניינים ליום ${Z.DAYS[day.wd]}`, S.q ? 'נסו חיפוש אחר או בחרו סוג תפילה אחר.' : 'ייתכן שהמידע עדיין לא הוזן.'));
    const groups = new Map();
    for (const t of TYPES) groups.set(t, []);
    rows.forEach(e => (groups.get(e.p.type) || groups.set(e.p.type, []).get(e.p.type)).push(e));
    for (const [t, es] of groups) {
      if (!es.length) continue;
      es.sort((a, b) => S.near && S.pos ? ((a.d ?? 1e9) - (b.d ?? 1e9) || a.m - b.m) : (a.m - b.m || a.s.name.localeCompare(b.s.name, 'he')));
      const sec = h('section', { class: 'group' }, h('h2', { class: 'group-title' }, h('span', { text: t }), h('small', { text: `${es.length} מניינים` })));
      const ul = h('ul', { class: 'mlist' });
      for (const e of es) {
        const past = today && e.m < now - 3;
        const tags = [e.p.note, e.p.season === 'winter' ? 'שעון חורף' : e.p.season === 'summer' ? 'שעון קיץ' : null].filter(Boolean);
        ul.append(h('li', { class: 'mrow' + (past ? ' past' : '') },
          h('div', { class: 'mtime' }, h('strong', { text: Z.fmt(e.m) }), Z.relLabel(e.p) ? h('small', { text: Z.relLabel(e.p) }) : null),
          h('div', { class: 'minfo' },
            h('button', { class: 'linkish', type: 'button', text: e.s.name, onclick: () => openShul(e.s.id) }),
            h('span', { class: 'muted', text: [e.s.address, e.s.nusach && `נוסח ${e.s.nusach}`, distLabel(e.d)].filter(Boolean).join(' · ') }),
            tags.length ? h('span', { class: 'tags' }, tags.map(x => h('span', { class: 'tag', text: x }))) : null),
          navButtons(e.s)));
      }
      sec.append(ul); listBox.append(sec);
    }
    listBox.append(h('p', { class: 'fineprint', text: 'זמני המניינים נאספו מהציבור ומתעדכנים על ידי עורכים מורשים. ייתכנו שינויים, במיוחד בחגים ובמעבר בין שעון קיץ לחורף.' }));
  }
}
function emptyState(title, text) { return h('div', { class: 'empty' }, h('h3', { text: title }), text ? h('p', { text }) : null); }

// ---------- view: Torah lessons ----------
const AUD = { all: 'לכולם', men: 'לגברים', women: 'לנשים', youth: 'לנוער' };
function lessonEntries(dayKey, wd) {
  const z = Z.zmanimFor(dayKey), out = [];
  for (const s of S.list) for (const l of s.lessons || []) {
    if (!(l.days || []).includes(wd) || !Z.seasonOk(l, dayKey)) continue;
    const m = Z.prayerMinutes(l, z); if (m == null) continue;
    out.push({ s, l, m, d: dist(s) });
  }
  return out;
}
function renderLessons() {
  const root = $('view-lessons'); root.replaceChildren();
  const day = Z.dayFromToday(S.lDay), today = S.lDay === 0, now = Z.jlm().min;
  const days = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'בחירת יום' });
  for (let i = 0; i < 7; i++) {
    const d = Z.dayFromToday(i);
    days.append(h('button', { class: 'chip day', type: 'button', 'aria-pressed': String(S.lDay === i), onclick: () => { S.lDay = i; renderLessons(); } },
      h('b', { text: i === 0 ? 'היום' : i === 1 ? 'מחר' : Z.DAYS[d.wd] }), h('small', { text: Z.gregDate(d.key, { day: 'numeric', month: 'numeric' }) })));
  }
  const aud = h('div', { class: 'seg', role: 'group', 'aria-label': 'קהל יעד' },
    ['הכל', 'men', 'women', 'youth'].map(a => h('button', { type: 'button', 'aria-pressed': String(S.lAud === a), text: a === 'הכל' ? 'הכל' : AUD[a].replace('ל', ''),
      onclick: () => { S.lAud = a; renderLessons(); } })));
  const search = h('label', { class: 'search' }, icon('search'),
    h('input', { id: 'q-les', type: 'search', placeholder: 'חיפוש לפי נושא, רב או בית כנסת', value: S.lQ, 'aria-label': 'חיפוש שיעור', oninput: e => { S.lQ = e.target.value.trim(); renderList(); } }));
  root.append(h('div', { class: 'controls' }, h('h2', { class: 'group-title', text: 'שיעורי תורה' }), days, aud, search));
  const box = h('div'); root.append(box);
  renderList();
  function renderList() {
    box.replaceChildren();
    const total = S.list.reduce((n, s) => n + (s.lessons || []).length, 0);
    if (!total) return box.append(h('div', { class: 'empty' }, h('h3', { text: 'עדיין לא הוזנו שיעורי תורה' }),
      h('p', { text: 'השיעורים בבתי הכנסת בעיר יתווספו כאן על ידי הגבאים והעורכים המורשים.' }),
      canEdit() ? h('p', { text: 'כדי להוסיף שיעור: פתחו בית כנסת, לחצו "עריכה" והוסיפו שיעור.' }) : null));
    const q = S.lQ;
    const rows = lessonEntries(day.key, day.wd)
      .filter(e => S.lAud === 'הכל' || (e.l.audience || 'all') === S.lAud || (e.l.audience || 'all') === 'all')
      .filter(e => !q || [e.l.title, e.l.rabbi, e.l.note, e.s.name, e.s.address].some(v => (v || '').includes(q)))
      .sort((a, b) => a.m - b.m);
    if (!rows.length) return box.append(emptyState(`אין שיעורים ביום ${Z.DAYS[day.wd]}`, q ? 'נסו חיפוש אחר.' : 'בחרו יום אחר.'));
    const ul = h('ul', { class: 'mlist' });
    for (const e of rows) {
      const past = today && e.m < now - 30;
      ul.append(h('li', { class: 'mrow lrow' + (past ? ' past' : '') },
        h('div', { class: 'mtime' }, h('strong', { text: Z.fmt(e.m) }), Z.relLabel(e.l) ? h('small', { text: Z.relLabel(e.l) }) : null),
        h('div', { class: 'minfo' },
          h('span', { class: 'ltitle', text: e.l.title }),
          e.l.rabbi ? h('span', { class: 'lby', text: e.l.rabbi }) : null,
          h('button', { class: 'linkish small', type: 'button', text: e.s.name, onclick: () => openShul(e.s.id) }),
          h('span', { class: 'muted', text: [e.s.address, distLabel(e.d)].filter(Boolean).join(' · ') }),
          h('span', { class: 'tags' }, [AUD[e.l.audience || 'all'], e.l.note].filter(Boolean).map(x => h('span', { class: 'tag', text: x })))),
        navButtons(e.s)));
    }
    box.append(ul, h('p', { class: 'fineprint', text: 'פרטי השיעורים מתעדכנים על ידי הגבאים. כדאי לוודא מול בית הכנסת לפני שמגיעים.' }));
  }
}

// ---------- view: synagogues ----------
function renderShuls() {
  const root = $('view-shuls'); root.replaceChildren();
  const used = [...new Set(S.list.map(s => s.nusach).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
  const search = h('label', { class: 'search' }, icon('search'),
    h('input', { id: 'q-shul', type: 'search', placeholder: 'חיפוש לפי שם או רחוב', value: S.shulQ, 'aria-label': 'חיפוש בית כנסת', oninput: e => { S.shulQ = e.target.value.trim(); renderShulList(); } }));
  const nus = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'נוסח' },
    ['הכל', ...used].map(n => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.nusach === n), text: n, onclick: () => { S.nusach = n; renderShuls(); } })));
  const nearBtn = h('button', { class: 'chip near', type: 'button', 'aria-pressed': String(S.shulNear), onclick: async () => {
    if (!S.shulNear && !S.pos && !(await locate())) return;
    S.shulNear = !S.shulNear; renderShuls();
  } }, icon('locate'), h('span', { text: 'מיון לפי מרחק' }));
  const addBtn = canEdit() ? h('button', { class: 'btn', type: 'button', onclick: () => openEditor(null) }, icon('plus'), h('span', { text: 'בית כנסת חדש' })) : null;
  root.append(h('div', { class: 'controls' }, search, h('div', { class: 'row-wrap' }, nearBtn, addBtn), nus));
  const box = h('div', { class: 'cards' }); root.append(box);
  renderShulList();

  function renderShulList() {
    box.replaceChildren();
    const t = Z.dayFromToday(0), z = Z.zmanimFor(t.key);
    let list = S.list.filter(s => (S.nusach === 'הכל' || s.nusach === S.nusach) && textMatch(s, S.shulQ));
    list = list.map(s => ({ s, d: dist(s) }))
      .sort((a, b) => S.shulNear && S.pos ? ((a.d ?? 1e9) - (b.d ?? 1e9)) : a.s.name.localeCompare(b.s.name, 'he'));
    if (!list.length) return box.append(emptyState('לא נמצא בית כנסת', 'נסו לחפש בשם אחר או לבחור "הכל".'));
    box.append(h('p', { class: 'count', text: `${list.length} בתי כנסת` }));
    for (const { s, d } of list) {
      const todayBits = TYPES.map(type => {
        const ms = (s.prayers || []).filter(p => p.type === type && (p.days || []).includes(t.wd) && Z.seasonOk(p, t.key)).map(p => Z.prayerMinutes(p, z)).filter(m => m != null).sort((a, b) => a - b);
        return ms.length ? `${type} ${[...new Set(ms)].slice(0, 3).map(Z.fmt).join(', ')}` : null;
      }).filter(Boolean);
      box.append(h('article', { class: 'card' },
        h('button', { class: 'card-hit', type: 'button', 'aria-label': `פרטים על ${s.name}`, onclick: () => openShul(s.id) },
          h('div', { class: 'card-head' }, h('h3', { text: s.name }), s.nusach ? h('span', { class: 'pill', text: s.nusach }) : null),
          h('span', { class: 'muted', text: [s.address, distLabel(d)].filter(Boolean).join(' · ') }),
          h('span', { class: 'today-line', text: todayBits.length ? 'היום: ' + todayBits.join(' · ') : 'אין זמני תפילה להיום' })),
        navButtons(s)));
    }
  }
}

// ---------- synagogue sheet ----------
function openSheet(build) {
  const dlg = $('sheet'), body = $('sheet-body'); body.replaceChildren(); build(body);
  if (!dlg.open) dlg.showModal();
  body.scrollTop = 0;
}
function closeSheet() { const d = $('sheet'); if (d.open) d.close(); S.openId = null; }
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) closeSheet(); });
$('sheet').addEventListener('close', () => { S.openId = null; });

function openShul(id) {
  const s = S.list.find(x => x.id === id); if (!s) return;
  S.openId = id;
  openSheet(body => {
    const t = Z.dayFromToday(0), z = Z.zmanimFor(t.key);
    body.append(h('div', { class: 'sheet-head' },
      h('div', {}, h('h2', { id: 'sheet-title', text: s.name }),
        h('p', { class: 'muted', text: [s.address && `${s.address}, בת ים`, s.nusach && `נוסח ${s.nusach}`].filter(Boolean).join(' · ') })),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'סגירה', onclick: closeSheet }, icon('close'))));
    body.append(navButtons(s, 'big'));
    if (s.phone) body.append(h('a', { class: 'callbtn', href: `tel:${s.phone.replace(/[^\d+]/g, '')}` }, icon('phone'), h('span', { text: s.phone })));
    if (!hasLoc(s)) body.append(h('p', { class: 'fineprint', text: 'המיקום המדויק לא ידוע. הניווט מתבצע לפי הכתובת.' }));
    if (s.notes) body.append(h('p', { class: 'notes', text: s.notes }));

    const ps = s.prayers || [];
    if (!ps.length && !(s.lessons || []).length) body.append(emptyState('עדיין לא הוזנו זמני תפילה', 'יודעים מתי מתפללים כאן? פנו לגבאי או למועצה הדתית.'));
    for (const type of [...TYPES, ...new Set(ps.map(p => p.type).filter(t => !TYPES.includes(t)))]) {
      const rows = ps.filter(p => p.type === type);
      if (!rows.length) continue;
      rows.sort((a, b) => Math.min(...(a.days?.length ? a.days : [9])) - Math.min(...(b.days?.length ? b.days : [9])) || (Z.prayerMinutes(a, z) ?? 0) - (Z.prayerMinutes(b, z) ?? 0));
      body.append(h('section', { class: 'sched' }, h('h3', { text: type }),
        h('ul', {}, rows.map(p => h('li', {},
          h('span', { class: 'sd', text: Z.daysLabel(p.days, p.note) + (p.note && p.days?.length ? ` · ${p.note}` : '') }),
          h('span', { class: 'st' },
            h('strong', { text: p.mode && p.mode !== 'fixed' ? Z.fmt(Z.prayerMinutes(p, z)) : p.time }),
            p.mode && p.mode !== 'fixed' ? h('small', { text: `${Z.relLabel(p)} · לפי היום` }) : null),
          p.season && p.season !== 'all' ? h('span', { class: 'tag', text: p.season === 'winter' ? 'חורף' : 'קיץ' }) : null)))));
    }
    const ls = s.lessons || [];
    if (ls.length) body.append(h('section', { class: 'sched lessons-sheet' }, h('h3', { text: 'שיעורי תורה' }),
      h('ul', {}, [...ls].sort((a, b) => Math.min(...(a.days?.length ? a.days : [9])) - Math.min(...(b.days?.length ? b.days : [9]))).map(l => h('li', {},
        h('span', { class: 'sd' }, h('b', { text: l.title }), h('span', { class: 'muted', text: [l.rabbi, Z.daysLabel(l.days, l.note), AUD[l.audience || 'all']].filter(Boolean).join(' · ') })),
        h('span', { class: 'st' }, h('strong', { text: l.mode && l.mode !== 'fixed' ? Z.fmt(Z.prayerMinutes(l, z)) : l.time }),
          l.mode && l.mode !== 'fixed' ? h('small', { text: Z.relLabel(l) }) : null))))));
    const upd = s.updatedAt ? `עודכן ב-${new Date(s.updatedAt).toLocaleDateString('he-IL')}` : s.sourceUpdated ? `המידע עודכן לאחרונה ב-${s.sourceUpdated}` : 'תאריך העדכון האחרון לא ידוע';
    body.append(h('p', { class: 'fineprint', text: `${upd}. ראיתם טעות? עדכנו את הגבאי או את המועצה הדתית.` }));
    if (canEdit()) body.append(h('div', { class: 'editbar' }, h('button', { class: 'btn', type: 'button', onclick: () => openEditor(s) }, icon('edit'), h('span', { text: 'עריכת בית הכנסת והזמנים' }))));
  });
}

// ---------- view: zmanim ----------
function renderZmanim() {
  const root = $('view-zmanim'); root.replaceChildren();
  const today = Z.dayFromToday(0);
  if (!S.zKey) S.zKey = today.key;
  const key = S.zKey, z = Z.zmanimFor(key), isToday = key === today.key, now = Z.jlm().min;
  const wd = Z.shiftKey(key, 0).wd;
  root.append(h('div', { class: 'datebar' },
    h('button', { class: 'iconbtn flip', type: 'button', 'aria-label': 'יום קודם', onclick: () => { S.zKey = Z.shiftKey(key, -1).key; renderZmanim(); } }, icon('chev')),
    h('div', { class: 'datebar-mid' },
      h('strong', { text: `יום ${Z.DAYS[wd]} · ${z.heb || Z.hebDate(key)}` }),
      h('span', { class: 'muted', text: Z.gregDate(key, { day: 'numeric', month: 'long', year: 'numeric' }) }),
      !isToday ? h('button', { class: 'linkish small', type: 'button', text: 'חזרה להיום', onclick: () => { S.zKey = today.key; renderZmanim(); } }) : null),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'יום הבא', onclick: () => { S.zKey = Z.shiftKey(key, 1).key; renderZmanim(); } }, icon('chev'))));

  // Shabbat / Yom Tov card
  const sh = Z.upcomingShabbat(key), chag = Z.upcomingChag(key);
  const cards = h('div', { class: 'shabbat-row' });
  for (const s of [sh, chag].filter(Boolean)) {
    const endZ = Z.zmanimFor(s.end);
    if (s.yomtov && sh && s.end > Z.shiftKey(key, 21).key) continue;
    cards.append(h('article', { class: 'shabbat' + (s.yomtov ? ' chag' : '') },
      h('span', { class: 'eyebrow', text: s.yomtov ? 'החג הקרוב' : 'השבת הקרובה' }),
      h('h3', { text: s.yomtov ? s.name : `פרשת ${s.name}` }),
      h('span', { class: 'muted', text: s.heb }),
      h('div', { class: 'sh-times' },
        s.candles ? h('div', {}, icon('candle'), h('span', { text: 'הדלקת נרות' }), h('strong', { text: s.candles })) : null,
        h('div', {}, h('span', { text: s.yomtov ? 'צאת החג' : 'צאת השבת' }), h('strong', { text: s.havdalah })),
        endZ.tzeitRT != null ? h('div', {}, h('span', { text: 'לרבנו תם' }), h('strong', { text: Z.fmt(endZ.tzeitRT) })) : null)));
  }
  if (cards.childElementCount) root.append(cards);

  const rows = Z.ZMANIM_ROWS.filter(([k]) => z[k] != null);
  const nextK = isToday ? (rows.find(([k]) => z[k] >= now) || [])[0] : null;
  const list = h('ul', { class: 'zlist' });
  for (const [k, label] of rows) {
    const past = isToday && z[k] < now;
    list.append(h('li', { class: (past ? 'past ' : '') + (k === nextK ? 'next' : '') },
      h('span', { text: label }), k === nextK ? h('span', { class: 'pill gold', text: 'הזמן הבא' }) : null, h('strong', { text: Z.fmt(z[k]) })));
  }
  if (z.erev && z.erev.candles) list.append(h('li', { class: 'hl' }, h('span', { text: 'הדלקת נרות' }), h('strong', { text: z.erev.candles })));
  if (z.motzei && z.motzei.havdalah) list.append(h('li', { class: 'hl' }, h('span', { text: z.motzei.yomtov ? 'צאת החג' : 'צאת השבת' }), h('strong', { text: z.motzei.havdalah })));
  root.append(h('section', { class: 'zcard' }, h('h2', { text: 'זמני היום בבת ים' }), list,
    z.daf ? h('p', { class: 'daf' }, h('span', { text: 'דף יומי: ' }), h('b', { text: z.daf })) : null,
    h('p', { class: 'fineprint', text: z.source === 'table'
      ? 'הזמנים לפי שיטת לוח אור החיים לעיר בת ים (calendar.2net.co.il).'
      : 'לתאריך הזה עדיין אין נתונים מלוח אור החיים. מוצגים זמני זריחה ושקיעה מחושבים, ייתכן הפרש של דקה עד שתיים.' })));
}

// ---------- view: more ----------
function renderMore() {
  const root = $('view-more'); root.replaceChildren();
  const sizes = [[1, 'רגיל'], [1.15, 'גדול'], [1.3, 'גדול מאוד']];
  root.append(h('section', { class: 'panel' }, h('h2', { text: 'נגישות' }),
    h('div', { class: 'field' }, h('span', { class: 'lbl', id: 'lbl-size', text: 'גודל טקסט' }),
      h('div', { class: 'seg', role: 'group', 'aria-labelledby': 'lbl-size' }, sizes.map(([v, l]) =>
        h('button', { type: 'button', 'aria-pressed': String(S.prefs.size === v), text: l, onclick: () => { S.prefs.size = v; applyPrefs(); renderMore(); } })))),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', id: 'pref-contrast', checked: S.prefs.contrast || null, onchange: e => { S.prefs.contrast = e.target.checked; applyPrefs(); } }),
      h('span', { text: 'ניגודיות גבוהה' })),
    h('p', { class: 'fineprint', text: 'האפליקציה תומכת בקורא מסך (TalkBack ו-VoiceOver), בהגדלת טקסט ובניגודיות גבוהה.' })));

  root.append(renderEditorsPanel());

  root.append(h('section', { class: 'panel' }, h('h2', { text: 'על האפליקציה' }),
    h('p', { text: 'זמני התפילות ושיעורי התורה בבתי הכנסת בבת ים, ניווט לכל בית כנסת וזמני היום לפי לוח אור החיים.' }),
    h('ul', { class: 'credits' },
      h('li', { text: 'זמני היום והשבת: לוח אור החיים, calendar.2net.co.il' }),
      h('li', { text: 'נתוני הפתיחה של בתי הכנסת: מאגר בתי הכנסת של אתר כיפה, בעדכון עורכים מורשים' }),
      h('li', { text: `מקור הנתונים כרגע: ${S.meta.source === 'live' ? 'מאגר מקוון (מתעדכן)' : 'קובץ מקומי באפליקציה'}` })),
    h('p', { class: 'fineprint', text: 'גרסה 1.0' })));
}

// ---------- editors: auth, approvals ----------
function canEdit() { return S.user && (S.user.role === 'editor' || S.user.role === 'admin'); }
function renderEditorsPanel() {
  const p = h('section', { class: 'panel' }, h('h2', { text: 'כניסת עורכים' }));
  if (!store.LIVE) {
    p.append(h('p', { class: 'muted', text: 'עריכת הנתונים תיפתח אחרי חיבור האפליקציה למאגר הנתונים המקוון (Firebase).' }));
    return p;
  }
  const u = S.user;
  if (!u) {
    p.append(h('p', { class: 'muted', text: 'הוספה ועדכון של בתי כנסת וזמנים פתוחים רק לגבאים ולנציגים שקיבלו אישור מהמועצה הדתית.' }));
    const err = h('p', { class: 'err', role: 'alert' });
    const email = h('input', { id: 'li-email', type: 'email', autocomplete: 'email', dir: 'ltr', required: true });
    const pass = h('input', { id: 'li-pass', type: 'password', autocomplete: 'current-password', dir: 'ltr', required: true });
    p.append(h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      try { await store.signIn(email.value.trim(), pass.value); toast('נכנסת בהצלחה.'); } catch (ex) { err.textContent = store.errorText(ex); }
    } },
      h('div', { class: 'field' }, h('label', { for: 'li-email', text: 'אימייל' }), email),
      h('div', { class: 'field' }, h('label', { for: 'li-pass', text: 'סיסמה' }), pass), err,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit', text: 'כניסה' }),
        h('button', { class: 'btn ghost', type: 'button', text: 'שכחתי סיסמה', onclick: async () => {
          if (!email.value.trim()) { err.textContent = 'כתבו את האימייל ואז לחצו שוב על "שכחתי סיסמה".'; return; }
          try { await store.resetPassword(email.value.trim()); toast('שלחנו קישור לאיפוס הסיסמה לאימייל.'); } catch (ex) { err.textContent = store.errorText(ex); }
        } }))));
    p.append(h('details', { class: 'req' }, h('summary', { text: 'גבאי או נציג בית כנסת? בקשו הרשאת עריכה' }), requestForm()));
    return p;
  }
  const roleText = { admin: 'מנהל מערכת', editor: 'עורך מורשה', pending: 'הבקשה שלך ממתינה לאישור', none: 'אין לך הרשאת עריכה' }[u.role];
  p.append(h('p', {}, h('span', { text: 'מחובר/ת: ' }), h('b', { dir: 'ltr', text: u.email })), h('p', { class: 'pill ' + (canEdit() ? 'ok' : 'gold'), text: roleText }));
  if (u.role === 'none') p.append(requestForm());
  if (canEdit()) p.append(h('p', { class: 'muted', text: 'כדי לערוך, פתחו בית כנסת ולחצו "עריכה", או הוסיפו בית כנסת חדש.' }),
    h('button', { class: 'btn', type: 'button', onclick: () => openEditor(null) }, icon('plus'), h('span', { text: 'בית כנסת חדש' })));
  if (u.role === 'admin') p.append(adminBox());
  p.append(h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', text: 'יציאה', onclick: async () => { await store.signOut(); toast('יצאת מהחשבון.'); } })));
  return p;
}
function requestForm() {
  const err = h('p', { class: 'err', role: 'alert' });
  const f = { name: h('input', { id: 'rq-name', required: true, autocomplete: 'name' }), phone: h('input', { id: 'rq-phone', type: 'tel', dir: 'ltr', autocomplete: 'tel' }),
    role: h('input', { id: 'rq-role', placeholder: 'לדוגמה: גבאי בית הכנסת אוהל משה' }),
    email: h('input', { id: 'rq-email', type: 'email', dir: 'ltr', required: true, autocomplete: 'email', value: S.user?.email || '' }),
    pass: h('input', { id: 'rq-pass', type: 'password', dir: 'ltr', required: true, autocomplete: 'new-password', minlength: '6' }) };
  return h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault(); err.textContent = '';
    if (!f.name.value.trim()) { err.textContent = 'כתבו שם מלא.'; return; }
    try { await store.requestAccess({ email: f.email.value.trim(), password: f.pass.value, name: f.name.value.trim(), phone: f.phone.value.trim(), role: f.role.value.trim() });
      toast('הבקשה נשלחה. אחרי אישור המועצה הדתית תוכלו לערוך.'); } catch (ex) { err.textContent = store.errorText(ex); }
  } },
    h('div', { class: 'field' }, h('label', { for: 'rq-name', text: 'שם מלא' }), f.name),
    h('div', { class: 'field' }, h('label', { for: 'rq-role', text: 'תפקיד ובית כנסת' }), f.role),
    h('div', { class: 'field' }, h('label', { for: 'rq-phone', text: 'טלפון' }), f.phone),
    h('div', { class: 'field' }, h('label', { for: 'rq-email', text: 'אימייל' }), f.email),
    h('div', { class: 'field' }, h('label', { for: 'rq-pass', text: 'סיסמה (6 תווים לפחות)' }), f.pass), err,
    h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit', text: 'שליחת בקשה' })));
}
function adminBox() {
  const box = h('div', { class: 'admin' }, h('h3', { text: 'ניהול הרשאות' }), h('p', { class: 'muted', text: 'טוען…' }));
  store.listRequests().then(({ requests, editors }) => {
    box.replaceChildren(h('h3', { text: `בקשות ממתינות (${requests.length})` }));
    if (!requests.length) box.append(h('p', { class: 'muted', text: 'אין בקשות חדשות.' }));
    requests.forEach(r => box.append(h('div', { class: 'person' },
      h('div', {}, h('b', { text: r.name || r.email }), h('span', { class: 'muted', text: [r.role, r.phone, r.email].filter(Boolean).join(' · ') })),
      h('div', { class: 'actions' },
        h('button', { class: 'btn small', type: 'button', text: 'אישור', onclick: async () => { try { await store.approve(r, S.user); toast(`${r.name || r.email} קיבל/ה הרשאת עריכה.`); renderMore(); } catch (e) { toast(store.errorText(e)); } } }),
        h('button', { class: 'btn ghost small', type: 'button', text: 'דחייה', onclick: async () => { try { await store.reject(r.uid); renderMore(); } catch (e) { toast(store.errorText(e)); } } })))));
    box.append(h('h3', { text: `עורכים מורשים (${editors.length})` }));
    editors.forEach(r => box.append(h('div', { class: 'person' },
      h('div', {}, h('b', { text: r.name || r.email }), h('span', { class: 'muted', text: [r.phone, r.email].filter(Boolean).join(' · ') })),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרת הרשאה', onclick: async e => {
        const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'לחצו שוב לאישור'; return; }
        try { await store.revoke(r.uid); renderMore(); } catch (ex) { toast(store.errorText(ex)); } } }))));
    if (S.meta.source !== 'live') box.append(h('h3', { text: 'נתוני פתיחה' }),
      h('p', { class: 'muted', text: `המאגר המקוון ריק. אפשר לייבא אליו את ${S.list.length} בתי הכנסת שמגיעים עם האפליקציה, ואז לעדכן אותם.` }),
      h('button', { class: 'btn', type: 'button', text: 'ייבוא נתוני הפתיחה', onclick: async e => {
        e.currentTarget.disabled = true; try { const n = await store.importBundled(S.user); toast(`יובאו ${n} בתי כנסת.`); } catch (ex) { toast(store.errorText(ex)); e.currentTarget.disabled = false; } } }));
  }).catch(e => box.replaceChildren(h('p', { class: 'err', text: store.errorText(e) })));
  return box;
}

// ---------- editor form ----------
const MODES = [['fixed', 'שעה קבועה'], ['sunrise', 'ביחס לנץ'], ['sunset', 'ביחס לשקיעה'], ['tzeit', 'ביחס לצאת הכוכבים'], ['candles', 'ביחס להדלקת נרות'], ['havdalah', 'ביחס לצאת השבת']];
function openEditor(orig) {
  const s = orig ? JSON.parse(JSON.stringify(orig)) : { name: '', nusach: '', address: '', phone: '', notes: '', lat: null, lng: null, prayers: [] };
  let seq = 0; s.prayers.forEach(p => (p._k = ++seq)); s.lessons = s.lessons || []; s.lessons.forEach(l => (l._k = ++seq));
  openSheet(body => {
    const err = h('p', { class: 'err', role: 'alert' });
    const nusSel = h('select', { id: 'ed-nusach' }, h('option', { value: '', text: 'לא ידוע' }), [...new Set([...NUSACHIM, s.nusach].filter(Boolean))].map(n => h('option', { value: n, text: n, selected: n === s.nusach || null })));
    const f = {
      name: h('input', { id: 'ed-name', value: s.name, required: true, maxlength: '80' }),
      address: h('input', { id: 'ed-address', value: s.address, required: true, maxlength: '120', placeholder: 'רחוב ומספר' }),
      phone: h('input', { id: 'ed-phone', value: s.phone || '', type: 'tel', dir: 'ltr', maxlength: '20' }),
      notes: h('textarea', { id: 'ed-notes', maxlength: '500', placeholder: 'עזרת נשים, נגישות, כניסה…' }),
      loc: h('input', { id: 'ed-loc', dir: 'ltr', value: hasLoc(s) ? `${s.lat}, ${s.lng}` : '', placeholder: '32.0154, 34.7489' }),
    };
    f.notes.value = s.notes || '';
    const plist = h('div', { class: 'plist' });
    const renderP = () => { plist.replaceChildren(...s.prayers.map(p => prayerEditor(p, () => { s.prayers = s.prayers.filter(x => x !== p); renderP(); }))); };
    renderP();
    const llist = h('div', { class: 'plist' });
    const renderL = () => { llist.replaceChildren(...s.lessons.map(l => lessonEditor(l, () => { s.lessons = s.lessons.filter(x => x !== l); renderL(); }))); };
    renderL();
    body.append(h('div', { class: 'sheet-head' }, h('h2', { id: 'sheet-title', text: orig ? `עריכת ${orig.name}` : 'בית כנסת חדש' }),
      h('button', { class: 'iconbtn', type: 'button', 'aria-label': 'סגירה בלי לשמור', onclick: () => (orig ? openShul(orig.id) : closeSheet()) }, icon('close'))));
    const form = h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      s.name = f.name.value.trim(); s.address = f.address.value.trim(); s.phone = f.phone.value.trim(); s.notes = f.notes.value.trim(); s.nusach = nusSel.value;
      if (!s.name) { err.textContent = 'חסר שם לבית הכנסת.'; return f.name.focus(); }
      if (!s.address) { err.textContent = 'חסרה כתובת. בלעדיה אי אפשר לנווט.'; return f.address.focus(); }
      const loc = f.loc.value.trim();
      if (loc) {
        const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(loc);
        if (!m || +m[1] < 31.98 || +m[1] > 32.05 || +m[2] < 34.72 || +m[2] > 34.8) { err.textContent = 'המיקום שהוזן לא נמצא בבת ים. הדביקו קואורדינטות או קישור מגוגל מפות.'; return f.loc.focus(); }
        s.lat = +(+m[1]).toFixed(6); s.lng = +(+m[2]).toFixed(6);
      } else { s.lat = null; s.lng = null; }
      for (const p of s.prayers) {
        if (!p.days?.length && !p.note) { err.textContent = `בתפילת ${p.type}: סמנו ימים או כתבו הערה (למשל ראש חודש).`; return; }
        if ((p.mode || 'fixed') === 'fixed' && !/^\d{2}:\d{2}$/.test(p.time || '')) { err.textContent = `בתפילת ${p.type}: חסרה שעה.`; return; }
      }
      for (const l of s.lessons) {
        if (!l.title?.trim()) { err.textContent = 'לכל שיעור צריך נושא או שם.'; return; }
        if (!l.days?.length) { err.textContent = `בשיעור "${l.title}": סמנו לפחות יום אחד.`; return; }
        if ((l.mode || 'fixed') === 'fixed' && !/^\d{2}:\d{2}$/.test(l.time || '')) { err.textContent = `בשיעור "${l.title}": חסרה שעה.`; return; }
      }
      const outLessons = s.lessons.map(({ _k, ...l }, i) => ({ ...l, title: l.title.trim(), id: l.id || `l${Date.now().toString(36)}${i}` }));
      const out = { ...s, lessons: outLessons, prayers: s.prayers.map(({ _k, ...p }, i) => ({ ...p, id: p.id || `p${Date.now().toString(36)}${i}` })) };
      const btn = e.submitter; if (btn) btn.disabled = true;
      try { const id = await store.saveSynagogue(out, S.user); toast('נשמר. השינוי מופיע אצל כל המשתמשים.'); S.pendingOpen = id; }
      catch (ex) { err.textContent = store.errorText(ex); if (btn) btn.disabled = false; }
    } },
      h('div', { class: 'field' }, h('label', { for: 'ed-name', text: 'שם בית הכנסת' }), f.name),
      h('div', { class: 'two' }, h('div', { class: 'field' }, h('label', { for: 'ed-address', text: 'כתובת' }), f.address), h('div', { class: 'field' }, h('label', { for: 'ed-nusach', text: 'נוסח' }), nusSel)),
      h('div', { class: 'field' }, h('label', { for: 'ed-loc', text: 'מיקום מדויק לניווט' }), h('div', { class: 'inline' }, f.loc,
        h('button', { class: 'btn ghost small', type: 'button', onclick: async () => { if (await locate()) f.loc.value = `${S.pos.lat.toFixed(6)}, ${S.pos.lng.toFixed(6)}`; } }, icon('locate'), h('span', { text: 'אני כאן' }))),
        h('span', { class: 'hint', text: 'עומדים בפתח בית הכנסת? לחצו "אני כאן". אפשר גם להדביק קישור מגוגל מפות.' })),
      h('div', { class: 'field' }, h('label', { for: 'ed-phone', text: 'טלפון (לא חובה)' }), f.phone),
      h('div', { class: 'field' }, h('label', { for: 'ed-notes', text: 'הערות' }), f.notes),
      h('h3', { text: 'זמני תפילה' }), plist,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { s.prayers.push({ _k: ++seq, type: 'שחרית', days: [0, 1, 2, 3, 4], mode: 'fixed', time: '', season: 'all' }); renderP(); plist.lastChild?.querySelector('select')?.focus(); } }, icon('plus'), h('span', { text: 'הוספת תפילה' })),
      h('h3', { text: 'שיעורי תורה' }), llist,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { s.lessons.push({ _k: ++seq, title: '', rabbi: '', days: [], mode: 'fixed', time: '', audience: 'all', season: 'all' }); renderL(); llist.lastChild?.querySelector('input')?.focus(); } }, icon('plus'), h('span', { text: 'הוספת שיעור' })),
      err,
      h('div', { class: 'actions sticky' }, h('button', { class: 'btn', type: 'submit', text: 'שמירה' }),
        orig ? h('button', { class: 'btn ghost danger', type: 'button', text: 'מחיקת בית הכנסת', onclick: async e => {
          const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'לחצו שוב למחיקה סופית'; return; }
          try { await store.deleteSynagogue(orig.id); toast('בית הכנסת נמחק.'); closeSheet(); } catch (ex) { err.textContent = store.errorText(ex); }
        } }) : null));
    body.append(form);
  });
}
function prayerEditor(p, remove) {
  const id = `pe${p._k}`;
  const timeIn = h('input', { id: id + 't', type: 'time', dir: 'ltr', value: p.time || '', oninput: e => (p.time = e.target.value), 'aria-label': 'שעה' });
  const offIn = h('input', { id: id + 'o', type: 'number', min: '0', max: '240', dir: 'ltr', value: String(Math.abs(+p.offset || 0)), 'aria-label': 'דקות',
    oninput: e => (p.offset = (Number(e.target.value) || 0) * (p.offset < 0 || dirSel.value === '-1' ? -1 : 1)) });
  const dirSel = h('select', { 'aria-label': 'לפני או אחרי', onchange: e => (p.offset = Math.abs(+p.offset || 0) * +e.target.value) },
    h('option', { value: '-1', text: 'לפני', selected: (+p.offset || 0) <= 0 || null }), h('option', { value: '1', text: 'אחרי', selected: (+p.offset || 0) > 0 || null }));
  const rel = h('div', { class: 'inline' }, offIn, h('span', { text: 'דק׳' }), dirSel);
  const sync = () => { const fixed = (p.mode || 'fixed') === 'fixed'; timeIn.hidden = !fixed; rel.hidden = fixed; };
  const days = h('div', { class: 'days', role: 'group', 'aria-label': 'ימים' }, Z.DAYS_SHORT.map((d, i) =>
    h('button', { type: 'button', class: 'day', 'aria-pressed': String((p.days || []).includes(i)), 'aria-label': `יום ${Z.DAYS[i]}`, text: d, onclick: e => {
      p.days = (p.days || []).includes(i) ? p.days.filter(x => x !== i) : [...(p.days || []), i].sort();
      e.currentTarget.setAttribute('aria-pressed', String(p.days.includes(i)));
    } })));
  const el = h('fieldset', { class: 'pedit' }, h('legend', { class: 'vh', text: `תפילת ${p.type}` }),
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'תפילה', onchange: e => (p.type = e.target.value) }, TYPES.map(t => h('option', { value: t, text: t, selected: t === p.type || null }))),
      h('select', { 'aria-label': 'אופן קביעת הזמן', onchange: e => { p.mode = e.target.value; if (p.mode !== 'fixed' && p.offset == null) p.offset = 0; sync(); } },
        MODES.map(([v, l]) => h('option', { value: v, text: l, selected: v === (p.mode || 'fixed') || null }))),
      timeIn, rel),
    days,
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'עונה', onchange: e => (p.season = e.target.value) },
        [['all', 'כל השנה'], ['winter', 'שעון חורף'], ['summer', 'שעון קיץ']].map(([v, l]) => h('option', { value: v, text: l, selected: v === (p.season || 'all') || null }))),
      h('input', { placeholder: 'הערה (למשל ראש חודש)', value: p.note || '', 'aria-label': 'הערה', oninput: e => (p.note = e.target.value.trim() || undefined) }),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרה', onclick: remove })));
  sync();
  return el;
}

function lessonEditor(l, remove) {
  const timeIn = h('input', { type: 'time', dir: 'ltr', value: l.time || '', oninput: e => (l.time = e.target.value), 'aria-label': 'שעת השיעור' });
  const offIn = h('input', { type: 'number', min: '0', max: '240', dir: 'ltr', value: String(Math.abs(+l.offset || 0)), 'aria-label': 'דקות',
    oninput: e => (l.offset = (Number(e.target.value) || 0) * (dirSel.value === '-1' ? -1 : 1)) });
  const dirSel = h('select', { 'aria-label': 'לפני או אחרי', onchange: e => (l.offset = Math.abs(+l.offset || 0) * +e.target.value) },
    h('option', { value: '-1', text: 'לפני', selected: (+l.offset || 0) <= 0 || null }), h('option', { value: '1', text: 'אחרי', selected: (+l.offset || 0) > 0 || null }));
  const rel = h('div', { class: 'inline' }, offIn, h('span', { text: 'דק׳' }), dirSel);
  const sync = () => { const fixed = (l.mode || 'fixed') === 'fixed'; timeIn.hidden = !fixed; rel.hidden = fixed; };
  const days = h('div', { class: 'days', role: 'group', 'aria-label': 'ימי השיעור' }, Z.DAYS_SHORT.map((d, i) =>
    h('button', { type: 'button', class: 'day', 'aria-pressed': String((l.days || []).includes(i)), 'aria-label': `יום ${Z.DAYS[i]}`, text: d, onclick: e => {
      l.days = (l.days || []).includes(i) ? l.days.filter(x => x !== i) : [...(l.days || []), i].sort();
      e.currentTarget.setAttribute('aria-pressed', String(l.days.includes(i)));
    } })));
  const el = h('fieldset', { class: 'pedit' }, h('legend', { class: 'vh', text: 'שיעור תורה' }),
    h('div', { class: 'inline' },
      h('input', { placeholder: 'נושא השיעור (למשל: דף יומי, הלכה, פרשת השבוע)', value: l.title || '', 'aria-label': 'נושא השיעור', oninput: e => (l.title = e.target.value) }),
      h('input', { placeholder: 'מעביר השיעור', value: l.rabbi || '', 'aria-label': 'מעביר השיעור', oninput: e => (l.rabbi = e.target.value.trim() || undefined) })),
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'אופן קביעת הזמן', onchange: e => { l.mode = e.target.value; if (l.mode !== 'fixed' && l.offset == null) l.offset = 0; sync(); } },
        MODES.map(([v, t]) => h('option', { value: v, text: t, selected: v === (l.mode || 'fixed') || null }))),
      timeIn, rel,
      h('select', { 'aria-label': 'קהל יעד', onchange: e => (l.audience = e.target.value) },
        Object.entries(AUD).map(([v, t]) => h('option', { value: v, text: t, selected: v === (l.audience || 'all') || null })))),
    days,
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'עונה', onchange: e => (l.season = e.target.value) },
        [['all', 'כל השנה'], ['winter', 'שעון חורף'], ['summer', 'שעון קיץ']].map(([v, t]) => h('option', { value: v, text: t, selected: v === (l.season || 'all') || null }))),
      h('input', { placeholder: 'הערה (למשל: בין מנחה לערבית)', value: l.note || '', 'aria-label': 'הערה', oninput: e => (l.note = e.target.value.trim() || undefined) }),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרה', onclick: remove })));
  sync();
  return el;
}

// ---------- routing ----------
function setView(v) {
  S.view = v;
  for (const b of document.querySelectorAll('.tabbar button')) {
    if (b.dataset.view === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  for (const id of ['minyanim', 'lessons', 'shuls', 'zmanim', 'more']) $('view-' + id).hidden = id !== v;
  render();
  window.scrollTo({ top: 0 });
}
function render() {
  if (S.view === 'minyanim') renderMinyanim();
  else if (S.view === 'lessons') renderLessons();
  else if (S.view === 'shuls') renderShuls();
  else if (S.view === 'zmanim') renderZmanim();
  else renderMore();
}
document.querySelectorAll('.tabbar button').forEach(b => b.addEventListener('click', () => setView(b.dataset.view)));

// ---------- boot ----------
async function boot() {
  applyPrefs();
  await Z.loadZmanim();
  renderHeader();
  render();
  store.subscribeSynagogues((list, meta) => {
    S.list = list; S.meta = meta;
    if (S.pendingOpen && list.some(s => s.id === S.pendingOpen)) { const id = S.pendingOpen; S.pendingOpen = null; render(); openShul(id); return; }
    const active = document.activeElement;
    if (!(active && active.tagName === 'INPUT' && $('sheet').contains(active))) {
      if (!$('sheet').open || !S.openId) render();
      if (S.openId && $('sheet').open && !$('sheet').querySelector('form')) openShul(S.openId);
    }
  }, () => toast('אין חיבור למאגר הנתונים. מוצגים הנתונים האחרונים שנשמרו.'));
  store.watchUser(u => { S.user = u; render(); });
  setInterval(() => {
    renderHeader();
    const a = document.activeElement;
    if (!$('sheet').open && !(a && a.tagName === 'INPUT') && (S.view === 'minyanim' || S.view === 'lessons' || S.view === 'zmanim')) render();
  }, 60000);
  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('backButton', () => {
      if ($('sheet').open) closeSheet();
      else if (S.view !== 'minyanim') setView('minyanim');
      else CapApp.exitApp();
    });
  } else if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
