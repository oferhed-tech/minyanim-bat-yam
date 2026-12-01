import * as Z from './zmanim.js';
import { t, getLang } from './i18n.js';
import { S, h, icon, dist, distLabel, hasLoc, byDistance, navButtons, reportLink, emptyState, openSheet, sheetHead, chips, searchBox, nearToggle, match, locate, COUNCIL, telUrl, firstPhone, closeSheet } from './ui.js';

export const TYPES = ['שחרית', 'מנחה', 'ערבית', 'מנחה וערבית', 'קבלת שבת'];
const DAYS = () => t('days');
let editorHook = null;            // set by editor.js: (kind, item) => buttons
export function setEditorHook(f) { editorHook = f; }
const editBtns = (kind, item) => (editorHook ? editorHook(kind, item) : null);
export const go = route => { if (location.hash !== '#' + route) location.hash = route; };

// ---------- page frame ----------
export function pageTop(title, sub, extra) {
  return h('div', { class: 'top' },
    h('div', { class: 'bar' },
      h('button', { class: 'iconbtn ghost', type: 'button', 'aria-label': t('back'), onclick: () => (history.length > 1 ? history.back() : go('home')) }, icon('back', 'ic flip-ltr')),
      h('h1', { text: title }), sub ? h('span', { class: 'cnt', text: sub }) : null),
    extra || null);
}

