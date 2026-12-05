// Service worker of the installable app. It keeps the shell usable offline and nothing else:
// the API (private cards, keys in Authorization headers) is never handled here, so it always goes to the network.
// Change the cache name whenever a file in SHELL changes: those are served from the cache first.
const CACHE = 'wat-v3';
const SHELL = ['/offline.html', '/offline.css', '/offline.js'];
// The files of a build (/_next/static and fonts) live in one cache per build, named after the build. A page loads its
// build's manifest first, so the manifest's address says which build is current. The two newest builds are kept
// (a page opened a moment before a deploy still needs the old files); older ones are dropped, not left to pile up.
const STATIC = 'wat-static-';
const BUILDS = 2;
const MANIFEST = /^\/_next\/static\/([^/]+)\/_buildManifest\.js$/;
const DAY = 86_400_000;
// "/" answers differently per visitor (Vary): a stored home must be found without the headers of the visit.
const ANY = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE && !key.startsWith(STATIC)).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

// Build caches, oldest first (caches.keys() lists them in the order they were created).
const builds = async () => (await caches.keys()).filter((key) => key.startsWith(STATIC));

async function keepStatic(request, response) {
  const build = MANIFEST.exec(new URL(request.url).pathname)?.[1];
  let names = await builds();
  if (build && !names.includes(STATIC + build)) {
    names = [...names, STATIC + build];
    await Promise.all(names.slice(0, -BUILDS).map((name) => caches.delete(name)));
  }
  await (await caches.open(names.at(-1) ?? STATIC + 'first')).put(request, response);
}

async function fromStatic(request, event) {
  const names = (await builds()).reverse();
  for (const [i, name] of names.entries()) {
    const hit = await (await caches.open(name)).match(request);
    if (!hit) continue;
    // A file that a newer build still uses moves along with it, or it would go when its first build does.
    if (i > 0) { const copy = hit.clone(); event.waitUntil(caches.open(names[0]).then((cache) => cache.put(request, copy))); }
    return hit;
  }
  const response = await fetch(request);
  if (response.status === 200) event.waitUntil(keepStatic(request, response.clone()));
  return response;
}

// "/" is the address the installed app opens. Online it is left to the browser (see below), so the page never passes
// through here: the worker asks for it once a day on the side. From the worker the request looks like it comes from
// inside the site, so the answer is always the English home page, never a redirect, and that is what it is stored as.
async function keepHome() {
  const cache = await caches.open(CACHE), had = await cache.match('/', ANY);
  if (had && Date.now() - Date.parse(had.headers.get('date') ?? '') < DAY) return;
  const response = await fetch('/', { redirect: 'manual' });
  if (response.status === 200) await cache.put('/', response);
}

// Offline at "/": the home page in the first language of the device that was ever opened, else any home page.
async function cachedHome() {
  const cache = await caches.open(CACHE);
  for (const tag of self.navigator.languages ?? []) {
    const base = tag.slice(0, 2).toLowerCase(), hit = await cache.match(base === 'en' ? '/' : `/${base}/`, ANY);
    if (hit) return hit;
  }
  const homes = (await cache.keys()).filter((key) => /^\/([a-z]{2}\/)?$/.test(new URL(key.url).pathname));
  return homes[0] && cache.match(homes[0], ANY);
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  // Leave alone (the browser handles it as if there were no worker): other origins, writes, the API, the key header.
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')
    || request.headers.has('authorization') || url.pathname === '/sw.js') return;

  if (request.mode === 'navigate') {
    // The bare address "/" picks the visitor's language on the server (src/proxy.ts) and must see the browser's own
    // request: through the worker it would look like a click inside the site, and nobody would be moved to their language.
    if (url.pathname === '/' && self.navigator.onLine) return void event.waitUntil(keepHome().catch(() => {}));
    // Pages: network first, so a visit always shows the current site. The last good copy is the offline fallback.
    event.respondWith(fetch(request).then((response) => {
      // Only plain 200 pages without a query string; redirects (the language choice at "/") are never stored.
      if (response.status === 200 && !url.search) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
      }
      return response;
    }).catch(async () => (url.pathname === '/' ? await cachedHome() : await caches.match(request)) || caches.match('/offline.html')));
  } else if (SHELL.includes(url.pathname)) {
    event.respondWith(caches.open(CACHE).then((cache) => cache.match(request)).then((hit) => hit ?? fetch(request)));
  } else if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/fonts/')) {
    // Files whose name changes whenever their content does: cache first.
    event.respondWith(fromStatic(request, event));
  }
});
