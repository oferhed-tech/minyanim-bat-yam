// Data source: Firestore once a Firebase project is configured; until then (and offline) the files bundled with the app.
import cfg from './firebase-config.js';

export const LIVE = !!(cfg.apiKey && cfg.projectId);
// Collections and their bundled starting data (public/data/*.json)
export const COLLECTIONS = ['synagogues', 'lessons', 'mikvaot', 'businesses', 'gemachs', 'geniza', 'institutions', 'announcements', 'events'];
const BUNDLED = { synagogues: 'synagogues', lessons: 'lessons', mikvaot: 'mikvaot', businesses: 'businesses', gemachs: 'gemachs', geniza: 'geniza', institutions: 'institutions' };
let fb = null;

async function firebase() {
  if (fb) return fb;
  const [{ initializeApp }, fs, au] = await Promise.all([import('firebase/app'), import('firebase/firestore'), import('firebase/auth')]);
  const app = initializeApp(cfg);
  let db;
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() }); } catch { db = fs.getFirestore(app); }
  const auth = au.initializeAuth(app, { persistence: [au.indexedDBLocalPersistence, au.browserLocalPersistence] });
  fb = { fs, au, db, auth, app };
  return fb;
}

const bundledCache = {};
export async function loadBundled(name) {
  if (!BUNDLED[name]) return name === 'mikvaot' ? { general: {}, items: [] } : [];
  if (!bundledCache[name]) bundledCache[name] = fetch(`data/${BUNDLED[name]}.json`).then(r => r.json()).catch(() => []);
  return bundledCache[name];
}

/** Subscribe to every collection. cb(name, list, meta) is called for each one now and on every change. */
export async function subscribeAll(cb, onError) {
  const settled = await Promise.all(COLLECTIONS.map(async n => [n, await loadBundled(n)]));
  for (const [n, data] of settled) {
    if (n === 'mikvaot') { cb('mikvaot', data.items || [], { source: 'bundled' }); cb('mikvaotGeneral', data.general || {}, { source: 'bundled' }); }
    else cb(n, data, { source: 'bundled' });
  }
  if (!LIVE) return;
  const { fs, db } = await firebase();
  for (const [n, data] of settled) {
    fs.onSnapshot(fs.collection(db, n), snap => {
      const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
      if (!list.length && BUNDLED[n]) return cb(n, n === 'mikvaot' ? data.items : data, { source: 'bundled', emptyLive: true }); // before the admin imports
      cb(n, list, { source: 'live', fromCache: snap.metadata.fromCache });
    }, e => onError && onError(n, e));
  }
  fs.onSnapshot(fs.doc(db, 'settings', 'eruv'), d => cb('eruv', d.exists() ? d.data() : null, { source: 'live' }), () => {});
  fs.onSnapshot(fs.doc(db, 'settings', 'mikvaot'), d => { if (d.exists()) cb('mikvaotGeneral', d.data(), { source: 'live' }); }, () => {});
}

// ---------- auth & roles ----------
export async function watchUser(cb) {
  if (!LIVE) { cb(null); return; }
  const { au, auth, fs, db } = await firebase();
  au.onAuthStateChanged(auth, async user => {
    if (!user) return cb(null);
    let role = 'none';
    try {
      const [a, e, r] = await Promise.all([fs.getDoc(fs.doc(db, 'admins', user.uid)), fs.getDoc(fs.doc(db, 'editors', user.uid)), fs.getDoc(fs.doc(db, 'requests', user.uid))]);
      role = a.exists() ? 'admin' : e.exists() ? 'editor' : r.exists() ? 'pending' : 'none';
    } catch (err) { console.warn(err); }
    cb({ uid: user.uid, email: user.email, role });
  });
}
export async function signIn(email, password) { const { au, auth } = await firebase(); return au.signInWithEmailAndPassword(auth, email, password); }
export async function signOut() { const { au, auth } = await firebase(); return au.signOut(auth); }
export async function resetPassword(email) { const { au, auth } = await firebase(); return au.sendPasswordResetEmail(auth, email); }
export async function requestAccess({ email, password, name, phone, role }) {
  const { au, auth, fs, db } = await firebase();
  let cred;
  try { cred = await au.createUserWithEmailAndPassword(auth, email, password); }
  catch (e) { if (e.code === 'auth/email-already-in-use') cred = await au.signInWithEmailAndPassword(auth, email, password); else throw e; }
  await fs.setDoc(fs.doc(db, 'requests', cred.user.uid), { email, name, phone: phone || '', role: role || '', createdAt: fs.serverTimestamp() });
  return cred.user;
}

