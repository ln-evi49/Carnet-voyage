/* Cache hors ligne du guide familial. Chaque appareil conserve sa propre copie. */
const CACHE_NAME = 'family-guide-offline-v13';

self.addEventListener('push', event => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Guide de voyage', {
    body: data.body || 'Tu as un nouveau rappel.',
    icon: '../icon-wetrip.jpg',
      '../icon-wetrip-192.svg',
      '../icon-wetrip-512.svg',
    badge: '../icon-wetrip.jpg',
    tag: data.tag || 'guide-voyage-push',
    data: { url: data.url || './' }
  }));
});
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || './', self.location.href).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    for (const client of clients) { if ('focus' in client) { client.navigate(target); return client.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
  }));
});

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const animations = [
      './we-trip.html',
      './manifest.webmanifest',
      '../icon-wetrip.jpg',
      '../icon-tripy-avion.svg',
      './Apparition.webp',
      './Coucou.webp',
      './Fait%20coeur%20doigts.webp',
      './Lunettes%20soleil.webp',
      './Met%20des%20lunettes.webp',
      './Pouce.webp',
      './Chasse%20poisson.gif',
      './Traction.gif',
      './Pompe3.gif',
      './Point%20interrogation.gif',
      './raie_bulles_coucou.webp'
    ];
    await Promise.all(animations.map(url => cache.add(url).catch(() => null)));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('family-guide-offline-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (!event.data || event.data.type !== 'SAVE_OFFLINE') return;
  const port = event.ports && event.ports[0];
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    let saved = 0;
    let failed = 0;
    const urls = Array.isArray(event.data.urls) ? [...new Set(event.data.urls)] : [];
    for (const value of urls) {
      try {
        const url = new URL(value, self.location.href);
        if (!['http:', 'https:'].includes(url.protocol)) continue;
        let response;
        try {
          response = await fetch(url.href, { cache: 'reload', credentials: 'omit' });
        } catch (corsError) {
          // Les photos provenant de certains hébergeurs ne fournissent pas CORS.
          response = await fetch(url.href, { mode: 'no-cors', cache: 'reload', credentials: 'omit' });
        }
        if (response && (response.ok || response.type === 'opaque')) {
          await cache.put(url.href, response.clone());
          saved++;
        } else {
          failed++;
        }
      } catch (error) {
        failed++;
      }
    }
    if (port) port.postMessage({
      ok: saved > 0,
      saved,
      failed,
      message: saved ? '' : 'Aucun élément n’a pu être enregistré.'
    });
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreVary: true });
    if (url.origin !== self.location.origin) {
      if (cached) return cached;
      try {
        const response = await fetch(request);
        if (response && (response.ok || response.type === 'opaque')) {
          cache.put(request, response.clone()).catch(() => {});
        }
        return response;
      } catch (error) {
        return cached || Response.error();
      }
    }
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
        return response;
      } catch (error) {
        if (cached) return cached;
        const fallback = await cache.match(new URL('./index.html', self.location.href).href);
        return fallback || new Response('Ce guide n’a pas encore été enregistré hors ligne sur ce téléphone. Reconnecte-toi puis utilise « Enregistrer mon guide hors ligne ».', {
          status: 503,
          headers: { 'Content-Type': 'text/plain; charset=utf-8' }
        });
      }
    }
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response && response.ok) cache.put(request, response.clone()).catch(() => {});
      return response;
    } catch (error) {
      return cached || Response.error();
    }
  })());
});
