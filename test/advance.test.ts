// A yes given in advance. Only a pair that the matcher shows as a link in both directions, with the two connection cards
// naming the same two artists and nothing contradicting, is said yes to; the chat still opens only when both said yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, MeResponse, MessagesResponse, VerdictResponse } from '../src/domain/types.ts';
import type { Mail } from '../src/server/mail.ts';
import { startApi } from './helpers/api-server.ts';
import { ANA, BEA } from './helpers/cards.ts';

type Server = Awaited<ReturnType<typeof startApi>>;

// Bea as Wrapped shows her to Ana: the connection card names both artists, as Ana's does (the shared helper card names one).
const BEA_SURE = { ...BEA, claim: { ...BEA.claim, link: { ...BEA.claim.link, artists: ['Trueno', 'Kacey Musgraves'] } } };
// Bea's Wrapped describes Ana, but Ana's describes someone else: a one-way pair, however well Bea's card fits.
const ONE_WAY = { ...BEA_SURE, self: { ...BEA_SURE.self, country: 'FR', place: { lat: 48.86, lon: 2.35 }, age: 51, sign: 'leo', listen: 'morning', joined: { y: 2011, m: 2 }, artists: ['Zaz'], genres: ['chanson'], songs: [] } };
// A possible twin: the artist pair agrees, but nothing else about Ana's card fits the person (see test/api.test.ts, "candidates").
const UNA = { alias: 'Una', contact: '', lang: 'en', consent: { adult: true, store: true }, self: { country: 'DE', age: 29, sign: 'pisces' }, claim: { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 50, link: { artists: ['Neon Heron', 'Paper Orbit'] } } };
const XAVI = {
  alias: 'Xavi', contact: '', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'FR', place: { label: 'Lyon', lat: 45.76, lon: 4.84 }, age: 44, artists: ['Xavi Own Band'] },
  claim: { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', link: { artists: ['Paper Orbit', 'Neon Heron'], shared: 7 } },
};

const save = async (s: Server, card: object, advance?: boolean): Promise<string> => (await s.call<CreateEntryResponse>('POST', '/api/entries', advance === undefined ? card : { ...card, advance })).json.token;
const me = async (s: Server, token: string): Promise<MeResponse> => (await s.call<MeResponse>('GET', '/api/me', undefined, token)).json;
const chat = async (s: Server, token: string, pair: string, body?: string): Promise<MessagesResponse> => (await s.call<MessagesResponse>('POST', '/api/me/chat', body === undefined ? { pair } : { pair, body }, token)).json;
const link = async (s: Server, token: string) => (await me(s, token)).status.links[0];

test('advance: both gave their yes in advance, so the pair is connected the moment the second card appears', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const ta = await save(s, { ...ANA, lang: 'en', email: 'ana@example.org' }, true);
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? '';
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    sent.length = 0;
    const tb = await save(s, BEA_SURE, true);
    const a = await link(s, ta), b = await link(s, tb);
    assert.equal(a?.kind, 'mutual');
    assert.deepEqual([a?.me.confirm, a?.me.share, a?.them.confirm, a?.connected], [1, true, 1, true]);
    assert.equal(b?.connected, true);
    assert.equal(b?.alias, 'Ana', 'the name appears once connected, as after two yeses by hand');
    // The person who was away hears it in the mail that exists for this: "you found each other", not "someone fits".
    assert.deepEqual(sent.map((m) => [m.to, m.subject]), [['ana@example.org', 'Wrapped Audio Twin: You found each other']]);
    assert.equal((await chat(s, ta, a?.pair ?? '', 'hi')).open, true);
    assert.equal((await chat(s, tb, b?.pair ?? '')).messages[0]?.body, 'hi');
  } finally {
    await s.close();
  }
});

