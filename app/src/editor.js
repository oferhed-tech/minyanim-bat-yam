// Editing for approved editors, approvals and announcements for admins.
import * as Z from './zmanim.js';
import * as store from './store.js';
import { t } from './i18n.js';
import { S, h, icon, toast, openSheet, closeSheet, sheetHead, locate, hasLoc } from './ui.js';
import { TYPES, setEditorHook } from './views.js';

export const canEdit = () => !!S.user && (S.user.role === 'editor' || S.user.role === 'admin');
export const isAdmin = () => !!S.user && S.user.role === 'admin';
const ADMIN_ONLY = new Set(['announcements', 'eruv']);
const LABEL = { synagogues: 'בית כנסת', lessons: 'שיעור', mikvaot: 'מקווה', businesses: 'עסק כשר', gemachs: 'גמ״ח', geniza: 'מוקד גניזה', announcements: 'הודעה', events: 'זמנים מיוחדים לחג', eruv: 'מצב העירוב' };

setEditorHook((kind, item) => {
  if (!store.LIVE || !canEdit() || (ADMIN_ONLY.has(kind) && !isAdmin())) return null;
  if (kind === 'eruv') return h('button', { class: 'btn small', type: 'button', onclick: eruvEditor }, icon('edit'), h('span', { text: 'עדכון מצב העירוב' }));
  return item
    ? h('button', { class: 'btn ghost small', type: 'button', onclick: () => openEditor(kind, item) }, icon('edit'), h('span', { text: 'עריכה' }))
    : h('button', { class: 'btn small', type: 'button', onclick: () => openEditor(kind, null) }, icon('plus'), h('span', { text: `הוספת ${LABEL[kind]}` }));
});

