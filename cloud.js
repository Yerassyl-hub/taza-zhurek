// The link keeps the progress of a person in a private record of theirs, so the phone and the computer show one heart.
// Without it (signed out, or in the Android app) everything stays in this device's own memory.
const claude = window.claude;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** @param newer gets what the store holds, null for nothing, and whether that is certain; @param mine gives what to save, or null when there is nothing new */
export async function connect(newer, mine) {
  if (!claude?.use) return null;
  const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]), id = await user?.id();
  if (!db || !id) return null;
  const doc = db.doc(`data/users/${id}/heart`);
  let known = false, busy = false, off = false, timer = 0;
  async function send() {
    clearTimeout(timer); timer = 0;
    if (!known || busy || off) return;
    const s = mine(); if (!s) return;
    busy = true;
    try { await doc.set(s.body); s.done(); } catch (e) {
      if (e?.code === 'unavailable' || e?.code === 'resource_exhausted') await wait(20000 + Math.random() * 10000); else off = true; // no right to save here
    }
    busy = false; if (!off && mine()) later();
  }
  const later = () => { timer ||= setTimeout(send, 6000); };
  const first = new Promise((found) => {
    doc.onSnapshot((snap) => {
      if (snap.metadata.hasPendingWrites) return;
      newer(snap.exists ? snap.data() : null, !snap.metadata.fromCache);
      if (!snap.metadata.fromCache) { known = true; later(); }
      if (snap.exists || known) found();
    }, () => { off = true; found(); });
  });
  return { first, later, send };
}
