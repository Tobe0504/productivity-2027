// Keeps a copy of the app on the device so it opens without a connection.
// Your goals are not in here: they live in the browser's own storage.
const CACHE = 'one-dot';
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'engine.js', 'store.js', 'manifest.webmanifest', 'fonts/geist.woff2', 'icons/180.png', 'icons/192.png', 'icons/512.png'];

self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

// Try the network briefly so updates arrive, then fall back to the saved copy.
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) cache.put(e.request, r.clone()); return r; });
    if (!saved) return fresh;
    fresh.catch(() => {});
    const slow = new Promise((done) => setTimeout(() => done(saved), 1500));
    return Promise.race([fresh.then((r) => r.ok ? r : saved, () => saved), slow]);
  })());
});
