import test from 'node:test';
import assert from 'node:assert/strict';
import type { ArtistsResponse, CandidateResponse, CreateEntryResponse, EmailResponse, ErrorResponse, MailActionResponse, MeResponse, MessagesResponse, PeekResponse, PeopleResponse, Person, PersonProfile, PulseResponse, VerdictResponse, VisibleResponse } from '../src/domain/types.ts';
import type { Mail } from '../src/server/mail.ts';
import { createHash, randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createApi } from '../src/server/api.ts';
import { MIN_PLACE } from '../src/domain/stand.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';
import type { Driver, Store } from '../src/server/store.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

test('API: add a card, get matched, confirm, the chat only after two yeses, delete', async () => {
  const s = await startApi();
  try {
    const bad = await s.call<ErrorResponse>('POST', '/api/entries', { ...ANA, self: { ...ANA.self, age: 16 } });
    assert.equal(bad.code, 400);
    assert.equal(bad.json.code, 'invalid');

    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', ANA);
    assert.equal(a.code, 201);
    const ta = a.json.token;
    let me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links.length, 0, 'alone: the search stays open');
    assert.equal(me.headers.get('cache-control'), 'no-store');

    // The second person arrives later.
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    const link = me.json.status.links[0];
    assert.ok(link);
    assert.equal(link.kind, 'mutual');
    assert.equal(link.connected, false);

    const foreign = await s.call<ErrorResponse>('POST', '/api/me/verdict', { pair: 'someone:else', confirm: true, share: true }, ta);
    assert.equal(foreign.code, 404);
    assert.equal(foreign.json.code, 'link_gone');
    assert.equal((await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: 'yes', share: true }, ta)).code, 400);
    await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, ta);
    const bme = await s.call<MeResponse>('GET', '/api/me', undefined, tb);
    assert.equal(bme.json.status.links[0]?.them.confirm, 1);

    const after = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, tb);
    assert.equal(after.json.status.links[0]?.connected, true);
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links[0]?.connected, true);
    // Contact details are never sent: people get in touch in the chat.
    for (const body of [after.json.status, me.json.status]) for (const hidden of ['ana@example.org', 'bea.listens']) assert.equal(JSON.stringify(body).includes(hidden), false, hidden);
    assert.deepEqual(me.json.chats.map((c) => [c.kind, c.alias, c.unread]), [['twin', 'Bea', 0]]);

    const unknownKey = await s.call<ErrorResponse>('GET', '/api/me', undefined, 'x'.repeat(43));
    assert.equal(unknownKey.code, 401);
    assert.equal(unknownKey.json.code, 'unauthorized');
    assert.equal((await s.call('GET', '/api/me')).code, 401, 'no key at all');
    assert.equal((await s.call('DELETE', '/api/me', undefined, tb)).code, 200);
    assert.equal((await s.call('GET', '/api/me', undefined, tb)).code, 401);
    me = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(me.json.status.links.length, 0, 'after deleting, the connection is gone');

    assert.equal((await s.call('GET', '/api/nothing')).code, 404);
    assert.equal((await s.call('PATCH', '/api/me', {}, ta)).code, 404);
  } finally {
    await s.close();
  }
});

test('API: a valid key whose card this instance has not loaded is told to try again, not that the card is gone', async () => {
  const s = await startApi();
  try {
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json;
    // As on an instance that started a moment ago: the key is in the database, the card is not in memory yet.
    for (const id of (await s.store.sync()).entries.keys()) (await s.store.sync()).entries.delete(id);
    const res = await s.call<ErrorResponse>('GET', '/api/me', undefined, token);
    assert.equal(res.code, 503);
    assert.equal(res.json.code, 'unavailable');
    assert.equal(res.headers.get('set-cookie'), null, 'the key stays in the cookie');
    // A key nobody knows is still refused for good.
    const unknown = await s.call<ErrorResponse>('GET', '/api/me', undefined, 'x'.repeat(43));
    assert.equal(unknown.code, 401);
  } finally {
    await s.close();
  }
});

test('API: a bio stored before the filter grew stricter does not block saving the card, which does not edit it', async () => {
  const s = await startApi();
  try {
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, bio: 'night owl' })).json;
    const [id = ''] = (await s.store.sync()).entries.keys();
    await s.store.patch(id, { bio: 'call 0151/2345/67/89' }, Date.now()); // as an older filter let it in
    // The edit form sends back the bio it loaded; the server keeps the stored one and judges only what the form edits.
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, alias: 'Ana B', bio: 'call 0151/2345/67/89' }, token)).code, 200);
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.deepEqual([me.entry.alias, me.entry.bio], ['Ana B', 'call 0151/2345/67/89']);
    const refused = await s.call<ErrorResponse>('PUT', '/api/me', { ...ANA, alias: '0151/2345/67/89' }, token);
    assert.equal(refused.code, 400);
    assert.match(refused.json.error, /Name/, 'a number in the name is refused and named');
  } finally {
    await s.close();
  }
});

test('API: saving the card from an edit form that was opened earlier does not list the card again or bring back an old bio', async () => {
  const s = await startApi();
  try {
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, visible: true, bio: 'old bio' })).json;
    // Another tab or device switches the card off and changes the bio.
    assert.equal((await s.call('PUT', '/api/me/visible', { on: false }, token)).code, 200);
    assert.equal((await s.call('PUT', '/api/me/bio', { bio: 'new bio' }, token)).code, 200);
    // The first tab still holds the card as it was loaded, and saves it.
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, alias: 'Ana B', visible: true, bio: 'old bio' }, token)).code, 200);
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.equal(me.entry.alias, 'Ana B', 'what the form edits is saved');
    assert.equal(me.entry.visible, false, 'switched off stays off');
    assert.equal(me.entry.bio, 'new bio');
  } finally {
    await s.close();
  }
});

test('API: switching off while a form save is in flight ends with visible === false', async () => {
  // The form save is held at its rate limit, after it has read the card and before it writes; the switch goes through then.
  let reached = (): void => {}, release = (): void => {};
  const atLimit = new Promise<void>((resolve) => { reached = resolve; }), go = new Promise<void>((resolve) => { release = resolve; });
  const s = await startApi({ wrap: (inner) => ({ ...inner, allow: async (key, ...rest) => { if (key.startsWith('put:')) { reached(); await go; } return inner.allow(key, ...rest); } }) });
  try {
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, visible: true, bio: 'old bio' })).json;
    const save = s.call('PUT', '/api/me', { ...ANA, alias: 'Ana B', visible: true, bio: 'old bio' }, token);
    await atLimit;
    assert.equal((await s.call('PUT', '/api/me/visible', { on: false }, token)).code, 200);
    assert.equal((await s.call('PUT', '/api/me/bio', { bio: 'new bio' }, token)).code, 200);
    release();
    assert.equal((await save).code, 200);
    // Read from the database, not from what this instance remembers.
    (await s.store.sync()).rev = -1;
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.deepEqual([me.entry.alias, me.entry.visible, me.entry.bio], ['Ana B', false, 'new bio']);
  } finally {
    release();
    await s.close();
  }
});

test('API: a name with half an emoji is stored well formed, and its card can be switched off', async () => {
  const s = await startApi();
  try {
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, alias: 'Ana \ud83d', visible: true })).json;
    assert.equal((await s.call('PUT', '/api/me/visible', { on: false }, token)).code, 200);
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.deepEqual([me.entry.alias, me.entry.visible], ['Ana \ufffd', false]);
  } finally {
    await s.close();
  }
});

/** Two API instances over one SQLite file, as two server instances over one database, with a spy on each one's purge. */
async function twoInstances() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-purge-')), 'p.db');
  const raw = await sqliteDriver(file);
  const stores = [await openStore(await sqliteDriver(file)), await openStore(await sqliteDriver(file))];
  const purges = [0, 0];
  let n = 0;
  const apis = stores.map((store, i) => createApi({ store: { ...store, purge: (...a) => { purges[i]!++; return store.purge(...a); } }, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', cardsPerHour: 1000 }));
  const call = async <T = Record<string, unknown>>(i: number, method: string, path: string, body?: unknown, key?: string) => {
    const r = await apis[i]!({ method, path, body, ip: `10.2.0.${(n++ % 250) + 1}`, ...(key ? { authorization: `Bearer ${key}` } : {}) });
    return { code: r.status, json: r.body as T };
  };
  /** Saves a card and returns its key and id. */
  const save = async (body: unknown) => {
    const { token } = (await call<CreateEntryResponse>(0, 'POST', '/api/entries', body)).json;
    return { token, id: (await stores[0]!.idByToken(createHash('sha256').update(token).digest('hex'))) ?? '' };
  };
  return { raw, stores, purges, call, save, close: async () => { for (const st of stores) await st.close(); await raw.close(); } };
}
const PURGE_DAY = 86_400_000, PURGE_HOUR = 3_600_000;

test('API: no request of a person runs the purge, on any day: only GET /api/purge does', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const s = await twoInstances();
  try {
    const ta = (await s.save(ANA)).token, tb = (await s.save(BEA)).token;
    // Day after day, on both instances, the requests a person makes. The purge used to start inside the first of each day.
    for (let day = 0; day < 3; day++) {
      t.mock.timers.setTime(start + day * PURGE_DAY + PURGE_HOUR);
      for (const i of [0, 1]) {
        assert.equal((await s.call(i, 'GET', '/api/me', undefined, ta)).code, 200);
        assert.equal((await s.call(i, 'GET', '/api/me', undefined, tb)).code, 200);
        assert.equal((await s.call(i, 'GET', '/api/pulse')).code, 200);
        assert.equal((await s.call(i, 'GET', '/api/health')).code, 200);
        assert.equal((await s.call(i, 'POST', '/api/count', { event: 'start' })).code, 200);
        assert.equal((await s.call(i, 'PUT', '/api/me/bio', { bio: `day ${day}` }, ta)).code, 200);
      }
    }
    assert.deepEqual(s.purges, [0, 0], 'store.purge calls per instance');
    assert.equal((await s.call<{ ran: boolean }>(1, 'GET', '/api/purge')).json.ran, true);
    assert.deepEqual(s.purges, [0, 1]);
  } finally { await s.close(); }
});

test('API: two instances: the second purge call in the same interval does nothing, the next day it runs again', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const s = await twoInstances();
  try {
    const first = await s.call<{ ran: boolean; removed: number }>(0, 'GET', '/api/purge');
    assert.deepEqual([first.code, first.json], [200, { ran: true, removed: 0 }]);
    // Another instance, a stranger, or the cron again: within the interval none of them reaches the purge.
    for (const i of [1, 0, 1]) assert.deepEqual((await s.call(i, 'GET', '/api/purge')).json, { ran: false });
    t.mock.timers.setTime(start + 19 * PURGE_HOUR);
    assert.deepEqual((await s.call(1, 'GET', '/api/purge')).json, { ran: false });
    assert.deepEqual(s.purges, [1, 0]);
    // The next day's cron may come a little earlier than the day before (Vercel starts it anywhere within its hour).
    t.mock.timers.setTime(start + PURGE_DAY - 50 * 60_000);
    assert.equal((await s.call<{ ran: boolean }>(1, 'GET', '/api/purge')).json.ran, true);
    assert.deepEqual(s.purges, [1, 1]);
  } finally { await s.close(); }
});

test('API: the Vercel cron calls the purge once a day, at the path the site answers without a redirect', async () => {
  const { crons } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8')) as { crons: { path: string; schedule: string }[] };
  assert.deepEqual(crons.map((c) => c.path), ['/api/purge/'], 'trailingSlash is on: /api/purge would answer 308');
  assert.match(crons[0]?.schedule ?? '', /^\d+ \d+ \* \* \*$/, 'once a day');
});

