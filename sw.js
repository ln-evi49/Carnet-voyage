// Mode hors ligne du carnet de voyage
const CACHE = 'carnet-voyage-v295';
const IMAGE_CACHE = 'carnet-images-v1';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-labtrip.jpg', './icon-tripy-avion.svg', './icon-avion.svg', './icon-192.png', './icon-512.png', './sync.js', './firebase-config.js', './carnet-voyage-hebergement/push-notifications.js', './carnet-voyage-hebergement/', './carnet-voyage-hebergement/index.html', './carnet-voyage-hebergement/manifest.webmanifest'];

self.addEventListener('push', (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (_) { data = { body: event.data ? event.data.text() : '' }; }
  event.waitUntil(self.registration.showNotification(data.title || 'Carnet de voyage', {
    body: data.body || 'Tu as un nouveau rappel.',
    icon: './icon-labtrip.jpg',
    badge: './icon-labtrip.jpg',
    tag: data.tag || 'carnet-voyage-push',
    data: { url: data.url || './' }
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL(event.notification.data && event.notification.data.url || './', self.location.href).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    for (const client of clients) { if ('focus' in client) { client.navigate(target); return client.focus(); } }
    return self.clients.openWindow ? self.clients.openWindow(target) : undefined;
  }));
});

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== IMAGE_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Toutes les images consultées sont conservées dans un cache distinct, même après mise à jour de l'application.
  if (req.destination === 'image') {
    event.respondWith(
      caches.open(IMAGE_CACHE).then((cache) =>
        cache.match(req).then((hit) => hit || fetch(req).then((res) => {
          if (res && (res.ok || res.type === 'opaque')) return cache.put(req, res.clone()).then(() => res);
          return res;
        }))
      )
    );
    return;
  }

  // Polices Google et bibliothèque Firebase : copie gardée après le 1er chargement
  const cdn = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com' || url.hostname === 'unpkg.com' || (url.hostname === 'www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0);
  if (cdn) {
    event.respondWith(
      caches.open(CACHE).then((cache) =>
        cache.match(req).then((hit) => {
          const net = fetch(req).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; }).catch(() => hit);
          return hit || net;
        })
      )
    );
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Fichiers de l'appli : réseau d'abord (pour avoir les mises à jour), sinon copie en mémoire
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || (req.mode === 'navigate' ? caches.match('./index.html') : undefined)))
  );
});