test('advance: one gave the yes in advance, the other by hand: the chat opens with the second yes, not before', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA, true);
    const tb = await save(s, BEA_SURE);
    const seen = await link(s, tb);
    assert.deepEqual([seen?.them.confirm, seen?.them.open, seen?.me.confirm, seen?.connected], [1, true, null, false], 'Bea sees Ana said yes and is open, and has not said anything herself');
    const a = await link(s, ta);
    assert.deepEqual([a?.me.confirm, a?.me.share, a?.them.confirm, a?.connected], [1, true, null, false]);
    assert.equal((await chat(s, ta, a?.pair ?? '', 'hello?')).open, false, 'one yes opens nothing');
    assert.equal((await chat(s, tb, seen?.pair ?? '')).open, false);
    const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: seen?.pair, confirm: true, share: true }, tb);
    assert.equal(done.json.status.links[0]?.connected, true);
    assert.equal((await chat(s, ta, a?.pair ?? '')).open, true);
  } finally {
    await s.close();
  }
});

test('advance: a yes in advance and a no by hand: never connected, and the no ends it for both', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA, true);
    const tb = await save(s, BEA_SURE);
    const pair = (await link(s, tb))?.pair ?? '';
    await s.call('POST', '/api/me/verdict', { pair, confirm: false, share: false }, tb);
    assert.deepEqual((await me(s, ta)).status.links, [], 'a no is a block, as it always was');
    assert.deepEqual((await me(s, tb)).status.links, []);
    assert.equal((await chat(s, ta, pair)).open, false);
    // Neither person's setting brings the pair back.
    await s.call('PUT', '/api/me/advance', { on: true }, tb);
    assert.deepEqual((await me(s, tb)).status.links, []);
  } finally {
    await s.close();
  }
});

test('advance: the first yes in advance is not given for a pair that is not beyond doubt', async () => {
  const s = await startApi();
  try {
    // Mutual, but Bea\'s connection card names one artist where Ana\'s names two: the cards do not agree.
    const ta = await save(s, ANA, true), tb = await save(s, BEA, true);
    for (const t of [ta, tb]) {
      const l = await link(s, t);
      assert.equal(l?.kind, 'mutual');
      assert.deepEqual([l?.me.confirm, l?.them.confirm, l?.connected], [null, null, false], 'shown, and left to the people');
    }
  } finally {
    await s.close();
  }
});

test('advance: a one-way pair is never said yes to, whatever either person asked, whoever arrives first', async () => {
  for (const order of [[ANA, ONE_WAY], [ONE_WAY, ANA]]) {
    const s = await startApi();
    try {
      const tokens = [await save(s, order[0] ?? {}, true), await save(s, order[1] ?? {}, true)];
      let shown = 0;
      for (const t of tokens) {
        for (const l of (await me(s, t)).status.links) { shown++; assert.notEqual(l.kind, 'mutual'); assert.equal(l.me.confirm, null); assert.equal(l.them.confirm, null); assert.equal(l.connected, false); }
      }
      assert.ok(shown > 0, 'the pair is on a page, so this tests the refusal and not an absence');
      assert.deepEqual([...(await s.store.sync()).verdicts.keys()], [], 'not one verdict was written');
    } finally {
      await s.close();
    }
  }
});

test('advance: two wrong details of one\'s own are forgiven by the matcher, but a yes in advance is not given on them', async () => {
  const s = await startApi();
  try {
    const typedFromMemory = { ...BEA_SURE, self: { ...BEA_SURE.self, country: 'FR', age: 51 } };
    const ta = await save(s, ANA, true), tb = await save(s, typedFromMemory, true);
    for (const t of [ta, tb]) {
      const l = await link(s, t);
      assert.equal(l?.kind, 'mutual', 'shown');
      assert.deepEqual([l?.me.confirm, l?.connected], [null, false], 'and left to the people');
    }
  } finally {
    await s.close();
  }
});

test('advance: a possible twin is never said yes to', async () => {
  const s = await startApi();
  try {
    const tx = await save(s, XAVI, true), tu = await save(s, UNA, true);
    const una = await me(s, tu);
    assert.equal(una.status.links.length, 0);
    assert.equal(una.status.candidates.length, 1, 'she is offered the card behind a question, as without the choice');
    assert.deepEqual((await me(s, tx)).status.links, []);
    assert.equal((await s.store.sync()).verdicts.size, 0);
  } finally {
    await s.close();
  }
});

