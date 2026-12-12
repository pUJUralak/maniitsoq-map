// One-time cleanup: offline mode has been removed from the app.
// Upload this file once with the next release so browsers that still
// have the old service worker pick it up, clear the old caches and
// unregister. The app pages no longer register a service worker.
// This file can be deleted once existing installs have updated.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.map((key) => caches.delete(key)));
      await self.registration.unregister();
      const clients = await self.clients.matchAll({ type: 'window' });
      clients.forEach((client) => client.navigate(client.url));
    })()
  );
});
