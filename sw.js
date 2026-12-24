'use strict';
/**
 * Keeps the whole app on the phone, so that it opens at once and without the internet, brings new versions and shows the message after five hours.
 * tools/pack.py puts the number of the version and the fingerprints of all files between the marks.
 */
const V = {
 "code": 3,
 "mark": "21c85404",
 "files": {
  "app.html": "57d556ec71b6b318fde490a7085fd0d92e017917530db11e4cd527cde63d07a0",
  "phone.js": "97c0faf30ae3abef0ea0987fbe7d5f6b3cdeb2905c4da7ec089e50278e220ff6",
  "iphone.css": "c54accb882a0be22b8f1d976daaa3ecf359151e4ff80f8d87f447557ba89ced1",
  "kk.webmanifest": "4ee4e123808f17b0a08b4ad80e1f3f6bbb63e45e5e7373a52c88113a01f60886",
  "ru.webmanifest": "2c4f786f2f26c994135aa8f4ee28ad0d262002cd688082dd24c4916cdae7c29c",
  "icons/180.png": "4d90d62b5a373c64494030bfdbbd417577c06ad132694c4138946848ddac9eed",
  "icons/192.png": "6b9077a61e5bfaec0641608358f13795e13fbb5c8b67b3a678f1514792e8b283",
  "app.css": "4d20ba5d7916c5ba2e24ca0964150d1c8a61962edae59203a840fc7648861249",
  "app.js": "bc278066645944f3138590b7b1ec99422cf2f6fbba28dee751c75397a2fc872c",
  "cloud.js": "e9d5f5f4e6e52e2d8c0649ecc17f622eb977d1f04db6d33791fc091cea86b3d1",
  "words.js": "79940f345cb75eca4294406a4b1e1959f45cb912291ee37cdeb836cdf23eb07d",
  "sound.js": "623e2caaf32054fc36368edd82f81a39e9033b6827c68160710c9058dde9b02e",
  "glue.js": "c882585ea872ca540e955963365cae7bf96a76d5acbefb83787f1f6984f828e6",
  "heart.wasm": "bd79d933ee86e77d7d14f05ec44bbf99a5b3d6a3f46789fbff4033ab7b0a3d51",
  "fonts/amiri.woff2": "aa688a5e8ec3d4098fa47d12a8ebe6f4aeedc9a2e4c5f7c40cd806a488fed9f7",
  "fonts/nunito-cyr.woff2": "6a01fa7e25f27a25b9fb6595cd4b628a5481351d11ff207791a4fd145e568123",
  "fonts/nunito-kk.woff2": "d1f73c9068f0cdbbe4b2c7c79735237adc4565cec9c3c9a1061790a98a908c05",
  "fonts/nunito-lat.woff2": "c93532069981d9522f8673f094d95a416b5851280e1def153ffdb51f87369af0"
 }
};
const BASE = new URL('./', location.href).pathname, CACHE = `zhurek-${V.code}-${V.mark || ''}`;

/** Every file is compared with its fingerprint, so that a new page never gets mixed with an old one. */
async function fill() {
  const c = await caches.open(CACHE);
  await Promise.all(Object.entries(V.files).map(async ([name, mark]) => {
    const r = await fetch(`${BASE}${name}?${mark.slice(0, 12)}`, { cache: 'no-store' });
    if (!r.ok) throw new Error(`${name}: ${r.status}`);
    const b = await r.arrayBuffer(), h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('');
    if (h !== mark) throw new Error(`${name}: still the old one`);
    await c.put(BASE + name, new Response(b, { headers: { 'Content-Type': r.headers.get('Content-Type') || '' } }));
  }));
}
self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith('zhurek-') && n !== CACHE) await caches.delete(n);
  await self.clients.claim();
})()));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith(BASE)) return;
  const name = u.pathname.slice(BASE.length); if (!(name in V.files)) return;
  e.respondWith(caches.open(CACHE).then((c) => c.match(BASE + name)).then((r) => r || fetch(e.request)));
});
self.addEventListener('message', (e) => { if (e.data === 'go') self.skipWaiting(); });

/** Newer iPhones show the message by themselves, an older one asks here. Safari takes the permission away if nothing is shown. */
self.addEventListener('push', (e) => e.waitUntil((async () => {
  let n = {}; try { n = e.data.json().notification || {}; } catch { /* unreadable */ }
  await self.registration.showNotification(n.title || 'Таза жүрек', { body: n.body, lang: n.lang, tag: 'call', icon: `${BASE}icons/192.png` });
  try { await navigator.setAppBadge(1); } catch { /* no number on the icon */ }
})()));
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const c = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((x) => new URL(x.url).pathname === `${BASE}app.html`);
    if (c) { try { await c.focus(); return; } catch { /* then a new window */ } }
    await self.clients.openWindow(`${BASE}app.html`);
  })());
});