test('API: cards go 180 days after their last change, with everything that belongs to them, not before and not by creation date', async () => {
  const s = await twoInstances();
  const day = PURGE_DAY;
  try {
    const ana = await s.save(ANA), bea = await s.save(BEA);
    const pair = (await s.call<MeResponse>(0, 'GET', '/api/me', undefined, ana.token)).json.status.links[0]?.pair ?? '';
    for (const key of [ana.token, bea.token]) assert.equal((await s.call(0, 'POST', '/api/me/verdict', { pair, confirm: true, share: true }, key)).code, 200);
    assert.equal((await s.call(0, 'POST', '/api/me/chat', { pair, body: 'Hola!' }, bea.token)).code, 200);
    const cleo = await s.save({ ...ANA, alias: 'Cleo', contact: '@cleo' }); // after the pair is connected: a copy of Ana would make the pair ambiguous
    assert.equal((await s.call(0, 'PUT', '/api/me/email', { email: 'ana@example.org' }, ana.token)).code, 200);
    await s.stores[0]!.setHello(pair, ana.id, 1, Date.now());
    await s.stores[0]!.setPhoto(ana.id, 'thumb', 'full', Date.now());
    await s.stores[0]!.flag(pair, ana.id, 'photo', Date.now());
    await s.stores[0]!.report(pair, ana.id, 'copy', Date.now());
    const of = async (id: string): Promise<Record<string, number>> => Object.fromEntries(await Promise.all(['entries', 'mail', 'photos', 'verdicts', 'advances', 'hellos', 'flags', 'messages'].map(async (table) =>
      [table, Number((await s.raw.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table} WHERE ${['entries', 'mail', 'photos'].includes(table) ? 'id = ?' : "pair LIKE '%' || ? || '%'"}`, [id]))[0]?.n)])));
    assert.deepEqual(await of(ana.id), { entries: 1, mail: 1, photos: 1, verdicts: 2, advances: 0, hellos: 1, flags: 1, messages: 1 }, 'what belongs to Ana before');

    // The last change (or visit), not the first save, is what counts.
    const now = Date.now();
    await s.raw.all('UPDATE entries SET updated = ? WHERE id = ?', [now - 181 * day, ana.id]);
    await s.raw.all('UPDATE entries SET updated = ? WHERE id = ?', [now - 179 * day, bea.id]);
    await s.raw.all('UPDATE entries SET created = ?, updated = ? WHERE id = ?', [now - 400 * day, now, cleo.id]);
    const run = await s.call<{ ran: boolean; removed: number }>(1, 'GET', '/api/purge');
    assert.deepEqual(run.json, { ran: true, removed: 1 }, 'only the card unchanged for 181 days');
    assert.deepEqual(await of(ana.id), { entries: 0, mail: 0, photos: 0, verdicts: 0, advances: 0, hellos: 0, flags: 0, messages: 0 }, 'nothing of Ana is left');
    for (const i of [0, 1]) {
      assert.equal((await s.call(i, 'GET', '/api/me', undefined, ana.token)).code, 401, '181 days without a change: gone, on every instance');
      assert.equal((await s.call(i, 'GET', '/api/me', undefined, bea.token)).code, 200, '179 days: kept');
      assert.equal((await s.call(i, 'GET', '/api/me', undefined, cleo.token)).code, 200, 'saved 400 days ago, changed today: kept');
    }
    assert.equal(Number((await s.raw.all<{ n: number }>('SELECT COUNT(*) AS n FROM reports'))[0]?.n), 1, 'a copy of a reported chat stays for review until its own 180 days are over');
  } finally { await s.close(); }
});

test('API: /api/health says when the last purge finished and how many cards wait for it; a purge that breaks says so and is not noted', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const s = await twoInstances();
  const logged = t.mock.method(console, 'error', () => {});
  try {
    const health = async () => (await s.call<{ purge: { at: number; due: number } }>(0, 'GET', '/api/health')).json.purge;
    assert.deepEqual(await health(), { at: start, due: 0 }, 'before any run: counted from the first start');
    const { id } = await s.save(ANA);
    await s.raw.all('UPDATE entries SET updated = ? WHERE id = ?', [start - 200 * PURGE_DAY, id]);
    t.mock.timers.setTime(start + PURGE_HOUR);
    assert.deepEqual(await health(), { at: start, due: 1 });
    assert.equal((await s.call(1, 'GET', '/api/purge')).code, 200);
    assert.deepEqual(await health(), { at: start + PURGE_HOUR, due: 0 });

    const broken = createApi({ store: { ...s.stores[0]!, purge: async () => { throw new Error('database gone'); } }, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
    t.mock.timers.setTime(start + 2 * PURGE_DAY);
    const res = await broken({ method: 'GET', path: '/api/purge', ip: '10.3.0.1', body: undefined });
    assert.equal(res.status, 500);
    assert.match(String(logged.mock.calls[0]?.arguments[0]), /Purge failed/);
    assert.equal((await health()).at, start + PURGE_HOUR, 'the last run that finished');
  } finally { await s.close(); }
});

test('API: a request body beyond the limit is refused without touching the database', async () => {
  const s = await startApi();
  try {
    const res = await s.call<ErrorResponse>('POST', '/api/entries', { ...ANA, alias: 'x'.repeat(40_000) });
    assert.equal(res.code, 400);
    assert.equal(res.json.code, 'too_large');
    assert.equal((await s.call<PulseResponse>('GET', '/api/pulse')).json.entries, 0);
  } finally {
    await s.close();
  }
});

test('Artists: the spellings that at least five cards name, for everybody alike, cacheable and limited', async () => {
  const s = await startApi();
  try {
    const card = (artists: string[]): object => ({ ...ANA, self: { ...ANA.self, artists }, claim: { ...ANA.claim, link: { artists: [] } } });
    for (let i = 0; i < 5; i++) await s.call('POST', '/api/entries', card([i % 2 ? 'beach house' : 'Beach House', `Solo ${i}`]));
    for (let i = 0; i < 4; i++) await s.call('POST', '/api/entries', card(['Four Cards']));
    const res = await s.call<ArtistsResponse>('GET', '/api/artists');
    assert.equal(res.code, 200);
    assert.deepEqual(res.json.artists, ['Beach House'], 'an artist from five cards; nothing the cards name fewer times');
    assert.match(res.headers.get('vercel-cdn-cache-control') ?? '', /s-maxage=300/, 'the list is the same for everyone: the CDN may answer it');
    assert.equal(res.headers.get('set-cookie'), null);
    // The page asks once; a script that asks over and over is stopped.
    let refused = 0;
    for (let i = 0; i < 130; i++) if ((await s.call('GET', '/api/artists')).code === 429) refused++;
    assert.ok(refused > 0, 'rate limited');
  } finally {
    await s.close();
  }
});

test('Pulse: a map dot rests on as many cards as a country, and its strength does not count them', async () => {
  const s = await startApi();
  const cells = async (): Promise<PulseResponse['cells']> => (await s.call<PulseResponse>('GET', '/api/pulse')).json.cells;
  const fjord = { ...ANA, self: { ...ANA.self, country: 'IS', place: { label: 'Ísafjörður', lat: 66.07, lon: -23.13 } } };
  try {
    for (let i = 0; i < MIN_PLACE - 1; i++) await s.call('POST', '/api/entries', ANA);
    assert.deepEqual(await cells(), [], `${MIN_PLACE - 1} cards near Berlin make no dot`);
    await s.call('POST', '/api/entries', ANA);
    assert.deepEqual(await cells(), [[12.5, 52.5, 1]], 'Berlin (13.4, 52.52) becomes the cell centre');
    for (let i = 0; i < 4; i++) await s.call('POST', '/api/entries', ANA);
    assert.deepEqual(await cells(), [[12.5, 52.5, 1]], 'more cards, the same dot');
    for (let i = 1; i < MIN_PLACE; i++) {
      await s.call('POST', '/api/entries', fjord);
      assert.deepEqual(await cells(), [[12.5, 52.5, 1]], `${i} card(s) in a quiet cell show nowhere`);
    }
    await s.call('POST', '/api/entries', fjord);
    // Seven cards near Berlin, three near Ísafjörður: the dots come west to east, not fullest first.
    assert.deepEqual(await cells(), [[-22.5, 67.5, 1], [12.5, 52.5, 1]]);
  } finally {
    await s.close();
  }
});

test('Pulse: public data is only a count and coarse 5° cells, never an entered place', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', ANA);
    const pulse = await s.call<PulseResponse>('GET', '/api/pulse');
    assert.match(pulse.headers.get('vercel-cdn-cache-control') ?? '', /s-maxage=300/, 'the counter may be served by the CDN');
    assert.equal((await s.call('GET', '/api/me')).headers.get('cache-control'), 'no-store', 'nothing personal ever is');
    assert.equal(pulse.json.entries, 1);
    assert.deepEqual(pulse.json.cells, [], 'one card makes no dot: a cell shows from as many cards as a country does');
    assert.equal(pulse.json.mail, false, 'no delivery route configured: the site offers no email field');
    assert.doesNotMatch(JSON.stringify(pulse.json), /Berlin|ana@|13\.4/);
    assert.deepEqual([pulse.json.stand.day, pulse.json.stand.countries, pulse.json.stand.places, pulse.json.stand.artists, pulse.json.stand.sign], [1, 1, [], [], null], 'one card is counted, never described');
    // Without the timestamp: its digits may contain 29 by chance.
    assert.doesNotMatch(JSON.stringify({ ...pulse.json.stand, latest: null }), /DE|Trueno|pisces|29/);
  } finally {
    await s.close();
  }
});

test('Health: answers only while the database answers, with public totals only', async () => {
  const s = await startApi();
  try {
    const health = await s.call<{ ok: boolean; entries: number; rev: number; events: Record<string, number> }>('GET', '/api/health');
    assert.equal(health.code, 200);
    assert.equal(health.json.ok, true);
    assert.equal(health.json.entries, 0);
    assert.equal(typeof health.json.rev, 'number');
    assert.deepEqual(health.json.events, {});
    assert.equal(health.headers.get('cache-control'), 'no-store');
    await s.call('POST', '/api/entries', ANA);
    assert.equal((await s.call<{ entries: number }>('GET', '/api/health')).json.entries, 1);
  } finally {
    await s.close();
  }
});

test('Health: a count of mails that cannot be written does not fail the save whose mail went out', async (t) => {
  const s = await startApi({ send: async () => {} });
  t.mock.method(console, 'error', () => {});
  t.mock.method(s.store, 'mailSent', async () => { throw new Error('database gone'); });
  try {
    const saved = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'ana@example.org' });
    assert.equal(saved.code, 201);
    assert.ok(saved.json.token, 'the person still gets the key');
  } finally {
    await s.close();
  }
});

test('Health: mails that fail in a row show in /api/health, one that goes out sets it back to 0, and the log names no address', async (t) => {
  let failing = true;
  const s = await startApi({ send: async () => { if (failing) throw new Error('Sending mail failed: 403'); } });
  const logged = t.mock.method(console, 'error', () => {});
  const failed = async (): Promise<number | undefined> => (await s.call<{ mail?: { failedInARow: number } }>('GET', '/api/health')).json.mail?.failedInARow;
  try {
    assert.equal(await failed(), 0);
    const tokens: string[] = [];
    for (const who of ['ana', 'bea', 'cleo']) tokens.push((await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, alias: who, email: `${who}@example.org` })).json.token);
    assert.equal(await failed(), 3, 'three confirmation mails failed one after the other');
    failing = false;
    await s.call('POST', '/api/entries', { ...ANA, alias: 'Dana', email: 'dana@example.org' });
    assert.equal(await failed(), 0);
    const ids = await Promise.all(tokens.map(async (token) => (await s.store.idByToken(hashOf(token))) ?? ''));
    const lines = logged.mock.calls.map((c) => c.arguments.map(String).join(' '));
    assert.equal(lines.length, 3);
    for (const line of lines) assert.doesNotMatch(line, new RegExp(['@example.org', ...ids].join('|')), line);
  } finally {
    await s.close();
  }
});

test('Counters: only the three funnel steps, added up anonymously', async () => {
  const s = await startApi();
  try {
    assert.equal((await s.call('POST', '/api/count', { event: 'start' })).code, 200);
    assert.equal((await s.call('POST', '/api/count', { event: 'start' })).code, 200);
    assert.equal((await s.call('POST', '/api/count', { event: 'saved' })).code, 200);
    assert.equal((await s.call('POST', '/api/count', { event: 'match' })).code, 200);
    assert.equal((await s.call<ErrorResponse>('POST', '/api/count', { event: 'email:ana@example.org' })).code, 400);
    assert.equal((await s.call('GET', '/api/count')).code, 404);
    const health = await s.call<{ events: Record<string, number> }>('GET', '/api/health');
    assert.deepEqual(health.json.events, { start: 2, saved: 1, match: 1 });
  } finally {
    await s.close();
  }
});

test('Email notifications: only after confirmation, each event once, never card data in a mail, unsubscribing deletes the address', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  try {
    assert.equal((await s.call<PulseResponse>('GET', '/api/pulse')).json.mail, true);
    assert.equal((await s.call('POST', '/api/entries', { ...ANA, email: 'not-an-address' })).code, 400);
    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'Ana@Example.org' });
    assert.equal(a.json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.equal(sent[0]?.to, 'ana@example.org');
    assert.match(sent[0]?.text ?? '', /https:\/\/twin\.example\/de\/#\/mail\?do=ok&c=/, 'the link comes from the configured public URL, not from a request header, and opens the site in the language of the card');

    // Unconfirmed: the match triggers no mail.
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    assert.equal(sent.length, 1);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json.mail, 'asked');

    const wrong = await s.call<ErrorResponse>('POST', '/api/mail', { code: 'wrong', action: 'ok' });
    assert.equal(wrong.code, 404);
    assert.equal(wrong.json.code, 'mail_link_invalid');
    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' })).json.state, 'ok');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json.mail, 'ok');

    // The match already existed before Ana confirmed: confirming reports it once, and Bea saving again does not repeat it.
    assert.equal(sent.length, 2);
    await s.call('PUT', '/api/me', BEA, tb);
    await s.call('PUT', '/api/me', BEA, tb);
    assert.equal(sent.length, 2);
    assert.match(sent[1]?.subject ?? '', /passt zu deiner Karte/, 'in the language of the recipient');
    // The unsubscribe code is random: it must not be searched for names (a code that happens to contain "bEa" failed this on main).
    assert.doesNotMatch(JSON.stringify(sent[1]).replace(/c=[\w-]+/g, 'c=CODE'), /Bea|bea\.listens|Barcelona|Trueno|virgo/i, 'no card data in the mail');
    assert.match(sent[1]?.text ?? '', /twin\.example\/de\/#\/me\n/);
    assert.match(sent[1]?.text ?? '', /do=stop&c=/);

    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair;
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.match(sent[2]?.subject ?? '', /Ja gesagt/);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal(sent.length, 3, 'the same event is not reported twice');

    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code: codeOf(sent[1]), action: 'stop' })).json.state, 'stopped');
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, a.json.token)).json;
    assert.equal(me.mail, null);
    assert.equal(me.entry.email, null);
    assert.equal(JSON.stringify((await s.call('GET', '/api/me', undefined, tb)).json).includes('ana@example.org'), false, 'nobody else ever sees the address');
  } finally {
    await s.close();
  }
});

test('notify me later: only the notification address is added, changed or removed, the card stays as it is', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    assert.equal(sent.length, 0, 'no address, no mail');
    assert.equal((await s.call('PUT', '/api/me/email', { email: 'Ana@Example.org' })).code, 401);
    assert.equal((await s.call('PUT', '/api/me/email', { email: 'nope' }, token)).code, 400);
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: 'Ana@Example.org' }, token)).json.mail, 'asked');
    assert.equal(sent.length, 1);
    assert.match(sent[0]?.text ?? '', /do=ok&c=/, 'the first mail asks to confirm the address');
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.equal(me.entry.email, 'ana@example.org');
    assert.equal(me.entry.claim.gift.title, 'Bby Wow', 'the card itself is unchanged');
    assert.equal(me.mail, 'asked');
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: '' }, token)).json.mail, null);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.mail, null);
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', {}, token)).json.mail, null, 'no address given is no address');
  } finally {
    await s.close();
  }
});

test('an address that did not answer can be sent its mail again, or be corrected: the code follows the address, and no mail carries the key', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const put = (email: string, again = false) => s.call<EmailResponse>('PUT', '/api/me/email', { email, again }, token);
    const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
    assert.equal((await put('typo@example.org')).json.mail, 'asked');
    assert.equal((await put('typo@example.org', true)).json.mail, 'asked', '"send again": the same address is asked once more');
    assert.equal(sent.length, 2);
    assert.equal(codeOf(sent[1]), codeOf(sent[0]), 'the first mail stays valid: whichever arrives first confirms');
    assert.equal((await put('right@example.org')).json.mail, 'asked', '"wrong address": the correction is asked at once');
    assert.equal(sent[2]?.to, 'right@example.org');
    assert.notEqual(codeOf(sent[2]), codeOf(sent[0]), 'the typo address can no longer confirm anything');
    assert.equal((await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' })).code, 404);
    assert.equal((await s.call('POST', '/api/mail', { code: codeOf(sent[2]), action: 'ok' })).code, 200);
    for (const mail of sent) assert.ok(!mail.text.includes(token) && !(mail.html ?? '').includes(token), 'the key never goes into a mail: it stays after the #');
  } finally {
    await s.close();
  }
});

test('Rate limit: at most 30 new cards per hour and connection', async () => {
  const s = await startApi();
  try {
    const codes: number[] = [];
    for (let i = 0; i < 31; i++) codes.push((await s.call('POST', '/api/entries', ANA)).code);
    assert.deepEqual(codes, [...Array<number>(30).fill(201), 429]);
  } finally {
    await s.close();
  }
});

test('API: music clues are enough to add a card without a location, never enough to open the chat', async () => {
  const s = await startApi();
  try {
    const add = (claim: unknown) => s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, claim });
    assert.equal((await add({ link: { artists: ['Neon Heron', 'neon heron'] } })).code, 400, 'the same artist twice is one clue');
    assert.equal((await add({ gift: { title: 'Afterlight' } })).code, 400, 'a song needs its artist');
    assert.equal((await add({})).code, 400, 'an empty card is refused');
    const good = await add({ gift: { title: 'Afterlight', artist: 'Neon Heron' } });
    assert.equal(good.code, 201);
    const me = () => s.call<MeResponse>('GET', '/api/me', undefined, good.json.token);
    assert.equal((await me()).json.status.links.length, 0);
    // The song on Bea's connection card is one of Ana's top songs: a card names what the twins share. A city and its country count
    // once, so Bea's description of Ana needs this much to reach the bar for a card whose connection card is another one.
    const song = { title: 'Dime', artist: 'Trueno' };
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, self: { ...ANA.self, songs: ['Dime - Trueno'] }, claim: { gift: { title: 'Afterlight', artist: 'Neon Heron' } } }, good.json.token)).code, 200);
    assert.equal((await s.call('POST', '/api/entries', { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: ['Trueno', 'Kacey Musgraves'], song } } })).code, 201);
    const [link] = (await me()).json.status.links;
    assert.equal(link?.kind, 'inbound', 'the twin whose card describes this person still finds them');
  } finally {
    await s.close();
  }
});

test('API: a card can be saved without details; the chat needs no contact detail', async () => {
  const s = await startApi();
  try {
    const bare = { ...ANA, contact: '', self: { ...ANA.self, country: null, age: null } };
    const a = await s.call<CreateEntryResponse>('POST', '/api/entries', bare);
    assert.equal(a.code, 201, 'no contact, no country, no age');
    const ta = a.json.token;
    const stored = await s.call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.equal(stored.json.entry.contact, '');
    assert.equal(stored.json.entry.self.country, null);
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const link = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.ok(link, 'the other person still finds the bare card');

    // Being open to contact needs no contact detail: the chat is enough.
    const opened = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, ta);
    assert.equal(opened.code, 200);
    const seen = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.equal(seen?.them.open, true, 'Bea sees that Ana is open to be contacted');
    assert.equal(seen?.connected, false, 'not before Bea says yes too');
    await s.call('POST', '/api/me/verdict', { pair: link.pair, confirm: true, share: true }, tb);
    const both = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0];
    assert.equal(both?.connected, true);
    assert.ok((both?.bits ?? 0) > 20, 'the evidence travels along, as a number');
    assert.equal(both?.alias, 'Ana', 'the name appears once connected');
    assert.deepEqual(both?.together, ['Trueno', 'Kacey Musgraves'], 'and the artists both put on their own card');
    assert.equal(seen?.alias, null, 'but not before');
    assert.deepEqual(seen?.together, []);

    // A contact detail on the card is legacy: it changes nothing and is never shown.
    assert.equal((await s.call('PUT', '/api/me', { ...bare, contact: '@ana' }, ta)).code, 200);
    const closed = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json;
    assert.equal(JSON.stringify(closed).includes('@ana'), false);
    assert.equal(closed.status.links[0]?.connected, true);
  } finally {
    await s.close();
  }
});

// Una lives near Berlin. Xavi's Wrapped describes her loosely (city, age, star sign) and shows an artist pair, but Una
// herself gave almost nothing and Xavi's own details do not fit what Una's card says: too loose to be a connection.
const UNA = {
  alias: 'Una', contact: 'una@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'DE', age: 29, sign: 'pisces' },
  claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } },
};
const XAVI = {
  alias: 'Xavi-private-alias', contact: 'xavi-private@example.org', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'FR', place: { label: 'Lyon-private', lat: 45.76, lon: 4.84 }, age: 44, artists: ['Xavi Own Band'], songs: ['Xavi Own Song - Xavi Own Band'] },
  claim: {
    country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces',
    link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Xavi Genre', song: { title: 'Xavi Shared Song', artist: 'Neon Heron' } },
    gift: { title: 'Xavi Gift', artist: 'Neon Heron', plays: 321 },
  },
};
type Server = Awaited<ReturnType<typeof startApi>>;
const tryName = (s: Server, token: string, pair: string, answer: string) => s.call<CandidateResponse>('POST', '/api/me/candidate', { pair, answer }, token);

async function candidateSetup() {
  const s = await startApi();
  const tx = (await s.call<CreateEntryResponse>('POST', '/api/entries', XAVI)).json.token;
  const tu = (await s.call<CreateEntryResponse>('POST', '/api/entries', UNA)).json.token;
  const me = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json;
  return { s, tx, tu, me };
}

test('candidates: Una is offered Xavi\'s card with only the artist her own card names, never his private data or the other artist', async () => {
  const { s, tx, me } = await candidateSetup();
  try {
    assert.equal(me.status.links.length, 0);
    assert.equal(me.status.candidates.length, 1);
    const [c] = me.status.candidates;
    // Una typed Neon Heron first, Xavi Paper Orbit: the offer shows what she typed.
    assert.equal(c?.artist, 'Neon Heron');
    // Xavi's card names Berlin too; Una typed no place, so only what she typed and his card says the same about shows.
    assert.deepEqual(c?.card, { country: 'DE', place: null, age: 29, sign: 'pisces', listen: null, joined: null });
    // Without the pair id: it is random hex, and now and then contains "321" by chance.
    const shown = JSON.stringify(me.status.candidates, (key, value: unknown) => (key === 'pair' ? undefined : value));
    for (const secret of ['Paper Orbit', 'Xavi', 'xavi', 'Lyon', 'Berlin', 'Genre', '321', '"shared"', 'example.org']) assert.ok(!shown.includes(secret), `no ${secret} in the candidate`);
    // The rest of the response has nothing of Xavi either (Una's own card naturally names her own artists).
    assert.equal(JSON.stringify({ ...me.status, candidates: [] }).includes('Xavi'), false);
    // Xavi sees nothing of Una before she answers.
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links, []);
  } finally {
    await s.close();
  }
});

test('candidates: the right second artist confirms for Una, Xavi then sees her and the two-yes flow opens the chat', async () => {
  const { s, tx, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    assert.equal((await s.call('POST', '/api/me/candidate', { pair: 'x:y', answer: 'Neon Heron' }, tu)).code, 404, 'only offered cards can be claimed');
    assert.equal((await s.call('POST', '/api/me/candidate', { answer: 'Neon Heron' }, tu)).code, 400);
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, answer: 'Neon Heron' })).code, 401);

    const wrong = await tryName(s, tu, pair, 'Neon Heron');
    assert.equal(wrong.code, 200);
    assert.equal(wrong.json.correct, false);
    assert.equal(wrong.json.status.candidates.length, 1, 'a wrong answer changes nothing');

    const right = await tryName(s, tu, pair, ' paper orbit ');
    assert.equal(right.json.correct, true);
    assert.deepEqual(right.json.status.candidates, []);
    const link = right.json.status.links[0];
    assert.equal(link?.kind, 'inbound');
    assert.equal(link?.me.confirm, 1);

    const xavi = (await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links[0];
    assert.equal(xavi?.pair, pair);
    assert.equal(xavi?.them.confirm, 1, 'Xavi sees that she said "that is me"');
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tx);
    const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tu);
    assert.equal(done.json.status.links[0]?.connected, true);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links[0]?.connected, true);
  } finally {
    await s.close();
  }
});

// Twins are not necessarily mutual: Gus's Wrapped describes Olga, but Olga's own Wrapped describes somebody else, so the
// second artist on Gus's connection card is on no card of Olga's. What she can name is the song Gus was gifted from her
// own top tracks.
const OLGA = {
  alias: 'Olga', contact: '', lang: 'en', consent: { adult: true, store: true },
  // Her own top artists hold two of the artists on Gus's card: a connection card lists the artists the twins share. The city and its country
  // count once, so her details alone are a little short of the bar of two cards (20 bits) without them.
  self: { country: 'DE', place: { label: 'Berlin', lat: 52.4, lon: 13.1 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Neon Heron', 'Paper Orbit'] },
  claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: { title: 'Other Song', artist: 'Trueno' } } },
};
const GUS = {
  alias: 'Gus-private', contact: '', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'ES', age: 40 },
  claim: {
    country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 },
    link: { artists: ['Neon Heron', 'Paper Orbit'], shared: 7, genre: 'Indie', song: { title: 'Shared Song', artist: 'Paper Orbit' } },
    gift: { title: 'Afterlight', artist: 'Neon Heron', plays: 40 },
  },
};
async function oneWaySetup(send?: (m: Mail) => Promise<void>) {
  const s = await startApi(send ? { send } : {});
  const tg = (await s.call<CreateEntryResponse>('POST', '/api/entries', GUS)).json.token;
  const to = (await s.call<CreateEntryResponse>('POST', '/api/entries', OLGA)).json.token;
  const me = (await s.call<MeResponse>('GET', '/api/me', undefined, to)).json;
  return { s, tg, to, me };
}

test('one-way: Olga is told that a card describes her and is asked for the gifted song; Gus hears nothing until she answers it, and then both still have to say yes', async () => {
  const { s, tg, to, me } = await oneWaySetup();
  try {
    assert.equal(me.status.links.length, 0, 'a card with another connection card is not a connection');
    assert.equal(me.status.candidates.length, 1);
    const [c] = me.status.candidates;
    assert.equal(c?.ask, 'song');
    assert.equal(c?.artist, '');
    const shown = JSON.stringify(me.status.candidates, (key, value: unknown) => (key === 'pair' ? undefined : value));
    for (const secret of ['Afterlight', 'Neon Heron', 'Paper Orbit', 'Gus', 'Indie', 'Shared Song', '"shared"', 'plays', '40']) assert.ok(!shown.includes(secret), `no ${secret} in the offer`);
    const pair = c?.pair ?? '';
    const gus = (): Promise<MeResponse> => s.call<MeResponse>('GET', '/api/me', undefined, tg).then((r) => r.json);
    assert.deepEqual([(await gus()).status.links, (await gus()).status.candidates], [[], []], 'Gus is told nothing before the check is passed');

    // The hidden artist of the connection card is not the question here, and a wrong answer shows nothing.
    for (const wrong of ['Paper Orbit', 'Neon Heron', 'Other Song', 'Afterlight – Trueno']) {
      const r = await tryName(s, to, pair, wrong);
      assert.deepEqual([r.code, r.json.correct, r.json.status.candidates.length, r.json.status.links.length], [200, false, 1, 0], wrong);
    }
    assert.deepEqual([(await gus()).status.links, (await gus()).status.candidates], [[], []], 'wrong answers tell Gus nothing either');

    const right = await tryName(s, to, pair, ' afterlight ');
    assert.equal(right.json.correct, true);
    assert.deepEqual(right.json.status.candidates, []);
    assert.deepEqual([right.json.status.links[0]?.kind, right.json.status.links[0]?.me.confirm, right.json.status.links[0]?.connected], ['inbound', 1, false]);

    // Gus now sees that she said "that is me", and still has to say yes himself; the chat opens after both.
    const seen = (await gus()).status.links[0];
    assert.deepEqual([seen?.kind, seen?.them.confirm, seen?.me.confirm, seen?.connected, seen?.alias], ['outbound', 1, null, false, null]);
    assert.equal((await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tg)).json.status.links[0]?.connected, false, 'she has not said she is open to contact yet');
    const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, to);
    assert.equal(done.json.status.links[0]?.connected, true);
  } finally {
    await s.close();
  }
});

test('one-way: a twin who typed one artist of her own connection card is asked the artist her card shows, and a person without a card is never asked an artist nobody could name', async () => {
  const una = (artists: string[]) => ({ alias: 'Una', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists } } });
  const xavi = {
    alias: 'Xavi', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'FR', age: 44, artists: ['Xavi Own Band'] },
    claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7, genre: 'Indie' }, gift: { title: 'Xavi Gift', artist: 'Neon Heron', plays: 3 } },
  };
  for (const artists of [['Neon Heron', 'Paper Orbit'], ['Neon Heron', 'Papr Orbt'], ['Neon Heron']]) {
    const s = await startApi();
    try {
      await s.call('POST', '/api/entries', xavi);
      const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', una(artists))).json.token;
      const [c] = (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json.status.candidates;
      assert.deepEqual([c?.ask, c?.artist], ['artist', 'Neon Heron'], `her own card (${artists.join(', ')}) holds the answer`);
      assert.equal((await tryName(s, token, c?.pair ?? '', 'Xavi Gift')).json.correct, false, 'the gifted song is not what is asked');
      assert.equal((await tryName(s, token, c?.pair ?? '', 'paper orbit')).json.correct, true);
    } finally {
      await s.close();
    }
  }
  // Olga typed no connection card; Gus's card names one artist, so no question about its second artist can be answered.
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', { ...GUS, claim: { ...GUS.claim, link: { artists: ['Neon Heron'], shared: 7, genre: 'Indie' } } });
    const to = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...OLGA, claim: { ...OLGA.claim, link: { artists: [] } } })).json.token;
    const [c] = (await s.call<MeResponse>('GET', '/api/me', undefined, to)).json.status.candidates;
    assert.deepEqual([c?.ask, c?.artist], ['song', '']);
    assert.equal((await tryName(s, to, c?.pair ?? '', 'Neon Heron')).json.correct, false);
    assert.equal((await tryName(s, to, c?.pair ?? '', 'Afterlight')).json.correct, true);
  } finally {
    await s.close();
  }
});

test('one-way: the tries are the same five an hour as for every check question, and "not me" hides the card for good', async () => {
  const { s, to, me } = await oneWaySetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    const codes: number[] = [];
    for (const guess of ['Drake', 'Tití Me Preguntó', 'Blinding Lights', 'Houdini', 'Espresso', 'Afterlight']) codes.push((await tryName(s, to, pair, guess)).code);
    assert.deepEqual(codes, [200, 200, 200, 200, 200, 429], 'the sixth is refused even though it is right');
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, notMe: true }, to)).code, 200);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, to)).json.status.candidates, []);
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, answer: 'Afterlight' }, to)).code, 404, 'a card that is not offered cannot be claimed');
  } finally {
    await s.close();
  }
});

test('one-way: nobody is mailed about a card that only might describe them, and Gus is mailed once Olga has said that it is her', async () => {
  const sent: Mail[] = [];
  const { s, tg, to, me } = await oneWaySetup(async (m) => { sent.push(m); });
  try {
    const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
    for (const [token, email] of [[tg, 'gus@example.org'], [to, 'olga@example.org']] as const) {
      assert.equal((await s.call('PUT', '/api/me/email', { email }, token)).code, 200);
      await s.call('POST', '/api/mail', { code: codeOf(sent.at(-1)), action: 'ok' });
    }
    const before = sent.length;
    assert.equal(me.status.candidates.length, 1);
    await s.call('PUT', '/api/me', OLGA, to);
    assert.equal(sent.length, before, 'a possible twin of this kind gets no "someone fits your card" mail');
    const pair = me.status.candidates[0]?.pair ?? '';
    assert.equal((await tryName(s, to, pair, 'Afterlight')).json.correct, true);
    assert.equal(sent.length, before + 1);
    assert.equal(sent.at(-1)?.to, 'gus@example.org');
    assert.doesNotMatch(JSON.stringify(sent.at(-1)), /Olga|Afterlight|Berlin|Trueno/i, 'no card data in the mail');
  } finally {
    await s.close();
  }
});

test('candidates: wrong answers are rate limited, the right one does not get through afterwards', async () => {
  const { s, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    const codes: number[] = [];
    for (const guess of ['Drake', 'SZA', 'Feid', 'Karol G', 'Bad Bunny', 'Neon Heron']) codes.push((await tryName(s, tu, pair, guess)).code);
    assert.deepEqual(codes, [200, 200, 200, 200, 200, 429], 'five tries per hour, the sixth is refused even when it is right');
    const limited = await s.call<ErrorResponse>('POST', '/api/me/candidate', { pair, answer: 'Neon Heron' }, tu);
    assert.equal(limited.json.code, 'rate_limited');
    const after = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status;
    assert.equal(after.links.length, 0, 'nothing was confirmed');
    assert.equal(after.candidates.length, 1);
    // "Not me" is not a guess and still works.
    assert.equal((await s.call('POST', '/api/me/candidate', { pair, notMe: true }, tu)).code, 200);
  } finally {
    await s.close();
  }
});

test('candidates: "not me" hides the card for good, for both people', async () => {
  const { s, tx, tu, me } = await candidateSetup();
  try {
    const pair = me.status.candidates[0]?.pair ?? '';
    const res = await s.call<CandidateResponse>('POST', '/api/me/candidate', { pair, notMe: true }, tu);
    assert.equal(res.json.correct, false);
    assert.deepEqual(res.json.status.candidates, []);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates, []);
    assert.equal((await tryName(s, tu, pair, 'Neon Heron')).code, 404, 'it cannot be claimed afterwards either');
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.links, []);
    // A later change to the card does not bring it back.
    await s.call('PUT', '/api/me', UNA, tu);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates, []);
  } finally {
    await s.close();
  }
});

// People like you: cards whose twin searches find nothing, but whose owners share artists.
const hashOf = (token: string): string => createHash('sha256').update(token).digest('hex');
const other = (pair: string, id: string): string | undefined => pair.split(':').find((x) => x !== id);
const PERSON = (alias: string, extra: object = {}) => ({
  alias, contact: `@${alias.toLowerCase()}`, lang: 'en', consent: { adult: true, store: true }, visible: true,
  self: { country: 'DE', age: 30, artists: ['Shared Star', 'Common Band', `${alias} Solo`], genres: ['dream pop'] },
  claim: { country: 'NZ', place: { label: 'Auckland', lat: -36.85, lon: 174.76 }, age: 80, link: { artists: [`${alias} Twin One`, `${alias} Twin Two`] } },
  ...extra,
});
const listOf = (s: Server, token: string, query: object = {}) => s.call<PeopleResponse>('POST', '/api/me/people', query, token);
const pairOf = (r: PeopleResponse, alias: string): string => r.people.find((p) => p.alias === alias)?.pair ?? '';
const addPerson = async (s: Server, alias: string, extra: object = {}): Promise<string> => (await s.call<CreateEntryResponse>('POST', '/api/entries', PERSON(alias, extra))).json.token;

test('people: both directions, say hi, a private chat after two hellos, mail once, switching off and on', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const ta = await addPerson(s, 'Alma');
    const tb = await addPerson(s, 'Bruno', { email: 'bruno@example.org' });
    const tc = await addPerson(s, 'Cleo', { visible: false });
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1];
    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code, action: 'ok' })).json.state, 'ok');

    // 1. Only listed people are seen, and only listed people see.
    const a1 = (await listOf(s, ta)).json;
    assert.deepEqual([a1.visible, a1.total, a1.people.map((p) => p.alias)], [true, 1, ['Bruno']]);
    assert.deepEqual(a1.people[0]?.sharedArtists, ['Shared Star', 'Common Band']);
    assert.equal(JSON.stringify(a1).includes('@bruno'), false, 'contact details are never in the list');
    for (const query of [{}, { by: 'music' }, { q: 'a' }]) {
      const off = await listOf(s, tc, query);
      assert.equal(off.code, 200);
      assert.deepEqual([off.json.visible, off.json.total, off.json.hi, off.json.people, off.json.countries], [false, 2, 0, [], []]);
    }
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tc)).json.people, { visible: false, total: 2, hi: 0 });

    // 2. Cleo switches on and appears.
    assert.deepEqual((await s.call<VisibleResponse>('PUT', '/api/me/visible', { on: true }, tc)).json, { visible: true });
    assert.equal((await s.call('PUT', '/api/me/visible', { on: 'yes' }, tc)).code, 400);
    assert.deepEqual((await listOf(s, ta)).json.people.map((p) => p.alias).sort(), ['Bruno', 'Cleo']);

    // 3. Alma says hi to Bruno: Bruno sees it and gets one mail without card data.
    const pair = pairOf((await listOf(s, ta)).json, 'Bruno');
    const hi = await s.call<PeopleResponse>('POST', '/api/me/hello', { pair }, ta);
    assert.equal(hi.code, 200);
    assert.deepEqual(hi.json.people.find((p) => p.pair === pair)?.hi, { me: true, them: false });
    const b1 = (await listOf(s, tb)).json, alma = b1.people.find((p) => p.alias === 'Alma');
    assert.deepEqual([b1.people[0]?.alias, alma?.hi], ['Alma', { me: false, them: true }]);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.people, { visible: true, total: 2, hi: 1 });
    const hellos = (): Mail[] => sent.filter((m) => m.subject === 'Wrapped Audio Twin: Someone said hi');
    assert.equal(hellos().length, 1);
    assert.equal(hellos()[0]?.to, 'bruno@example.org');
    assert.match(hellos()[0]?.text ?? '', /twin\.example\/#\/people\n/);
    assert.doesNotMatch(JSON.stringify(hellos()[0]), /Alma|@alma|Shared Star|Common Band|dream pop/i, 'no card data in the mail');
    await s.call('POST', '/api/me/hello', { pair }, ta);
    assert.equal(hellos().length, 1, 'a second hi sends no second mail');

    // 4. Bruno says hi back: the same private chat as for twins opens for both, and Alma hears about it.
    const back = await s.call<PeopleResponse>('POST', '/api/me/hello', { pair }, tb);
    assert.deepEqual(back.json.people.find((p) => p.pair === pair)?.hi, { me: true, them: true });
    assert.deepEqual((await listOf(s, ta)).json.people.find((p) => p.pair === pair)?.hi, { me: true, them: true });
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.people.hi, 0);
    const mutuals = sent.filter((m) => m.subject === 'Wrapped Audio Twin: You both said hi');
    assert.equal(mutuals.length, 0, 'Alma has no confirmed address: no mail');
    const chatOf = (token: string) => s.call<MessagesResponse>('POST', '/api/me/chat', { pair }, token);
    assert.deepEqual((await chatOf(ta)).json, { messages: [], open: true });

    // 5. Alma switches off: gone from Bruno's list at once, without an error. The chat they share stays.
    await s.call('PUT', '/api/me/visible', { on: false }, ta);
    const b2 = await listOf(s, tb);
    assert.equal(b2.code, 200);
    assert.equal(JSON.stringify(b2.json).includes('Alma'), false);
    assert.equal((await listOf(s, ta)).json.visible, false);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.entry.visible, false);
    assert.equal((await chatOf(tb)).json.open, true);

    // 6. On again: the connection is back.
    await s.call('PUT', '/api/me/visible', { on: true }, ta);
    assert.deepEqual((await listOf(s, tb)).json.people.find((p) => p.pair === pair)?.hi, { me: true, them: true });
  } finally {
    await s.close();
  }
});

test('people: two hellos open the same chat as twins: messages, unread, the message list, block and report', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const ta = await addPerson(s, 'Greta', { email: 'greta@example.org' });
    const tb = await addPerson(s, 'Hugo');
    const tc = await addPerson(s, 'Ivo');
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1];
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    const pair = pairOf((await listOf(s, ta)).json, 'Hugo');
    const chat = (token: string, body?: string, p = pair) => s.call<MessagesResponse & ErrorResponse>('POST', '/api/me/chat', body === undefined ? { pair: p } : { pair: p, body }, token);

    // One hello is not a chat. Nobody else may read or write it either.
    await s.call('POST', '/api/me/hello', { pair }, tb);
    assert.deepEqual((await chat(ta)).json, { messages: [], open: false });
    assert.equal((await chat(tb, 'hi there')).json.open, false);
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.chats, []);
    await s.call('POST', '/api/me/hello', { pair }, ta);
    assert.deepEqual((await chat(tc)).json, { messages: [], open: false }, 'a third person sees nothing');
    assert.deepEqual((await chat(tc, 'let me in')).json, { messages: [], open: false });

    // Two hellos: the chat is open, with the same rules as the twin chat (text only).
    assert.equal((await chat(tb, 'Hey Greta, Shared Star fan here')).json.messages.length, 1);
    assert.equal((await chat(tb, 'write me at @hugo')).code, 400, 'handles stay out');
    const asked = await chat(ta);
    assert.deepEqual(asked.json.messages.map((m) => [m.mine, m.body]), [[false, 'Hey Greta, Shared Star fan here']]);

    // The message list names both kinds of chat. Unread counts the messages the person has not opened.
    const hugo = await s.call<MeResponse>('GET', '/api/me', undefined, tb);
    assert.deepEqual(hugo.json.chats.map((c) => [c.kind, c.alias, c.unread, c.shared, c.last?.mine, c.last?.body]), [['person', 'Greta', 0, ['Shared Star', 'Common Band'], true, 'Hey Greta, Shared Star fan here']]);
    assert.equal(sent.filter((m) => m.subject === 'Wrapped Audio Twin: You have a new message').length, 1, 'Greta gets one mail for the new message');
    assert.match(sent.at(-1)?.text ?? '', /\/#\/messages/);
    const unread = async (): Promise<number> => (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.chats[0]?.unread ?? -1;
    await chat(tb, 'Are you around?');
    assert.equal(await unread(), 1, 'the first message was read above, this one was not');
    await chat(tb, 'Hello?');
    assert.equal(await unread(), 2);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.unread[pair], 2);
    await chat(ta);
    assert.equal(await unread(), 0);

    // Block and report work on this chat as on a twin chat: it ends for both, for good, and a report keeps a copy.
    assert.equal((await s.call('POST', '/api/me/block', { pair: 'someone:else', report: false }, ta)).code, 404);
    assert.equal((await s.call('POST', '/api/me/block', { pair, report: true }, tc)).code, 404, 'a third person cannot end it');
    assert.equal((await s.call('POST', '/api/me/block', { pair, report: true }, ta)).code, 200);
    assert.deepEqual((await chat(ta)).json, { messages: [], open: false });
    assert.deepEqual((await chat(tb)).json, { messages: [], open: false });
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.chats, []);
    assert.equal(JSON.stringify((await listOf(s, tb)).json).includes('Greta'), false, 'and they never see each other again');
    assert.equal((await s.store.messages(pair)).length, 0);
  } finally {
    await s.close();
  }
});

test('people: rows by reason, a first look for someone who is not listed yet, and "this could be you"', async () => {
  const s = await startApi();
  try {
    const tm = await addPerson(s, 'Mona', { visible: false, self: { ...PERSON('Mona').self, artists: ['Shared Star', 'Common Band', 'Other One'], age: 31 } });
    await addPerson(s, 'Nils', { self: { ...PERSON('Nils').self, artists: ['Shared Star', 'Nils Solo'], age: 30 } });
    await addPerson(s, 'Olga', { self: { ...PERSON('Olga').self, artists: ['Common Band', 'Olga Solo'], age: 40, country: 'FR' } });
    await addPerson(s, 'Pia', { self: { ...PERSON('Pia').self, artists: ['Shared Star', 'Pia Solo'], age: 32 } });

    // Not listed: a first look at up to three people, with name, photo and the artists you share, and nothing else.
    const off = (await listOf(s, tm)).json;
    assert.deepEqual([off.visible, off.people], [false, []]);
    assert.deepEqual(off.teaser?.map((p) => [p.alias, p.age, p.place, p.country, p.reasons, p.hi]).sort(), [['Nils', null, null, null, [], { me: false, them: false }], ['Olga', null, null, null, [], { me: false, them: false }], ['Pia', null, null, null, [], { me: false, them: false }]]);
    assert.deepEqual(off.teaser?.find((p) => p.alias === 'Nils')?.sharedArtists, ['Shared Star']);
    assert.equal((await s.call('POST', '/api/me/profile', { pair: off.teaser?.[0]?.pair }, tm)).code, 404, 'a first look is no profile');
    assert.equal((await s.call('POST', '/api/me/hello', { pair: off.teaser?.[0]?.pair }, tm)).code, 404, 'and no hello');

    // Switching on turns that into rows. The artist most people share comes first and names itself.
    await s.call('PUT', '/api/me/visible', { on: true }, tm);
    const rows = (await listOf(s, tm, { rows: true })).json;
    assert.equal(rows.teaser, undefined);
    assert.deepEqual(rows.people, []);
    const named = rows.groups?.map((g) => [g.kind, g.artist ?? '', g.people.map((p) => p.alias).sort()]);
    assert.deepEqual(named?.slice(0, 2), [['artist', 'Shared Star', ['Nils', 'Pia']], ['artist', 'Common Band', ['Olga']]]);
    assert.deepEqual(named?.find(([kind]) => kind === 'age'), ['age', '', ['Nils', 'Pia']], 'within two years of 31');
    assert.equal((await listOf(s, tm, { rows: 'yes' })).code, 400);

    // Someone who said hi to Mona comes first, once.
    const tn = (await s.call<CreateEntryResponse>('POST', '/api/entries', PERSON('Quinn'))).json.token;
    const quinn = pairOf((await listOf(s, tn)).json, 'Mona');
    await s.call('POST', '/api/me/hello', { pair: quinn }, tn);
    const first = (await listOf(s, tm, { rows: true })).json.groups?.[0];
    assert.deepEqual([first?.kind, first?.people.map((p) => p.alias)], ['hi', ['Quinn']]);
    assert.equal(rows.groups?.flatMap((g) => g.people).filter((p) => p.alias === 'Quinn').length, 0);
    assert.equal((await listOf(s, tm, { rows: true })).json.groups?.slice(1).flatMap((g) => g.people).some((p) => p.alias === 'Quinn'), false);
  } finally {
    await s.close();
  }
});

test('people: what it refuses', async () => {
  const s = await startApi();
  try {
    const td = await addPerson(s, 'Dora', { contact: '' });
    const te = await addPerson(s, 'Emil');
    const tf = await addPerson(s, 'Fritz');
    const de = pairOf((await listOf(s, td)).json, 'Emil');
    const fe = pairOf((await listOf(s, tf)).json, 'Emil');

    // No contact detail is needed to say hi.
    assert.equal((await s.call('POST', '/api/me/hello', { pair: de }, td)).code, 200);

    const foreign = await s.call<ErrorResponse>('POST', '/api/me/hello', { pair: 'someone:else' }, tf);
    assert.deepEqual([foreign.code, foreign.json.code], [404, 'link_gone']);
    for (const body of [{}, { pair: 1 }, { pair: fe, hide: false }, { pair: 'x'.repeat(201) }]) assert.equal((await s.call('POST', '/api/me/hello', body, tf)).code, 400);
    for (const query of [{ q: 'x'.repeat(81) }, { q: 5 }, { by: 'x' }, { offset: 201 }, { offset: -1 }, { offset: 1.5 }, { country: 'de' }]) {
      const bad = await s.call<ErrorResponse>('POST', '/api/me/people', query, tf);
      assert.deepEqual([bad.code, bad.json.code], [400, 'invalid'], JSON.stringify(query));
    }
    assert.equal((await listOf(s, tf, { q: '(.*)[' })).code, 200, 'regex characters are plain text');

    // With the own switch off, nobody can be greeted or hidden.
    await s.call('PUT', '/api/me/visible', { on: false }, tf);
    for (const body of [{ pair: fe }, { pair: fe, hide: true }]) assert.equal((await s.call<ErrorResponse>('POST', '/api/me/hello', body, tf)).json.code, 'link_gone');
    await s.call('PUT', '/api/me/visible', { on: true }, tf);

    // A card deleted while it is on someone's screen.
    await s.call('DELETE', '/api/me', undefined, te);
    const gone = await s.call<ErrorResponse>('POST', '/api/me/hello', { pair: fe }, tf);
    assert.deepEqual([gone.code, gone.json.code], [404, 'link_gone']);
    const after = await listOf(s, tf);
    assert.deepEqual([after.code, after.json.people.map((p) => p.alias)], [200, ['Dora']]);

    // Hide: both lose each other for good.
    const fd = pairOf(after.json, 'Dora');
    assert.equal((await s.call<PeopleResponse>('POST', '/api/me/hello', { pair: fd, hide: true }, tf)).json.total, 0);
    assert.equal((await listOf(s, td)).json.total, 0);
    assert.equal((await s.call('POST', '/api/me/hello', { pair: fd }, tf)).code, 404);
  } finally {
    await s.close();
  }
});

test('people: at most 30 hellos per hour, and twins are never listed', async () => {
  const s = await startApi();
  try {
    const ti = await addPerson(s, 'Ines');
    await addPerson(s, 'Jonas');
    const pair = pairOf((await listOf(s, ti)).json, 'Jonas');
    for (let i = 0; i < 30; i++) assert.equal((await s.call('POST', '/api/me/hello', { pair }, ti)).code, 200);
    const limited = await s.call<ErrorResponse>('POST', '/api/me/hello', { pair }, ti);
    assert.deepEqual([limited.code, limited.json.code], [429, 'rate_limited']);

    // Ana and Bea are each other's twin and share artists: the twin search shows them, the people list does not.
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, visible: true })).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...BEA, visible: true })).json.token;
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links.length, 1);
    for (const t of [ta, tb]) assert.equal(JSON.stringify((await listOf(s, t)).json.people).match(/"alias":"(Ana|Bea)"/), null);
  } finally {
    await s.close();
  }
});

test('people: a profile shows more of the card under the same rules, and one\'s own shows what others see', async () => {
  const s = await startApi();
  try {
    const tk = await addPerson(s, 'Kira', { bio: 'Night bus playlists', email: 'kira@example.org', self: { ...PERSON('Kira').self, genres: ['dream pop', 'shoegaze'], joined: { y: 2015, m: 4 } } });
    const tl = await addPerson(s, 'Lou');
    const pair = pairOf((await listOf(s, tl)).json, 'Kira');
    const p = await s.call<PersonProfile>('POST', '/api/me/profile', { pair }, tl);
    assert.equal(p.code, 200);
    assert.deepEqual([p.json.alias, p.json.bio, p.json.genres, p.json.joined, p.json.artistsShared], ['Kira', 'Night bus playlists', ['dream pop', 'shoegaze'], { y: 2015, m: 4 }, 2]);
    assert.deepEqual(p.json.artists.slice(0, 2), ['Shared Star', 'Common Band']);
    const text = JSON.stringify(p.json);
    for (const hidden of ['@kira', 'kira@example.org', '"lat"', '"lon"', 'Kira Twin Two', '174.76']) assert.equal(text.includes(hidden), false, hidden);
    assert.deepEqual(p.json.twin, { artist: 'Kira Twin One' }, 'who Kira is looking for: the first connection artist, never the twin\'s facts beside her own');
    for (const hidden of ['NZ', 'Auckland']) assert.equal(text.includes(hidden), false, hidden);
    // Own profile: exactly what others see, nothing "in common".
    const own = await s.call<PersonProfile>('POST', '/api/me/profile', {}, tk);
    assert.deepEqual([own.json.alias, own.json.bio, own.json.reasons, own.json.twinFits], ['Kira', 'Night bus playlists', [], false]);
    // Refused like a hello.
    for (const body of [{ pair: 'someone:else' }, { pair: pair.split(':').reverse().join(':') }]) assert.equal((await s.call<ErrorResponse>('POST', '/api/me/profile', body, tl)).json.code, 'link_gone');
    assert.equal((await s.call('POST', '/api/me/profile', { pair: 7 }, tl)).code, 400);
    await s.call('PUT', '/api/me/visible', { on: false }, tk);
    assert.equal((await s.call('POST', '/api/me/profile', { pair }, tl)).code, 404, 'switched off: gone');
    assert.equal((await s.call('POST', '/api/me/profile', {}, tk)).code, 404, 'and not shown as one\'s own either');
    await s.call('PUT', '/api/me/visible', { on: true }, tk);
    await s.call('POST', '/api/me/hello', { pair, hide: true }, tk);
    assert.equal((await s.call('POST', '/api/me/profile', { pair }, tl)).code, 404, 'hidden: gone');
  } finally {
    await s.close();
  }
});

test('people: a pair one\'s own twin search claims cannot be greeted or opened until the other one says hi; the other side\'s search is not told by either', async () => {
  const mails: Mail[] = [];
  const s = await startApi({ send: async (m: Mail) => { mails.push(m); } });
  try {
    // Una is offered Xavi's card as a possible twin. Xavi's own search does not show Una.
    const tx = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...XAVI, visible: true })).json.token;
    const tu = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, visible: true, email: 'una@example.org' })).json.token;
    await s.call('POST', '/api/mail', { code: /[?&]c=([A-Za-z0-9_-]+)/.exec(mails.at(-1)?.text ?? '')?.[1] ?? '', action: 'ok' });
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates[0]?.pair ?? '';
    assert.ok(pair);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tx)).json.status.candidates.length, 0);
    for (const [path, body] of [['/api/me/hello', { pair }], ['/api/me/profile', { pair }]] as const) {
      const r = await s.call<ErrorResponse>('POST', path, body, tu);
      assert.deepEqual([r.code, r.json.code], [404, 'link_gone'], `${path}: Una's own search holds the pair`);
    }
    assert.equal((await s.call<PeopleResponse>('POST', '/api/me/people', {}, tu)).json.people.some((p) => p.pair === pair), false);
    // Whether Una's search shows Xavi's card turns on the hidden artist of both cards. Refusing Xavi would tell him his
    // card's artist was right, so he is answered like for anyone listed. His hello reaches Una like any other: she is
    // mailed, sees him with it in her list, can open him and say hi back.
    const before = mails.length;
    assert.equal((await s.call('POST', '/api/me/profile', { pair }, tx)).code, 200);
    assert.equal((await s.call('POST', '/api/me/hello', { pair }, tx)).code, 200);
    assert.deepEqual(mails.slice(before).map((m) => m.to), ['una@example.org'], 'a hello is never a dead letter');
    assert.equal((await s.call<PeopleResponse>('POST', '/api/me/people', {}, tu)).json.people.find((p) => p.pair === pair)?.hi.them, true);
    assert.equal((await s.call('POST', '/api/me/profile', { pair }, tu)).code, 200);
    assert.equal((await s.call('POST', '/api/me/hello', { pair }, tu)).code, 200);
  } finally {
    await s.close();
  }
});

test('Chat: only between connected twins, text only, limited, gone on block or deletion', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    const chat = (token: string, body?: string) => s.call<MessagesResponse>('POST', '/api/me/chat', { pair, ...(body === undefined ? {} : { body }) }, token);

    assert.equal((await chat(ta)).json.open, false, 'found is not connected');
    assert.equal((await chat(ta, 'hi')).json.messages.length, 0, 'nothing is stored before both are open');
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);

    const sent = await chat(ta, 'ok be honest, which Trueno track gets you');
    assert.equal(sent.code, 200);
    assert.equal(sent.json.open, true);
    assert.equal(sent.json.messages[0]?.mine, true);
    assert.equal(sent.json.messages[0]?.seen, false);
    const refused = await s.call<ErrorResponse>('POST', '/api/me/chat', { pair, body: 'insta @ana_x' }, ta);
    assert.equal(refused.code, 400);
    assert.equal(refused.json.code, 'invalid');
    const foreign = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair: 'some:one', body: 'hi' }, ta);
    assert.deepEqual([foreign.code, foreign.json.open, foreign.json.messages.length], [200, false, 0], 'someone else\'s pair: nothing, and nothing stored');
    const [x, y] = pair.split(':');
    const flipped = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair: `${y}:${x}`, body: 'hi' }, ta);
    assert.equal(flipped.json.open, false, 'the same two ids in the other order are not a pair');

    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.unread, { [pair]: 1 });
    const read = await chat(tb);
    assert.equal(read.json.messages[0]?.mine, false);
    assert.equal(read.json.messages[0]?.body, 'ok be honest, which Trueno track gets you');
    assert.deepEqual((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.unread, {}, 'opening the chat reads it');
    assert.equal((await chat(ta)).json.messages[0]?.seen, true, 'the sender sees that it was read');

    // Two tabs send at once: both arrive, in server order, nothing twice.
    await Promise.all([chat(tb, 'one'), chat(tb, 'two')]);
    const all = (await chat(ta)).json.messages;
    assert.equal(all.length, 3);
    assert.equal(new Set(all.map((m) => m.id)).size, 3);
    assert.ok(all.every((m, i) => i === 0 || m.at >= (all[i - 1]?.at ?? 0)));

    // Taking back "open to be contacted" closes the chat for both and deletes it.
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: false }, tb);
    const closed = await chat(ta);
    assert.equal(closed.json.open, false);
    assert.equal(closed.json.messages.length, 0);
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal((await chat(ta)).json.messages.length, 0, 'reopening starts empty');

    for (let i = 0; i < 29; i++) await chat(ta, `m${i}`);
    const limited = await s.call<ErrorResponse>('POST', '/api/me/chat', { pair, body: 'one more' }, ta);
    assert.equal(limited.code, 429);

    // Block & report: the chat ends for both; the other side no longer sees the connection at all.
    const blocked = await s.call<VerdictResponse>('POST', '/api/me/block', { pair, report: true }, tb);
    assert.equal(blocked.code, 200);
    assert.equal(blocked.json.status.links.length, 0);
    assert.equal((await chat(ta)).json.open, false);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links.length, 0);
  } finally {
    await s.close();
  }
});

