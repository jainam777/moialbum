const SHELL_CACHE = 'moialbum-shell-__APP_VERSION__';
const MEDIA_CACHE = 'moialbum-media-v1';
const DATA_CACHE = 'moialbum-data-v1';
const SCOPE_PATH = new URL(self.registration.scope).pathname.replace(/\/$/, '');

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      cache.addAll([`${SCOPE_PATH}/`, `${SCOPE_PATH}/index.html`])
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (k) => k.startsWith('moialbum-shell-') && k !== SHELL_CACHE
            )
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ type: 'window' }))
      .then((clients) => {
        for (const client of clients) {
          client.postMessage({ type: 'SW_UPDATED' });
        }
      })
  );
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

  const relPath = url.pathname.startsWith(SCOPE_PATH)
    ? url.pathname.slice(SCOPE_PATH.length)
    : url.pathname;

  // Never cache auth endpoints, release manifest, originals, or Range requests
  if (
    relPath === '/release.json' ||
    relPath.startsWith('/api/') ||
    relPath.startsWith('/media/original/') ||
    req.headers.has('range')
  ) {
    return;
  }

  // Network-first for version.json
  if (relPath === '/data/version.json') {
    event.respondWith(networkFirst(req, DATA_CACHE));
    return;
  }

  // Cache-first for immutable content-hashed media & catalog
  if (
    relPath.startsWith('/media/thumb/') ||
    (relPath.startsWith('/media/view/') && relPath.endsWith('.webp')) ||
    relPath.startsWith('/data/catalog.')
  ) {
    event.respondWith(cacheFirst(req, MEDIA_CACHE));
    return;
  }

  // Network-first for HTML entry so new deploys appear immediately
  if (relPath === '/' || relPath === '/index.html') {
    event.respondWith(networkFirst(req, SHELL_CACHE));
    return;
  }

  // Cache-first for content-hashed Vite /assets/
  if (relPath.startsWith('/assets/')) {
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
    const res = await fetch(req, { cache: 'no-store' });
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
