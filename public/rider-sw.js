/* Rider app: keeps the rider page openable when the network is weak, and shows new-order notifications
   even when the app is in the background. Orders always come fresh from the shop. */
const C = 'mp-rider-5';
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(['rider.html', 'img/rider-192.png'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.pathname.startsWith('/api/')) return;
  if (u.pathname.endsWith('/rider.html')) e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(C).then(x => x.put('rider.html', c)); return r; }).catch(() => caches.match('rider.html')));
});
self.addEventListener('push', e => {
  let m = {}; try { m = e.data ? e.data.json() : {}; } catch (x) { m = { title: 'MYPRINTINGO', body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || 'MYPRINTINGO', { body: m.body || '', tag: m.tag || 'rider', renotify: true, requireInteraction: m.tag === 'offer', vibrate: [400, 150, 400, 150, 400], icon: 'img/rider-192.png', badge: 'img/rider-192.png', data: { url: m.url || 'rider.html' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(L => { const w = L.find(c => /rider\.html/.test(c.url)); if (w) return w.focus(); return self.clients.openWindow('rider.html'); }));
});
