import { Geolocation } from '@capacitor/geolocation';
import { t } from './i18n.js';

export const COUNCIL = { phone: '03-5068883', whatsapp: '972508785115', address: 'פנקס 2, בת ים', site: 'https://www.mdby.org.il', email: 'rabanut-batyam@walla.co.il' };
export const S = {
  data: { synagogues: [], lessons: [], mikvaot: [], businesses: [], gemachs: [], geniza: [], institutions: [], announcements: [], events: [] },
  mikvaotGeneral: {}, eruv: null, meta: {}, user: null, pos: null, near: false,
  prefs: { size: 1, contrast: false, lang: 'he', push: true },
};
try { Object.assign(S.prefs, JSON.parse(localStorage.getItem('mdby-prefs') || '{}')); } catch {}
export function savePrefs() { try { localStorage.setItem('mdby-prefs', JSON.stringify(S.prefs)); } catch {} }

/** Element builder. All text goes through textContent; `html` is only used for our own static SVG icons. */
export function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; e.append(c.nodeType ? c : String(c)); }
  return e;
}
const P = {
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  shul: '<path d="M3 21h18M5 21V10l7-5 7 5v11"/><path d="M10 21v-5a2 2 0 0 1 4 0v5"/>',
  mikve: '<path d="M2 17c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0M2 21c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 6 0"/><path d="M7 14V5a2 2 0 0 1 4 0M13 14V5a2 2 0 0 1 4 0M7 8h6M7 11h6"/>',
  book: '<path d="M3 5a2 2 0 0 1 2-2h6v17H5a2 2 0 0 0-2 2z"/><path d="M21 5a2 2 0 0 0-2-2h-6v17h6a2 2 0 0 1 2 2z"/>',
  food: '<path d="M7 2v9M4 2v5a3 3 0 0 0 6 0V2M7 11v11M17 2c-2 2-3 5-3 8h3v12"/>',
  sun: '<path d="M4 17a8 8 0 0 1 16 0M2 21h20M12 5v2M5 9.5l1.4 1M19 9.5l-1.4 1"/>',
  eruv: '<path d="M4 21V8M20 21V8M2 8c3-2 7-3 10-3s7 1 10 3"/>',
  heart: '<path d="M12 20s-7-4.3-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.7-7 10-7 10z"/>',
  office: '<path d="M4 21V7l8-4 8 4v14M2 21h20M9 21v-6h6v6M8 10h2M14 10h2"/>',
  school: '<path d="M2 9l10-5 10 5-10 5z"/><path d="M6 11v5c3 2 9 2 12 0v-5"/>',
  star: '<path d="M12 3l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8L3.5 9.2l5.9-.9z"/>',
  nav: '<path d="M3 11l18-8-8 18-2-8-8-2z"/>',
  map: '<path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z"/><circle cx="12" cy="10" r="2.5"/>',
  phone: '<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A17 17 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',
  loc: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/><circle cx="12" cy="12" r="7"/>',
  home: '<path d="M3 11l9-7 9 7M5 10v10h14V10"/>',
  bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  back: '<path d="M9 6l6 6-6 6"/>',
  dots: '<circle cx="5" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="19" cy="12" r="1.3"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  flag: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wa: '<path d="M4 20l1.3-4A8 8 0 1 1 8 18.7z"/><path d="M9 9.5c0 3 2.5 5.5 5.5 5.5l1-1.5-2-1-1 1c-1 0-2.5-1.5-2.5-2.5l1-1-1-2z"/>',
  candle: '<path d="M12 3c1.5 2 1.5 3.5 0 5-1.5-1.5-1.5-3 0-5z"/><rect x="9" y="10" width="6" height="11" rx="1"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  alert: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>',
  access: '<circle cx="12" cy="4.5" r="1.8"/><path d="M6 9l6 1 6-1M12 10v5l-3 6M12 15l3 6"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
};
export const icon = (name, cls = 'ic') => h('span', { class: cls, 'aria-hidden': 'true', html: `<svg viewBox="0 0 24 24">${P[name] || ''}</svg>` });