test('Chat: when one card is deleted the other side learns the chat ended, never an error', async () => {
  const s = await startApi();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('POST', '/api/me/chat', { pair, body: 'hi' }, ta);
    await s.call('DELETE', '/api/me', undefined, tb);
    const gone = await s.call<MessagesResponse>('POST', '/api/me/chat', { pair }, ta);
    assert.equal(gone.code, 200);
    assert.equal(gone.json.open, false);
  } finally {
    await s.close();
  }
});

test('Chat mail: "your twin wrote" at most once per window, never the message itself', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'ana@example.org' })).json.token;
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1] ?? '';
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    const before = sent.length;
    await s.call('POST', '/api/me/chat', { pair, body: 'secret words about Trueno' }, tb);
    await s.call('POST', '/api/me/chat', { pair, body: 'and more' }, tb);
    const mails = sent.slice(before);
    assert.equal(mails.length, 1);
    assert.match(mails[0]?.subject ?? '', /Du hast eine neue Nachricht/);
    assert.doesNotMatch(JSON.stringify(mails), /secret|Trueno|Bea/);
  } finally {
    await s.close();
  }
});

test('Report: the operator hears about it, without a word of the chat', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('POST', '/api/me/chat', { pair, body: 'something creepy about Trueno' }, ta);
    await s.call('POST', '/api/me/block', { pair, report: false }, tb);
    assert.equal(sent.length, 0, 'blocking alone tells nobody');
    // Reporting a connection without a chat tells nobody either: there is nothing to review.
    const s3 = await startApi({ send: async (m) => { sent.push(m); } });
    try {
      const ya = (await s3.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
      await s3.call<CreateEntryResponse>('POST', '/api/entries', BEA);
      const p3 = (await s3.call<MeResponse>('GET', '/api/me', undefined, ya)).json.status.links[0]?.pair ?? '';
      assert.equal((await s3.call('POST', '/api/me/block', { pair: p3, report: true }, ya)).code, 200, 'still blocks');
      assert.equal(sent.length, 0);
    } finally {
      await s3.close();
    }
    // A second pair to report: block ends the first one for good.
    const s2 = await startApi({ send: async (m) => { sent.push(m); } });
    try {
      const xa = (await s2.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
      const xb = (await s2.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
      const p2 = (await s2.call<MeResponse>('GET', '/api/me', undefined, xa)).json.status.links[0]?.pair ?? '';
      for (const t of [xa, xb]) await s2.call('POST', '/api/me/verdict', { pair: p2, confirm: true, share: true }, t);
      await s2.call('POST', '/api/me/chat', { pair: p2, body: 'something creepy about Trueno' }, xa);
      await s2.call('POST', '/api/me/block', { pair: p2, report: true }, xb);
      assert.equal(sent.length, 1);
      assert.equal(sent[0]?.to, 'hallo@wrappedaudiotwin.com');
      assert.doesNotMatch(JSON.stringify(sent[0]), /creepy|Trueno|Ana|Bea/);
    } finally {
      await s2.close();
    }
  } finally {
    await s.close();
  }
});

// Whole, if tiny, images: the server walks the container, so the bytes have to be well formed. `pad` grows the data.
const WEBP = (pad: number): string => {
  const body = Buffer.concat([Buffer.from('WEBPVP8 '), Buffer.from([pad & 255, (pad >> 8) & 255, 0, 0]), Buffer.alloc(pad, 1), Buffer.alloc(pad % 2)]);
  const head = Buffer.alloc(8);
  head.write('RIFF');
  head.writeUInt32LE(body.length, 4);
  return `data:image/webp;base64,${Buffer.concat([head, body]).toString('base64')}`;
};
const JPEG = (pad: number): string => `data:image/jpeg;base64,${Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xc0, 0, 11, 8, 0, 8, 0, 8, 1, 1, 0x11, 0, 0xff, 0xda, 0, 8, 1, 1, 0, 0, 0x3f, 0]), Buffer.alloc(pad, 0x55), Buffer.from([0xff, 0xd9]),
]).toString('base64')}`;

test('people: a profile photo is checked, shown only to people who may see the person, and gone with the card', async () => {
  const s = await startApi();
  try {
    const tm = await addPerson(s, 'Mona');
    const tn = await addPerson(s, 'Nils');
    const thumb = WEBP(300), full = WEBP(3000);
    for (const body of [
      { thumb, full: full.replace('image/webp', 'image/png') },
      { thumb: thumb.replace('webp', 'gif'), full },
      { thumb: WEBP(4000), full },
      { thumb, full: WEBP(17_000) },
      { thumb, full: `${full.slice(0, -4)}!!!!` },
      { thumb, full: `data:image/webp;base64,${Buffer.from('not an image at all, just text').toString('base64')}` },
      { thumb: JPEG(300).replace('image/jpeg', 'image/webp'), full },
      { thumb, full: 42 },
      {},
    ]) {
      const r = await s.call<ErrorResponse>('PUT', '/api/me/photo', body, tm);
      assert.deepEqual([r.code, r.json.code], [400, 'invalid'], JSON.stringify(body).slice(0, 80));
    }
    assert.equal((await s.call('PUT', '/api/me/photo', { thumb, full }, tm)).code, 200);
    assert.equal((await s.call('PUT', '/api/me/photo', { thumb: JPEG(300), full: JPEG(3000) }, tn)).code, 200, 'JPEG too');

    // The thumbnail in the list, the full image on the profile, nowhere else.
    const pair = pairOf((await listOf(s, tn)).json, 'Mona');
    assert.equal((await listOf(s, tn)).json.people.find((p) => p.pair === pair)?.photo, thumb);
    assert.equal((await s.call<PersonProfile>('POST', '/api/me/profile', { pair }, tn)).json.photo, full);
    assert.equal((await s.call<PersonProfile>('POST', '/api/me/profile', {}, tm)).json.photo, full, 'one\'s own');
    assert.equal(JSON.stringify((await s.call('GET', '/api/pulse')).json).includes('base64'), false);
    assert.equal(JSON.stringify((await s.call('GET', '/api/me', undefined, tn)).json).includes('base64'), false);

    // Switched off: gone for others at once.
    await s.call('PUT', '/api/me/visible', { on: false }, tm);
    assert.equal(JSON.stringify((await listOf(s, tn)).json).includes(thumb), false);
    await s.call('PUT', '/api/me/visible', { on: true }, tm);
    assert.equal(JSON.stringify((await listOf(s, tn)).json).includes(thumb), true);

    // Removed, and gone with the card.
    assert.equal((await s.call('DELETE', '/api/me/photo', undefined, tm)).code, 200);
    assert.equal((await listOf(s, tn)).json.people.find((p) => p.pair === pair)?.photo, null);
    await s.call('PUT', '/api/me/photo', { thumb, full }, tm);
    await s.call('DELETE', '/api/me', undefined, tm);
    assert.equal(await s.store.photo(other(pair, (await s.store.idByToken(hashOf(tn))) ?? '') ?? ''), null);
    for (let i = 0; i < 19; i++) await s.call('PUT', '/api/me/photo', { thumb: JPEG(300), full: JPEG(3000) }, tn);
    assert.equal((await s.call<ErrorResponse>('PUT', '/api/me/photo', { thumb: JPEG(300), full: JPEG(3000) }, tn)).json.code, 'rate_limited', '20 per hour');
  } finally {
    await s.close();
  }
});

test('people: reporting hides both ways and keeps a note for review', async () => {
  const s = await startApi();
  try {
    const to = await addPerson(s, 'Olga');
    const tp = await addPerson(s, 'Pim');
    const pair = pairOf((await listOf(s, to)).json, 'Pim');
    assert.equal((await s.call('POST', '/api/me/hello', { pair, report: 'spam' }, to)).code, 400);
    const r = await s.call<PeopleResponse>('POST', '/api/me/hello', { pair, report: 'photo' }, to);
    assert.deepEqual([r.code, r.json.total], [200, 0]);
    assert.equal((await listOf(s, tp)).json.total, 0, 'both ways');
    const olga = (await s.store.idByToken(hashOf(to))) ?? '';
    assert.deepEqual(await s.store.flags(olga), [{ pair, reporter: olga, reason: 'photo' }]);
  } finally {
    await s.close();
  }
});

test('people: the eleventh report of a day is refused with the day limit, so the page can say "tomorrow" and not "in an hour"', async () => {
  const s = await startApi();
  try {
    const to = await addPerson(s, 'Olga');
    await addPerson(s, 'Pim');
    const pair = pairOf((await listOf(s, to)).json, 'Pim');
    // Every report counts, also one for someone already hidden: ten pass the limit.
    for (let i = 0; i < 10; i += 1) assert.notEqual((await s.call('POST', '/api/me/hello', { pair, report: 'profile' }, to)).code, 429);
    const refused = await s.call<ErrorResponse>('POST', '/api/me/hello', { pair, report: 'profile' }, to);
    assert.deepEqual([refused.code, refused.json.code], [429, 'rate_limited_day']);
  } finally {
    await s.close();
  }
});

test('people: when the second person says hi back, only the first gets one "you both said hi" mail', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const tq = await addPerson(s, 'Quinn', { email: 'quinn@example.org' });
    const tr = await addPerson(s, 'Rosa', { email: 'rosa@example.org' });
    for (const m of [...sent]) {
      const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(m.text)?.[1];
      assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code, action: 'ok' })).json.state, 'ok');
    }
    const pair = pairOf((await listOf(s, tq)).json, 'Rosa');
    const mutual = (): Mail[] => sent.filter((m) => m.subject === 'Wrapped Audio Twin: You both said hi');
    await s.call('POST', '/api/me/hello', { pair }, tq);
    assert.equal(mutual().length, 0, 'one hello is not mutual');
    await s.call('POST', '/api/me/hello', { pair }, tr);
    await s.call('POST', '/api/me/hello', { pair }, tr);
    await s.call('POST', '/api/me/hello', { pair }, tq);
    assert.deepEqual(mutual().map((m) => m.to), ['quinn@example.org'], 'once, to the one who said hi first');
    assert.doesNotMatch(`${mutual()[0]?.subject} ${mutual()[0]?.text}`, /Quinn|Rosa|@quinn|@rosa|Shared Star|Common Band/i, 'no card data in the mail');
    assert.equal(sent.filter((m) => m.to === 'rosa@example.org' && /hi/i.test(m.subject)).length, 1, 'Rosa only got the first hello');
  } finally {
    await s.close();
  }
});

