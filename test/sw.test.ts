// The service worker (public/sw.js) runs here against a small stand-in for the Cache API: what opens offline, and
// that the files of old builds do not pile up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const ORIGIN = 'https://site.example';
const SOURCE = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
const key = (request: string | { url: string }): string => new URL(typeof request === 'string' ? request : request.url, ORIGIN).href;

class FakeCache {
  readonly entries = new Map<string, Response>();
  async put(request: string | { url: string }, response: Response): Promise<void> { this.entries.set(key(request), response); }
  async addAll(urls: string[]): Promise<void> { for (const url of urls) this.entries.set(key(url), new Response(`shell ${url}`)); }
  async match(request: string | { url: string }): Promise<Response | undefined> { return this.entries.get(key(request))?.clone(); }
  async keys(): Promise<Request[]> { return [...this.entries.keys()].map((url) => new Request(url)); }
}

function worker(options: { online?: boolean; languages?: string[]; network?: (url: string, init?: RequestInit) => Response } = {}) {
  const stores = new Map<string, FakeCache>(), listeners = new Map<string, (event: unknown) => void>(), fetched: { url: string; init?: RequestInit }[] = [];
  const caches = {
    async open(name: string) { if (!stores.has(name)) stores.set(name, new FakeCache()); return stores.get(name) as FakeCache; },
    async keys() { return [...stores.keys()]; },
    async delete(name: string) { return stores.delete(name); },
    async match(request: { url: string }) { for (const store of stores.values()) { const hit = await store.match(request); if (hit) return hit; } return undefined; },
  };
  const self = {
    location: { origin: ORIGIN }, navigator: { onLine: options.online ?? true, languages: options.languages ?? ['en-US'] },
    clients: { claim: async () => {} }, skipWaiting: async () => {},
    addEventListener: (type: string, listener: (event: unknown) => void) => listeners.set(type, listener),
  };
  const fetch = async (input: string | { url: string }, init?: RequestInit): Promise<Response> => {
    const url = key(input);
    fetched.push({ url, ...(init && { init }) });
    if (!options.network) throw new TypeError('offline');
    return options.network(new URL(url).pathname, init);
  };
  vm.runInNewContext(SOURCE, { self, caches, fetch, URL, Date, Promise, Response, Request, Headers });

  const run = async (type: string, event: Record<string, unknown>): Promise<Response | undefined> => {
    const waiting: Promise<unknown>[] = [];
    let answer: Promise<Response> | undefined;
    listeners.get(type)?.({ ...event, waitUntil: (p: Promise<unknown>) => waiting.push(p), respondWith: (p: Promise<Response>) => { answer = p; } });
    const response = await answer;
    await Promise.all(waiting);
    return response;
  };
  const get = (path: string, mode = 'cors', headers: Record<string, string> = {}) =>
    run('fetch', { request: { method: 'GET', url: ORIGIN + path, mode, headers: new Headers(headers) } });
  const install = async (): Promise<void> => { await run('install', {}); await run('activate', {}); };
  return { stores, fetched, get, install, run, self };
}

const page = (text: string, headers: Record<string, string> = {}): Response => new Response(text, { headers });
const names = (w: ReturnType<typeof worker>): string[] => [...w.stores.keys()];

test('service worker: offline at "/", the installed app opens a home page it has seen, in the device\'s language first', async () => {
  const w = worker({ online: false, languages: ['de-DE', 'en'] });
  await w.install();
  await w.stores.get('wat-v3')?.put('/', page('english home'));
  await w.stores.get('wat-v3')?.put('/de/', page('german home'));
  assert.equal(await (await w.get('/', 'navigate'))?.text(), 'german home');

  const english = worker({ online: false, languages: ['fr-CH', 'en-US'] });
  await english.install();
  await english.stores.get('wat-v3')?.put('/', page('english home'));
  await english.stores.get('wat-v3')?.put('/de/', page('german home'));
  assert.equal(await (await english.get('/', 'navigate'))?.text(), 'english home', 'no French copy: the next language of the device, English, is the bare address');

  const other = worker({ online: false, languages: ['ja'] });
  await other.install();
  await other.stores.get('wat-v3')?.put('/de/', page('german home'));
  assert.equal(await (await other.get('/', 'navigate'))?.text(), 'german home', 'a language without a copy still gets a home page, not the offline notice');

  const nothing = worker({ online: false });
  await nothing.install();
  assert.equal(await (await nothing.get('/', 'navigate'))?.text(), 'shell /offline.html', 'nothing ever opened: the offline page');
});