// ---------- writes ----------
const strip = o => JSON.parse(JSON.stringify(o, (k, v) => (k.startsWith('_') ? undefined : v)));
export async function save(col, obj, user) {
  const { fs, db } = await firebase();
  const { id, ...rest } = obj;
  const data = { ...strip(rest), updatedAt: Date.now(), updatedBy: user.email };
  if (id) { await fs.setDoc(fs.doc(db, col, id), data); return id; }
  const ref = await fs.addDoc(fs.collection(db, col), { ...data, createdAt: Date.now() });
  return ref.id;
}
export async function remove(col, id) { const { fs, db } = await firebase(); return fs.deleteDoc(fs.doc(db, col, id)); }
export async function setSetting(name, data, user) {
  const { fs, db } = await firebase();
  return fs.setDoc(fs.doc(db, 'settings', name), { ...strip(data), updatedAt: Date.now(), updatedBy: user.email });
}

// ---------- admin ----------
export async function listRequests() {
  const { fs, db } = await firebase();
  const [req, ed] = await Promise.all([fs.getDocs(fs.collection(db, 'requests')), fs.getDocs(fs.collection(db, 'editors'))]);
  return { requests: req.docs.map(d => ({ uid: d.id, ...d.data() })), editors: ed.docs.map(d => ({ uid: d.id, ...d.data() })) };
}
export async function approve(r, admin) {
  const { fs, db } = await firebase();
  await fs.setDoc(fs.doc(db, 'editors', r.uid), { email: r.email, name: r.name || '', phone: r.phone || '', approvedAt: Date.now(), approvedBy: admin.email });
  await fs.deleteDoc(fs.doc(db, 'requests', r.uid));
}
export async function reject(uid) { const { fs, db } = await firebase(); return fs.deleteDoc(fs.doc(db, 'requests', uid)); }
export async function revoke(uid) { const { fs, db } = await firebase(); return fs.deleteDoc(fs.doc(db, 'editors', uid)); }
/** Copy every bundled collection into Firestore (only collections that are still empty). */
export async function importBundled(admin, onProgress) {
  const { fs, db } = await firebase();
  let total = 0;
  for (const n of Object.keys(BUNDLED)) {
    const existing = await fs.getDocs(fs.query(fs.collection(db, n), fs.limit(1)));
    if (!existing.empty) continue;
    const data = await loadBundled(n);
    const list = n === 'mikvaot' ? data.items : data;
    if (n === 'mikvaot') await fs.setDoc(fs.doc(db, 'settings', 'mikvaot'), data.general || {});
    for (let i = 0; i < list.length; i += 400) {
      const batch = fs.writeBatch(db);
      list.slice(i, i + 400).forEach(x => { const { id, ...rest } = x; batch.set(fs.doc(db, n, id), { ...strip(rest), updatedAt: Date.now(), updatedBy: admin.email }); });
      await batch.commit();
    }
    total += list.length; onProgress && onProgress(n, list.length);
  }
  return total;
}

// ---------- push tokens ----------
export async function savePushToken(token, platform, lang) {
  if (!LIVE) return;
  const { fs, db } = await firebase();
  await fs.setDoc(fs.doc(db, 'pushTokens', token.slice(-120).replace(/[^A-Za-z0-9_-]/g, '_')), { token, platform, lang, updatedAt: Date.now() });
}

export function errorText(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'האימייל או הסיסמה לא נכונים.';
  if (c.includes('weak-password')) return 'הסיסמה צריכה להכיל לפחות 6 תווים.';
  if (c.includes('invalid-email')) return 'כתובת האימייל לא תקינה.';
  if (c.includes('too-many-requests')) return 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
  if (c.includes('network') || c.includes('unavailable')) return 'אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור.';
  if (c.includes('permission-denied')) return 'אין לך הרשאה לפעולה הזו. אם קיבלת אישור לאחרונה, צאו והיכנסו שוב.';
  return 'הפעולה נכשלה. נסו שוב.';
}