test('people: a photo reported by three people whose cards are a day old is hidden from everyone', async () => {
  const s = await startApi();
  try {
    const to = await addPerson(s, 'Owen');
    const viewers = [await addPerson(s, 'Vera'), await addPerson(s, 'Walt'), await addPerson(s, 'Xena'), await addPerson(s, 'Yuri')];
    const thumb = WEBP(300), full = WEBP(3000);
    await s.call('PUT', '/api/me/photo', { thumb, full }, to);
    const yuri = viewers[3] ?? '';
    const owenFor = async (t: string): Promise<Person | undefined> => (await listOf(s, t)).json.people.find((p) => p.alias === 'Owen');
    const report = async (t: string): Promise<void> => { await s.call('POST', '/api/me/hello', { pair: (await owenFor(t))?.pair, report: 'photo' }, t); };
    await report(viewers[0] ?? '');
    await report(viewers[1] ?? '');
    assert.equal((await owenFor(yuri))?.photo, thumb, 'two reports: still shown');
    await report(viewers[2] ?? '');
    assert.equal((await owenFor(yuri))?.photo, thumb, 'three cards from this minute count for nothing (test/abuse.test.ts)');
    // The same three, once their cards are a day old: the store takes the time of a report as an argument.
    const pair = (await owenFor(yuri))?.pair ?? '';
    for (const [id, e] of (await s.store.sync()).entries) if (['Vera', 'Walt', 'Xena'].includes(e.alias ?? '')) await s.store.flag(pair, id, 'photo', Date.now() + 2 * 86_400_000);
    const owen = await owenFor(yuri);
    assert.equal(owen?.photo, null, 'three different people: hidden in the list');
    assert.equal((await s.call<PersonProfile>('POST', '/api/me/profile', { pair: owen?.pair }, yuri)).json.photo, null, 'and on the profile');
    const own = (await s.call<PersonProfile>('POST', '/api/me/profile', {}, to)).json;
    assert.deepEqual([own.photo, own.photoHidden], [null, true], 'the owner sees why');
    // A new upload shows again: the reports of the old photo stop counting (test/store.test.ts, with times it can set).
  } finally {
    await s.close();
  }
});

