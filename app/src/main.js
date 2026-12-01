import './styles.css';
import '@fontsource/heebo/400.css';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import * as Z from './zmanim.js';
import * as store from './store.js';
import { t, setLang, LANGS } from './i18n.js';
import { S, h, icon, toast, initSheet, sheetOpen, closeSheet, savePrefs, locate, COUNCIL } from './ui.js';
import * as V from './views.js';
import { editorsPanel } from './editor.js';
import { initPush, pushAvailable } from './push.js';

const ROUTES = {
  home: V.renderHome, minyanim: V.renderMinyanim, shuls: V.renderShuls, mikvaot: V.renderMikvaot, lessons: V.renderLessons, kosher: V.renderKosher,
  zmanim: V.renderZmanim, eruv: V.renderEruv, gemachs: V.renderGemachs, services: V.renderServices, institutions: V.renderInstitutions,
  holidays: V.renderHolidays, near: V.renderNear, search: V.renderSearch, news: root => V.renderNews(root, savePrefs), more: renderMore,
};
const TAB_OF = { home: 'home', near: 'near', search: 'search', more: 'more' };
let current = 'home';

function route() { const r = (location.hash || '#home').slice(1); return ROUTES[r] ? r : 'home'; }
function render(keepScroll) {
  current = route();
  const root = document.getElementById('main'), y = window.scrollY;
  root.replaceChildren();
  root.className = 'view-' + current;
  ROUTES[current](root);
  for (const b of document.querySelectorAll('.tabbar a')) b.toggleAttribute('aria-current', b.dataset.tab === (TAB_OF[current] || ''));
  if (keepScroll) window.scrollTo(0, y); else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', () => { closeSheet(); render(false); });

function applyPrefs() {
  setLang(S.prefs.lang);
  document.documentElement.style.fontSize = `${100 * S.prefs.size}%`;
  document.documentElement.dataset.contrast = S.prefs.contrast ? 'high' : '';
  document.title = t('appName');
  const labels = { home: t('home'), near: t('near'), search: t('search'), more: t('more') };
  for (const b of document.querySelectorAll('.tabbar a')) b.querySelector('span').textContent = labels[b.dataset.tab];
  document.querySelector('.tabbar').setAttribute('aria-label', t('appName'));
  savePrefs();
}

function renderMore(root) {
  root.append(V.pageTop(t('more')));
  const body = h('div', { class: 'page' }); root.append(body);
  const rr = () => render(true);
  const sizes = [[1, 'א'], [1.15, 'א+'], [1.3, 'א++']];
  body.append(h('section', { class: 'panel' }, h('h2', { text: t('settings') }),
    h('div', { class: 'field' }, h('span', { class: 'lbl', id: 'lbl-lang', text: t('language') }),
      h('div', { class: 'chips seg', role: 'group', 'aria-labelledby': 'lbl-lang' }, Object.entries(LANGS).map(([k, l]) =>
        h('button', { class: 'chip', type: 'button', lang: k, 'aria-pressed': String(S.prefs.lang === k), text: l, onclick: () => { S.prefs.lang = k; applyPrefs(); rr(); } })))),
    t('dataHebrew') ? h('p', { class: 'fineprint', text: t('dataHebrew') }) : null,
    h('div', { class: 'field' }, h('span', { class: 'lbl', id: 'lbl-size', text: t('textSize') }),
      h('div', { class: 'chips seg', role: 'group', 'aria-labelledby': 'lbl-size' }, sizes.map(([v, l]) =>
        h('button', { class: 'chip', type: 'button', 'aria-pressed': String(S.prefs.size === v), text: l, onclick: () => { S.prefs.size = v; applyPrefs(); rr(); } })))),
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: S.prefs.contrast || null, onchange: e => { S.prefs.contrast = e.target.checked; applyPrefs(); } }), h('span', { text: t('contrast') })),
    pushAvailable() ? h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: S.prefs.push || null, onchange: e => { S.prefs.push = e.target.checked; savePrefs(); if (e.target.checked) initPush(); toast(e.target.checked ? 'ההתראות הופעלו.' : 'ההתראות כובו. אפשר לכבות לגמרי גם בהגדרות הטלפון.'); } }), h('span', { text: t('notifOn') })) : null));
  body.append(h('nav', { class: 'panel links-panel' }, h('ul', { class: 'links' },
    [['news', 'bell', t('announcements')], ['holidays', 'star', t('holidays')], ['institutions', 'school', t('institutions')], ['services', 'office', t('services')]].map(([r, ic, l]) =>
      h('li', {}, h('a', { href: '#' + r }, icon(ic), h('span', { text: l }), icon('back', 'ic flip')))))));
  body.append(editorsPanel(rr));
  body.append(h('section', { class: 'panel' }, h('h2', { text: t('about') }),
    h('p', { text: 'האפליקציה הרשמית של המועצה הדתית בת ים: מניינים, בתי כנסת, מקוואות, שיעורי תורה, עסקים כשרים ושירותי דת לתושבי העיר.' }),
    h('ul', { class: 'credits' },
      h('li', { text: 'בתי כנסת, גבאים, מקוואות, עסקים כשרים, שיעורים וגמ״חים: המועצה הדתית בת ים' }),
      h('li', { text: 'זמני מניינים בחלק מבתי הכנסת: מאגר בתי הכנסת של אתר כיפה, בעדכון הגבאים' }),
      h('li', { text: 'זמני היום והשבת: לוח אור החיים (calendar.2net.co.il)' }),
      h('li', { text: 'מיקומים: OpenStreetMap' })),
    h('p', {}, h('a', { href: COUNCIL.site, target: '_blank', rel: 'noopener', text: t('openSite') })),
    h('p', { class: 'fineprint', text: `גרסה 2.0 · ${S.meta.source === 'live' ? 'מאגר מקוון' : 'נתונים מקומיים'}` })));
}

// ---------- boot ----------
async function boot() {
  initSheet();
  applyPrefs();
  await Z.loadZmanim();
  render(false);
  let pending = null;
  const later = () => { if (pending) return; pending = setTimeout(() => { pending = null; if (!sheetOpen() && document.activeElement?.tagName !== 'INPUT') render(true); }, 120); };
  store.subscribeAll((name, data, meta) => {
    if (name === 'eruv') S.eruv = data;
    else if (name === 'mikvaotGeneral') S.mikvaotGeneral = data;
    else S.data[name] = data;
    S.meta = meta.source === 'live' ? meta : S.meta.source === 'live' ? S.meta : meta;
    later();
  }, () => toast('אין חיבור למאגר. מוצגים הנתונים האחרונים שנשמרו.'));
  store.watchUser(u => { S.user = u; render(true); });
  locate(true).then(ok => { if (ok && ['home', 'near'].includes(current)) later(); });   // silent: only if already permitted
  setInterval(() => { if (!sheetOpen() && document.activeElement?.tagName !== 'INPUT' && ['home', 'minyanim', 'zmanim'].includes(current)) render(true); }, 60000);
  if (Capacitor.isNativePlatform()) {
    CapApp.addListener('backButton', () => {
      if (sheetOpen()) closeSheet();
      else if (current !== 'home') history.back();
      else CapApp.exitApp();
    });
    if (S.prefs.push) initPush();
  } else if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}
boot();