// ---------- minyan entries ----------
function entriesFor(dayKey, wd) {
  const z = Z.zmanimFor(dayKey), out = [];
  for (const s of S.data.synagogues) {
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
export function nextMinyan(nearOnly) {
  const day = Z.dayFromToday(0), now = Z.jlm().min;
  const up = entriesFor(day.key, day.wd).filter(e => e.m >= now).sort((a, b) => a.m - b.m);
  if (nearOnly && S.pos) return up.filter(e => e.m - now <= 60 && e.d != null).sort((a, b) => a.d - b.d)[0] || up[0];
  return up[0];
}
const countdown = mins => mins <= 0 ? t('startsNow') : mins < 60 ? `${t('in')} ${mins} ${t('min')}` : `${t('in')} ${Math.floor(mins / 60)} ${t('hr')} ${mins % 60 ? `${mins % 60} ${t('min')}` : ''}`;

// ---------- HOME ----------
const CATS = [
  ['minyanim', 'clock', 'minyanim', 'minyanimSub'], ['shuls', 'shul', 'shuls', null], ['mikvaot', 'mikve', 'mikvaot', 'mikvaotSub'],
  ['lessons', 'book', 'lessons', 'lessonsSub'], ['kosher', 'food', 'kosher', null], ['zmanim', 'sun', 'zmanim', 'zmanimSub'],
  ['eruv', 'eruv', 'eruv', 'eruvSub'], ['gemachs', 'heart', 'gemachs', 'gemachsSub'], ['services', 'office', 'services', 'servicesSub'],
];
export function renderHome(root) {
  const day = Z.dayFromToday(0), z = Z.zmanimFor(day.key), sh = Z.upcomingShabbat(day.key);
  const counts = { shuls: S.data.synagogues.length, kosher: S.data.businesses.length };
  const unread = S.data.announcements.filter(a => (a.createdAt || 0) > (S.prefs.seenAnn || 0)).length;
  root.append(
    h('header', { class: 'home-head' },
      h('img', { class: 'logo', src: 'logos/religious-council.png', alt: t('appName') }),
      h('button', { class: 'bell', type: 'button', 'aria-label': t('announcements'), onclick: () => go('news') }, icon('bell'), unread ? h('span', { class: 'dot', text: String(unread) }) : null)),
    h('section', { class: 'strip', 'aria-label': t('zmanim') },
      h('div', { class: 'd' }, h('b', { text: `${getLang() === 'he' ? 'יום ' + t('days')[day.wd] : t('days')[day.wd] + ','} ${z.heb || Z.hebDate(day.key)}` }), h('span', { text: ` · ${Z.gregDate(day.key, { day: 'numeric', month: 'long', year: 'numeric' })}` })),
      sh ? h('div', { class: 's' },
        h('div', {}, h('span', { text: t('candles') }), h('strong', { text: sh.candles })),
        h('div', {}, h('span', { text: t('havdalah') }), h('strong', { text: sh.havdalah })),
        h('div', { class: 'par' }, h('span', { text: t('parasha') }), h('strong', { text: sh.name }))) : null),
    h('button', { class: 'search home-search', type: 'button', onclick: () => go('search') }, icon('search'), h('span', { text: t('searchAll') })));
  // eruv status before Shabbat (Thu–Sat) when the council has published one
  if (S.eruv && S.eruv.status && day.wd >= 4) root.append(eruvBanner());
  const pinned = S.data.announcements.filter(a => a.pinned).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
  if (pinned) root.append(h('button', { class: 'ann-pin', type: 'button', onclick: () => go('news') }, icon('bell'), h('div', {}, h('b', { text: pinned.title }), pinned.body ? h('span', { text: pinned.body }) : null)));
  const nm = nextMinyan(!!S.pos);
  if (nm) {
    const mins = nm.m - Z.jlm().min;
    root.append(h('section', { class: 'near-card' },
      h('div', { class: 't' }, h('span', { text: `⦿ ${S.pos ? t('nearNow') : t('nextInCity')}` }), h('span', { class: 'muted', text: [distLabel(nm.d), countdown(mins)].filter(Boolean).join(' · ') })),
      h('div', { class: 'm' }, h('strong', { text: Z.fmt(nm.m) }),
        h('button', { class: 'linkish', type: 'button', onclick: () => openShul(nm.s) }, h('b', { text: `${nm.p.type} · ${nm.s.name}` }), h('span', { text: nm.s.address })),
        h('a', { class: 'btn wz small', href: navButtons(nm.s).firstChild.href, target: '_blank', rel: 'noopener' }, icon('nav'), h('span', { text: 'Waze' })))));
  }
  root.append(h('nav', { class: 'cats', 'aria-label': t('appName') }, CATS.map(([route, ic, label, sub]) =>
    h('a', { class: 'cat', href: '#' + route }, icon(ic), h('span', { class: 'cl', text: t(label) }),
      h('small', { text: sub ? t(sub) : route === 'shuls' ? `${counts.shuls}` : `${counts.kosher}` })))));
  const chag = Z.upcomingChag(day.key);
  const ev = S.data.events.filter(e => (e.to || e.from || '') >= day.key).sort((a, b) => (a.from || '').localeCompare(b.from || ''))[0];
  if (ev || (chag && chag.start <= Z.shiftKey(day.key, 21).key)) root.append(h('a', { class: 'holiday', href: '#holidays' }, icon('star'),
    h('div', {}, h('b', { text: ev ? ev.title : `${t('upcomingChag')}: ${chag.name}` }), h('span', { text: ev ? (ev.subtitle || '') : `${chag.heb} · ${t('candles')} ${chag.candles || ''}` }))));
  root.append(h('section', { class: 'contact' }, icon('phone'),
    h('div', {}, h('b', { text: t('contactCouncil') }), h('span', { dir: 'ltr', text: `${COUNCIL.phone}` }), h('span', { text: ` · ${COUNCIL.address}` })),
    h('a', { class: 'pill call', href: telUrl(COUNCIL.phone), 'aria-label': t('call') }, icon('phone')),
    h('a', { class: 'pill wa', href: `https://wa.me/${COUNCIL.whatsapp}`, target: '_blank', rel: 'noopener' }, h('span', { text: t('whatsapp') }))));
}
function eruvBanner() {
  const st = S.eruv.status;
  return h('a', { class: 'eruv-banner ' + st, href: '#eruv' }, icon(st === 'ok' ? 'check' : st === 'down' ? 'alert' : 'eruv'),
    h('div', {}, h('b', { text: st === 'ok' ? t('eruvOk') : st === 'down' ? t('eruvDown') : t('eruvUnknown') }), S.eruv.note ? h('span', { text: S.eruv.note }) : null));
}

// ---------- MINYANIM ----------
const MS = { day: 0, type: 'הכל', q: '' };
export function renderMinyanim(root) {
  const day = Z.dayFromToday(MS.day), today = MS.day === 0, now = Z.jlm().min;
  const all = entriesFor(day.key, day.wd);
  root.append(pageTop(t('minyanim'), Z.hebDate(day.key)));
  const body = h('div', { class: 'page' }); root.append(body);
  const days = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'day' });
  for (let i = 0; i < 7; i++) {
    const d = Z.dayFromToday(i);
    days.append(h('button', { class: 'chip day', type: 'button', 'aria-pressed': String(MS.day === i), onclick: () => { MS.day = i; rerender(); } },
      h('b', { text: i === 0 ? t('today') : i === 1 ? t('tomorrow') : DAYS()[d.wd] }), h('small', { text: Z.gregDate(d.key, { day: 'numeric', month: 'numeric' }) })));
  }
  const typesList = [['הכל', t('all')], ['שחרית', t('shacharit')], ['מנחה', t('mincha')], ['ערבית', t('maariv')], ...(day.wd === 5 ? [['קבלת שבת', t('kabbalat')]] : [])];
  if (MS.type === 'קבלת שבת' && day.wd !== 5) MS.type = 'הכל';
  body.append(h('div', { class: 'controls' }, days,
    h('div', { class: 'row-wrap' }, chips(typesList, MS.type, v => { MS.type = v; rerender(); }, 'type', 'seg'), nearToggle(rerender)),
    searchBox('q-min', MS.q, t('search'), v => { MS.q = v; draw(); })));
  const box = h('div'); body.append(box); draw();
  function rerender() { root.replaceChildren(); renderMinyanim(root); }
  function draw() {
    box.replaceChildren();
    const rows = all.filter(e => (MS.type === 'הכל' || e.p.type === MS.type || (e.p.type === 'מנחה וערבית' && ['מנחה', 'ערבית'].includes(MS.type))) && match(MS.q, e.s.name, e.s.address, e.s.nusach));
    if (!rows.length) return box.append(emptyState(t('noResults'), t('tryOther')));
    const groups = new Map(TYPES.map(x => [x, []]));
    rows.forEach(e => (groups.get(e.p.type) || groups.set(e.p.type, []).get(e.p.type)).push(e));
    for (const [type, es] of groups) {
      if (!es.length) continue;
      es.sort((a, b) => S.near && S.pos ? ((a.d ?? 1e9) - (b.d ?? 1e9) || a.m - b.m) : (a.m - b.m || a.s.name.localeCompare(b.s.name, 'he')));
      box.append(h('section', { class: 'group' }, h('h2', { class: 'group-title' }, h('span', { text: type }), h('small', { text: String(es.length) })),
        h('ul', { class: 'mlist' }, es.map(e => {
          const past = today && e.m < now - 3;
          const tags = [e.p.note, e.p.season === 'winter' ? 'שעון חורף' : e.p.season === 'summer' ? 'שעון קיץ' : null].filter(Boolean);
          return h('li', { class: 'mrow' + (past ? ' past' : '') },
            h('div', { class: 'mtime' }, h('strong', { text: Z.fmt(e.m) }), Z.relLabel(e.p) ? h('small', { text: Z.relLabel(e.p) }) : null),
            h('div', { class: 'minfo' },
              h('button', { class: 'linkish', type: 'button', text: e.s.name, onclick: () => openShul(e.s) }),
              h('span', { class: 'muted', text: [e.s.address, e.s.nusach && `נוסח ${e.s.nusach}`, distLabel(e.d)].filter(Boolean).join(' · ') }),
              tags.length ? h('span', { class: 'tags' }, tags.map(x => h('span', { class: 'tag', text: x }))) : null),
            navButtons(e.s, { phone: false }));
        }))));
    }
    box.append(h('p', { class: 'fineprint', text: 'זמני המניינים מתעדכנים על ידי הגבאים והמועצה הדתית. ייתכנו שינויים בחגים ובמעבר בין שעון קיץ לחורף.' }));
  }
}

