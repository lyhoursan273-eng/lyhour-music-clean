const CACHE_NAME = 'lyhour-music-shell-v2';
const ROOT_PATH = new URL('./', self.location).pathname;
const APP_SHELL = [
  ROOT_PATH,
  `${ROOT_PATH}index.html`,
  `${ROOT_PATH}styles.css`,
  `${ROOT_PATH}app.js`,
  `${ROOT_PATH}manifest.webmanifest`,
  `${ROOT_PATH}assets/icon.svg`,
  `${ROOT_PATH}assets/icon-192.png`,
  `${ROOT_PATH}assets/icon-512.png`
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(APP_SHELL);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith('lyhour-music-') && name !== CACHE_NAME).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(CACHE_NAME);
        cache.put(`${ROOT_PATH}index.html`, response.clone());
        return response;
      } catch {
        return (await caches.match(`${ROOT_PATH}index.html`)) || (await caches.match(ROOT_PATH));
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cached = await caches.match(request);
    const refresh = fetch(request).then(async response => {
      if (response.ok) {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(request, response.clone());
      }
      return response;
    }).catch(() => cached || new Response('Offline resource unavailable.', { status: 503, headers: { 'Content-Type': 'text/plain' } }));
    if (cached) {
      event.waitUntil(refresh.then(() => undefined));
      return cached;
    }
    return refresh;
  })());
});
