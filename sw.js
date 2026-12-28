// Service worker mínimo: permite instalar o Biologando como aplicativo. Não guarda nada em cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

// Ao tocar numa notificação de aviso, abre (ou traz para frente) o Biologando
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((abas) => {
    const aba = abas.find(c => c.url.startsWith(self.registration.scope));
    return aba ? aba.focus() : self.clients.openWindow(self.registration.scope);
  }));
});