// ---------- SYNAGOGUES ----------
const SS = { q: '', nusach: 'הכל' };
export function renderShuls(root) {
  const list0 = S.data.synagogues;
  const nus = [...new Set(list0.map(s => s.nusach).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'he'));
  root.append(pageTop(t('shuls'), `${list0.length}`));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(h('div', { class: 'controls' },
    searchBox('q-shul', SS.q, `${t('search')}: שם, רחוב, גבאי`, v => { SS.q = v; draw(); }),
    h('div', { class: 'row-wrap' }, nearToggle(() => { root.replaceChildren(); renderShuls(root); }), editBtns('synagogues', null)),
    chips([['הכל', t('all')], ...nus.map(n => [n, n])], SS.nusach, v => { SS.nusach = v; root.replaceChildren(); renderShuls(root); }, 'nusach', 'scroll')));
  const box = h('div', { class: 'cards' }); body.append(box); draw();
  function draw() {
    box.replaceChildren();
    let list = list0.filter(s => (SS.nusach === 'הכל' || s.nusach === SS.nusach) && match(SS.q, s.name, s.address, s.nusach, s.rav, ...(s.gabbaim || []).map(g => g.name)));
    list = S.near && S.pos ? byDistance(list) : list.map(x => ({ x, d: dist(x) })).sort((a, b) => a.x.name.localeCompare(b.x.name, 'he'));
    if (!list.length) return box.append(emptyState(t('noResults'), t('tryOther')));
    const day = Z.dayFromToday(0), z = Z.zmanimFor(day.key);
    box.append(...list.slice(0, 400).map(({ x: s, d }) => {
      const bits = ['שחרית', 'מנחה', 'ערבית'].map(type => {
        const ms = (s.prayers || []).filter(p => p.type === type && (p.days || []).includes(day.wd) && Z.seasonOk(p, day.key)).map(p => Z.prayerMinutes(p, z)).filter(m => m != null).sort((a, b) => a - b);
        return ms.length ? `${type} ${[...new Set(ms)].slice(0, 2).map(Z.fmt).join(', ')}` : null;
      }).filter(Boolean);
      const g = (s.gabbaim || [])[0];
      return h('article', { class: 'card' },
        h('button', { class: 'card-hit', type: 'button', onclick: () => openShul(s) },
          h('div', { class: 'h' }, h('h3', { text: s.name }), d != null ? h('span', { class: 'dist', text: distLabel(d) }) : null),
          h('span', { class: 'sub', text: [s.address, s.nusach].filter(Boolean).join(' · ') }),
          g ? h('span', { class: 'sub', text: `${t('gabbai')}: ${g.name}` }) : null,
          bits.length ? h('span', { class: 'today-line', text: `${t('today')}: ${bits.join(' · ')}` }) : null),
        navButtons({ ...s, phone: g?.phone || s.phone }));
    }));
  }
}
export function openShul(s) {
  openSheet(body => {
    const day = Z.dayFromToday(0), z = Z.zmanimFor(day.key);
    body.append(sheetHead(s.name, [s.address && `${s.address}, בת ים`, s.nusach && `נוסח ${s.nusach}`].filter(Boolean).join(' · ')));
    body.append(navButtons(s, { big: true, phone: false }));
    if (!hasLoc(s)) body.append(h('p', { class: 'fineprint', text: t('noLoc') }));
    const people = [...(s.gabbaim || []).map(g => [t('gabbai'), g.name, g.phone]), s.rav ? [t('rav'), s.rav, ''] : null].filter(Boolean);
    if (people.length) body.append(h('ul', { class: 'people' }, people.map(([role, name, phone]) => h('li', {},
      h('div', {}, h('small', { text: role }), h('b', { text: name || '—' })),
      firstPhone(phone) ? h('a', { class: 'btn call', href: telUrl(firstPhone(phone)) }, icon('phone'), h('span', { dir: 'ltr', text: firstPhone(phone) })) : null))));
    accessChips(body, s.access);
    if (s.notes) body.append(h('p', { class: 'notes', text: s.notes }));
    const ps = s.prayers || [];
    body.append(h('h3', { class: 'sec', text: t('prayerTimes') }));
    if (!ps.length) body.append(h('p', { class: 'muted', text: t('noTimes') }));
    for (const type of [...TYPES, ...new Set(ps.map(p => p.type).filter(x => !TYPES.includes(x)))]) {
      const rows = ps.filter(p => p.type === type); if (!rows.length) continue;
      rows.sort((a, b) => Math.min(...(a.days?.length ? a.days : [9])) - Math.min(...(b.days?.length ? b.days : [9])) || (Z.prayerMinutes(a, z) ?? 0) - (Z.prayerMinutes(b, z) ?? 0));
      body.append(h('section', { class: 'sched' }, h('h4', { text: type }), h('ul', {}, rows.map(p => h('li', {},
        h('span', { class: 'sd', text: Z.daysLabel(p.days, p.note) + (p.note && p.days?.length ? ` · ${p.note}` : '') }),
        p.season && p.season !== 'all' ? h('span', { class: 'tag', text: p.season === 'winter' ? 'חורף' : 'קיץ' }) : null,
        h('span', { class: 'st' }, h('strong', { text: p.mode && p.mode !== 'fixed' ? Z.fmt(Z.prayerMinutes(p, z)) : p.time }),
          p.mode && p.mode !== 'fixed' ? h('small', { text: Z.relLabel(p) }) : null))))));
    }
    const ls = S.data.lessons.filter(l => l.synId === s.id);
    if (ls.length) body.append(h('h3', { class: 'sec', text: t('lessonsHere') }), h('ul', { class: 'llist' }, sortLessons(ls).map(lessonRow)));
    const upd = s.updatedAt ? `${t('updated')}: ${new Date(s.updatedAt).toLocaleDateString('he-IL')}` : '';
    body.append(h('p', { class: 'fineprint', text: [upd, `${t('source')}: ${s.source === 'kipa' ? 'אתר כיפה' : 'המועצה הדתית'}${s.prayers?.length && s.source !== 'kipa' ? ', זמני תפילה: אתר כיפה' : ''}`].filter(Boolean).join(' · ') }));
    body.append(h('div', { class: 'row-wrap' }, reportLink('בית כנסת', s), editBtns('synagogues', s)));
  });
}
function accessChips(body, a) {
  if (!a) return;
  const list = [['wheelchair', 'wheelchair'], ['womenSection', 'womenSection'], ['womenAccessible', 'womenAccessible'], ['parking', 'parking']].filter(([k]) => a[k]);
  if (list.length) body.append(h('div', { class: 'access' }, icon('access'), list.map(([, l]) => h('span', { class: 'tag ok', text: t(l) }))));
}

