'use strict';
/**
 * The iPhone instead of the Android shell. The app asks its phone through window.Native (see MainActivity.java); here the app on the Home Screen
 * answers with what Safari can do: a message after five hours, a screen that stays on, a tick under the finger, work without the internet.
 */
(() => {
  const SEND = 'https://clipper.jaqynda-kz.com/api/zikir', KEY = 'BEPylQ71Hn9BpQOIDSXrLF_0mfScBrHFNgKhm6Dsxhz_LAhqQDU1jNw9LG1JoyDkOFrE3ASCKSVp3qs2DuF52hE', MEMO = 'taza-zhurek.call', SAVED = 'taza-zhurek';
  const CLOSE = 30 * 60e3, AWAKE = 3 * 60e3, nav = navigator, root = document.documentElement;
  const home = nav.standalone === true || matchMedia('(display-mode:standalone),(display-mode:fullscreen)').matches;
  const apple = /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  const box = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch { /* the store is closed */ } return null; };

  /* ---------- work without the internet, new versions ---------- */
  let reg = null, looked = Date.now();
  const ready = 'serviceWorker' in nav ? nav.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((r) => { reg = r; swap(); return nav.serviceWorker.ready; }) : Promise.reject(new Error('no worker here'));
  ready.catch(() => {});
  /** A new version is fetched while the person says dhikr and takes over at the next entry, never under a finger that is already counting: a busy phone needs its time for the change. */
  let begun = false; addEventListener('pointerdown', () => { begun ||= !!window.app; }, true);
  function swap() {
    if (!reg?.waiting) return;
    nav.serviceWorker.addEventListener('controllerchange', () => { if (!begun) location.reload(); }, { once: true }); reg.waiting.postMessage('go');
  }

  /* ---------- a second copy of the progress ---------- */
  const open = () => new Promise((yes, no) => { const q = indexedDB.open('taza-zhurek', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => yes(q.result); q.onerror = () => no(q.error); });
  const base = (() => { try { return open(); } catch (e) { return Promise.reject(e); } })(); base.catch(() => {});
  let copy = null, copyT = 0, kept = '';
  const put = () => { clearTimeout(copyT); copyT = 0; const s = copy; copy = null; if (s) base.then((d) => d.transaction('kv', 'readwrite').objectStore('kv').put(s, 'heart')).catch(() => {}); };
  const get = () => base.then((d) => new Promise((yes) => { const q = d.transaction('kv').objectStore('kv').get('heart'); q.onsuccess = () => yes(q.result || ''); q.onerror = () => yes(''); }));

  /* ---------- the message after five hours ---------- */
  const can = home && 'Notification' in window && 'PushManager' in window;          // Safari sends messages only to an app on the Home Screen
  const may = () => (can ? Notification.permission : 'none');
  const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  let want = null, timer = 0, first = 0, busy = false, pause = 0, fails = 0;
  /** The app says when to call after every washed place; the sender is asked only when that really changes something. */
  function remind(s) {
    want = s ? JSON.parse(s) : null;
    const now = Date.now(); first ||= now; clearTimeout(timer);
    if (document.hidden && now >= pause) return void settle();                     // the person is leaving, the phone stops this page in a moment
    timer = setTimeout(settle, Math.max(0, Math.min(2500, first + 10000 - now), pause - now));
  }
  async function settle() {
    clearTimeout(timer); timer = first = 0;
    if (busy) { timer = setTimeout(settle, 1500); return; }
    busy = true;
    try {
      const r = await ready, w = want, m = box(MEMO), now = Date.now(); let sub = await r.pushManager.getSubscription();
      const armed = !!(sub && m && m.to === sub.endpoint && m.at > now);           // a message is on its way to this subscription
      if (!w || may() !== 'granted') { if (armed) { await sub.unsubscribe(); box(MEMO, null); } return; }
      if (armed && Math.abs(m.at - w.at) < CLOSE && m.title === w.title) return;
      const old = sub?.options?.applicationServerKey;
      // A message on its way can be called back only like this: it is locked with the key of the subscription it was meant for.
      if (armed || (old && String(new Uint8Array(old)) !== String(bytes(KEY)))) { await sub.unsubscribe(); sub = null; box(MEMO, null); }
      sub ||= await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(KEY) });
      const { endpoint, keys } = sub.toJSON();
      const a = await fetch(SEND, { method: 'POST', keepalive: true, cache: 'no-store', body: JSON.stringify({ endpoint, ...keys, at: w.at, title: w.title, body: w.text, lang: root.lang }) });
      if (!a.ok) throw new Error(`the sender answered ${a.status}`);
      box(MEMO, { to: endpoint, at: w.at, title: w.title }); pause = fails = 0;
    } catch (e) {
      console.warn('message:', e?.message || e); pause = Date.now() + Math.min(15, 2 ** fails++) * 60e3; clearTimeout(timer); timer = setTimeout(settle, pause - Date.now());
    } finally { busy = false; }
  }
  let asked = false;
  async function ask() {
    asked = false;
    if (may() === 'denied') { window.app?.toast(window.app.words().denied); return; }
    const yes = await Notification.requestPermission(); window.app?.noted(yes === 'granted');
  }
  addEventListener('click', () => { if (asked) ask(); }, true);                     // Safari shows its question only for a finished tap
  /** Messages that have already come lose their sense as soon as the person is here. */
  const clear = () => { nav.clearAppBadge?.().catch(() => {}); ready.then((r) => r.getNotifications?.()).then((l) => l?.forEach((n) => n.close())).catch(() => {}); };

  /* ---------- the screen stays on while dhikr is said ---------- */
  let lock = null, until = 0, watch = 0;
  async function awake() {
    until = Date.now() + AWAKE; if (watch || !nav.wakeLock) return;
    watch = setInterval(() => { if (Date.now() > until || document.hidden) { clearInterval(watch); watch = 0; lock?.release().catch(() => {}); lock = null; } }, 5000);
    try { lock = await nav.wakeLock.request('screen'); } catch { /* saving battery */ }
  }

  window.Native = {
    awake, kept: () => kept, keep(s) { copy = s; copyT ||= setTimeout(put, 1500); },
    bars: (light) => root.classList.toggle('day', light),
    ...can && {
      remind, notes: () => (may() === 'granted' ? 'on' : 'off'),
      askNotes() { if (may() === 'granted') return; if (nav.userActivation && !nav.userActivation.isActive) asked = true; else ask(); },
      sample: (title, body) => ready.then((r) => r.showNotification(title, { body, tag: 'call', lang: root.lang, icon: 'icons/192.png' })).catch(() => {}),
    },
  };

  /** Safari can't be asked to vibrate, but its own switch ticks when a tap flips it. The switch is hidden, the label over the heart hands it every tap. */
  function tick() {
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); if (!apple || !('switch' in i)) return;
    const l = document.createElement('label'); l.className = 'tick'; l.ariaHidden = 'true'; i.tabIndex = -1; i.addEventListener('click', (e) => e.stopPropagation()); l.append(i); document.getElementById('hit').append(l);
  }
  try { if (nav.audioSession) nav.audioSession.type = 'ambient'; } catch { /* an older Safari */ }   // music goes on, the silent switch is obeyed
  nav.storage?.persist?.().catch(() => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (timer) settle(); put(); return; }
    clear(); pause = 0; begun = false; swap(); if (Date.now() - looked > 3600e3) { looked = Date.now(); reg?.update().catch(() => {}); }
  });
  addEventListener('online', () => { if (want && pause) { pause = 0; settle(); } });
  addEventListener('pagehide', put); clear();

  /** The app starts at once; only a phone whose first store is empty looks into the second one before that. */
  const go = () => { tick(); import('./app.js'); };
  const wait = localStorageFull() ? Promise.resolve() : Promise.race([get().then((s) => { kept = s; }).catch(() => {}), new Promise((r) => setTimeout(r, 700))]);
  function localStorageFull() { try { return !!localStorage.getItem(SAVED); } catch { return false; } }
  wait.then(go);
})();
