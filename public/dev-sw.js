// Self-destructing development Service Worker:
// Replaces any previously cached Workbox/PWA dev-sw.js so stale caches and
// navigation fallbacks are cleared and clients reload cleanly from the network.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      try {
        if (self.caches && typeof self.caches.keys === 'function') {
          const keys = await self.caches.keys();
          await Promise.all(
            keys
              .filter(
                (k) =>
                  k.startsWith('workbox-') ||
                  k.includes('precache') ||
                  k.includes('vite-pwa')
              )
              .map((k) => self.caches.delete(k))
          );
        }
      } catch {}

      try {
        await self.registration.unregister();
      } catch {}

      try {
        const windowClients = await self.clients.matchAll({
          type: 'window',
          includeUncontrolled: true,
        });
        for (const client of windowClients) {
          if ('navigate' in client && client.url) {
            client.navigate(client.url).catch(() => {});
          }
        }
      } catch {}
    })()
  );
});
