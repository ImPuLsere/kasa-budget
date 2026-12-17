// Синхронизация через Firebase: каждая запись — документ users/{uid}/items/{id}.
// Локальная копия главная; облако сливается по полю u (свежее побеждает).
import { cfg } from './firebase-config.js';

const B = 'https://www.gstatic.com/firebasejs/10.12.2/';

export async function initSync(h) {
  const s = { on: !!cfg.apiKey, user: null, state: 'off', error: '' };
  const set = (state, error = '') => { if (s.state !== state || s.error !== error) { s.state = state; s.error = error; h.onState(s); } };
  if (!s.on) { h.onState(s); return s; }

  const [{ initializeApp }, A, F] = await Promise.all(
    ['firebase-app.js', 'firebase-auth.js', 'firebase-firestore.js'].map(f => import(B + f)));
  const app = initializeApp(cfg);
  const auth = A.getAuth(app);
  // офлайн-кэш: изменения без интернета уйдут в облако позже
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  const clean = o => JSON.parse(JSON.stringify(o)); // Firestore не принимает undefined
  let uid = null, unsub = null;

  s.push = it => { if (uid) F.setDoc(F.doc(db, 'users', uid, 'items', it.id), clean(it)).catch(e => set('error', e.message)); };
  const pushMany = async list => {
    for (let i = 0; i < list.length; i += 400) {
      const b = F.writeBatch(db);
      list.slice(i, i + 400).forEach(it => b.set(F.doc(db, 'users', uid, 'items', it.id), clean(it)));
      await b.commit();
    }
  };
  s.signIn = (e, p) => A.signInWithEmailAndPassword(auth, e, p);
  s.signUp = (e, p) => A.createUserWithEmailAndPassword(auth, e, p);
  s.google = () => A.signInWithPopup(auth, new A.GoogleAuthProvider());
  s.signOut = () => A.signOut(auth);

  A.onAuthStateChanged(auth, user => {
    unsub?.(); unsub = null;
    s.user = user; uid = user?.uid || null;
    if (!user) { set('signedOut'); return; }
    set('connecting');
    let first = true;
    unsub = F.onSnapshot(F.collection(db, 'users', uid, 'items'), { includeMetadataChanges: true }, snap => {
      h.merge(snap.docChanges().map(c => c.doc.data()));
      if (snap.metadata.fromCache) { set('offline'); return; }
      if (first) { // первый ответ сервера: досылаем то, чего в облаке нет или что у нас свежее
        first = false;
        const have = Object.fromEntries(snap.docs.map(d => [d.id, d.data().u || 0]));
        // u=1 — стандартные категории, они есть на каждом устройстве, не перетираем ими облако
        pushMany(h.all().filter(i => i.u > 1 && !(have[i.id] >= i.u))).catch(e => set('error', e.message));
      }
      set(snap.metadata.hasPendingWrites ? 'saving' : 'ok');
    }, e => set('error', e.message));
  });
  return s;
}
