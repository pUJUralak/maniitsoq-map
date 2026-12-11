const APP_CACHE = 'maniitsoq-app-v13';
const NUNAGIS_CACHE = 'maniitsoq-nunagis-v5';

const UNPKG = 'https://unpkg.com';
const GSTATIC = 'https://gstatic.com';

const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon.svg',
  './apple-touch-icon.png',
  UNPKG + '/leaflet@1.9.4/dist/leaflet.css',
  UNPKG + '/leaflet@1.9.4/dist/leaflet.js',
  UNPKG + '/esri-leaflet@3.0.12/dist/esri-leaflet.js',
  GSTATIC + '/firebase-app-compat.js',
  GSTATIC + '/firebase-database-compat.js'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(APP_CACHE).then((cache) => {
      return Promise.allSettled(
        APP_SHELL_FILES.map((url) => cache.add(url).catch(() => {}))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys
          .filter((key) => key !== APP_CACHE && key !== NUNAGIS_CACHE)
          .map((key) => caches.delete(key))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // 1. NunaGIS Data & Map Exports
  if (url.hostname.includes('nunagis.gl')) {
    event.respondWith(
      caches.open(NUNAGIS_CACHE).then(async (cache) => {
        const cached = await cache.match(req, { ignoreVary: true });
        if (cached) return cached;

        try {
          const networkRes = await fetch(req);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
          // If offline and exact bbox isn't cached, return a transparent 1x1 PNG
          // for map images so Leaflet keeps displaying already-loaded layers cleanly
          if (url.pathname.includes('export')) {
            const blankPng = Uint8Array.from(atob(
              'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='
            ), c => c.charCodeAt(0));
            return new Response(blankPng, {
              headers: { 'Content-Type': 'image/png' }
            });
          }
          return Response.error();
        }
      })
    );
    return;
  }

  // 2. Same-origin app files & CDN libraries
  if (url.origin === self.location.origin || url.hostname.includes('unpkg.com') || url.hostname.includes('gstatic.com')) {
    const isHtml = req.mode === 'navigate' || url.pathname.endsWith('.html') || url.pathname.endsWith('/');
    if (isHtml) {
      event.respondWith(
        fetch(req)
          .then((networkRes) => {
            if (networkRes && networkRes.ok) {
              const copy = networkRes.clone();
              caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
            }
            return networkRes;
          })
          .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
      );
    } else {
      event.respondWith(
        caches.match(req).then((cachedRes) => {
          return cachedRes || fetch(req).then((networkRes) => {
            if (networkRes && networkRes.ok) {
              const copy = networkRes.clone();
              caches.open(APP_CACHE).then((cache) => cache.put(req, copy));
            }
            return networkRes;
          });
        })
      );
    }
  }
});
