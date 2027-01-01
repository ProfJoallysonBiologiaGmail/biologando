// Service worker: permite instalar o Biologando como aplicativo e recebe as notificações. Não guarda nada em cache.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});

// No Android o mascote já aparece à esquerda; a imagem da direita fica transparente (sem ícone, o Chrome desenharia uma letra).
const ICONE = /Android/i.test(self.navigator.userAgent) ? 'img/notificacao-vazio.png' : 'img/notificacao-192.png';

// Notificação enviada pelo professor (chega mesmo com o site fechado)
self.addEventListener('push', (e) => {
  let n = {};
  try { n = e.data.json(); } catch { /* sem conteúdo: mostra o texto padrão */ }
  e.waitUntil(self.registration.showNotification(n.titulo || 'Biologando', {
    body: n.corpo || '', icon: ICONE, badge: 'img/notificacao-badge-96.png',
    tag: n.tag || 'biologando', lang: 'pt-BR', data: { aba: n.aba || '' },
  }));
});

// Ao tocar na notificação, abre (ou traz para frente) o Biologando na aba certa
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const aba = e.notification.data?.aba || '';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((janelas) => {
    const j = janelas.find(c => c.url.startsWith(self.registration.scope));
    if (j) { j.postMessage({ abrirAba: aba }); return j.focus(); }
    return self.clients.openWindow(self.registration.scope + (aba ? `?aba=${aba}` : ''));
  }));
});
