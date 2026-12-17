/* Rider app: keeps the rider page openable when the network is weak. Orders always come fresh from the shop. */
const C = 'mp-rider-1';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['rider.html', 'img/rider-192.png'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  if (u.pathname.endsWith('/rider.html')) e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(C).then(x => x.put('rider.html', c)); return r; }).catch(() => caches.match('rider.html')));
});