test('advance: taking the yes back closes the chat and drops what was written, as a no always did', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA, true), tb = await save(s, BEA_SURE, true);
    const pair = (await link(s, ta))?.pair ?? '';
    await chat(s, tb, pair, 'first line');
    const back = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: false, share: false }, ta);
    assert.deepEqual(back.json.status.links, []);
    assert.equal((await chat(s, ta, pair)).open, false);
    assert.equal((await chat(s, tb, pair)).open, false);
    assert.deepEqual(await s.store.messages(pair), []);
    assert.deepEqual((await me(s, tb)).status.links, []);
    // The yes is not given again by the choice that is still on.
    await s.call('PUT', '/api/me', { ...ANA, advance: true }, ta);
    assert.deepEqual((await me(s, ta)).status.links, []);
  } finally {
    await s.close();
  }
});

test('advance: switching the choice off stops it for the pairs that come, and keeps what was said', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA, true);
    assert.equal((await me(s, ta)).entry.advance, true);
    const off = await s.call('PUT', '/api/me/advance', { on: false }, ta);
    assert.deepEqual([off.code, off.json], [200, { advance: false }]);
    assert.equal((await me(s, ta)).entry.advance, false);
    const tb = await save(s, BEA_SURE, true);
    const a = await link(s, ta), b = await link(s, tb);
    assert.deepEqual([a?.me.confirm, a?.connected], [null, false], 'Ana switched it off: no yes from her');
    assert.deepEqual([b?.me.confirm, b?.me.share, b?.them.confirm], [1, true, null], 'Bea still asked for it');
    assert.equal((await chat(s, tb, b?.pair ?? '')).open, false);
    // Switching it off later does not take back a yes that was given.
    await s.call('PUT', '/api/me/advance', { on: false }, tb);
    assert.equal((await link(s, tb))?.me.confirm, 1);
    assert.equal((await s.call('PUT', '/api/me/advance', { on: 'yes' }, ta)).code, 400);
    assert.equal((await s.call('PUT', '/api/me/advance', { on: true })).code, 401);
  } finally {
    await s.close();
  }
});

test('advance: switching it on says yes to a pair that already waits, and opens the chat if the other said yes', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const ta = await save(s, { ...ANA, email: 'ana@example.org' });
    const code = /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? '';
    await s.call('POST', '/api/mail', { code, action: 'ok' });
    const tb = await save(s, BEA_SURE, true);
    sent.length = 0;
    assert.equal((await link(s, tb))?.connected, false);
    await s.call('PUT', '/api/me/advance', { on: true }, tb);
    assert.equal((await link(s, tb))?.connected, false, 'Bea said her yes already; Ana has not');
    await s.call('PUT', '/api/me/advance', { on: true }, ta);
    assert.equal((await link(s, ta))?.connected, true);
    assert.equal((await link(s, tb))?.connected, true);
    assert.deepEqual(sent.map((m) => m.subject), []);
  } finally {
    await s.close();
  }
});

test('advance: saving the whole card again keeps the choice as it is, and the card form can set it for a new card', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA);
    assert.equal((await me(s, ta)).entry.advance, false, 'off unless asked for');
    await s.call('PUT', '/api/me/advance', { on: true }, ta);
    // An edit form that was opened before the switch must not undo it.
    assert.equal((await s.call('PUT', '/api/me', { ...ANA, advance: false }, ta)).code, 200);
    assert.equal((await me(s, ta)).entry.advance, true);
    assert.equal((await me(s, await save(s, BEA, true))).entry.advance, true);
    assert.equal((await me(s, await save(s, BEA, false))).entry.advance, false);
  } finally {
    await s.close();
  }
});

test('advance: the page can tell a yes given in advance from one given by hand', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA, true), tb = await save(s, BEA_SURE);
    assert.equal((await link(s, ta))?.me.early, true);
    assert.equal((await link(s, tb))?.me.early, false);
    const pair = (await link(s, tb))?.pair ?? '';
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
    assert.equal((await link(s, tb))?.me.early, false, 'a yes by hand is not an advance yes');
    assert.equal((await link(s, ta))?.me.early, true, 'and the other one is still told as before');
    const early = [...(await s.store.sync()).verdicts.values()].filter((v) => v.early);
    assert.equal(early.length, 1, 'the store keeps the mark with the verdict, for one person only');
  } finally {
    await s.close();
  }
});
