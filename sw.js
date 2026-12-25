// Serves the app from a cache so it opens instantly and works offline.
// VERSION is a hash of the files below. `npm run stamp` updates it, which is
// what makes phones pick up a new release.
const VERSION = '14037096e194';
const FILES = [
  './', 'style.css', 'manifest.webmanifest',
  'js/app.js', 'js/core.js', 'js/dom.js', 'js/editor.js', 'js/player.js', 'js/sound.js', 'js/store.js',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];
const PREFIX = 'intervals-';
const CACHE = PREFIX + VERSION;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(PREFIX) && name !== CACHE) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request.mode === 'navigate' ? './' : request, { ignoreSearch: true });
    return cached ?? fetch(request);
  })());
});