test('Confirming an address after connecting sends no late "someone fits your card"', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair ?? '';
    for (const t of [ta, tb]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    await s.call('PUT', '/api/me/email', { email: 'ana@example.org' }, ta);
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? '';
    const before = sent.length;
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    assert.equal(sent.length, before, 'no match mail for a pair that is already connected');
    await s.call('POST', '/api/me/chat', { pair, body: 'hi' }, tb);
    assert.equal(sent.length, before + 1, 'but a new message is told');
  } finally {
    await s.close();
  }
});

test('the key cookie: set with a new card and on every use, cleared when the card is deleted or the key is wrong, never elsewhere', async () => {
  const s = await startApi();
  try {
    const made = await s.call<CreateEntryResponse>('POST', '/api/entries', ANA);
    const key = made.json.token;
    const set = made.headers.get('set-cookie') ?? '';
    assert.match(set, new RegExp(`^wat_key=${key}; Path=/; Max-Age=34560000; SameSite=Lax`));
    assert.match((await s.call('GET', '/api/me', undefined, key)).headers.get('set-cookie') ?? '', new RegExp(`^wat_key=${key};`));
    assert.equal((await s.call('GET', '/api/pulse')).headers.get('set-cookie'), null, 'the public counter never carries a key');
    assert.match((await s.call('GET', '/api/me', undefined, 'x'.repeat(43))).headers.get('set-cookie') ?? '', /^wat_key=; Path=\/; Max-Age=0;/);
    assert.match((await s.call('DELETE', '/api/me', undefined, key)).headers.get('set-cookie') ?? '', /^wat_key=; Path=\/; Max-Age=0;/);
  } finally {
    await s.close();
  }
});

test('where: hands the connection\'s country back to the caller only, never cached, and nothing else', async () => {
  const s = await startApi();
  try {
    const ask = async (h: Record<string, string>) => { const r = await fetch(`${s.base}/api/where`, { headers: h }); return { json: (await r.json()) as { country: string | null }, cache: r.headers.get('cache-control') }; };
    assert.deepEqual(await ask({ 'x-vercel-ip-country': 'PE' }), { json: { country: 'PE' }, cache: 'no-store' });
    assert.deepEqual((await ask({ 'x-vercel-ip-country': '<b>' })).json, { country: null });
    assert.deepEqual((await ask({})).json, { country: null });
  } finally {
    await s.close();
  }
});

// A possible twin is a card that might describe someone but is too loose to be a connection. It is offered on the
// page with a check question; the person with a confirmed address is also told once that something waits.
test('Email: a later card that makes someone a possible twin is told once, with no card detail, and not when the cards disagree', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  try {
    const tu = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...UNA, email: 'una@example.org' })).json.token;
    await s.call('POST', '/api/mail', { code: codeOf(sent[0]), action: 'ok' });
    assert.equal(sent.length, 1, 'only the confirmation so far');

    // Another pair of artists on the connection card: nobody is a candidate, nothing to tell.
    await s.call('POST', '/api/entries', { ...XAVI, claim: { ...XAVI.claim, link: { artists: ['Other One', 'Other Two'] } } });
    assert.equal(sent.length, 1, 'a card whose connection card disagrees is not worth a mail');

    const tx = (await s.call<CreateEntryResponse>('POST', '/api/entries', XAVI)).json.token;
    const me = (await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json;
    assert.equal(me.status.links.length, 0, 'not a connection, only a possible twin');
    assert.equal(me.status.candidates.length, 1);
    assert.equal(sent.length, 2, 'Una is told that something fits her card');
    assert.equal(sent[1]?.to, 'una@example.org');
    assert.match(sent[1]?.subject ?? '', /Someone fits your card/);
    assert.doesNotMatch(JSON.stringify(sent[1]), /Xavi|Neon Heron|Paper Orbit|Lyon|Berlin|Genre|\b321\b/, 'no card detail in the mail');

    await s.call('PUT', '/api/me', XAVI, tx);
    assert.equal(sent.length, 2, 'once per pair: saving again tells nothing new');

    // A second possible twin on the same day: it waits on the page, but cards made to fit someone cannot fill the inbox.
    // Another person: a card of the same person (the same twin and own details) would be told once, not twice.
    await s.call('POST', '/api/entries', { ...XAVI, alias: 'Xavi again', self: { ...XAVI.self, age: 51 } });
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tu)).json.status.candidates.length, 2);
    assert.equal(sent.length, 2, 'at most one mail about possible twins per day');
  } finally {
    await s.close();
  }
});

