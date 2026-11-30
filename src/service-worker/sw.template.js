/*
 * Service worker (generated into dist/sw.js by build/service-worker-plugin.ts).
 *
 * Caches the app's own files so it works offline. User data is NOT stored here;
 * it lives in the web app's localStorage on the device.
 *
 * Strategy:
 * - Pages (navigations, index.html): network first (max. 4 s), so a new deployment
 *   is picked up on the next launch; falls back to the cache when offline.
 * - Everything else (hashed JS/CSS, icons, manifest): cache first.
 */
const CACHE_NAME = '__CACHE_NAME__';
const PRECACHE_FILES = __PRECACHE_FILES__;
const NETWORK_TIMEOUT_MS = 4000;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_FILES.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

async function networkFirstPage(url) {
  const cache = await caches.open(CACHE_NAME);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), NETWORK_TIMEOUT_MS);
    const response = await fetch(url.href, {
      cache: 'no-cache',
      credentials: 'same-origin',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (response.ok) {
      await cache.put('./index.html', response.clone());
      return response;
    }
    throw new Error(`HTTP ${response.status}`);
  } catch {
    return (await cache.match('./index.html')) || (await cache.match('./')) || Response.error();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  const hit = await cache.match(request, { ignoreSearch: true });
  if (hit) return hit;
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    return Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const isPage =
    request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  event.respondWith(isPage ? networkFirstPage(url) : cacheFirst(request));
});
