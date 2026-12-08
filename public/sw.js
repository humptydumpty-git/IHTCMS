const APP_CACHE = 'ihtcms-shell-v1';
const OFFLINE_URL = '/offline.html';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(APP_CACHE);
    await cache.add(OFFLINE_URL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith('ihtcms-shell-') && key !== APP_CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Keep private records and Supabase responses out of Cache Storage. The worker
// only provides a small offline page for navigation failures.
self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode !== 'navigate') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  event.respondWith((async () => {
    try {
      return await fetch(request);
    } catch {
      const offline = await caches.match(OFFLINE_URL);
      return offline || new Response('IHTCMS is offline. Reconnect and try again.', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
    }
  })());
});

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch {
    message = { body: event.data ? event.data.text() : '' };
  }
  const title = typeof message.title === 'string' && message.title.trim() ? message.title.slice(0, 120) : 'IHTCMS update';
  const options = {
    body: typeof message.body === 'string' ? message.body.slice(0, 400) : 'There is a new update in your church workspace.',
    icon: '/icons/ihtcms-192.png',
    badge: '/icons/ihtcms-192.png',
    tag: typeof message.tag === 'string' ? message.tag.slice(0, 120) : 'ihtcms-update',
    renotify: false,
    data: { url: '/' },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    const url = new URL('/', self.location.origin).href;
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows) {
      if (client.url.startsWith(self.location.origin) && 'focus' in client) return client.focus();
    }
    if (self.clients.openWindow) return self.clients.openWindow(url);
  })());
});
