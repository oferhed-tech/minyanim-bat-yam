// מקור הנתונים: Firestore כשהוגדר פרויקט Firebase, אחרת הקובץ שמגיע עם האפליקציה.
import cfg from './firebase-config.js';

export const LIVE = !!(cfg.apiKey && cfg.projectId);
let fb = null; // lazily loaded firebase modules + instances

async function firebase() {
  if (fb) return fb;
  const [{ initializeApp }, fs, au] = await Promise.all([import('firebase/app'), import('firebase/firestore'), import('firebase/auth')]);
  const app = initializeApp(cfg);
  let db;
  try { db = fs.initializeFirestore(app, { localCache: fs.persistentLocalCache() }); } catch { db = fs.getFirestore(app); }
  // initializeAuth without a popup resolver works inside the Android/iOS WebView
  const auth = au.initializeAuth(app, { persistence: [au.indexedDBLocalPersistence, au.browserLocalPersistence] });
  fb = { fs, au, db, auth };
  return fb;
}

export async function loadBundled() {
  const r = await fetch('data/synagogues.json'); return r.json();
}

/** Calls cb(list, meta) now and on every change. meta: {source: 'live'|'bundled', fromCache} */
export async function subscribeSynagogues(cb, onError) {
  const bundled = await loadBundled().catch(() => []);
  if (!LIVE) { cb(bundled, { source: 'bundled' }); return () => {}; }
  cb(bundled, { source: 'bundled', pending: true });
  const { fs, db } = await firebase();
  return fs.onSnapshot(fs.collection(db, 'synagogues'), snap => {
    const list = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    // An empty live database (before the admin imports the starting data) falls back to the bundled list.
    if (!list.length) cb(bundled, { source: 'bundled', emptyLive: true, fromCache: snap.metadata.fromCache });
    else cb(list, { source: 'live', fromCache: snap.metadata.fromCache });
  }, e => onError && onError(e));
}

// ---------- auth & roles ----------
export async function watchUser(cb) {
  if (!LIVE) { cb(null); return; }
  const { au, auth, fs, db } = await firebase();
  au.onAuthStateChanged(auth, async user => {
    if (!user) return cb(null);
    let role = 'pending';
    try {
      const [a, e, r] = await Promise.all([
        fs.getDoc(fs.doc(db, 'admins', user.uid)), fs.getDoc(fs.doc(db, 'editors', user.uid)), fs.getDoc(fs.doc(db, 'requests', user.uid)),
      ]);
      role = a.exists() ? 'admin' : e.exists() ? 'editor' : r.exists() ? 'pending' : 'none';
    } catch (err) { console.warn(err); role = 'none'; }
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

// ---------- editor writes ----------
function clean(s) {
  const { id, ...rest } = s; return JSON.parse(JSON.stringify(rest)); // drop undefined values
}
export async function saveSynagogue(s, user) {
  const { fs, db } = await firebase();
  const data = { ...clean(s), updatedAt: Date.now(), updatedBy: user.email };
  if (s.id) await fs.setDoc(fs.doc(db, 'synagogues', s.id), data);
  else { const ref = await fs.addDoc(fs.collection(db, 'synagogues'), data); return ref.id; }
  return s.id;
}
export async function deleteSynagogue(id) { const { fs, db } = await firebase(); return fs.deleteDoc(fs.doc(db, 'synagogues', id)); }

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
export async function importBundled(admin) {
  const { fs, db } = await firebase();
  const list = await loadBundled();
  for (let i = 0; i < list.length; i += 400) {
    const batch = fs.writeBatch(db);
    list.slice(i, i + 400).forEach(s => batch.set(fs.doc(db, 'synagogues', s.id), { ...clean(s), updatedAt: Date.now(), updatedBy: admin.email }));
    await batch.commit();
  }
  return list.length;
}

export function errorText(e) {
  const c = (e && e.code) || '';
  if (c.includes('invalid-credential') || c.includes('wrong-password') || c.includes('user-not-found')) return 'האימייל או הסיסמה לא נכונים.';
  if (c.includes('weak-password')) return 'הסיסמה צריכה להכיל לפחות 6 תווים.';
  if (c.includes('invalid-email')) return 'כתובת האימייל לא תקינה.';
  if (c.includes('too-many-requests')) return 'יותר מדי ניסיונות. נסו שוב בעוד כמה דקות.';
  if (c.includes('network')) return 'אין חיבור לאינטרנט. נסו שוב כשהחיבור יחזור.';
  if (c.includes('permission-denied')) return 'אין לך הרשאה לפעולה הזו. אם קיבלת אישור לאחרונה, צאו והיכנסו שוב.';
  return 'הפעולה נכשלה. נסו שוב.';
}
