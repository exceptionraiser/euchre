/* Service worker: cache the app shell so Euchre plays fully offline. */
const CACHE = 'euchre-v3';
const ASSETS = [
  '.',
  'index.html',
  'css/style.css',
  'css/campaign.css',
  'css/progression.css',
  'css/site.css',
  'js/engine.js',
  'js/storage.js',
  'js/ui.js',
  'js/campaign.js',
  'js/progression.js',
  'pricing.html',
  'learn/index.html',
  'learn/how-to-play.html',
  'learn/going-alone.html',
  'learn/stick-the-dealer.html',
  'learn/bidding-strategy.html',
  'manifest.webmanifest',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Page loads: network-first so new deploys show up on the next visit; the cache
// is only the offline fallback. Other same-origin GETs: stale-while-revalidate —
// serve from cache instantly, refresh the copy in the background.
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return resp;
        })
        .catch(() =>
          caches.match(req).then((cached) => cached || caches.match('index.html'))
        )
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const refresh = fetch(req)
        .then((resp) => {
          if (resp && resp.ok && new URL(req.url).origin === self.location.origin) {
            const copy = resp.clone();
            caches.open(CACHE).then((cache) => cache.put(req, copy));
          }
          return resp;
        })
        .catch(() => cached);
      return cached || refresh;
    })
  );
});
