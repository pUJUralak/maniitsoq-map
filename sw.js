const APP_CACHE = 'maniitsoq-app-v8';
const NUNAGIS_CACHE = 'maniitsoq-nunagis-v4';

const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  'https://unpkg.com',
  'https://unpkg.com',
  'https://unpkg.com',
  'https://gstatic.com',
  'https://gstatic.com'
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

  // 1. NunaGIS Tiles, MapServer Exports & GeoJSON (Exact URL matching only — never misaligns bbox)
  if (url.hostname.includes('nunagis.gl')) {
    event.respondWith(
      caches.open(NUNAGIS_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;

        try {
          const networkRes = await fetch(req);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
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
const APP_CACHE = 'maniitsoq-app-v8';
const NUNAGIS_CACHE = 'maniitsoq-nunagis-v4';

const APP_SHELL_FILES = [
  './',
  './index.html',
  './manifest.json',
  './icon.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/esri-leaflet@3.0.12/dist/esri-leaflet.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js'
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

  // 1. NunaGIS Tiles, MapServer Exports & GeoJSON (Exact URL matching only — never misaligns bbox)
  if (url.hostname.includes('nunagis.gl')) {
    event.respondWith(
      caches.open(NUNAGIS_CACHE).then(async (cache) => {
        const cached = await cache.match(req);
        if (cached) return cached;

        try {
          const networkRes = await fetch(req);
          if (networkRes && (networkRes.ok || networkRes.type === 'opaque')) {
            cache.put(req, networkRes.clone());
          }
          return networkRes;
        } catch (err) {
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