// ---------- LESSONS ----------
const LS = { day: 0, aud: 'all', q: '' };
const AUD = { men: 'גברים', women: 'נשים ונערות', youth: 'נוער', kids: 'ילדים', girls: 'ילדות' };
export function sortLessons(ls) {
  const first = l => Math.min(...(l.days?.length ? l.days : [9]));
  return [...ls].sort((a, b) => first(a) - first(b) || (a.time || '99').localeCompare(b.time || '99'));
}
function lessonRow(l) {
  return h('li', { class: 'lrow' },
    h('div', { class: 'mtime' }, h('strong', { text: l.time || '' }), l.until ? h('small', { text: `עד ${l.until}` }) : null, !l.time && l.timeText ? h('small', { class: 'tt', text: l.timeText }) : null),
    h('div', { class: 'minfo' },
      h('b', { text: l.title }), l.rabbi ? h('span', { class: 'lby', text: l.rabbi }) : null,
      h('span', { class: 'muted', text: [Z.daysLabel(l.days, l.dayText), l.note, l.winter ? `בחורף: ${l.winter}` : ''].filter(Boolean).join(' · ') })));
}
export function renderLessons(root) {
  const wd = Z.dayFromToday(LS.day).wd;
  root.append(pageTop(t('lessons'), `${S.data.lessons.length}`));
  const body = h('div', { class: 'page' }); root.append(body);
  const days = h('div', { class: 'chips scroll', role: 'group', 'aria-label': 'day' });
  for (let i = 0; i < 7; i++) {
    const d = Z.dayFromToday(i);
    days.append(h('button', { class: 'chip day', type: 'button', 'aria-pressed': String(LS.day === i), onclick: () => { LS.day = i; rerender(); } },
      h('b', { text: i === 0 ? t('today') : i === 1 ? t('tomorrow') : DAYS()[d.wd] })));
  }
  body.append(h('div', { class: 'controls' }, days,
    chips([['all', t('all')], ['men', t('men')], ['women', t('women')], ['youth', t('youth')], ['kids', t('kids')]], LS.aud, v => { LS.aud = v; rerender(); }, 'audience', 'seg'),
    h('div', { class: 'row-wrap' }, nearToggle(rerender), editBtns('lessons', null)),
    searchBox('q-les', LS.q, `${t('search')}: נושא, רב, בית כנסת`, v => { LS.q = v; draw(); })));
  const box = h('div'); body.append(box); draw();
  function rerender() { root.replaceChildren(); renderLessons(root); }
  function draw() {
    box.replaceChildren();
    const shulOf = l => S.data.synagogues.find(s => s.id === l.synId);
    let rows = S.data.lessons.filter(l => (l.days || []).includes(wd) && (LS.aud === 'all' || l.audience === LS.aud || (LS.aud === 'kids' && l.audience === 'girls')) && match(LS.q, l.title, l.rabbi, l.place, l.note));
    if (!rows.length) return box.append(emptyState(t('noResults'), t('tryOther')));
    let items = rows.map(l => { const s = shulOf(l); return { l, s, d: s ? dist(s) : null }; });
    items.sort((a, b) => S.near && S.pos ? ((a.d ?? 1e9) - (b.d ?? 1e9)) : (a.l.time || '99').localeCompare(b.l.time || '99'));
    box.append(h('p', { class: 'count', text: `${items.length} ${t('results')}` }), h('ul', { class: 'mlist' }, items.slice(0, 300).map(({ l, s, d }) => {
      const place = s || { name: l.place, address: l.address };
      return h('li', { class: 'mrow lrow2' },
        h('div', { class: 'mtime' }, h('strong', { text: l.time || '—' }), l.until ? h('small', { text: `עד ${l.until}` }) : null),
        h('div', { class: 'minfo' },
          h('b', { class: 'ltitle', text: l.title }), l.rabbi ? h('span', { class: 'lby', text: l.rabbi }) : null,
          !l.time && l.timeText ? h('span', { class: 'tag', text: l.timeText }) : null,
          s ? h('button', { class: 'linkish small', type: 'button', text: s.name, onclick: () => openShul(s) }) : h('span', { class: 'small', text: l.place }),
          h('span', { class: 'muted', text: [place.address, AUD[l.audience], distLabel(d), l.note].filter(Boolean).join(' · ') }),
          editBtns('lessons', l)),
        place.address || place.name ? navButtons(place, { phone: false }) : null);
    })));
  }
}