// ---------- field-driven forms ----------
const SCHEMA = {
  businesses: [['name', 'שם העסק', 'text', true], ['address', 'כתובת', 'text', true], ['phone', 'טלפון', 'tel'], ['category', 'סוג עסק', 'list:category'],
    ['level', 'רמת כשרות', 'select:רגילה,מהדרין'], ['kind', 'בשרי / חלבי / פרווה', 'list:kind'], ['loc', 'מיקום', 'loc']],
  mikvaot: [['kind', 'סוג', 'select:women=נשים,men=גברים,kelim=כלים'], ['name', 'שם המקווה', 'text', true], ['address', 'כתובת', 'text', true], ['phone', 'טלפון', 'tel'],
    ['hours', 'שעות פתיחה', 'textarea'], ['kelim', 'טבילת כלים', 'text'], ['notes', 'הערות', 'textarea'], ['access', 'נגישות', 'access'], ['loc', 'מיקום', 'loc']],
  gemachs: [['type', 'תחום', 'text', true], ['name', 'שם הגמ״ח / הארגון', 'text'], ['phone', 'טלפון', 'tel'], ['address', 'כתובת', 'text'], ['details', 'פירוט ושעות', 'textarea'], ['loc', 'מיקום', 'loc']],
  geniza: [['name', 'שם המקום', 'text', true], ['address', 'כתובת', 'text', true], ['loc', 'מיקום', 'loc']],
  lessons: [['audience', 'קהל', 'select:men=גברים,women=נשים ונערות,youth=נוער,kids=ילדים,girls=ילדות'], ['title', 'נושא השיעור', 'text', true], ['rabbi', 'מעביר השיעור', 'text'],
    ['days', 'ימים', 'days'], ['time', 'שעה', 'time'], ['until', 'עד שעה', 'time'], ['timeText', 'או: זמן במילים (למשל "בין מנחה לערבית")', 'text'],
    ['synId', 'בית הכנסת', 'shul'], ['place', 'או: מקום אחר', 'text'], ['note', 'הערות', 'text']],
  announcements: [['title', 'כותרת', 'text', true], ['body', 'תוכן ההודעה', 'textarea'], ['type', 'סוג', 'select:general=הודעה כללית,kashrut=כשרות,eruv=עירוב,times=שינוי זמנים'],
    ['pinned', 'הצמדה לדף הבית', 'check'], ['push', 'שליחת התראה לטלפונים', 'check']],
  events: [['title', 'כותרת (למשל: סליחות בבתי הכנסת)', 'text', true], ['subtitle', 'שורת משנה', 'text'], ['from', 'מתאריך', 'date', true], ['to', 'עד תאריך', 'date'],
    ['body', 'פירוט', 'textarea'], ['lines', 'שורות זמנים', 'lines']],
};
function fieldInput(key, type, item, ctx) {
  const id = 'f-' + key, v = item[key];
  if (type === 'textarea') { const e = h('textarea', { id }); e.value = v || ''; return e; }
  if (type === 'check') return h('input', { id, type: 'checkbox', checked: v || null });
  if (type === 'time') return h('input', { id, type: 'time', dir: 'ltr', value: v || '' });
  if (type === 'date') return h('input', { id, type: 'date', dir: 'ltr', value: v || '' });
  if (type === 'tel') return h('input', { id, type: 'tel', dir: 'ltr', value: v || '' });
  if (type.startsWith('select:')) return h('select', { id }, type.slice(7).split(',').map(o => { const [val, lab] = o.includes('=') ? o.split('=') : [o, o]; return h('option', { value: val, text: lab, selected: val === v || null }); }));
  if (type.startsWith('list:')) {
    const f = type.slice(5), opts = [...new Set(S.data.businesses.map(b => b[f]).filter(Boolean))].sort();
    return h('span', {}, h('input', { id, list: id + '-l', value: v || '' }), h('datalist', { id: id + '-l' }, opts.map(o => h('option', { value: o }))));
  }
  if (type === 'shul') return h('select', { id }, h('option', { value: '', text: '— לא בבית כנסת —' }),
    [...S.data.synagogues].sort((a, b) => a.name.localeCompare(b.name, 'he')).map(s => h('option', { value: s.id, text: `${s.name}${s.address ? ' — ' + s.address : ''}`, selected: s.id === v || null })));
  if (type === 'days') return daysPicker(item);
  if (type === 'access') return accessPicker(item);
  if (type === 'loc') {
    const inp = h('input', { id, dir: 'ltr', value: hasLoc(item) ? `${item.lat}, ${item.lng}` : '', placeholder: '32.0154, 34.7489' });
    return h('div', { class: 'inline' }, inp, h('button', { class: 'btn ghost small', type: 'button', onclick: async () => { if (await locate()) inp.value = `${S.pos.lat.toFixed(6)}, ${S.pos.lng.toFixed(6)}`; } }, icon('loc'), h('span', { text: 'אני כאן' })));
  }
  if (type === 'lines') return linesEditor(item);
  return h('input', { id, value: v || '' });
}
function daysPicker(item) {
  item.days = item.days || [];
  return h('div', { class: 'days', role: 'group', 'aria-label': 'ימים' }, Z.DAYS_SHORT.map((d, i) => h('button', { type: 'button', class: 'day', 'aria-pressed': String(item.days.includes(i)), 'aria-label': `יום ${Z.DAYS[i]}`, text: d,
    onclick: e => { item.days = item.days.includes(i) ? item.days.filter(x => x !== i) : [...item.days, i].sort(); e.currentTarget.setAttribute('aria-pressed', String(item.days.includes(i))); } })));
}
function accessPicker(item) {
  item.access = { ...(item.access || {}) };
  return h('div', { class: 'checks' }, [['wheelchair', t('wheelchair')], ['womenSection', t('womenSection')], ['womenAccessible', t('womenAccessible')], ['parking', t('parking')]].map(([k, l]) =>
    h('label', { class: 'switch' }, h('input', { type: 'checkbox', checked: item.access[k] || null, onchange: e => { item.access[k] = e.target.checked || undefined; } }), h('span', { text: l }))));
}
function linesEditor(item) {
  item.lines = [...(item.lines || [])];
  const box = h('div', { class: 'plist' });
  const draw = () => box.replaceChildren(...item.lines.map((l, i) => h('div', { class: 'inline' },
    h('input', { placeholder: 'מה (למשל: סליחות)', value: l.label || '', oninput: e => (l.label = e.target.value) }),
    h('input', { placeholder: 'איפה', value: l.place || '', oninput: e => (l.place = e.target.value) }),
    h('input', { type: 'time', dir: 'ltr', value: l.time || '', oninput: e => (l.time = e.target.value) }),
    h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרה', onclick: () => { item.lines.splice(i, 1); draw(); } }))),
    h('button', { class: 'btn ghost small', type: 'button', onclick: () => { item.lines.push({}); draw(); } }, icon('plus'), h('span', { text: 'שורה' })));
  draw(); return box;
}
function readForm(kind, item) {
  const out = { ...item };
  for (const [key, , type] of SCHEMA[kind]) {
    const el = document.getElementById('f-' + key);
    if (['days', 'access', 'lines'].includes(type)) continue;
    if (type === 'loc') {
      const v = el.value.trim();
      if (!v) { out.lat = null; out.lng = null; continue; }
      const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(v);
      if (!m || +m[1] < 31.98 || +m[1] > 32.05 || +m[2] < 34.72 || +m[2] > 34.8) throw new Error('המיקום שהוזן לא נמצא בבת ים. הדביקו קואורדינטות או קישור מגוגל מפות.');
      out.lat = +(+m[1]).toFixed(6); out.lng = +(+m[2]).toFixed(6); out.geo = 'manual'; continue;
    }
    out[key] = type === 'check' ? el.checked : el.value.trim();
  }
  for (const [key, label, , req] of SCHEMA[kind]) if (req && !String(out[key] || '').trim()) throw new Error(`חסר: ${label}`);
  if (kind === 'lessons') {
    if (!out.days?.length) throw new Error('סמנו לפחות יום אחד.');
    if (!out.time && !out.timeText) throw new Error('כתבו שעה או זמן במילים.');
    const s = S.data.synagogues.find(x => x.id === out.synId);
    if (s) { out.place = out.place || s.name; out.address = s.address; }
  }
  if (kind === 'announcements' && !out.createdAt) out.createdAt = Date.now();
  return out;
}
export function openEditor(kind, orig) {
  if (kind === 'synagogues') return shulEditor(orig);
  const item = orig ? JSON.parse(JSON.stringify(orig)) : (kind === 'lessons' ? { audience: 'men', days: [] } : kind === 'mikvaot' ? { kind: 'women' } : {});
  openSheet(body => {
    const err = h('p', { class: 'err', role: 'alert' });
    body.append(sheetHead(orig ? `עריכת ${LABEL[kind]}` : `${LABEL[kind]} חדש`));
    if (kind === 'announcements') body.append(h('p', { class: 'fineprint', text: 'ההודעה תופיע אצל כל המשתמשים. סימון "שליחת התראה" שולח גם התראה לטלפונים שאישרו התראות.' }));
    const form = h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      let data; try { data = readForm(kind, item); } catch (ex) { err.textContent = ex.message; return; }
      const btn = e.submitter; if (btn) btn.disabled = true;
      try { await store.save(kind, data, S.user); toast('נשמר. השינוי מופיע אצל כל המשתמשים.'); closeSheet(); }
      catch (ex) { err.textContent = store.errorText(ex); if (btn) btn.disabled = false; }
    } }, SCHEMA[kind].map(([key, label, type]) => h('div', { class: 'field' + (type === 'check' ? ' check' : '') }, h('label', { for: 'f-' + key, text: label }), fieldInput(key, type, item))), err,
    h('div', { class: 'actions sticky' }, h('button', { class: 'btn', type: 'submit', text: 'שמירה' }), orig ? deleteBtn(kind, orig, err) : null));
    body.append(form);
  });
}
function deleteBtn(kind, orig, err) {
  return h('button', { class: 'btn ghost danger', type: 'button', text: 'מחיקה', onclick: async e => {
    const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'לחצו שוב למחיקה סופית'; return; }
    try { await store.remove(kind, orig.id); toast('נמחק.'); closeSheet(); } catch (ex) { err.textContent = store.errorText(ex); }
  } });
}
function eruvEditor() {
  const cur = S.eruv || {};
  openSheet(body => {
    const err = h('p', { class: 'err', role: 'alert' });
    const sel = h('select', { id: 'eruv-st' }, [['ok', t('eruvOk')], ['down', t('eruvDown')], ['unknown', 'לא ידוע']].map(([v, l]) => h('option', { value: v, text: l, selected: v === cur.status || null })));
    const note = h('input', { id: 'eruv-note', value: cur.note || '', placeholder: 'למשל: חוץ מאזור רמת הנשיא' });
    const push = h('input', { id: 'eruv-push', type: 'checkbox', checked: true });
    body.append(sheetHead('מצב העירוב לשבת'), h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault();
      try {
        await store.setSetting('eruv', { status: sel.value, note: note.value.trim() }, S.user);
        if (push.checked) await store.save('announcements', { title: sel.value === 'ok' ? t('eruvOk') : sel.value === 'down' ? t('eruvDown') : 'עדכון בנושא העירוב', body: note.value.trim(), type: 'eruv', push: true, createdAt: Date.now() }, S.user);
        toast('מצב העירוב עודכן.'); closeSheet();
      } catch (ex) { err.textContent = store.errorText(ex); }
    } }, h('div', { class: 'field' }, h('label', { for: 'eruv-st', text: 'מצב' }), sel), h('div', { class: 'field' }, h('label', { for: 'eruv-note', text: 'הערה' }), note),
      h('label', { class: 'switch' }, push, h('span', { text: 'לשלוח התראה לטלפונים' })), err, h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit', text: 'עדכון' }))));
  });
}

