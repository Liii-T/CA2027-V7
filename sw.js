/* Cache the public shell for this Pages path only. Authenticated calls are POSTs. */
const scope = self.registration.scope;
const prefix = 'ca2027-v7-shell:' + encodeURIComponent(scope) + ':';
const cacheName = prefix + 'shared-read-brand-2';
const assets = ['./','./index.html','./config.js','./api.js','./shared-read.js','./transport.js','./model.js','./travel.js','./app.js','./v7.js','./design-system.css','./v7.css','./manifest.json','./assets/apple-touch-icon.png','./assets/icon-192.png','./assets/icon-512.png','./assets/avatar-mom.png','./assets/avatar-qing.png','./assets/avatar-ting.png','./assets/avatar-jia.png'];
const urls = new Set(assets.map(path => new URL(path, scope).href));
const shell = new URL('index.html', scope).href;
const config = new URL('config.js', scope).href;

self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await cache.addAll(assets);
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  // Other HTML documents, including connection-check.html, have their own contents.
  if (request.mode === 'navigate') {
    if (url.origin + url.pathname !== scope && url.origin + url.pathname !== shell) return;
    event.respondWith(caches.open(cacheName).then(async cache => (await cache.match(shell)) || fetch(request)));
    return;
  }
  if (!urls.has(url.href)) return;
  event.respondWith(caches.open(cacheName).then(async cache => {
    if (url.href === config) {
      try {
        const reply = await fetch(request, {cache:'no-store'});
        if (reply.ok) { await cache.put(config, reply.clone()); return reply; }
      } catch {}
    }
    return (await cache.match(request)) || fetch(request);
  }));
});