test('service worker: online, "/" is left to the browser, and the worker keeps one English copy of it on the side', async () => {
  let home = 0;
  const w = worker({ network: (path) => (path === '/' ? (home++, page('home', { date: new Date().toUTCString() })) : new Response('', { status: 404 })) });
  await w.install();
  assert.equal(await w.get('/', 'navigate'), undefined, 'no respondWith: the browser asks the server itself, so the language choice at "/" still happens');
  assert.equal(home, 1);
  assert.equal(w.fetched[0]?.init?.redirect, 'manual', 'a redirect is never taken for a home page');
  await w.get('/', 'navigate');
  assert.equal(home, 1, 'a copy from the last day is not fetched again');
  assert.equal(await (await w.stores.get('wat-v3')?.match('/'))?.text(), 'home');

  const redirected = worker({ network: () => new Response(null, { status: 307, headers: { location: '/de/' } }) });
  await redirected.install();
  await redirected.get('/', 'navigate');
  assert.equal(await redirected.stores.get('wat-v3')?.match('/'), undefined, 'a redirect is not stored');
});

test('service worker: the files of a build live in a cache of that build, and only the two newest builds are kept', async () => {
  const files: Record<string, string> = {};
  const w = worker({ network: (path) => page(files[path] ?? 'x') });
  await w.install();
  for (const build of ['one', 'two', 'three']) {
    files[`/_next/static/chunks/app.js`] = `chunk of ${build}`;
    await w.get(`/_next/static/${build}/_buildManifest.js`);
    await w.get('/_next/static/chunks/shared-123.js'); // the same file in every build: the name carries its hash
    await w.get(`/_next/static/chunks/only-${build}.js`);
  }
  assert.deepEqual(names(w).filter((name) => name.startsWith('wat-static-')), ['wat-static-two', 'wat-static-three']);
  const kept = [...(w.stores.get('wat-static-two')?.entries.keys() ?? []), ...(w.stores.get('wat-static-three')?.entries.keys() ?? [])].map((url) => new URL(url).pathname);
  assert.ok(!kept.includes('/_next/static/chunks/only-one.js'), 'what only the oldest build used is gone');
  assert.ok(kept.includes('/_next/static/chunks/only-three.js'));

  // Offline, a file served before is still there, and one that an older build had moves into the newest cache.
  const offline = worker({ online: false });
  for (const [name, store] of w.stores) offline.stores.set(name, store);
  assert.equal(await (await offline.get('/_next/static/chunks/shared-123.js'))?.text(), 'x');
  assert.ok(w.stores.get('wat-static-three')?.entries.has(`${ORIGIN}/_next/static/chunks/shared-123.js`));
});

test('service worker: a new version removes the caches of old ones, and never touches the API or the key header', async () => {
  const w = worker({ network: () => page('x') });
  for (const name of ['wat-v2', 'wat-v1', 'wat-static-one']) await (await caches_(w, name)).put('/', page('old'));
  await w.install();
  assert.deepEqual(names(w).sort(), ['wat-static-one', 'wat-v3'], 'old versions go, the files of builds stay for the build logic to rotate');
  w.fetched.length = 0;
  await w.get('/api/me/');
  await w.get('/api/pulse/');
  await w.get('/credits/', 'navigate', { authorization: 'Bearer k' });
  assert.deepEqual(w.fetched, [], 'none of these goes through the worker');
});

const caches_ = async (w: ReturnType<typeof worker>, name: string): Promise<FakeCache> => {
  if (!w.stores.has(name)) w.stores.set(name, new FakeCache());
  return w.stores.get(name) as FakeCache;
};
