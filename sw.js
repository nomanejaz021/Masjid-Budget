/* Offline cache. Bump VERSION whenever you change any file so phones pick up the update. */
const VERSION = 'masjid-budget-v1';
const FILES = [
  './', './index.html', './style.css', './core.js', './i18n.js', './app.js', './manifest.webmanifest',
  './jspdf.umd.min.js', './html2canvas.min.js',
  './inter-400.woff2', './inter-600.woff2', './inter-700.woff2',
  './naskh-400.woff2', './naskh-700.woff2',
  './icon-192.png', './icon-512.png', './maskable-512.png',
];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    caches.match(e.request, { ignoreSearch: true }).then((hit) => {
      const net = fetch(e.request).then((res) => {
        if (res && res.ok && new URL(e.request.url).origin === location.origin) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
