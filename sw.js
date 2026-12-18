// Maniitsoq Map service worker: app shell cache + building/address data
// cache + offline basemap tiles (zoom 12-17, Maniitsoq area).
//
// Offline tiles are requested by the page as ordinary XYZ tile URLs:
//   tiles/tech/{z}/{x}/{y}.png   (Aerial uses the online Esri layer directly)
// This worker translates each one to a NunaGIS Esri export request for
// exactly that tile (bbox in EPSG:3857), caches the image, and serves it
// from Cache Storage when the device is offline. The "Save offline map"
// button in the app simply fetches every tile in the area once, which
// fills the tile caches (with a progress bar, resumable).
//
// Bump SHELL_CACHE_VERSION whenever index.html / the CDN libraries change
// so phones pick up the new shell. Tile caches intentionally keep their
// own names so a shell update never deletes a downloaded offline map.

const SHELL_CACHE = 'maniitsoq-shell-v8';
const DATA_CACHE = 'maniitsoq-data-v1';
const TILE_AERIAL_CACHE = 'maniitsoq-tiles-aerial-v1';
const TILE_TECH_CACHE = 'maniitsoq-tiles-tech-v3';
// Aerial tile cache intentionally NOT kept: Aerial is reverted to the
// online Esri layer, so on update the old downloaded aerial tiles are
// deleted and their phone storage is freed automatically.
const KEEP_CACHES = [SHELL_CACHE, DATA_CACHE, TILE_TECH_CACHE];

const PRECACHE_URLS = [
  './',
  'index.html',
  'manifest.json',
  'icon.svg',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css',
  'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js',
  'https://unpkg.com/esri-leaflet@3.0.12/dist/esri-leaflet.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-database-compat.js',
  'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth-compat.js'
];

const TILE_RE = /\/tiles\/(aerial|tech)\/(\d+)\/(\d+)\/(\d+)\.(jpg|png)$/;

function tileUpstreamUrl(mode, z, x, y) {
  const R = 6378137;
  const size = (2 * Math.PI * R) / Math.pow(2, z);
  const minX = -Math.PI * R + x * size;
  const maxY = Math.PI * R - y * size;
  const bbox = minX + ',' + (maxY - size) + ',' + (minX + size) + ',' + maxY;
  if (mode === 'aerial') {
    return 'https://kort.nunagis.gl/refserver/rest/services/Ortofoto/Byortofotos/ImageServer/exportImage?bbox=' + bbox +
      '&bboxSR=3857&imageSR=3857&size=256,256&format=jpg&f=image';
  }
  // Supersample low-zoom technical tiles: at z<=14 a plain 256px export
  // makes ArcGIS render generalized coastline/roads (scale-dependent
  // layers), so detailed building polygons appear to float in the water.
  // Requesting 1024px (z<=13) / 512px (z14) for the same tile bbox makes
  // the server render its detailed layers; Leaflet downscales the image
  // to the 256px tile box, keeping the true coastline under the buildings.
  const techSize = z <= 13 ? '1024,1024' : (z === 14 ? '512,512' : '256,256');
  return 'https://kort.nunagis.gl/refserver/rest/services/TekniskGrundkort/TekniskGrundkort/MapServer/export?bbox=' + bbox +
    '&bboxSR=3857&imageSR=3857&size=' + techSize + '&format=png32&transparent=false&dpi=96&f=image';
}

async function handleTile(request, mode, z, x, y) {
  const cache = await caches.open(mode === 'aerial' ? TILE_AERIAL_CACHE : TILE_TECH_CACHE);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    // One retry: a single rate-limit/timeout from NunaGIS must not turn
    // into a permanently blank tile at this zoom level.
    let response = null;
    let lastErr = null;
    for (let attempt = 0; attempt < 2 && !response; attempt++) {
      try {
        const r = await fetch(tileUpstreamUrl(mode, z, x, y));
        if (!r.ok) throw new Error('Upstream tile HTTP ' + r.status);
        response = r;
      } catch (err) {
        lastErr = err;
        if (attempt === 0) await new Promise((res) => setTimeout(res, 700));
      }
    }
    if (!response) throw lastErr;
    // Store before responding so a downloaded tile is saved even if the
    // page stops the download halfway through. (If this write fails, e.g.
    // storage quota, the in-app downloader notices because the tile still
    // will not be in the cache after the fetch, and counts it as failed.)
    await cache.put(request, response.clone()).catch(() => {});
    return response;
  } catch (err) {
    // 404 (not a blank image) so Leaflet falls back to its errorTileUrl and
    // the in-app downloader can count this tile as failed/retryable.
    return new Response('Offline tile not saved', { status: 404, headers: { 'Content-Type': 'text/plain' } });
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // allSettled: one failing CDN file must not block the whole install.
    await Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => !KEEP_CACHES.includes(k)).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);

  // Never touch Firebase Realtime Database / Auth traffic (long-polling,
  // auth API calls): caching or delaying those could break live sync.
  const host = url.hostname;
  if (host.includes('firebasedatabase.app') || host.includes('firebaseio.com') ||
      host.includes('identitytoolkit.googleapis.com') || host === 'www.googleapis.com') {
    return;
  }

  // Aerial (and any direct Esri export) goes straight to the network,
  // exactly as before offline support existed: never cache-first these
  // viewport-sized export images, whose URLs differ only by query string.
  if (host === 'kort.nunagis.gl' && (url.pathname.endsWith('/exportImage') || url.pathname.endsWith('/export'))) {
    return;
  }

  // 1) Offline basemap tiles (virtual XYZ URLs -> NunaGIS exports)
  const tileMatch = url.pathname.match(TILE_RE);
  if (tileMatch) {
    event.respondWith(handleTile(request, tileMatch[1], +tileMatch[2], +tileMatch[3], +tileMatch[4]));
    return;
  }

  // 2) Page navigations: network first (so updates arrive), shell fallback
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(SHELL_CACHE);
        cache.put('index.html', response.clone()).catch(() => {});
        return response;
      } catch (err) {
        const cache = await caches.open(SHELL_CACHE);
        const hit = await cache.match('index.html', { ignoreSearch: true });
        return hit || new Response('Maniitsoq Map is not saved for offline use yet. Open it once while online.', { status: 503 });
      }
    })());
    return;
  }

  // 3) Building/address GeoJSON from NunaGIS: network first, saved copy fallback
  if (url.pathname.includes('/query') && url.searchParams.get('f') === 'geojson') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok) {
          const cache = await caches.open(DATA_CACHE);
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch (err) {
        const cache = await caches.open(DATA_CACHE);
        const hit = await cache.match(request, { ignoreSearch: true });
        return hit || new Response(JSON.stringify({ features: [] }), { status: 503, headers: { 'Content-Type': 'application/json' } });
      }
    })());
    return;
  }

  // 4) Everything else (app shell files + CDN libraries): cache first
  event.respondWith((async () => {
    const cache = await caches.open(SHELL_CACHE);
    const hit = await cache.match(request, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const response = await fetch(request);
      if (response.ok && (response.type === 'basic' || response.type === 'cors')) {
        cache.put(request, response.clone()).catch(() => {});
      }
      return response;
    } catch (err) {
      return new Response('Unavailable offline', { status: 503 });
    }
  })());
});
