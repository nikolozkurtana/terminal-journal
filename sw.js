// Network-first so updates land immediately; the cache keeps the app working offline.
const C = 'terminal-v3';
const FILES = ['./', 'index.html', 'css/app.css', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
  ...['main', 'core', 'db', 'ui', 'parts', 'home', 'session', 'journal', 'trades', 'stats', 'backtest', 'markets', 'world', 'prop', 'study', 'map', 'hole', 'cosmos', 'habits', 'habitcore', 'habitlog', 'habitedit', 'habitview', 'habiticons', 'insight', 'exits', 'whatif', 'trade', 'draw', 'notes', 'editor',
    'profile', 'palette', 'looks', 'mail', 'share', 'ai'].map(f => `js/${f}.js`)];

self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  // no-cache: revalidate every file, so an update never mixes old and new modules (GitHub Pages caches for 10 min).
  // The no-cache header on our answer stops the page's in-memory cache from reusing old modules on reload, past this worker.
  e.respondWith(fetch(e.request.url, { cache: 'no-cache' })
    .then(r => {
      if (!r.ok) return r;
      const copy = r.clone(); caches.open(C).then(c => c.put(e.request, copy));
      const h = new Headers(r.headers); h.set('Cache-Control', 'no-cache');
      return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
    })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
