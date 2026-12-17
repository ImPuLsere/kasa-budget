// Сначала сеть (чтобы обновления приходили сразу), без сети — из кэша
const CACHE = 'kasa-1797544285';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'logic.js', 'i18n.js', 'sync.js', 'firebase-config.js', 'manifest.json', 'icon-192.png',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js'];

self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  // Firebase и курсы валют: всегда напрямую (шрифты Google кэшируем)
  if (e.request.method !== 'GET' || /firestore\.googleapis|identitytoolkit|securetoken|firebase|workers\.dev|api\.nbp\.pl/.test(u.host)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(w => (w[0] ? w[0].focus() : self.clients.openWindow('./'))));
});
