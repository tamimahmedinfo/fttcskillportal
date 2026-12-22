self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function sanitizeClickUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return '/';
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return '/';
  return trimmed;
}

self.addEventListener('push', (event) => {
  let payload = {
    title: 'ফেঞ্চুগঞ্জ টিটিসি পোর্টাল',
    body: 'আপনার জন্য নতুন একটি বিজ্ঞপ্তি রয়েছে।',
    url: '/',
    tag: 'ttc-portal-alert',
    category: 'internalMail',
    timestamp: Date.now(),
  };

  if (event.data) {
    try {
      const parsed = event.data.json();
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title : payload.title,
          body: typeof parsed.body === 'string' ? parsed.body : payload.body,
          url: sanitizeClickUrl(parsed.url),
          tag: typeof parsed.tag === 'string' && parsed.tag.trim() ? parsed.tag : payload.tag,
          category: typeof parsed.category === 'string' ? parsed.category : payload.category,
          timestamp: typeof parsed.timestamp === 'number' ? parsed.timestamp : Date.now(),
        };
      }
    } catch {
      const text = event.data.text();
      if (text) payload.body = text.slice(0, 280);
    }
  }

  const showPromise = self.registration.showNotification(payload.title, {
    body: payload.body,
    icon: '/images/bd-seal.svg',
    badge: '/images/bd-seal.svg',
    tag: payload.tag,
    renotify: true,
    timestamp: payload.timestamp,
    data: { url: payload.url, category: payload.category },
  });

  const notifyClientsPromise = self.clients
    .matchAll({ type: 'window', includeUncontrolled: true })
    .then((clientList) => {
      for (const client of clientList) {
        client.postMessage({ type: 'TTC_PUSH_RECEIVED', payload });
      }
    });

  event.waitUntil(Promise.all([showPromise, notifyClientsPromise]));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = sanitizeClickUrl(event.notification?.data?.url || '/');

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.postMessage({ type: 'TTC_NAVIGATE', url: targetUrl });
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