// ---------- MIKVAOT ----------
const MK = { kind: 'women' };
export function mikvehTodayText() {
  const g = S.mikvaotGeneral || {}, day = Z.dayFromToday(0), z = Z.zmanimFor(day.key);
  const season = Z.isSummer(day.key) ? g.summer : g.winter; if (!season) return '';
  if (day.wd === 5) return `${t('openToday')}: ${season.friday} (${t('candles')} ${Z.fmt(z.candles)})`;
  if (day.wd === 6) return `${t('openToday')}: ${season.motzash}`;
  return `${t('openToday')}: מהשקיעה (${Z.fmt(z.shkiaVisible)}) עד ${season.close || ''}`;
}
export function renderMikvaot(root) {
  const g = S.mikvaotGeneral || {};
  root.append(pageTop(t('mikvaot')));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(chips([['women', t('women')], ['men', t('men')], ['kelim', t('kelim')]], MK.kind, v => { MK.kind = v; root.replaceChildren(); renderMikvaot(root); }, 'kind', 'seg wide'));
  if (MK.kind === 'women') {
    const day = Z.dayFromToday(0), season = Z.isSummer(day.key) ? g.summer : g.winter;
    body.append(h('section', { class: 'info' },
      h('b', { class: 'big', text: mikvehTodayText() }),
      season ? h('span', { text: `${Z.isSummer(day.key) ? 'שעון קיץ' : 'שעון חורף'} · א׳–ה׳: ${season.weekday} · שישי: ${season.friday} · מוצ״ש: ${season.motzash}` }) : null,
      g.appointmentPhone ? h('a', { class: 'bk', href: telUrl(g.appointmentPhone) }, icon('phone'), h('span', { text: `${t('appointment')} · ` }), h('span', { dir: 'ltr', text: g.appointmentPhone })) : null));
    if (g.notice) body.append(h('p', { class: 'note', text: g.notice }));
  } else if (g.menDisclaimer) body.append(h('p', { class: 'note', text: g.menDisclaimer }));
  body.append(h('div', { class: 'row-wrap' }, nearToggle(() => { root.replaceChildren(); renderMikvaot(root); }), editBtns('mikvaot', null)));
  let list = S.data.mikvaot.filter(m => m.kind === MK.kind);
  list = S.near && S.pos ? byDistance(list) : list.map(x => ({ x, d: dist(x) }));
  if (!list.length) body.append(emptyState(t('noResults'), ''));
  body.append(h('div', { class: 'cards' }, list.map(({ x: m, d }) => h('article', { class: 'card' },
    h('div', { class: 'h' }, h('h3', { text: m.name }), d != null ? h('span', { class: 'dist', text: distLabel(d) }) : null),
    h('span', { class: 'sub', text: m.address }),
    m.hours ? h('span', { class: 'hours', text: m.hours }) : null,
    m.kelim ? h('span', { class: 'tag ok', text: `טבילת כלים: ${m.kelim}` }) : null,
    m.notes ? h('span', { class: 'sub', text: m.notes }) : null,
    (() => { const b = h('div'); accessChips(b, m.access); return b.firstChild; })(),
    navButtons(m), h('div', { class: 'row-wrap' }, reportLink('מקווה', m), editBtns('mikvaot', m))))));
}

// ---------- KOSHER ----------
const KS = { q: '', cat: 'הכל', kind: 'הכל', meh: false };
export function renderKosher(root) {
  const all = S.data.businesses;
  const catCount = {}; all.forEach(b => (catCount[b.category] = (catCount[b.category] || 0) + 1));
  const cats = Object.entries(catCount).sort((a, b) => b[1] - a[1]).map(([c]) => c);
  root.append(pageTop(t('kosher'), `${all.length}`));
  const body = h('div', { class: 'page' }); root.append(body);
  const rr = () => { root.replaceChildren(); renderKosher(root); };
  body.append(h('div', { class: 'controls' },
    searchBox('q-biz', KS.q, `${t('search')}: שם או רחוב`, v => { KS.q = v; draw(); }),
    h('div', { class: 'row-wrap' }, nearToggle(rr),
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(KS.meh), text: t('mehadrinOnly'), onclick: () => { KS.meh = !KS.meh; rr(); } }), editBtns('businesses', null)),
    chips([['הכל', t('all')], ...cats.map(c => [c, c])], KS.cat, v => { KS.cat = v; rr(); }, 'category', 'scroll'),
    chips([['הכל', t('all')], ['בשרי', t('meat')], ['חלבי', t('dairy')], ['פרווה', t('parve')]], KS.kind, v => { KS.kind = v; rr(); }, 'kind')));
  const box = h('div', { class: 'cards' }); body.append(box); draw();
  function draw() {
    box.replaceChildren();
    let list = all.filter(b => (KS.cat === 'הכל' || b.category === KS.cat) && (KS.kind === 'הכל' || (b.kind || '').includes(KS.kind)) && (!KS.meh || b.level === 'מהדרין') && match(KS.q, b.name, b.address, b.category));
    list = S.near && S.pos ? byDistance(list) : list.map(x => ({ x, d: dist(x) })).sort((a, b) => a.x.name.localeCompare(b.x.name, 'he'));
    if (!list.length) return box.append(emptyState(t('noResults'), t('tryOther')));
    box.append(h('p', { class: 'count', text: `${list.length} ${t('results')}` }), ...list.map(({ x: b, d }) => bizCard(b, d)));
  }
}
function kindBadges(kind) {
  return ['בשרי', 'חלבי', 'פרווה'].filter(k => (kind || '').includes(k)).map(k => h('span', { class: 'bd ' + ({ 'בשרי': 'meat', 'חלבי': 'milk', 'פרווה': 'parve' }[k]), text: k }));
}
function bizCard(b, d) {
  return h('article', { class: 'card' },
    h('div', { class: 'h' }, h('div', {}, h('h3', { text: b.name }), h('div', { class: 'sub', text: [b.category, b.address].filter(Boolean).join(' · ') })), d != null ? h('span', { class: 'dist', text: distLabel(d) }) : null),
    h('div', { class: 'badges' }, h('span', { class: 'bd ' + (b.level === 'מהדרין' ? 'meh' : 'reg'), text: b.level === 'מהדרין' ? 'מהדרין' : 'כשרות רגילה' }), kindBadges(b.kind)),
    navButtons(b), h('div', { class: 'row-wrap' }, reportLink('עסק כשר', b), editBtns('businesses', b)));
}

