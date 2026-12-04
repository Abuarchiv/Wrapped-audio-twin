// Service worker of the installable app. It keeps the shell usable offline and nothing else:
// the API (private cards, keys in Authorization headers) is never handled here, so it always goes to the network.
// Change the cache name whenever a file in SHELL changes: those are served from the cache first.
const CACHE = 'wat-v2';
const SHELL = ['/offline.html', '/offline.css', '/offline.js'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Leave alone (the browser handles it as if there were no worker): other origins, writes, the API, the key header.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')
    || request.headers.has('authorization') || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    // The bare address "/" picks the visitor's language on the server (src/proxy.ts) and must see the browser's own
    // request: through the worker it would look like a click inside the site, and nobody would be moved to their language.
    if (url.pathname === '/' && navigator.onLine) return;
    // Pages: network first, so a visit always shows the current site. The last good copy is the offline fallback.
    event.respondWith(fetch(request).then((response) => {
      // Only plain 200 pages without a query string; redirects (the language choice at "/") are never stored.
      if (response.status === 200 && !url.search) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => (await caches.match(request)) ?? caches.match('/offline.html')));
  } else if (SHELL.includes(url.pathname) || url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/')) {
    // The offline page's files, and files whose name changes whenever their content does: cache first.
    event.respondWith(caches.match(request).then((hit) => hit ?? fetch(request).then((response) => {
      if (response.status === 200) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    })));
  }
});