test('Email: a possible twin that arrived before the address was confirmed is told when the address is confirmed', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    await s.call('POST', '/api/entries', { ...UNA, email: 'una@example.org' });
    await s.call('POST', '/api/entries', XAVI);
    assert.equal(sent.length, 1, 'unconfirmed: only the confirmation');
    await s.call('POST', '/api/mail', { code: /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1], action: 'ok' });
    assert.equal(sent.length, 2);
    assert.match(sent[1]?.subject ?? '', /Someone fits your card/);
  } finally {
    await s.close();
  }
});

test('Email: a card that describes someone strongly tells that person even when their own card points elsewhere', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => { sent.push(m); } });
  try {
    // Ana's card describes someone from Paris, so Bea is no twin for her; Bea's card describes Ana well.
    const elsewhere = { ...ANA, email: 'ana@example.org', self: { ...ANA.self, artists: ['Trueno', 'Kacey Musgraves', 'Karol G'], songs: ['Bby Wow - Karol G', 'Dime - Trueno'] }, claim: { ...ANA.claim, country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, sign: 'leo', listen: 'morning', joined: { y: 2012, m: 1 }, link: { artists: ['Nobody One', 'Nobody Two'], shared: 3 }, gift: { title: 'Elsewhere', artist: 'Elsewhere', plays: 1 } } };
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', elsewhere)).json.token;
    await s.call('POST', '/api/mail', { code: /[?&]c=([A-Za-z0-9_-]+)/.exec(sent[0]?.text ?? '')?.[1], action: 'ok' });
    await s.call('POST', '/api/entries', { ...BEA, claim: { ...BEA.claim, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'latin r&b', song: { title: 'Dime', artist: 'Trueno' } }, gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 } } });
    const link = (await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0];
    assert.equal(link?.kind, 'inbound', 'Ana sees a one-way match');
    assert.equal(sent.length, 2, 'and is told');
    assert.match(sent[1]?.subject ?? '', /passt zu deiner Karte/);
  } finally {
    await s.close();
  }
});

/** An API over its own in-memory store, with the clock under the test's control. */
async function clocked(t: import('node:test').TestContext, start: number) {
  const store = await openStore(await sqliteDriver(':memory:'));
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const touches: string[] = [];
  const api = createApi({ store: { ...store, touch: async (id, now) => { touches.push(id); await store.touch(id, now); } }, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', cardsPerHour: 1000 });
  let n = 0;
  const call = (method: string, path: string, body?: unknown, key?: string) => api({ method, path, ip: `10.0.0.${++n % 250}`, body, ...(key ? { authorization: `Bearer ${key}` } : {}) });
  return { store, touches, call, close: () => store.close() };
}
const DAY = 86_400_000, HOUR_MS = 3_600_000;

test('API: a visit keeps the card: the 180 days count from the last visit, not from the last change', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  const s = await clocked(t, start);
  try {
    const key = ((await s.call('POST', '/api/entries', ANA)).body as CreateEntryResponse).token;
    // Each day the cron's purge runs first, then the person looks.
    const look = async () => { assert.equal((await s.call('GET', '/api/purge')).status, 200); return (await s.call('GET', '/api/me', undefined, key)).status; };
    t.mock.timers.setTime(start + 170 * DAY);
    assert.equal(await look(), 200, 'a visit on day 170');
    t.mock.timers.setTime(start + 200 * DAY);
    assert.equal(await look(), 200, 'still there on day 200: 30 days since the visit, 200 since the change');
    t.mock.timers.setTime(start + 400 * DAY);
    assert.equal(await look(), 401, 'a year without a visit: gone');
  } finally { await s.close(); }
});

test('API: a visit is noted at most once a day, so polling writes nothing', async (t) => {
  const s = await clocked(t, Date.UTC(2026, 11, 1));
  try {
    const key = ((await s.call('POST', '/api/entries', ANA)).body as CreateEntryResponse).token;
    for (let i = 0; i < 5; i++) { t.mock.timers.tick(10 * 60_000); await s.call('GET', '/api/me', undefined, key); }
    assert.equal(s.touches.length, 1, 'five looks within an hour');
    assert.equal((await s.call('GET', '/api/me', undefined, 'x'.repeat(43))).status, 401);
    assert.equal(s.touches.length, 1, 'a wrong key notes nothing');
    t.mock.timers.tick(DAY + 1);
    await s.call('GET', '/api/me', undefined, key);
    assert.equal(s.touches.length, 2, 'the next day it is noted again');
  } finally { await s.close(); }
});

// The page asks every 20 or 60 seconds for as long as it is open, so every statement of this look is paid that often.
test('GET /api/me sends at most 6 statements and none twice', async () => {
  const inner = await sqliteDriver(':memory:');
  let sent: string[] | null = null;
  const store = await openStore({ all: async (sql, params) => { sent?.push(`${sql} ${JSON.stringify(params ?? [])}`); return inner.all(sql, params); }, close: () => inner.close() });
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
  let n = 0;
  const call = async <T>(method: string, path: string, body?: unknown, key?: string): Promise<T> => (await api({ method, path, ip: `10.6.0.${++n}`, body, authorization: `Bearer ${key}` })).body as T;
  try {
    // Twins with an open chat and a message the first has not read: every read of the look has something to find.
    const ta = (await call<CreateEntryResponse>('POST', '/api/entries', ANA)).token;
    const tb = (await call<CreateEntryResponse>('POST', '/api/entries', BEA)).token;
    const pair = (await call<MeResponse>('GET', '/api/me', undefined, ta)).status.links[0]?.pair ?? '';
    for (const key of [ta, tb]) await call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, key);
    await call('POST', '/api/me/chat', { pair, body: 'which Trueno track gets you' }, tb);
    await call('GET', '/api/me', undefined, ta); // the visit of the day is noted (one write, once a day)

    sent = [];
    const me = await call<MeResponse>('GET', '/api/me', undefined, ta);
    assert.deepEqual(me.chats.map((c) => [c.kind, c.unread, c.last?.body]), [['twin', 1, 'which Trueno track gets you']], 'the look still finds the chat');
    assert.deepEqual(me.unread, { [pair]: 1 });
    assert.ok(sent.length <= 6, `${sent.length} statements:\n${sent.join('\n')}`);
    assert.deepEqual(sent.filter((s, i) => sent?.indexOf(s) !== i), [], 'none twice');
  } finally {
    await store.close();
  }
});

test('API: news since the last visit counts cards from totals only, names the country only as several, and asks for a time', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  const s = await clocked(t, start);
  try {
    const add = async (day: number, country: string) => { t.mock.timers.setTime(start + day * DAY + HOUR_MS); return ((await s.call('POST', '/api/entries', { ...BEA, self: { ...BEA.self, country } })).body as CreateEntryResponse).token; };
    const mine = await add(0, 'ES');
    await add(1, 'DE');
    for (const day of [3, 3, 4, 4, 5]) await add(day, 'DE');
    await add(5, 'FR');
    t.mock.timers.setTime(start + 6 * DAY + HOUR_MS);
    const news = (since: unknown) => s.call('POST', '/api/me/news', { since }, mine);
    assert.deepEqual((await news(start + 2 * DAY)).body, { added: 6, inCountry: true, country: 'DE' });
    assert.deepEqual((await news(start + 4.5 * DAY)).body, { added: 2, inCountry: false, country: 'DE' }, 'cards counted from the day of the time asked about on');
    assert.deepEqual((await news(start + 6 * DAY + HOUR_MS)).body, { added: 0, inCountry: false, country: 'DE' });
    for (const bad of [undefined, 'yesterday', -1, 1.5, null, Number.NaN]) assert.equal((await news(bad)).status, 400, String(bad));
    assert.equal((await s.call('POST', '/api/me/news', { since: start })).status, 401, 'no key, no news');
  } finally { await s.close(); }
});

test('API: asking for news again does not show when a card from a country arrives, not even a country chosen by whoever asks', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  const s = await clocked(t, start);
  try {
    const add = async (country: string, claimCountry = 'FR') => ((await s.call('POST', '/api/entries', { ...BEA, self: { ...BEA.self, country }, claim: { ...BEA.claim, country: claimCountry } })).body as CreateEntryResponse).token;
    // A spy whose twin "lives" in Iceland: anyone can edit their own card to say so.
    const spy = await add('DE', 'IS');
    for (let i = 0; i < 4; i++) await add('IS'); // one short of "several"
    t.mock.timers.setTime(start + DAY + 10 * HOUR_MS);
    const poll = async (since: number) => (await s.call('POST', '/api/me/news', { since }, spy)).body;
    const before = await poll(start - DAY), beforeLater = await poll(start + 30 * 60_000);
    await add('IS'); // the fifth card from Iceland, today, from someone who never chose to be listed
    t.mock.timers.tick(HOUR_MS);
    const after = await poll(start - DAY), afterLater = await poll(start + 30 * 60_000);
    assert.deepEqual({ ...after, added: 0 }, { ...before, added: 0 }, 'the country answer is the same before and after the card');
    assert.deepEqual({ ...afterLater, added: 0 }, { ...beforeLater, added: 0 });
    assert.equal(typeof (after as { inCountry: unknown }).inCountry, 'boolean', 'a yes or no, never a number');
    assert.equal((after as { added: number }).added - (before as { added: number }).added, 1, 'all cards are counted exactly: that count is public anyway');
  } finally { await s.close(); }
});

/** A valid card whose twin is described as `claim` says; the rest is Ana's. */
const describing = (claim: { country?: string; age?: number; sign?: string }, tag: string) => ({ ...ANA, alias: tag, claim: { ...ANA.claim, place: undefined, country: null, age: null, sign: null, ...claim } });

test('peek: it answers with the narrowest crowd of ten or more (a star sign within three ages, then six ages in any sign, then the country) and says which one it counted', async () => {
  const s = await startApi({ cardsPerHour: 1000 });
  try {
    const tokens: string[] = [];
    // Ages 27 to 29 are one band of three, 24 to 26 the other half of the band of six, 30 to 35 the next band of six.
    const leo = (age: number) => ({ country: 'DE', age, sign: 'leo' }), virgo = (age: number) => ({ country: 'DE', age, sign: 'virgo' });
    for (const [i, claim] of [
      ...[27, 27, 28, 28, 28, 29, 29, 29, 29, 29].map(leo),                      // ten Leos of 27 to 29
      ...[24, 25, 26, 26, 27, 28].map(virgo),                                    // six Virgos in the same band of six
      ...[24, 25, 25, 26].map((age) => ({ country: 'DE', age, sign: 'aries' })),  // four more: 20 cards in 24 to 29
      ...[31, 32, 33].map(leo),                                                  // three Leos of 30 to 35
      ...[40, 40, 41, 42, 43].map((age) => ({ country: 'DE', age, sign: 'pisces' })), // five elsewhere: the cards outside 24 to 29 are not one to nine
      { country: 'DE', age: 40 }, { country: 'DE', sign: 'leo' }, { country: 'DE' },
      { country: 'FR', age: 30, sign: 'leo' }, { age: 30, sign: 'leo' },
    ].entries()) tokens.push((await s.call<CreateEntryResponse>('POST', '/api/entries', describing(claim, `Card ${i}`))).json.token);
    const peek = (body: unknown) => s.call<PeekResponse>('POST', '/api/peek', body);

    const res = await peek({ country: 'DE', age: 28, sign: 'leo' });
    assert.equal(res.code, 200);
    assert.deepEqual(res.json, { count: 10, scope: 'sign', ages: [27, 29] }, 'ten Leos of 27 to 29: the narrowest crowd, and it says which');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.deepEqual((await peek({ country: 'DE', age: 29, sign: 'leo' })).json, { count: 10, scope: 'sign', ages: [27, 29] }, 'the crowd is a band: everybody of 27 to 29 asks about the same cards');
    assert.deepEqual((await peek({ country: 'DE', age: 25, sign: 'virgo' })).json, { count: 20, scope: 'age', ages: [24, 29] }, 'six Virgos are too few: any sign, 24 to 29');
    assert.deepEqual((await peek({ country: 'DE', age: 28, sign: 'pisces' })).json, { count: 20, scope: 'age', ages: [24, 29] }, 'no Pisces at all: the same crowd, the same answer');
    assert.deepEqual((await peek({ country: 'DE', age: 32, sign: 'leo' })).json, { count: 31, scope: 'country', ages: null }, 'three Leos and three people of 30 to 35 are too few: the country alone');
    assert.deepEqual((await peek({ country: 'DE', age: 90, sign: 'leo' })).json, { count: 31, scope: 'country', ages: null }, 'cards that name no age or sign count for the country only');
    assert.deepEqual((await peek({ country: 'FR', age: 30, sign: 'leo' })).json, { count: null }, 'one card of a country is not told');
    assert.deepEqual((await peek({ country: 'ES', age: 30, sign: 'leo' })).json, { count: null });

    // A deleted card describes nobody any more.
    assert.equal((await s.call('DELETE', '/api/me', undefined, tokens[0])).code, 200);
    assert.deepEqual((await peek({ country: 'DE', age: 28, sign: 'leo' })).json, { count: 19, scope: 'age', ages: [24, 29] }, 'nine Leos are told as little as none, so the answer widens');
  } finally {
    await s.close();
  }
});

test('peek: up to nine cards cannot be told from none, however the ages around them are asked for', async () => {
  const s = await startApi({ cardsPerHour: 1000 });
  try {
    // The finding of two reviews: with exact counts the answers for ages 28 to 33 were 0, 1, 2, 2, 1, 0, which gives away one card per
    // age; and with the floor of three, a person who chooses the country, age and sign asks for a smaller crowd than the public
    // totals name (an age or a star sign only from ten cards), so the floor is the one of those totals. Widening the answer
    // must keep that: nine cards are no crowd at any rung.
    for (const [i, age] of [30, 31, 30, 31, 29, 29, 30, 31, 29].entries()) await s.call('POST', '/api/entries', describing({ country: 'IS', age, sign: 'aries' }, `Card ${i}`));
    const answers: unknown[] = [];
    for (const age of [18, 21, 24, 27, 29, 30, 31, 33, 36, 40, 50, 60]) for (const sign of ['aries', 'leo']) answers.push((await s.call('POST', '/api/peek', { country: 'IS', age, sign })).json);
    assert.deepEqual(answers, Array<unknown>(answers.length).fill({ count: null }), 'nine cards: the same answer as for nobody, at every age and sign');
    // The visible flag is no part of it: a card that is not listed is one of the cards that describe a twin, and the same floor holds for all.
    const { token } = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...describing({ country: 'IS', age: 30, sign: 'aries' }, 'Card 9'), visible: true })).json;
    assert.deepEqual((await s.call('POST', '/api/peek', { country: 'IS', age: 30, sign: 'aries' })).json, { count: 10, scope: 'country', ages: null }, 'ten cards: told as the country, since 29 to 31 is not one band');
    assert.equal((await s.call('PUT', '/api/me/visible', { on: false }, token)).code, 200);
    assert.deepEqual((await s.call('POST', '/api/peek', { country: 'IS', age: 30, sign: 'aries' })).json, { count: 10, scope: 'country', ages: null }, 'listed or not, the card is counted the same');
  } finally {
    await s.close();
  }
});

test('peek: bad input is refused, and a question stores nothing', async () => {
  const s = await startApi();
  try {
    await s.call('POST', '/api/entries', describing({ country: 'DE', age: 30, sign: 'leo' }, 'Card'));
    const bad: unknown[] = [
      undefined, null, 'DE', [], {}, { country: 'DE', age: 30 }, { country: 'DE', sign: 'leo' }, { age: 30, sign: 'leo' },
      { country: 'de', age: 30, sign: 'leo' }, { country: 'DEU', age: 30, sign: 'leo' }, { country: 7, age: 30, sign: 'leo' },
      { country: 'DE', age: 17, sign: 'leo' }, { country: 'DE', age: 111, sign: 'leo' }, { country: 'DE', age: 30.5, sign: 'leo' }, { country: 'DE', age: '30', sign: 'leo' }, { country: 'DE', age: null, sign: 'leo' },
      { country: 'DE', age: 30, sign: 'dragon' }, { country: 'DE', age: 30, sign: 'LEO' }, { country: 'DE', age: 30, sign: ['leo'] },
    ];
    for (const body of bad) {
      const res = await s.call<ErrorResponse>('POST', '/api/peek', body);
      assert.equal(res.code, 400, JSON.stringify(body));
      assert.equal(res.json.code, 'invalid');
    }
    // Only POST: what is asked about stays out of addresses, logs and caches.
    assert.equal((await s.call('GET', '/api/peek')).code, 404);

    const before = await s.call<{ entries: number; rev: number; events: object }>('GET', '/api/health');
    for (let i = 0; i < 5; i++) await s.call('POST', '/api/peek', { country: 'DE', age: 30, sign: 'leo' });
    const after = await s.call<{ entries: number; rev: number; events: object }>('GET', '/api/health');
    assert.deepEqual(after.json, before.json, 'no card, no counter and no revision changed');
  } finally {
    await s.close();
  }
});