// ---------- ERUV & GENIZA ----------
export function renderEruv(root) {
  root.append(pageTop(t('eruv')));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(h('section', { class: 'panel' }, h('h2', { text: t('eruvStatus') }),
    S.eruv && S.eruv.status ? eruvBanner() : h('p', { class: 'muted', text: t('eruvUnknown') }),
    S.eruv?.updatedAt ? h('p', { class: 'fineprint', text: `${t('updated')}: ${new Date(S.eruv.updatedAt).toLocaleString('he-IL')}` }) : null,
    editBtns('eruv', S.eruv),
    h('div', { class: 'acts' },
      h('a', { class: 'btn', href: `${COUNCIL.site}/pdf/eruv-map.pdf`, target: '_blank', rel: 'noopener' }, icon('map'), h('span', { text: t('eruvMap') })),
      h('a', { class: 'btn wz', href: `https://wa.me/${COUNCIL.whatsapp}?text=${encodeURIComponent('דיווח על תקלה בעירוב: ')}`, target: '_blank', rel: 'noopener' }, icon('wa'), h('span', { text: 'דיווח על תקלה בעירוב' })))));
  body.append(h('h2', { class: 'group-title', text: t('geniza') }), h('p', { class: 'fineprint', text: t('genizaFree') }));
  const list = S.near && S.pos ? byDistance(S.data.geniza) : S.data.geniza.map(x => ({ x, d: dist(x) }));
  body.append(h('div', { class: 'cards' }, list.map(({ x: g, d }) => h('article', { class: 'card' },
    h('div', { class: 'h' }, h('h3', { text: g.name }), d != null ? h('span', { class: 'dist', text: distLabel(d) }) : null), h('span', { class: 'sub', text: g.address }),
    navButtons(g, { phone: false }), editBtns('geniza', g)))), editBtns('geniza', null));
}

// ---------- GEMACHS ----------
const GS = { q: '' };
export function renderGemachs(root) {
  root.append(pageTop(t('gemachs'), `${S.data.gemachs.length}`));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(h('div', { class: 'controls' }, searchBox('q-gm', GS.q, t('search'), v => { GS.q = v; draw(); }), h('div', { class: 'row-wrap' }, nearToggle(() => { root.replaceChildren(); renderGemachs(root); }), editBtns('gemachs', null))));
  const box = h('div', { class: 'cards' }); body.append(box); draw();
  function draw() {
    box.replaceChildren();
    let list = S.data.gemachs.filter(g => match(GS.q, g.type, g.name, g.details, g.address));
    list = S.near && S.pos ? byDistance(list) : list.map(x => ({ x, d: dist(x) }));
    if (!list.length) return box.append(emptyState(t('noResults'), t('tryOther')));
    box.append(...list.map(({ x: g, d }) => h('article', { class: 'card' },
      h('div', { class: 'h' }, h('div', {}, h('span', { class: 'eyebrow', text: g.type }), h('h3', { text: g.name || g.type })), d != null ? h('span', { class: 'dist', text: distLabel(d) }) : null),
      g.details ? h('p', { class: 'sub', text: g.details }) : null,
      g.address ? h('span', { class: 'sub', text: g.address }) : null,
      firstPhone(g.phone) || g.address ? navButtons(g, { phone: !!firstPhone(g.phone) }) : null,
      h('div', { class: 'row-wrap' }, reportLink('גמ״ח', g), editBtns('gemachs', g)))));
  }
}

// ---------- SERVICES ----------
const SERVICES = [
  ['כשרות', [['רשימת העסקים הכשרים', '#kosher'], ['הגשת בקשה לתעודת כשרות', '/kashrut/request'], ['עדכוני כשרות', '/kashrut/updates'], ['נהלי כשרות', '/kashrut/nohals']]],
  ['נישואין', [['רישום לנישואין', '/marriage/registration'], ['הדרכת כלות', '/marriage/bride-guide'], ['העתק תעודת נישואין', '/marriage/archive'], ['סטטוס התיק שלי', '/marriage/file-status']]],
  ['קבורה ואבלות', [['שירותים ללא עלות מחברא קדישא', '/avlut/free-hevra-kadisha'], ['זכאות לדמי קבורה', '/avlut/burial-fees'], ['הבאת הנפטר לקבורה', '/avlut/bring-burial'], ['גמ״ח וסיוע לאבלים', '/avlut/help']]],
  ['עוד', [['לשכת הרב', '/rabbi'], ['סת״ם', '/stam'], ['מחצית השקל', '/info/mahatzit-hashekel'], ['כוללים, ישיבות ומוסדות חינוך', '#institutions'], ['משרות ומכרזים', '/auctions'], ['צור קשר', '/contact']]],
];
export function renderServices(root) {
  root.append(pageTop(t('services')));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(h('section', { class: 'contact big' }, icon('office'), h('div', {}, h('b', { text: t('contactCouncil') }), h('span', { text: `${COUNCIL.address} · ` }), h('span', { dir: 'ltr', text: COUNCIL.phone })),
    h('a', { class: 'pill call', href: telUrl(COUNCIL.phone), 'aria-label': t('call') }, icon('phone')), h('a', { class: 'pill wa', href: `https://wa.me/${COUNCIL.whatsapp}`, target: '_blank', rel: 'noopener', text: t('whatsapp') })));
  for (const [title, links] of SERVICES) body.append(h('section', { class: 'panel' }, h('h2', { text: title }), h('ul', { class: 'links' }, links.map(([l, href]) =>
    h('li', {}, h('a', { href: href.startsWith('#') ? href : COUNCIL.site + href, target: href.startsWith('#') ? null : '_blank', rel: 'noopener' }, h('span', { text: l }), icon('back', 'ic flip')))))));
  body.append(h('p', { class: 'fineprint', text: 'הטפסים והבקשות נפתחים באתר המועצה הדתית.' }));
}
export function renderInstitutions(root) {
  root.append(pageTop(t('institutions'), `${S.data.institutions.length}`));
  const body = h('div', { class: 'page' }); root.append(body);
  const bySec = new Map(); S.data.institutions.forEach(i => (bySec.get(i.section) || bySec.set(i.section, []).get(i.section)).push(i));
  for (const [sec, items] of bySec) body.append(h('section', { class: 'panel' }, h('h2', { text: sec }), h('ul', { class: 'inst' }, items.map(i => {
    const f = i.fields || {}, vals = Object.entries(f).filter(([, v]) => v);
    const phone = firstPhone(vals.map(([, v]) => v).join(' '));
    return h('li', {}, h('b', { text: vals[0] ? vals[0][1] : '' }), h('span', { class: 'muted', text: vals.slice(1).map(([k, v]) => `${k}: ${v}`).join(' · ') }),
      phone ? h('a', { class: 'btn call small', href: telUrl(phone) }, icon('phone'), h('span', { dir: 'ltr', text: phone })) : null);
  }))));
}

