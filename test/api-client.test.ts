import test from 'node:test';
import assert from 'node:assert/strict';
import { api, ApiError, errorText } from '../src/client/api.ts';
import { session } from '../src/client/session.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const KEY = 'k'.repeat(43);

function browser(answer: () => Response): { calls: () => number } {
  const store = new Map<string, string>();
  let calls = 0;
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) },
    document: { cookie: '' },
    fetch: async () => { calls++; return answer(); },
  });
  return { calls: () => calls };
}

test('the page and its header asking in the same moment share one request; a later look is a new one', async () => {
  const b = browser(() => new Response(JSON.stringify({ code: 'unauthorized', error: 'no' }), { status: 401 }));
  session.set(KEY);
  const looks = await Promise.allSettled([api.me(), api.me()]);
  assert.equal(b.calls(), 1);
  for (const look of looks) assert.ok(look.status === 'rejected' && look.reason instanceof ApiError && look.reason.status === 401);
  await new Promise((resolve) => setTimeout(resolve, 5));
  await api.me().catch(() => undefined);
  assert.equal(b.calls(), 2);
});

test('a look names the revision of its last full answer, and an "unchanged" answer is filled in from it, for the same key only', async () => {
  const urls: string[] = [];
  const full = { rev: 3, entry: { alias: 'Ana' }, status: { links: [] }, mail: null, people: { visible: false, total: 0, hi: 0 }, unread: {}, chats: [] };
  const answers: object[] = [full, { unchanged: true, rev: 3, mail: 'ok', people: { visible: false, total: 4, hi: 0 }, unread: { 'a:b': 1 }, chats: [] }, full];
  browser(() => new Response('{}'));
  Object.assign(globalThis, { fetch: async (url: string) => { urls.push(url); return new Response(JSON.stringify(answers.shift())); } });
  session.set(KEY);
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));
  await tick(); // the look of the test before has ended
  assert.equal((await api.me()).rev, 3);
  await tick();
  const again = await api.me();
  assert.deepEqual([again.entry, again.status, again.mail, again.people.total, again.unread], [full.entry, full.status, 'ok', 4, { 'a:b': 1 }]);
  // Another key may not be shown what was read with the first one, nor be asked about its revision.
  session.set('j'.repeat(43));
  await tick();
  await api.me();
  assert.deepEqual(urls, ['/api/me/', '/api/me/?rev=3', '/api/me/']);
});

test('a slow look that was told "unchanged" for an old revision does not put the old answer back over a newer one', async () => {
  const urls: string[] = [];
  const entry = (rev: number): object => ({ rev, entry: { alias: `at ${rev}` }, status: { links: [] }, mail: null, people: { visible: false, total: 0, hi: 0 }, unread: {}, chats: [] });
  let slow: (r: Response) => void = () => undefined;
  const answers: (object | 'slow')[] = [entry(3), 'slow', entry(4), entry(4)];
  browser(() => new Response('{}'));
  Object.assign(globalThis, {
    fetch: (url: string) => {
      urls.push(url);
      const next = answers.shift();
      return next === 'slow' ? new Promise<Response>((resolve) => { slow = resolve; }) : Promise.resolve(new Response(JSON.stringify(next)));
    },
  });
  session.set('m'.repeat(43));
  const tick = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 5));
  await tick();
  await api.me(); // revision 3 is known
  await tick();
  const late = api.me(); // asks about 3 and waits ...
  await tick();
  assert.equal((await api.me()).rev, 4); // ... while another look is told revision 4 in full
  await tick();
  slow(new Response(JSON.stringify({ unchanged: true, rev: 3, mail: null, people: { visible: false, total: 0, hi: 0 }, unread: {}, chats: [] })));
  assert.equal((await late).rev, 3);
  await tick();
  await api.me();
  assert.deepEqual(urls, ['/api/me/', '/api/me/?rev=3', '/api/me/?rev=3', '/api/me/?rev=4']);
});

test('a limit of a day is told as one, in every language: who waits an hour after it would only be refused again', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const day = errorText(new ApiError(429, 'rate_limited_day', 'Too many reports. Try again tomorrow.'), t);
    assert.equal(day, t.errors.rate_limited_day, locale);
    assert.notEqual(day, errorText(new ApiError(429, 'rate_limited', 'Too many requests. Try again in an hour.'), t), locale);
  }
});
