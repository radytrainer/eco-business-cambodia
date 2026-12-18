/**
 * Service worker of the installable website (see docs/guides/pwa.md).
 * - Pages: always from the network; a saved copy is used only when there is no connection.
 * - Account, dashboard, admin and sign-in pages, and everything from the API, are never saved.
 * - Build files never change under the same name, so the saved copy is used first.
 * Pages are network-first, so a new release shows at once. Change VERSION to throw away everything saved.
 */
const VERSION = 'v1';
const PAGES = `eco-pages-${VERSION}`;
const STATIC = `eco-static-${VERSION}`;
const IMAGES = `eco-images-${VERSION}`;
const LIMITS = { [PAGES]: 40, [STATIC]: 300, [IMAGES]: 80 };
const OFFLINE = '/offline.html';
const CORE = [OFFLINE, '/icons/icon-192.png']; // saved on install, never dropped
const PRIVATE = /^\/(?:(?:en|km)\/)?(?:admin|dashboard|account|login|register|forgot-password|reset-password)(?:\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(STATIC).then((c) => c.addAll(CORE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('eco-') && !(k in LIMITS)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Saves a copy as the newest entry and drops the oldest ones above the limit. Failing (disk full) is harmless. */
async function save(cacheName, request, response) {
  try {
    const cache = await caches.open(cacheName);
    await cache.delete(request);
    await cache.put(request, response);
    const keys = (await cache.keys()).filter((r) => !CORE.includes(new URL(r.url).pathname));
    await Promise.all(keys.slice(0, Math.max(0, keys.length - LIMITS[cacheName])).map((k) => cache.delete(k)));
  } catch { /* keep browsing without a saved copy */ }
}

async function page(event, url) {
  const isPrivate = PRIVATE.test(url.pathname);
  try {
    const res = await fetch(event.request);
    if (!isPrivate && res.ok && res.type === 'basic' && !res.redirected) event.waitUntil(save(PAGES, event.request, res.clone()));
    return res;
  } catch {
    if (!isPrivate) {
      const cache = await caches.open(PAGES);
      let saved = await cache.match(event.request, { ignoreVary: true });
      if (!saved && url.pathname === '/') {
        // The installed app starts at "/", which the server redirects to a language: open the home page saved last.
        const home = (await cache.keys()).filter((r) => /^\/(en|km)$/.test(new URL(r.url).pathname)).pop();
        if (home) return Response.redirect(home.url, 302);
      }
      if (saved) return saved;
    }
    return (await caches.match(OFFLINE)) ?? Response.error();
  }
}

async function savedFirst(event, cacheName) {
  const saved = await (await caches.open(cacheName)).match(event.request, { ignoreVary: true });
  if (saved) return saved;
  const res = await fetch(event.request);
  if (res.ok && res.type === 'basic') event.waitUntil(save(cacheName, event.request, res.clone()));
  return res;
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('range')) return;
  if (request.mode === 'navigate') event.respondWith(page(event, url));
  else if (url.pathname.startsWith('/_next/static/')) event.respondWith(savedFirst(event, STATIC));
  else if (/^\/(?:uploads|attribution|icons)\//.test(url.pathname) || url.pathname === '/_next/image') event.respondWith(savedFirst(event, IMAGES));
  // Everything else (API calls, page data, map tiles) goes to the network as usual.
});