// ---------- ZMANIM ----------
let zKey = null;
export function renderZmanim(root) {
  const today = Z.dayFromToday(0);
  if (!zKey) zKey = today.key;
  const key = zKey, z = Z.zmanimFor(key), isToday = key === today.key, now = Z.jlm().min, wd = Z.shiftKey(key, 0).wd;
  root.append(pageTop(t('zmanim'), t('zmanimSub')));
  const body = h('div', { class: 'page' }); root.append(body);
  const rr = () => { root.replaceChildren(); renderZmanim(root); };
  body.append(h('div', { class: 'datebar' },
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': '‹', onclick: () => { zKey = Z.shiftKey(key, -1).key; rr(); } }, icon('back', 'ic')),
    h('div', { class: 'mid' }, h('strong', { text: `${DAYS()[wd]} · ${z.heb || Z.hebDate(key)}` }), h('span', { class: 'muted', text: Z.gregDate(key, { day: 'numeric', month: 'long', year: 'numeric' }) }),
      !isToday ? h('button', { class: 'linkish small', type: 'button', text: t('today'), onclick: () => { zKey = today.key; rr(); } }) : null),
    h('button', { class: 'iconbtn', type: 'button', 'aria-label': '›', onclick: () => { zKey = Z.shiftKey(key, 1).key; rr(); } }, icon('back', 'ic flip'))));
  body.append(shabbatCards(key));
  const rows = Z.ZMANIM_ROWS.filter(([k]) => z[k] != null);
  const nextK = isToday ? (rows.find(([k]) => z[k] >= now) || [])[0] : null;
  body.append(h('section', { class: 'panel' }, h('ul', { class: 'zlist' },
    rows.map(([k, label]) => h('li', { class: (isToday && z[k] < now ? 'past ' : '') + (k === nextK ? 'next' : '') }, h('span', { text: label }), h('strong', { text: Z.fmt(z[k]) }))),
    z.erev?.candles ? h('li', { class: 'hl' }, h('span', { text: t('candles') }), h('strong', { text: z.erev.candles })) : null,
    z.motzei?.havdalah ? h('li', { class: 'hl' }, h('span', { text: z.motzei.yomtov ? t('chagEnds') : t('havdalah') }), h('strong', { text: z.motzei.havdalah })) : null),
    z.daf ? h('p', { class: 'daf' }, h('span', { text: 'דף יומי: ' }), h('b', { text: z.daf })) : null,
    h('p', { class: 'fineprint', text: z.source === 'table' ? 'לפי לוח אור החיים לעיר בת ים (calendar.2net.co.il).' : 'אין עדיין נתונים מלוח אור החיים לתאריך הזה. מוצגים זמנים מחושבים בקירוב.' })));
}
export function shabbatCards(key) {
  const sh = Z.upcomingShabbat(key), chag = Z.upcomingChag(key);
  const wrap = h('div', { class: 'shabbat-row' });
  for (const s of [sh, chag].filter(Boolean)) {
    if (s.yomtov && s.start > Z.shiftKey(key, 30).key) continue;
    const endZ = Z.zmanimFor(s.end);
    wrap.append(h('article', { class: 'shabbat' + (s.yomtov ? ' chag' : '') },
      h('span', { class: 'eyebrow', text: s.yomtov ? t('upcomingChag') : t('upcomingShabbat') }),
      h('h3', { text: s.yomtov ? s.name : `פרשת ${s.name}` }), h('span', { class: 'muted', text: s.heb }),
      h('div', { class: 'sh-times' },
        s.candles ? h('div', {}, h('span', { text: t('candles') }), h('strong', { text: s.candles })) : null,
        h('div', {}, h('span', { text: s.yomtov ? t('chagEnds') : t('havdalah') }), h('strong', { text: s.havdalah })),
        endZ.tzeitRT != null ? h('div', {}, h('span', { text: t('rt') }), h('strong', { text: Z.fmt(endZ.tzeitRT) })) : null)));
  }
  return wrap;
}
export function renderHolidays(root) {
  const key = Z.dayFromToday(0).key;
  root.append(pageTop(t('holidays')));
  const body = h('div', { class: 'page' }); root.append(body);
  const evs = S.data.events.filter(e => (e.to || e.from || '') >= key).sort((a, b) => (a.from || '').localeCompare(b.from || ''));
  body.append(editBtns('events', null) || h('span'));
  for (const e of evs) body.append(h('section', { class: 'panel' }, h('h2', { text: e.title }), e.subtitle ? h('p', { class: 'muted', text: e.subtitle }) : null,
    e.body ? h('p', { class: 'notes', text: e.body }) : null,
    (e.lines || []).length ? h('ul', { class: 'zlist' }, e.lines.map(l => h('li', {}, h('span', { text: [l.label, l.place].filter(Boolean).join(' · ') }), h('strong', { text: l.time || '' })))) : null,
    editBtns('events', e)));
  body.append(h('h2', { class: 'group-title', text: 'שבתות וחגים קרובים' }));
  const list = Z.shabbatList(key, 10);
  body.append(h('section', { class: 'panel' }, h('ul', { class: 'zlist' }, list.map(s => h('li', { class: s.yomtov ? 'hl' : '' },
    h('span', { text: `${s.yomtov ? s.name : 'פרשת ' + s.name} · ${s.heb}` }), h('strong', { text: `${s.candles || '—'} / ${s.havdalah}` })))),
    h('p', { class: 'fineprint', text: 'הדלקת נרות / צאת שבת או חג, לפי לוח אור החיים לבת ים.' })));
}