test('peek: 30 questions an hour per address, counted for the address alone and not for the ones refused as invalid', async () => {
  const store = await openStore(await sqliteDriver(':memory:'));
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', salt: 'pepper' });
  const ask = (ip: string, body: unknown = { country: 'DE', age: 30, sign: 'leo' }) => api({ method: 'POST', path: '/api/peek', ip, body });
  try {
    // Questions that are refused as invalid do not use up the hour: a typo costs nothing.
    for (let i = 0; i < 40; i++) assert.equal((await ask('203.0.113.7', { country: 'DE', age: 3, sign: 'leo' })).status, 400);
    for (let i = 0; i < 30; i++) assert.equal((await ask('203.0.113.7')).status, 200, `question ${i + 1}`);
    const refused = await ask('203.0.113.7');
    assert.equal(refused.status, 429);
    assert.equal((refused.body as ErrorResponse).code, 'rate_limited');
    assert.equal((await ask('203.0.113.8')).status, 200, 'another address has its own hour');

    // A whole IPv6 network (a /64) is one customer: rotating through its addresses is not a way round the limit.
    for (let i = 0; i < 30; i++) assert.equal((await ask(`2001:db8:0:1::${i.toString(16)}`)).status, 200);
    assert.equal((await ask('2001:db8:0:1:abcd:ef01:2345:6789')).status, 429, 'same network, another address');
    assert.equal((await ask('2001:0DB8::1:0:0:1:7')).status, 429, 'written another way, still the same network');
    assert.equal((await ask('2001:db8:0:2::1')).status, 200, 'the next network has its own hour');
    assert.equal((await ask('::ffff:203.0.113.7')).status, 429, 'an IPv4 address in IPv6 clothes is that address');

    // The limit is its own: saving a card is not slowed down by it.
    assert.equal((await api({ method: 'POST', path: '/api/entries', ip: '203.0.113.7', body: ANA })).status, 201);
  } finally {
    await store.close();
  }
});

// A mail to Bea that is held on its way (Resend may take up to 8 s), so that something else can happen meanwhile.
async function heldMailToBea() {
  const sent: Mail[] = [];
  let gate: { open: () => void; wait: Promise<void> } | null = null, arrived = (): void => {};
  const s = await startApi({ publicUrl: 'https://twin.example', send: async (m) => {
    if (gate && m.to === 'bea@example.org') { arrived(); await gate.wait; }
    sent.push(m);
  } });
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', { ...BEA, email: 'bea@example.org' })).json.token;
  const code = codeOf(sent.at(-1));
  await s.call('POST', '/api/mail', { code, action: 'ok' });
  const id = (await s.store.mailByCode(code))?.id ?? '';
  /** Runs `request` and resolves once its mail to Bea is on its way; `release` lets it go and waits for the request. */
  const hold = async <T>(request: () => Promise<T>): Promise<{ release: () => Promise<T> }> => {
    let open = (): void => {};
    gate = { open: () => open(), wait: new Promise<void>((r) => { open = r; }) };
    const reached = new Promise<void>((r) => { arrived = r; });
    const running = request();
    await reached;
    return { release: async () => { const g = gate; gate = null; g?.open(); return running; } };
  };
  /** Resolves when the next mail to Bea reaches the gate. */
  const nextHeld = (): Promise<void> => new Promise<void>((r) => { arrived = r; });
  const toBea = (): Mail[] => sent.filter((m) => m.to === 'bea@example.org');
  return { s, sent, tb, code, id, hold, nextHeld, toBea };
}

test('Email: unsubscribing while a mail is on its way stops all later mails and keeps no address', async () => {
  const { s, tb, code, id, hold, toBea } = await heldMailToBea();
  try {
    const held = await hold(() => s.call<CreateEntryResponse>('POST', '/api/entries', ANA)); // "someone fits your card"
    assert.equal((await s.call<MailActionResponse>('POST', '/api/mail', { code, action: 'stop' })).code, 200);
    const ta = (await held.release()).json.token;
    assert.equal(await s.store.mail(id), null, 'the mail that was on its way did not bring the address back');
    const before = toBea().length;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair;
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
    assert.equal(toBea().length, before, 'no "the other half said yes" after "no more mails"');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.mail, null);
  } finally {
    await s.close();
  }
});

test('Email: deleting a card while a mail to it is on its way leaves nothing of it behind', async () => {
  const { s, tb, id, hold } = await heldMailToBea();
  try {
    const held = await hold(() => s.call<CreateEntryResponse>('POST', '/api/entries', ANA));
    assert.equal((await s.call('DELETE', '/api/me', undefined, tb)).code, 200);
    const ta = (await held.release()).json.token;
    assert.equal(await s.store.mail(id), null, 'the address is gone for good');
    const snapshot = await s.store.sync();
    assert.equal(snapshot.entries.has(id), false);
    assert.equal([...snapshot.verdicts.keys()].some((k) => k.includes(id)), false);
    assert.equal((await s.store.hellos(id)).size, 0);
    assert.deepEqual(await s.store.flags(id), []);
    assert.equal(await s.store.photo(id), null);
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links.length, 0);
  } finally {
    await s.close();
  }
});

test('Email: a new address set while a mail to the old one is on its way stays, and waits for its confirmation', async () => {
  const { s, tb, id, hold } = await heldMailToBea();
  try {
    const held = await hold(() => s.call('POST', '/api/entries', ANA));
    assert.equal((await s.call<EmailResponse>('PUT', '/api/me/email', { email: 'new@example.org' }, tb)).json.mail, 'asked');
    await held.release();
    const row = await s.store.mail(id);
    assert.deepEqual([row?.email, row?.ok], ['new@example.org', 0], 'not the old, confirmed address');
    assert.equal((await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.mail, 'asked');
  } finally {
    await s.close();
  }
});

test('Email: two messages sent at once are one "your twin wrote" mail', async () => {
  const { s, tb, hold, nextHeld, toBea } = await heldMailToBea();
  try {
    const ta = (await s.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const pair = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair ?? '';
    for (const t of [tb, ta]) await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, t);
    const before = toBea().length;
    const one = await hold(() => s.call('POST', '/api/me/chat', { pair, body: 'hola' }, ta));
    // The second one arrives while the first one's mail is still on its way (a double tap, or a retry). It either ends
    // without a mail, or its own mail reaches the gate as well: then both are let go, and two mails go out.
    const two = s.call('POST', '/api/me/chat', { pair, body: 'hola' }, ta);
    await Promise.race([two, nextHeld()]);
    await one.release();
    assert.equal((await two).code, 200);
    assert.equal(toBea().length - before, 1);
  } finally {
    await s.close();
  }
});

// The API in-process around a store whose methods a test may wrap, to put another request's write exactly between two
// statements of this one. SQLite only: what is tested is the order of the statements, not the database.
async function wrappedApi(wrap: (inner: Store) => Partial<Store>, send: (m: Mail) => Promise<void> = async () => {}) {
  const inner = await openStore(await sqliteDriver(':memory:'));
  const sent: Mail[] = [];
  const api = createApi({ store: { ...inner, ...wrap(inner) }, send: Object.assign(async (m: Mail) => { await send(m); sent.push(m); }, { ready: true }), publicUrl: 'https://twin.example' });
  let n = 0;
  const call = async <T = Record<string, unknown>>(method: string, path: string, body?: unknown, token?: string) => {
    const r = await api({ method, path, body, ip: `10.1.0.${(n++ % 250) + 1}`, authorization: token ? `Bearer ${token}` : undefined });
    await r.after; // the mails of a request go out behind its answer: a test counts them after the call
    return { code: r.status, json: r.body as T };
  };
  const codeOf = (m: Mail | undefined): string => /[?&]c=([A-Za-z0-9_-]+)/.exec(m?.text ?? '')?.[1] ?? '';
  return { call, store: inner, sent, codeOf, toBea: () => sent.filter((m) => m.to === 'bea@example.org') };
}

test('Email: another event marked between reading the row and marking this one is kept, and both are mailed once', async () => {
  let other: (() => Promise<void>) | null = null;
  const t = await wrappedApi((inner) => ({
    markTold: async (...a) => { const o = other; other = null; await o?.(); return inner.markTold(...a); },
  }));
  try {
    const tb = (await t.call<CreateEntryResponse>('POST', '/api/entries', { ...BEA, email: 'bea@example.org' })).json.token;
    const code = t.codeOf(t.sent.at(-1));
    await t.call('POST', '/api/mail', { code, action: 'ok' });
    const id = (await t.store.mailByCode(code))?.id ?? '';
    const ta = (await t.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const pair = (await t.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair;
    const told = (await t.store.mail(id))?.told ?? '';
    assert.equal(told, `${pair}:match`);
    // Another request marks its own event (and sends its own mail) just after this one read the row.
    other = async () => { assert.equal(await t.store.markTold(id, 'bea@example.org', told, `${told} other:yes`), true); };
    const before = t.toBea().length;
    await t.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta); // tells Bea once: "the other half said yes"
    assert.equal(other, null, 'the other mark came in between');
    assert.deepEqual((await t.store.mail(id))?.told.split(' ').sort(), [`${pair}:match`, 'other:yes', `${pair}:yes`].sort(), 'all marks');
    assert.equal(t.toBea().length - before, 1, 'this event is mailed, once');
  } finally {
    await t.store.close();
  }
});

test('Email: a mark that keeps losing to other events gives up after five tries, without a mail', { timeout: 10_000 }, async () => {
  let id = '', tries = 0;
  const t = await wrappedApi((inner) => ({
    markTold: async (...a) => {
      // A real database round trip yields; this one must too, or a loop without end would never let the timeout fire.
      await new Promise((r) => setImmediate(r));
      if (id) { tries++; const told = (await inner.mail(id))?.told ?? ''; await inner.markTold(id, 'bea@example.org', told, `${told} other${tries}:yes`.trim()); }
      return inner.markTold(...a);
    },
  }));
  try {
    await t.call('POST', '/api/entries', { ...BEA, email: 'bea@example.org' });
    const code = t.codeOf(t.sent.at(-1));
    await t.call('POST', '/api/mail', { code, action: 'ok' });
    id = (await t.store.mailByCode(code))?.id ?? '';
    const before = t.toBea().length;
    await t.call('POST', '/api/entries', ANA);
    assert.ok(tries > 0 && tries % 5 === 0, `five tries each time Bea is told (${tries})`); // saving a card may tell her twice
    assert.equal(t.toBea().length, before, 'no mail');
    assert.doesNotMatch((await t.store.mail(id))?.told ?? '', /:match/);
  } finally {
    await t.store.close();
  }
});

test('Email: a mail that fails to send keeps its mark, so the same event is not mailed again', async () => {
  let failing = false;
  const t = await wrappedApi(() => ({}), async (m) => { if (failing && m.to === 'bea@example.org') { failing = false; throw new Error('down'); } });
  try {
    const tb = (await t.call<CreateEntryResponse>('POST', '/api/entries', { ...BEA, email: 'bea@example.org' })).json.token;
    const code = t.codeOf(t.sent.at(-1));
    await t.call('POST', '/api/mail', { code, action: 'ok' });
    const id = (await t.store.mailByCode(code))?.id ?? '';
    const ta = (await t.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const pair = (await t.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status.links[0]?.pair;
    failing = true;
    await t.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta); // "the other half said yes", once
    assert.equal(failing, false, 'the mail was tried and failed');
    assert.ok((await t.store.mail(id))?.told.split(' ').includes(`${pair}:yes`), 'the event is marked');
    const before = t.toBea().length;
    await t.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta); // the same event again
    assert.equal(t.toBea().length, before, 'and not mailed again');
  } finally {
    await t.store.close();
  }
});

test('Email: a confirmation that lands while the same address is saved again stays, and no second confirmation goes out', async () => {
  let confirmFirst: string | null = null;
  const t = await wrappedApi((inner) => ({
    askMail: async (...a) => { const c = confirmFirst; confirmFirst = null; if (c) await inner.confirmMail(c); return inner.askMail(...a); },
  }));
  try {
    const token = (await t.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    assert.equal((await t.call<EmailResponse>('PUT', '/api/me/email', { email: 'ana@example.org' }, token)).json.mail, 'asked');
    confirmFirst = t.codeOf(t.sent.at(-1));
    const before = t.sent.length;
    // "Send the mail again" while the first mail's link is clicked.
    assert.equal((await t.call<EmailResponse>('PUT', '/api/me/email', { email: 'ana@example.org', again: true }, token)).json.mail, 'ok');
    assert.equal(t.sent.length, before);
    assert.equal((await t.call<MeResponse>('GET', '/api/me', undefined, token)).json.mail, 'ok');
  } finally {
    await t.store.close();
  }
});

test('Email: a confirmation link whose address was removed after it was looked up is no longer valid, and brings nothing back', async () => {
  let removeAfterLookup = false;
  const t = await wrappedApi((inner) => ({
    mailByCode: async (code) => { const row = await inner.mailByCode(code); if (row && removeAfterLookup) await inner.delMail(row.id); return row; },
  }));
  try {
    await t.call('POST', '/api/entries', { ...ANA, email: 'ana@example.org' });
    const code = t.codeOf(t.sent.at(-1));
    removeAfterLookup = true;
    assert.equal((await t.call('POST', '/api/mail', { code, action: 'ok' })).code, 404);
    assert.equal(await t.store.mailByCode(code), null);
  } finally {
    await t.store.close();
  }
});

test('Email: the "no more mails" link of an old address does not remove a newer one set meanwhile', async () => {
  let newer: (() => Promise<void>) | null = null;
  const t = await wrappedApi((inner) => ({
    mailByCode: async (code) => { const row = await inner.mailByCode(code); const n = newer; newer = null; await n?.(); return row; },
  }));
  try {
    const token = (await t.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'old@example.org' })).json.token;
    const old = t.codeOf(t.sent.at(-1));
    newer = async () => { assert.equal((await t.call<EmailResponse>('PUT', '/api/me/email', { email: 'new@example.org' }, token)).json.mail, 'asked'); };
    assert.equal((await t.call('POST', '/api/mail', { code: old, action: 'stop' })).code, 200);
    const me = (await t.call<MeResponse>('GET', '/api/me', undefined, token)).json;
    assert.deepEqual([me.entry.email, me.mail], ['new@example.org', 'asked'], 'the newer address stays, on the card and as a subscription');
  } finally {
    await t.store.close();
  }
});

/** A request id as the browser makes one for a draft: 32 random bytes. */
const requestId = (): string => randomBytes(32).toString('base64url');

test('Saving: the same save sent again (retry after a lost answer, double tap) keeps one card, answers with the same key, and the twins still find each other', async () => {
  const s = await startApi();
  try {
    const tb = (await s.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const request = requestId();
    const first = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, request });
    const again = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, request });
    assert.deepEqual([first.code, again.code], [201, 201]);
    assert.equal(again.json.token, first.json.token, 'the retry carries the key of the card the first save stored');
    assert.match(again.headers.get('set-cookie') ?? '', new RegExp(`wat_key=${first.json.token}`), 'and brings it into the page like the first answer');
    // A double tap: both requests arrive together.
    const tap = requestId();
    const both = await Promise.all([1, 2].map(() => s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, alias: 'Ana tapped', request: tap })));
    assert.deepEqual(both.map((r) => r.code), [201, 201]);
    assert.equal(both[0]?.json.token, both[1]?.json.token);
    assert.equal((await s.store.sync()).entries.size, 3, 'Bea, Ana, and the tapped card once');
    await s.call('DELETE', '/api/me', undefined, both[0]?.json.token);

    const bea = (await s.call<MeResponse>('GET', '/api/me', undefined, tb)).json.status;
    assert.deepEqual(bea.links.map((l) => l.kind), ['mutual'], 'one link, both ways');
    const ana = await s.call<MeResponse>('GET', '/api/me', undefined, again.json.token);
    assert.equal(ana.code, 200, 'the key works');
    assert.deepEqual(ana.json.status.links.map((l) => [l.kind, l.pair]), [['mutual', bea.links[0]?.pair]], 'and Ana sees her twin');
  } finally {
    await s.close();
  }
});

test('Saving: a request id that comes with another card is refused, and an id that is no random 32 bytes is not taken', async () => {
  const s = await startApi();
  try {
    const request = requestId();
    const made = await s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, request });
    const other = await s.call<ErrorResponse>('POST', '/api/entries', { ...BEA, request });
    assert.deepEqual([other.code, other.json.code], [409, 'conflict'], 'refused, not answered with the key of the card that id saved');
    assert.equal(JSON.stringify(other.json).includes(made.json.token), false);
    for (const bad of ['short', 'x'.repeat(44), 7, `${'a'.repeat(42)}=`]) assert.equal((await s.call('POST', '/api/entries', { ...ANA, request: bad })).code, 400, String(bad));
    assert.equal((await s.store.sync()).entries.size, 1);
  } finally {
    await s.close();
  }
});