// ---------- synagogue editor (details, gabbaim, prayers) ----------
const MODES = [['fixed', 'שעה קבועה'], ['sunrise', 'ביחס לנץ'], ['sunset', 'ביחס לשקיעה'], ['tzeit', 'ביחס לצאת הכוכבים'], ['candles', 'ביחס להדלקת נרות'], ['havdalah', 'ביחס לצאת השבת']];
function shulEditor(orig) {
  const s = orig ? JSON.parse(JSON.stringify(orig)) : { name: '', nusach: '', address: '', gabbaim: [], rav: '', notes: '', prayers: [], access: {} };
  s.gabbaim = s.gabbaim || []; s.prayers = s.prayers || [];
  let seq = 0; s.prayers.forEach(p => (p._k = ++seq));
  openSheet(body => {
    const err = h('p', { class: 'err', role: 'alert' });
    const nus = [...new Set(S.data.synagogues.map(x => x.nusach).filter(Boolean))].sort();
    const f = {
      name: h('input', { id: 'ed-name', value: s.name }), address: h('input', { id: 'ed-address', value: s.address }),
      nusach: h('span', {}, h('input', { id: 'ed-nusach', list: 'nus-l', value: s.nusach || '' }), h('datalist', { id: 'nus-l' }, nus.map(n => h('option', { value: n })))),
      rav: h('input', { id: 'ed-rav', value: s.rav || '' }), notes: h('textarea', { id: 'ed-notes' }),
    };
    f.notes.value = s.notes || '';
    const gl = h('div', { class: 'plist' });
    const drawG = () => gl.replaceChildren(...s.gabbaim.map((g, i) => h('div', { class: 'inline' },
      h('input', { placeholder: 'שם הגבאי', value: g.name || '', 'aria-label': 'שם הגבאי', oninput: e => (g.name = e.target.value) }),
      h('input', { placeholder: 'טלפון', type: 'tel', dir: 'ltr', value: g.phone || '', 'aria-label': 'טלפון', oninput: e => (g.phone = e.target.value) }),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרה', onclick: () => { s.gabbaim.splice(i, 1); drawG(); } }))),
      h('button', { class: 'btn ghost small', type: 'button', onclick: () => { s.gabbaim.push({ name: '', phone: '' }); drawG(); } }, icon('plus'), h('span', { text: 'גבאי' })));
    drawG();
    const pl = h('div', { class: 'plist' });
    const drawP = () => pl.replaceChildren(...s.prayers.map(p => prayerEditor(p, () => { s.prayers = s.prayers.filter(x => x !== p); drawP(); })));
    drawP();
    const loc = { lat: s.lat, lng: s.lng };
    body.append(sheetHead(orig ? `עריכת ${orig.name}` : 'בית כנסת חדש'));
    body.append(h('form', { class: 'form', onsubmit: async e => {
      e.preventDefault(); err.textContent = '';
      s.name = f.name.value.trim(); s.address = f.address.value.trim(); s.nusach = document.getElementById('ed-nusach').value.trim(); s.rav = f.rav.value.trim(); s.notes = f.notes.value.trim();
      if (!s.name || !s.address) { err.textContent = 'חסרים שם או כתובת.'; return; }
      const lv = document.getElementById('f-loc').value.trim();
      if (lv) { const m = /(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/.exec(lv); if (!m) { err.textContent = 'מיקום לא תקין.'; return; } s.lat = +(+m[1]).toFixed(6); s.lng = +(+m[2]).toFixed(6); s.geo = lv === `${loc.lat}, ${loc.lng}` ? s.geo : 'manual'; } else { s.lat = null; s.lng = null; }
      for (const p of s.prayers) {
        if (!p.days?.length && !p.note) { err.textContent = `בתפילת ${p.type}: סמנו ימים או כתבו הערה.`; return; }
        if ((p.mode || 'fixed') === 'fixed' && !/^\d{2}:\d{2}$/.test(p.time || '')) { err.textContent = `בתפילת ${p.type}: חסרה שעה.`; return; }
      }
      s.gabbaim = s.gabbaim.filter(g => g.name || g.phone); s.phone = s.gabbaim[0]?.phone || s.phone || '';
      const out = { ...s, prayers: s.prayers.map(({ _k, ...p }, i) => ({ ...p, id: p.id || `p${Date.now().toString(36)}${i}` })) };
      try { await store.save('synagogues', out, S.user); toast('נשמר.'); closeSheet(); } catch (ex) { err.textContent = store.errorText(ex); }
    } },
      h('div', { class: 'field' }, h('label', { for: 'ed-name', text: 'שם בית הכנסת' }), f.name),
      h('div', { class: 'two' }, h('div', { class: 'field' }, h('label', { for: 'ed-address', text: 'כתובת' }), f.address), h('div', { class: 'field' }, h('label', { for: 'ed-nusach', text: 'נוסח' }), f.nusach)),
      h('div', { class: 'field' }, h('label', { for: 'f-loc', text: 'מיקום מדויק לניווט' }), fieldInput('loc', 'loc', s), h('span', { class: 'hint', text: 'עומדים בפתח בית הכנסת? לחצו "אני כאן".' })),
      h('h3', { text: 'גבאים' }), gl,
      h('div', { class: 'field' }, h('label', { for: 'ed-rav', text: 'רב בית הכנסת' }), f.rav),
      h('div', { class: 'field' }, h('span', { class: 'lbl', text: 'נגישות' }), accessPicker(s)),
      h('div', { class: 'field' }, h('label', { for: 'ed-notes', text: 'הערות' }), f.notes),
      h('h3', { text: 'זמני תפילה' }), pl,
      h('button', { class: 'btn ghost', type: 'button', onclick: () => { s.prayers.push({ _k: ++seq, type: 'שחרית', days: [0, 1, 2, 3, 4], mode: 'fixed', time: '', season: 'all' }); drawP(); } }, icon('plus'), h('span', { text: 'הוספת תפילה' })),
      err, h('div', { class: 'actions sticky' }, h('button', { class: 'btn', type: 'submit', text: 'שמירה' }), orig ? deleteBtn('synagogues', orig, err) : null)));
  });
}
function prayerEditor(p, remove) {
  const timeIn = h('input', { type: 'time', dir: 'ltr', value: p.time || '', oninput: e => (p.time = e.target.value), 'aria-label': 'שעה' });
  const dirSel = h('select', { 'aria-label': 'לפני או אחרי', onchange: e => (p.offset = Math.abs(+p.offset || 0) * +e.target.value) },
    h('option', { value: '-1', text: 'לפני', selected: (+p.offset || 0) <= 0 || null }), h('option', { value: '1', text: 'אחרי', selected: (+p.offset || 0) > 0 || null }));
  const offIn = h('input', { type: 'number', min: '0', max: '240', dir: 'ltr', value: String(Math.abs(+p.offset || 0)), 'aria-label': 'דקות', oninput: e => (p.offset = (Number(e.target.value) || 0) * +dirSel.value) });
  const rel = h('div', { class: 'inline' }, offIn, h('span', { text: 'דק׳' }), dirSel);
  const sync = () => { const fixed = (p.mode || 'fixed') === 'fixed'; timeIn.hidden = !fixed; rel.hidden = fixed; };
  const el = h('fieldset', { class: 'pedit' }, h('legend', { class: 'vh', text: `תפילת ${p.type}` }),
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'תפילה', onchange: e => (p.type = e.target.value) }, TYPES.map(x => h('option', { value: x, text: x, selected: x === p.type || null }))),
      h('select', { 'aria-label': 'אופן קביעת הזמן', onchange: e => { p.mode = e.target.value; if (p.mode !== 'fixed' && p.offset == null) p.offset = 0; sync(); } }, MODES.map(([v, l]) => h('option', { value: v, text: l, selected: v === (p.mode || 'fixed') || null }))),
      timeIn, rel),
    daysPicker(p),
    h('div', { class: 'inline' },
      h('select', { 'aria-label': 'עונה', onchange: e => (p.season = e.target.value) }, [['all', 'כל השנה'], ['winter', 'שעון חורף'], ['summer', 'שעון קיץ']].map(([v, l]) => h('option', { value: v, text: l, selected: v === (p.season || 'all') || null }))),
      h('input', { placeholder: 'הערה (למשל ראש חודש)', value: p.note || '', 'aria-label': 'הערה', oninput: e => (p.note = e.target.value.trim() || undefined) }),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרה', onclick: remove })));
  sync(); return el;
}

// ---------- editors panel (More page) ----------
export function editorsPanel(rerender) {
  const p = h('section', { class: 'panel' }, h('h2', { text: t('editors') }));
  if (!store.LIVE) { p.append(h('p', { class: 'muted', text: 'עריכת הנתונים תיפתח אחרי חיבור האפליקציה למאגר הנתונים המקוון (Firebase).' })); return p; }
  const u = S.user;
  if (!u) {
    p.append(h('p', { class: 'muted', text: 'הוספה ועדכון של מידע פתוחים רק לגבאים ולנציגים שקיבלו אישור מהמועצה הדתית.' }));
    const err = h('p', { class: 'err', role: 'alert' });
    const email = h('input', { id: 'li-email', type: 'email', autocomplete: 'email', dir: 'ltr' }), pass = h('input', { id: 'li-pass', type: 'password', autocomplete: 'current-password', dir: 'ltr' });
    p.append(h('form', { class: 'form', onsubmit: async e => { e.preventDefault(); err.textContent = ''; try { await store.signIn(email.value.trim(), pass.value); toast('נכנסת בהצלחה.'); } catch (ex) { err.textContent = store.errorText(ex); } } },
      h('div', { class: 'field' }, h('label', { for: 'li-email', text: 'אימייל' }), email), h('div', { class: 'field' }, h('label', { for: 'li-pass', text: 'סיסמה' }), pass), err,
      h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit', text: 'כניסה' }), h('button', { class: 'btn ghost', type: 'button', text: 'שכחתי סיסמה', onclick: async () => {
        if (!email.value.trim()) { err.textContent = 'כתבו את האימייל ואז לחצו שוב.'; return; }
        try { await store.resetPassword(email.value.trim()); toast('שלחנו קישור לאיפוס הסיסמה.'); } catch (ex) { err.textContent = store.errorText(ex); } } }))),
      h('details', { class: 'req' }, h('summary', { text: 'גבאי או נציג? בקשו הרשאת עריכה' }), requestForm()));
    return p;
  }
  const roleText = { admin: 'מנהל מערכת', editor: 'עורך מורשה', pending: 'הבקשה שלך ממתינה לאישור המועצה', none: 'אין לך הרשאת עריכה' }[u.role];
  p.append(h('p', {}, h('span', { text: 'מחובר/ת: ' }), h('b', { dir: 'ltr', text: u.email })), h('p', { class: 'pill ' + (canEdit() ? 'ok' : 'gold'), text: roleText }));
  if (u.role === 'none') p.append(requestForm());
  if (canEdit()) p.append(h('p', { class: 'muted', text: 'בכל דף מופיעים עכשיו כפתורי "עריכה" ו"הוספה".' }));
  if (isAdmin()) p.append(adminBox(rerender));
  p.append(h('div', { class: 'actions' }, h('button', { class: 'btn ghost', type: 'button', text: 'יציאה', onclick: async () => { await store.signOut(); toast('יצאת מהחשבון.'); } })));
  return p;
}
function requestForm() {
  const err = h('p', { class: 'err', role: 'alert' });
  const f = { name: h('input', { id: 'rq-name', autocomplete: 'name' }), role: h('input', { id: 'rq-role', placeholder: 'למשל: גבאי בית הכנסת אוהל משה' }), phone: h('input', { id: 'rq-phone', type: 'tel', dir: 'ltr' }),
    email: h('input', { id: 'rq-email', type: 'email', dir: 'ltr', value: S.user?.email || '' }), pass: h('input', { id: 'rq-pass', type: 'password', dir: 'ltr', autocomplete: 'new-password' }) };
  return h('form', { class: 'form', onsubmit: async e => {
    e.preventDefault(); err.textContent = '';
    if (!f.name.value.trim()) { err.textContent = 'כתבו שם מלא.'; return; }
    try { await store.requestAccess({ email: f.email.value.trim(), password: f.pass.value, name: f.name.value.trim(), phone: f.phone.value.trim(), role: f.role.value.trim() }); toast('הבקשה נשלחה למועצה הדתית.'); } catch (ex) { err.textContent = store.errorText(ex); }
  } }, [['rq-name', 'שם מלא', f.name], ['rq-role', 'תפקיד ומקום', f.role], ['rq-phone', 'טלפון', f.phone], ['rq-email', 'אימייל', f.email], ['rq-pass', 'סיסמה (6 תווים לפחות)', f.pass]].map(([id, l, el]) => h('div', { class: 'field' }, h('label', { for: id, text: l }), el)),
  err, h('div', { class: 'actions' }, h('button', { class: 'btn', type: 'submit', text: 'שליחת בקשה' })));
}
function adminBox(rerender) {
  const box = h('div', { class: 'admin' }, h('p', { class: 'muted', text: 'טוען…' }));
  store.listRequests().then(({ requests, editors }) => {
    box.replaceChildren(h('h3', { text: `בקשות ממתינות (${requests.length})` }));
    if (!requests.length) box.append(h('p', { class: 'muted', text: 'אין בקשות חדשות.' }));
    requests.forEach(r => box.append(h('div', { class: 'person' }, h('div', {}, h('b', { text: r.name || r.email }), h('span', { class: 'muted', text: [r.role, r.phone, r.email].filter(Boolean).join(' · ') })),
      h('div', { class: 'actions' }, h('button', { class: 'btn small', type: 'button', text: 'אישור', onclick: async () => { try { await store.approve(r, S.user); toast('ההרשאה ניתנה.'); rerender(); } catch (e) { toast(store.errorText(e)); } } }),
        h('button', { class: 'btn ghost small', type: 'button', text: 'דחייה', onclick: async () => { try { await store.reject(r.uid); rerender(); } catch (e) { toast(store.errorText(e)); } } })))));
    box.append(h('h3', { text: `עורכים מורשים (${editors.length})` }));
    editors.forEach(r => box.append(h('div', { class: 'person' }, h('div', {}, h('b', { text: r.name || r.email }), h('span', { class: 'muted', text: [r.phone, r.email].filter(Boolean).join(' · ') })),
      h('button', { class: 'btn ghost small danger', type: 'button', text: 'הסרת הרשאה', onclick: async e => { const b = e.currentTarget; if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'לחצו שוב לאישור'; return; } try { await store.revoke(r.uid); rerender(); } catch (ex) { toast(store.errorText(ex)); } } }))));
    box.append(h('h3', { text: 'הודעות ועירוב' }), h('div', { class: 'actions' },
      h('a', { class: 'btn', href: '#news' }, icon('bell'), h('span', { text: 'הודעה חדשה' })), h('a', { class: 'btn ghost', href: '#eruv' }, icon('eruv'), h('span', { text: 'מצב העירוב' }))));
    box.append(h('h3', { text: 'נתוני פתיחה' }), h('p', { class: 'muted', text: 'מעתיק למאגר המקוון את כל הנתונים שמגיעים עם האפליקציה (רק לקטגוריות שעדיין ריקות).' }),
      h('button', { class: 'btn', type: 'button', text: 'ייבוא נתוני הפתיחה', onclick: async e => { e.currentTarget.disabled = true; try { const n = await store.importBundled(S.user, (c, k) => toast(`${c}: ${k}`)); toast(`יובאו ${n} רשומות.`); } catch (ex) { toast(store.errorText(ex)); } } }));
  }).catch(e => box.replaceChildren(h('p', { class: 'err', text: store.errorText(e) })));
  return box;
}