// ---------- NEAR ME ----------
export function renderNear(root) {
  root.append(pageTop(t('near')));
  const body = h('div', { class: 'page' }); root.append(body);
  if (!S.pos) {
    body.append(h('section', { class: 'panel center' }, icon('loc', 'ic big'), h('h2', { text: t('allowLocation') }), h('p', { class: 'muted', text: t('locationWhy') }),
      h('button', { class: 'btn', type: 'button', onclick: async () => { if (await locate()) { root.replaceChildren(); renderNear(root); } } }, icon('loc'), h('span', { text: t('allowLocation') }))));
    return;
  }
  const nm = nextMinyan(true);
  if (nm) body.append(h('section', { class: 'near-card' }, h('div', { class: 't' }, h('span', { text: `⦿ ${t('nearNow')}` }), h('span', { class: 'muted', text: distLabel(nm.d) || '' })),
    h('div', { class: 'm' }, h('strong', { text: Z.fmt(nm.m) }), h('button', { class: 'linkish', type: 'button', onclick: () => openShul(nm.s) }, h('b', { text: `${nm.p.type} · ${nm.s.name}` }), h('span', { text: nm.s.address }))),
    navButtons(nm.s, { phone: false })));
  const sec = (title, route, items, card) => {
    const top = byDistance(items).filter(x => x.d != null).slice(0, 3);
    if (!top.length) return;
    body.append(h('section', { class: 'group' }, h('h2', { class: 'group-title' }, h('span', { text: title }), h('a', { class: 'small', href: '#' + route, onclick: () => { S.near = true; }, text: t('showAll') })),
      h('div', { class: 'cards' }, top.map(({ x, d }) => card(x, d)))));
  };
  const simple = kind => (x, d) => h('article', { class: 'card' }, h('div', { class: 'h' }, h('h3', { text: x.name }), h('span', { class: 'dist', text: distLabel(d) })),
    h('span', { class: 'sub', text: [x.address, x.category || x.nusach || x.type].filter(Boolean).join(' · ') }), navButtons(x));
  sec(t('shuls'), 'shuls', S.data.synagogues, (x, d) => h('article', { class: 'card' },
    h('button', { class: 'card-hit', type: 'button', onclick: () => openShul(x) }, h('div', { class: 'h' }, h('h3', { text: x.name }), h('span', { class: 'dist', text: distLabel(d) })), h('span', { class: 'sub', text: [x.address, x.nusach].filter(Boolean).join(' · ') })),
    navButtons(x, { phone: false })));
  sec(t('mikvaot'), 'mikvaot', S.data.mikvaot.filter(m => m.kind === 'women'), simple());
  sec(t('kosher'), 'kosher', S.data.businesses, (b, d) => bizCard(b, d));
  sec(t('gemachs'), 'gemachs', S.data.gemachs, simple());
  body.append(h('p', { class: 'fineprint', text: t('locationWhy') }));
}

// ---------- SEARCH ----------
let SQ = '';
export function renderSearch(root) {
  root.append(pageTop(t('search')));
  const body = h('div', { class: 'page' }); root.append(body);
  const box = h('div');
  body.append(searchBox('q-all', SQ, t('searchAll'), v => { SQ = v; draw(); }), box);
  setTimeout(() => document.getElementById('q-all')?.focus(), 50);
  draw();
  function draw() {
    box.replaceChildren();
    const q = SQ; if (q.length < 2) return box.append(h('p', { class: 'fineprint', text: 'כתבו לפחות שתי אותיות.' }));
    const groups = [
      [t('shuls'), S.data.synagogues.filter(s => match(q, s.name, s.address, s.nusach, s.rav, ...(s.gabbaim || []).map(g => g.name))), s => h('button', { class: 'res', type: 'button', onclick: () => openShul(s) }, h('b', { text: s.name }), h('span', { text: s.address }))],
      [t('kosher'), S.data.businesses.filter(b => match(q, b.name, b.address, b.category)), b => h('div', { class: 'res' }, h('b', { text: b.name }), h('span', { text: [b.category, b.address, b.level].join(' · ') }), navButtons(b))],
      [t('mikvaot'), S.data.mikvaot.filter(m => match(q, m.name, m.address)), m => h('div', { class: 'res' }, h('b', { text: m.name }), h('span', { text: m.address }), navButtons(m))],
      [t('lessons'), S.data.lessons.filter(l => match(q, l.title, l.rabbi, l.place)), l => h('div', { class: 'res' }, h('b', { text: l.title }), h('span', { text: [l.rabbi, l.place, Z.daysLabel(l.days, l.dayText), l.time || l.timeText].filter(Boolean).join(' · ') }))],
      [t('gemachs'), S.data.gemachs.filter(g => match(q, g.type, g.name, g.details)), g => h('div', { class: 'res' }, h('b', { text: g.name || g.type }), h('span', { text: [g.type, g.phone].filter(Boolean).join(' · ') }))],
    ];
    let total = 0;
    for (const [title, items, row] of groups) {
      if (!items.length) continue; total += items.length;
      box.append(h('section', { class: 'group' }, h('h2', { class: 'group-title' }, h('span', { text: title }), h('small', { text: String(items.length) })), h('div', { class: 'reslist' }, items.slice(0, 20).map(row))));
    }
    if (!total) box.append(emptyState(t('noResults'), t('tryOther')));
  }
}

// ---------- ANNOUNCEMENTS ----------
export function renderNews(root, savePrefs) {
  root.append(pageTop(t('announcements')));
  const body = h('div', { class: 'page' }); root.append(body);
  body.append(editBtns('announcements', null) || h('span'));
  const list = [...S.data.announcements].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.createdAt || 0) - (a.createdAt || 0));
  if (!list.length) body.append(emptyState(t('noAnnouncements'), ''));
  body.append(h('div', { class: 'cards' }, list.map(a => h('article', { class: 'card ann' + (a.pinned ? ' pinned' : '') },
    h('span', { class: 'eyebrow', text: [{ eruv: 'עירוב', kashrut: 'כשרות', times: 'זמנים', general: 'הודעה' }[a.type] || 'הודעה', a.createdAt ? new Date(a.createdAt).toLocaleDateString('he-IL') : ''].filter(Boolean).join(' · ') }),
    h('h3', { text: a.title }), a.body ? h('p', { class: 'notes', text: a.body }) : null, editBtns('announcements', a)))));
  S.prefs.seenAnn = Date.now(); savePrefs();
}