// ---------- location ----------
export const hasLoc = s => typeof s.lat === 'number' && typeof s.lng === 'number';
export function dist(s) {
  if (!S.pos || !hasLoc(s)) return null;
  const R = 6371e3, r = Math.PI / 180, dLat = (s.lat - S.pos.lat) * r, dLng = (s.lng - S.pos.lng) * r;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(S.pos.lat * r) * Math.cos(s.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
export const distLabel = m => m == null ? null : m < 1000 ? `${Math.round(m / 10) * 10} ${t('dist_m')}` : `${(m / 1000).toFixed(1)} ${t('dist_km')}`;
export async function locate(silent) {
  try {
    const p = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
    S.pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    return true;
  } catch { if (!silent) toast(t('noLocation')); return false; }
}
export function byDistance(list) { return list.map(x => ({ x, d: dist(x) })).sort((a, b) => (a.d ?? 1e9) - (b.d ?? 1e9)); }

// ---------- links ----------
const q = s => `${s.address || s.name}, בת ים`;
export const wazeUrl = s => hasLoc(s) && s.geo !== 'osm' ? `https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes` : `https://waze.com/ul?q=${encodeURIComponent(q(s))}&navigate=yes`;
export const gmapsUrl = s => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(hasLoc(s) && s.geo !== 'osm' ? `${s.lat},${s.lng}` : q(s))}`;
export const telUrl = p => `tel:${String(p).replace(/[^\d+]/g, '')}`;
export function firstPhone(p) { const m = String(p || '').match(/0\d{1,2}-?\d{6,8}/); return m ? m[0] : ''; }
export function reportUrl(kind, item) {
  const text = `דיווח על טעות באפליקציה\n${kind}: ${item.name || item.title || ''}${item.address ? `, ${item.address}` : ''}\nמה לא נכון: `;
  return `https://wa.me/${COUNCIL.whatsapp}?text=${encodeURIComponent(text)}`;
}
export function navButtons(s, opts = {}) {
  const phone = opts.phone !== false && firstPhone(s.phone);
  return h('div', { class: 'acts' + (opts.big ? ' big' : '') },
    h('a', { class: 'btn wz', href: wazeUrl(s), target: '_blank', rel: 'noopener', 'aria-label': `Waze: ${s.name || ''}` }, icon('nav'), h('span', { text: 'Waze' })),
    h('a', { class: 'btn', href: gmapsUrl(s), target: '_blank', rel: 'noopener', 'aria-label': `${t('maps')}: ${s.name || ''}` }, icon('map'), h('span', { text: t('maps') })),
    phone ? h('a', { class: 'btn call', href: telUrl(phone), 'aria-label': `${t('call')} ${phone}` }, icon('phone'), h('span', { dir: 'ltr', text: phone })) : null);
}
export function reportLink(kind, item) {
  return h('a', { class: 'report', href: reportUrl(kind, item), target: '_blank', rel: 'noopener' }, icon('flag'), h('span', { text: t('report') }));
}

// ---------- feedback ----------
let toastT;
export function toast(msg) {
  const el = document.getElementById('toast'); el.textContent = msg; el.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (el.hidden = true), 3800);
}
export const emptyState = (title, text) => h('div', { class: 'empty' }, h('h3', { text: title }), text ? h('p', { text }) : null);

// ---------- bottom sheet ----------
let onSheetClose = null;
export function openSheet(build, onClose) {
  const dlg = document.getElementById('sheet'), body = document.getElementById('sheet-body');
  body.replaceChildren(); build(body); onSheetClose = onClose || null;
  if (!dlg.open) dlg.showModal();
  body.scrollTop = 0;
}
export function closeSheet() { const d = document.getElementById('sheet'); if (d.open) d.close(); }
export function sheetOpen() { return document.getElementById('sheet').open; }
export function initSheet() {
  const d = document.getElementById('sheet');
  d.addEventListener('click', e => { if (e.target === d) closeSheet(); });
  d.addEventListener('close', () => { if (onSheetClose) { const f = onSheetClose; onSheetClose = null; f(); } });
}
export function sheetHead(title, sub) {
  return h('div', { class: 'sheet-head' },
    h('div', {}, h('h2', { id: 'sheet-title', text: title }), sub ? h('p', { class: 'muted', text: sub }) : null),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': t('close'), onclick: closeSheet }, icon('close')));
}

// ---------- small controls ----------
export function chips(options, value, onPick, label, extraClass = '') {
  return h('div', { class: 'chips ' + extraClass, role: 'group', 'aria-label': label },
    options.map(([v, l]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(v === value), text: l, onclick: () => onPick(v) })));
}
export function searchBox(id, value, placeholder, onInput) {
  return h('label', { class: 'search' }, icon('search'),
    h('input', { id, type: 'search', value, placeholder, 'aria-label': placeholder, oninput: e => onInput(e.target.value.trim()) }));
}
export function nearToggle(onChange) {
  return h('button', { class: 'chip y', type: 'button', 'aria-pressed': String(S.near), onclick: async () => {
    if (!S.near && !S.pos && !(await locate())) return;
    S.near = !S.near; onChange();
  } }, icon('loc'), h('span', { text: t('sortNear') }));
}
export const match = (q, ...fields) => !q || fields.some(f => String(f || '').includes(q));
