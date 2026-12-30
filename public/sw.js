// Crevia: service worker chỉ dùng để hiện thông báo nhắc giao hàng. Không lưu cache, app luôn tải bản mới nhất.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Crevia', {
    body: d.body || '', tag: d.tag || 'crevia', renotify: true, icon: '/icon-192.png', badge: '/icon-192.png', data: { url: d.url || '/' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL(e.notification.data?.url || '/', self.location.origin).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = list.find(c => new URL(c.url).origin === self.location.origin);
    if (w) { await w.focus(); w.postMessage({ open: new URL(url).pathname + new URL(url).search }); return; }
    await self.clients.openWindow(url);
  })());
});
