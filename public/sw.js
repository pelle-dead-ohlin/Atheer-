// Shows Atheer's notifications, also while it is closed, and brings it forward when one is tapped.
// It keeps no copies of anything, so a new version can take over at once.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

// Sent by server/push.ts. Browsers want to see a notification for every one of these, whatever is on screen.
self.addEventListener('push', (event) => {
  const { title, body, tag, urgent } = event.data.json();
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      tag, // the same one that Atheer uses while it is open, so nothing is shown twice
      renotify: true,
      requireInteraction: urgent,
      vibrate: urgent ? [600, 200, 600, 200, 600, 200, 600] : [200],
      icon: 'icon-192.png',
      badge: 'badge-96.png',
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) =>
      windows.length ? windows[0].focus() : self.clients.openWindow(self.registration.scope),
    ),
  );
});