test('Saving: the database keeps neither the key nor the request id, only what cannot open the card', async () => {
  const driver = await sqliteDriver(':memory:');
  const store = await openStore(driver);
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
  try {
    const request = requestId();
    const res = await api({ method: 'POST', path: '/api/entries', ip: '10.1.1.1', body: { ...ANA, request } });
    const { token } = res.body as CreateEntryResponse;
    assert.equal(Buffer.from(token, 'base64url').length, 32, 'still 32 random bytes from the server');
    const everything = JSON.stringify([...await driver.all('SELECT * FROM entries'), ...await driver.all('SELECT * FROM saves')]);
    for (const secret of [token, request, Buffer.from(token, 'base64url').toString('hex'), Buffer.from(request, 'base64url').toString('hex')]) assert.equal(everything.includes(secret), false);
    assert.equal((await driver.all<{ token_hash: string }>('SELECT token_hash FROM entries'))[0]?.token_hash, createHash('sha256').update(token).digest('hex'));
    // Deleting the card empties its request row at once: no key and no hash of the card are left, only the mark that a
    // save sent again must not bring the card back.
    assert.equal((await api({ method: 'DELETE', path: '/api/me', ip: '10.1.1.1', body: undefined, authorization: `Bearer ${token}` })).status, 200);
    assert.deepEqual((await driver.all<{ sealed: string; digest: string }>('SELECT sealed, digest FROM saves')).map((r) => [r.sealed, r.digest]), [['', '']]);
    const replay = await api({ method: 'POST', path: '/api/entries', ip: '10.1.1.1', body: { ...ANA, request } });
    assert.deepEqual([replay.status, (replay.body as ErrorResponse).code], [410, 'unauthorized'], 'told that the card is gone, without a key that opens nothing');
    assert.deepEqual(await driver.all('SELECT id FROM entries'), [], 'the deleted card does not come back');
  } finally {
    await store.close();
  }
});

test('Saving: a repeated save counts once against the 30 new cards an hour', async () => {
  const driver = await sqliteDriver(':memory:');
  const store = await openStore(driver);
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost', cardsPerHour: 2 });
  const post = (body: object) => api({ method: 'POST', path: '/api/entries', ip: '10.2.2.2', body });
  try {
    const request = requestId();
    for (let i = 0; i < 5; i++) assert.equal((await post({ ...ANA, request })).status, 201, `the same save, try ${i + 1}`);
    assert.equal((await post({ ...BEA, request: requestId() })).status, 201, 'a second card');
    const refused = requestId();
    assert.equal((await post({ ...BEA, alias: 'Third', request: refused })).status, 429, 'the third is one too many');
    assert.equal((await post({ ...BEA, alias: 'Third', request: refused })).status, 429, 'trying the refused card again is no way past the limit');
    assert.equal((await post({ ...ANA, request })).status, 201, 'the first card can still be fetched again');
    assert.equal((await store.sync()).entries.size, 2);
    assert.equal((await driver.all('SELECT * FROM saves')).length, 2, 'a refused save leaves no row');
  } finally {
    await store.close();
  }
});

test('Saving: once the card is stored, nothing that fails afterwards takes the key away; the answer says whether the mail went out', async (t) => {
  const inner = await sqliteDriver(':memory:');
  // Fails the n-th read of a mail row after the card was written, as a dropped connection or a pool timeout would.
  let stored = false, reads = 0, failAt = 0;
  const store = await openStore({ all: async (sql, params) => {
    if (sql.startsWith('INSERT INTO entries')) stored = true;
    if (stored && sql.startsWith('SELECT * FROM mail') && ++reads === failAt) throw new Error('Connection terminated due to connection timeout');
    return inner.all(sql, params);
  }, close: () => inner.close() });
  const sent: Mail[] = [];
  const api = createApi({ store, send: Object.assign(async (m: Mail) => { sent.push(m); }, { ready: true }), publicUrl: 'http://localhost' });
  const post = (body: object) => api({ method: 'POST', path: '/api/entries', ip: '10.3.3.3', body });
  const me = (token: string) => api({ method: 'GET', path: '/api/me', ip: '10.3.3.3', body: undefined, authorization: `Bearer ${token}` });
  t.mock.method(console, 'error', () => {});
  try {
    const tb = ((await post(BEA)).body as CreateEntryResponse).token;
    // The confirmation mail cannot even be prepared: the card is there, the key comes back, and the mail is said not to have gone.
    stored = false; reads = 0; failAt = 1;
    const a = await post({ ...ANA, email: 'ana@example.org', request: requestId() });
    assert.equal(a.status, 201);
    assert.equal((a.body as CreateEntryResponse).mail, 'failed');
    assert.equal(sent.length, 0);
    assert.equal((await me((a.body as CreateEntryResponse).token)).status, 200);
    await api({ method: 'DELETE', path: '/api/me', ip: '10.3.3.3', body: undefined, authorization: `Bearer ${(a.body as CreateEntryResponse).token}` });
    // The confirmation went out, then telling the twin breaks: still the key, and the truth about the mail.
    stored = false; reads = 0; failAt = 2;
    const c = await post({ ...ANA, email: 'ana@example.org', request: requestId() });
    assert.equal(c.status, 201);
    assert.equal((c.body as CreateEntryResponse).mail, 'asked');
    assert.equal(sent.length, 1);
    const bea = ((await me(tb)).body as MeResponse).status;
    assert.deepEqual(bea.links.map((l) => l.kind), ['mutual']);
  } finally {
    await store.close();
  }
});

test('Saving: a save that broke before its answer is finished by the retry, with the same card and key', async (t) => {
  const inner = await sqliteDriver(':memory:');
  let breakNext = false, broken = false;
  // The card is written, then moving the revision fails: the old code answered 500 and kept the card without a key.
  const store = await openStore({ all: async (sql, params) => {
    if (breakNext && sql.startsWith("INSERT INTO meta (k, v) VALUES ('rev'")) { breakNext = false; broken = true; throw new Error('Connection terminated unexpectedly'); }
    if (!broken && sql.startsWith('INSERT INTO entries')) breakNext = true;
    return inner.all(sql, params);
  }, close: () => inner.close() });
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
  const post = (body: object) => api({ method: 'POST', path: '/api/entries', ip: '10.4.4.4', body });
  t.mock.method(console, 'error', () => {});
  try {
    const request = requestId();
    assert.equal((await post({ ...ANA, request })).status, 500);
    const retry = await post({ ...ANA, request });
    assert.equal(retry.status, 201);
    assert.equal((await inner.all<{ n: number }>('SELECT COUNT(*) AS n FROM entries'))[0]?.n, 1, 'one card');
    assert.equal((await api({ method: 'GET', path: '/api/me', ip: '10.4.4.4', body: undefined, authorization: `Bearer ${(retry.body as CreateEntryResponse).token}` })).status, 200);
  } finally {
    await store.close();
  }
});

test('Saving: a request id is honoured for a day; after that it opens nothing, and the daily purge forgets it', async (t) => {
  const start = Date.UTC(2026, 11, 1);
  const driver = await sqliteDriver(':memory:');
  const store = await openStore(driver);
  t.mock.timers.enable({ apis: ['Date'], now: start });
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
  const post = (body: object) => api({ method: 'POST', path: '/api/entries', ip: '10.5.5.5', body });
  try {
    const request = requestId();
    const key = ((await post({ ...ANA, request })).body as CreateEntryResponse).token;
    t.mock.timers.setTime(start + 23 * HOUR_MS);
    assert.equal(((await post({ ...ANA, request })).body as CreateEntryResponse).token, key, 'within the day: the same key');
    t.mock.timers.setTime(start + 25 * HOUR_MS);
    const late = await post({ ...ANA, request });
    assert.equal(late.status, 201);
    assert.notEqual((late.body as CreateEntryResponse).token, key, 'a day later the id no longer opens the first card');
    assert.equal((await driver.all('SELECT * FROM saves')).length, 1);
    t.mock.timers.setTime(start + 50 * HOUR_MS);
    await api({ method: 'GET', path: '/api/purge', ip: '10.5.5.5', body: undefined }); // the daily cron's call purges
    assert.deepEqual(await driver.all('SELECT * FROM saves'), [], 'nothing older than a day is kept');
  } finally {
    await store.close();
  }
});

test('Saving: a save sent again writes nothing and works nothing out again, and has a cap of its own', async () => {
  const s = await startApi();
  try {
    const request = requestId();
    assert.equal((await s.call('POST', '/api/entries', { ...ANA, request })).code, 201);
    const rev = async (): Promise<number> => (await s.call<{ rev: number }>('GET', '/api/health')).json.rev;
    const before = await rev(), codes: number[] = [];
    for (let i = 0; i < 300; i++) codes.push((await s.call('POST', '/api/entries', { ...ANA, request })).code);
    assert.ok(await rev() - before <= 1, `the revision moved by ${await rev() - before}`);
    assert.deepEqual([codes.filter((c) => c === 201).length, codes.filter((c) => c === 429).length], [120, 180], '120 repeats an hour per connection, then 429');
    assert.equal((await s.store.sync()).entries.size, 1);
  } finally {
    await s.close();
  }
});

test('Saving: a retry that runs into the deletion of its card does not bring the card back', async (t) => {
  const inner = await sqliteDriver(':memory:');
  let deleteNow: (() => Promise<void>) | null = null;
  // The retry has found the card and is about to make sure it is stored, when its owner deletes it.
  const store = await openStore({ all: async (sql, params) => {
    if (deleteNow && /^INSERT INTO entries \([^)]*\) SELECT/.test(sql)) { const go = deleteNow; deleteNow = null; await go(); }
    return inner.all(sql, params);
  }, close: () => inner.close() });
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'http://localhost' });
  t.mock.method(console, 'error', () => {});
  try {
    const request = requestId();
    const { token } = (await api({ method: 'POST', path: '/api/entries', ip: '10.6.6.6', body: { ...ANA, request } })).body as CreateEntryResponse;
    const [id] = (await store.sync()).entries.keys();
    // As on an instance that has not loaded the card yet: the retry takes the way that stores it.
    (await store.sync()).entries.delete(id ?? '');
    deleteNow = () => store.remove(id ?? '');
    const retry = await api({ method: 'POST', path: '/api/entries', ip: '10.6.6.6', body: { ...ANA, request } });
    assert.deepEqual([retry.status, (retry.body as ErrorResponse).code], [410, 'unauthorized']);
    assert.equal(JSON.stringify(retry.body).includes(token), false);
    assert.deepEqual(await inner.all('SELECT id FROM entries'), [], 'no card came back');
  } finally {
    await store.close();
  }
});

test('Saving: a double tap with an address sends one confirmation mail', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { await new Promise((r) => setTimeout(r, 20)); sent.push(m); } });
  try {
    const request = requestId();
    const both = await Promise.all([1, 2].map(() => s.call<CreateEntryResponse>('POST', '/api/entries', { ...ANA, email: 'tap@example.org', request })));
    assert.deepEqual(both.map((r) => r.code), [201, 201]);
    assert.equal(both[0]?.json.token, both[1]?.json.token);
    assert.equal(sent.length, 1, 'one confirmation');
    assert.ok(both.some((r) => r.json.mail === 'asked'));
  } finally {
    await s.close();
  }
});

/** One API over a SQLite file with its raw driver. `before[name]` runs once, just before the next call of that store method. */
async function heldApi() {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-held-')), 'h.db');
  const raw = await sqliteDriver(file), inner = await openStore(await sqliteDriver(file));
  const before: Partial<Record<'setVerdict' | 'setHello' | 'flag', () => Promise<void>>> = {};
  const once = async (name: keyof typeof before): Promise<void> => { const run = before[name]; delete before[name]; await run?.(); };
  const store: Store = {
    ...inner,
    setVerdict: async (...a) => { await once('setVerdict'); return inner.setVerdict(...a); },
    setHello: async (...a) => { await once('setHello'); return inner.setHello(...a); },
    flag: async (...a) => { await once('flag'); return inner.flag(...a); },
  };
  const api = createApi({ store, send: Object.assign(async () => {}, { ready: true }), publicUrl: 'https://twin.example', cardsPerHour: 1000 });
  let n = 0;
  const call = async <T = Record<string, unknown>>(method: string, path: string, body?: unknown, token?: string) => {
    const r = await api({ method, path, body, ip: `10.4.0.${(n++ % 250) + 1}`, authorization: token ? `Bearer ${token}` : undefined });
    return { code: r.status, json: r.body as T };
  };
  const rows = async (table: string): Promise<number> => Number((await raw.all<{ n: number }>(`SELECT COUNT(*) AS n FROM ${table}`))[0]?.n);
  return { call, before, rows, close: async () => { await inner.close(); await raw.close(); } };
}

test('Deleting: a yes given while the twin deletes the card leaves no row, and is answered as for a pair that is gone', async () => {
  const t = await heldApi();
  try {
    const ta = (await t.call<CreateEntryResponse>('POST', '/api/entries', ANA)).json.token;
    const tb = (await t.call<CreateEntryResponse>('POST', '/api/entries', BEA)).json.token;
    const pair = (await t.call<MeResponse>('GET', '/api/me', undefined, ta)).json.status.links[0]?.pair;
    // Ana's request has found the pair on her page; Bea deletes her card before the yes is written.
    t.before.setVerdict = async () => { assert.equal((await t.call('DELETE', '/api/me', undefined, tb)).code, 200); };
    const yes = await t.call<ErrorResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
    assert.equal(await t.rows('verdicts'), 0, 'no yes stays behind for the deleted pair');
    assert.equal(await t.rows('advances'), 0);
    assert.deepEqual([yes.code, yes.json.code], [404, 'link_gone']);
  } finally {
    await t.close();
  }
});

test('Deleting: a hello written while the other card is deleted leaves no row, nor does a report', async () => {
  const t = await heldApi();
  try {
    const add = async (alias: string): Promise<string> => (await t.call<CreateEntryResponse>('POST', '/api/entries', PERSON(alias))).json.token;
    const to = await add('Olga'), tp = await add('Pim');
    const listed = async (token: string, alias: string): Promise<string> => pairOf((await t.call<PeopleResponse>('POST', '/api/me/people', {}, token)).json, alias);
    const pair = await listed(to, 'Pim');
    t.before.setHello = async () => { assert.equal((await t.call('DELETE', '/api/me', undefined, tp)).code, 200); };
    const hi = await t.call<ErrorResponse>('POST', '/api/me/hello', { pair }, to);
    assert.equal(await t.rows('hellos'), 0, 'no hello stays behind for the deleted pair');
    assert.deepEqual([hi.code, hi.json.code], [404, 'link_gone']);
    // A report: the card goes after the hide was written and before the note for review.
    const tq = await add('Quinn');
    t.before.flag = async () => { assert.equal((await t.call('DELETE', '/api/me', undefined, tq)).code, 200); };
    assert.equal((await t.call('POST', '/api/me/hello', { pair: await listed(to, 'Quinn'), report: 'profile' }, to)).code, 200);
    assert.equal(await t.rows('flags'), 0);
    assert.equal(await t.rows('hellos'), 0);
  } finally {
    await t.close();
  }
});

test('Email: two simultaneous yeses on two instances send at least one "open" mail, and each person one mail', async () => {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'wat-yes-')), 'y.db');
  const raw = await sqliteDriver(file);
  // Both yeses reach the database together: each instance's INSERT waits until the other one's has arrived.
  let gating = false, arrived = 0, both = (): void => {};
  const met = new Promise<void>((resolve) => { both = resolve; });
  const gated = async (): Promise<Driver> => {
    const inner = await sqliteDriver(file);
    return { all: async (sql, params) => { if (gating && sql.startsWith('INSERT INTO verdicts')) { if (++arrived === 2) both(); await met; } return inner.all(sql, params) as never; }, close: () => inner.close() };
  };
  const sent: Mail[] = [];
  const stores = [await openStore(await gated()), await openStore(await gated())];
  const apis = stores.map((store) => createApi({ store, send: Object.assign(async (m: Mail) => { sent.push(m); }, { ready: true }), publicUrl: 'https://twin.example' }));
  let n = 0;
  const call = async <T = Record<string, unknown>>(i: number, method: string, path: string, body?: unknown, token?: string) => {
    const r = await apis[i]!({ method, path, body, ip: `10.5.0.${(n++ % 250) + 1}`, authorization: token ? `Bearer ${token}` : undefined });
    await r.after; // the mails go out behind the answer
    return r.body as T;
  };
  try {
    const save = async (card: object, email: string): Promise<{ token: string; id: string }> => {
      const { token } = await call<CreateEntryResponse>(0, 'POST', '/api/entries', { ...card, email });
      const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.findLast((m) => m.to === email)?.text ?? '')?.[1];
      await call(0, 'POST', '/api/mail', { code, action: 'ok' });
      return { token, id: (await stores[0]!.idByToken(hashOf(token))) ?? '' };
    };
    const ana = await save(ANA, 'ana@example.org'), bea = await save(BEA, 'bea@example.org');
    const pair = (await call<MeResponse>(0, 'GET', '/api/me', undefined, ana.token)).status.links[0]?.pair ?? '';
    await call(1, 'GET', '/api/me', undefined, bea.token);
    gating = true;
    await Promise.all([
      call(0, 'POST', '/api/me/verdict', { pair, confirm: true, share: true }, ana.token),
      call(1, 'POST', '/api/me/verdict', { pair, confirm: true, share: true }, bea.token),
    ]);
    const told = new Map((await raw.all<{ id: string; told: string }>('SELECT id, told FROM mail')).map((r) => [r.id, r.told.split(' ').filter((m) => m === `${pair}:open` || m === `${pair}:yes`)]));
    const got = [told.get(ana.id) ?? [], told.get(bea.id) ?? []];
    assert.ok(got.flat().includes(`${pair}:open`), `"you found each other" reaches someone (${JSON.stringify(got)})`);
    for (const marks of got) assert.equal(marks.length, 1, `each person one mail about the yes (${JSON.stringify(got)})`);
  } finally {
    for (const st of stores) await st.close();
    await raw.close();
  }
});
