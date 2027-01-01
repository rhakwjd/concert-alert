self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json(); } catch { /* 내용이 없어도 알림은 띄운다 */ }
  e.waitUntil(self.registration.showNotification(m.title ?? '공연 알리미', { body: m.body ?? '새 소식이 있어요.', tag: m.tag, icon: 'app-icon-192.png' }));
});
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow(self.registration.scope));
});
