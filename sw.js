// Network-first so updates land immediately; the cache keeps the app working offline.
const C = 'terminal-v2';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  ...['main', 'core', 'db', 'ui', 'parts', 'home', 'journal', 'trades', 'stats', 'map', 'trade', 'notes', 'profile', 'palette'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: revalidate every file, so an update never mixes old and new modules (GitHub Pages caches for 10 min)
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' })
    .then(r => { if (r.ok) { const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
