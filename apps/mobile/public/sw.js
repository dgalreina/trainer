// Solo recibe los avisos al móvil: no guarda nada en caché ni toca las peticiones de la app.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Un aviso ilegible se enseña igual: iOS quita el permiso si llega uno y no se muestra nada.
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Élite Trainer', {
      body: data.body || 'Tienes algo nuevo',
      icon: 'icon-192.png',
      tag: data.tag,
      renotify: Boolean(data.tag),
      data: { path: data.path || '/amigos' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const path = event.notification.data?.path || '/amigos';
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => w.url.startsWith(self.registration.scope));
      if (!open) return self.clients.openWindow(self.registration.scope + path.slice(1));
      open.postMessage({ type: 'open', path });
      return open.focus();
    }),
  );
});
