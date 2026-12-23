const SHELL_CACHE = 'moialbum-shell-v1';
const MEDIA_CACHE = 'moialbum-media-v1';
const DATA_CACHE = 'moialbum-data-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(['/', '/index.html']))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  const data = event.data || {};
  if (data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('moialbum-'))
            .map((k) => caches.delete(k))
        )
      )
    );
    return;
  }

  if (data.type === 'PRUNE_MEDIA' && Array.isArray(data.activeIds)) {
    const active = new Set(data.activeIds);
    event.waitUntil(
      caches.open(MEDIA_CACHE).then(async (cache) => {
        const requests = await cache.keys();
        await Promise.all(
          requests.map((req) => {
            const match = /\/media\/(?:thumb|view)\/([a-f0-9]+)\./i.exec(
              new URL(req.url).pathname
            );
            if (match && !active.has(match[1])) {
              return cache.delete(req);
            }
            return Promise.resolve(false);
          })
        );
      })
    );
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Never cache auth endpoints, originals, or HTTP Range requests (video streaming)
  if (
    url.pathname.startsWith('/api/') ||
    url.pathname.startsWith('/media/original/') ||
    req.headers.has('range')
  ) {
    return;
  }

  // Network-first for version.json
  if (url.pathname === '/data/version.json') {
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }

  // Cache-first for immutable content-hashed media & catalog
  if (
    url.pathname.startsWith('/media/thumb/') ||
    (url.pathname.startsWith('/media/view/') && url.pathname.endsWith('.webp')) ||
    url.pathname.startsWith('/data/catalog.')
  ) {
    event.respondWith(cacheFirst(req, MEDIA_CACHE));
    return;
  }

  // App shell & /assets/
  if (
    url.pathname === '/' ||
    url.pathname === '/index.html' ||
    url.pathname.startsWith('/assets/')
  ) {
    event.respondWith(cacheFirst(req, SHELL_CACHE));
  }
});

async function cacheFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(req);
  if (cached) return cached;

  const res = await fetch(req);
  if (res.status === 200) {
    cache.put(req, res.clone());
  }
  return res;
}

async function networkFirst(req, cacheName) {
  const cache = await caches.open(cacheName);
  try {
    const res = await fetch(req);
    if (res.status === 200) {
      cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const cached = await cache.match(req);
    if (cached) return cached;
    throw err;
  }
}
