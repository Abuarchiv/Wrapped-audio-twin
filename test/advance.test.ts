// A yes given in advance. Only a pair that the matcher shows as a link in both directions, with the two connection cards
// naming the same two artists and nothing contradicting, is said yes to; the chat still opens only when both said yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { CreateEntryResponse, MeResponse, MessagesResponse, VerdictResponse } from '../src/domain/types.ts';
import type { Mail } from '../src/server/mail.ts';
import { startApi } from './helpers/api-server.ts';
import { normalizeEntry } from '../src/server/entry.ts';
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

/** People the site already holds, who have nothing to do with the cards under test: they make a pair of artists as rare as it is on the live site. */
async function strangers(s: Server, n: number): Promise<void> {
  const cities = [['ES', 41.39, 2.17], ['DE', 52.52, 13.4], ['MX', 19.43, -99.13], ['US', 40.71, -74.01], ['BR', -23.55, -46.63], ['FR', 48.86, 2.35], ['JP', 35.68, 139.69]] as const;
  const signs = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
  for (let i = 0; i < n; i++) {
    const [cc, lat, lon] = cities[i % cities.length] as (typeof cities)[number], [tc, tlat, tlon] = cities[(i * 3 + 1) % cities.length] as (typeof cities)[number];
    const entry = normalizeEntry({
      consent: { adult: true, store: true },
      self: { country: cc, place: { label: 'x', lat: lat + (i % 7) * 0.1, lon }, age: 18 + (i % 25), sign: signs[i % 12], artists: [`Own ${i}`] },
      claim: { country: tc, place: { label: 'y', lat: tlat, lon: tlon }, age: 18 + ((i * 7) % 25), sign: signs[(i * 5) % 12], link: { artists: [`Left ${i}`, `Right ${i}`], shared: 3 + (i % 30), genre: 'pop' } },
    });
    await s.store.insert(`stranger-${i}`, `hash-${i}`, entry, Date.now());
  }
}

// What the shared poster of Ana's connection card shows to anyone: the two artists, the count of shared artists, the genre and the song.
const POSTER = { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: { title: 'Dime', artist: 'Trueno' } };
const ANA_POSTED = { ...ANA, claim: { ...ANA.claim, link: POSTER } };
/** A card that says nothing about its owner and holds what the poster shows: the attack of the audit (privacy-attack-01). */
const FROM_POSTER = { alias: 'Eve', contact: '', lang: 'en', consent: { adult: true, store: true }, self: {}, claim: { link: POSTER } };

test('advance: whoever copies what the shared poster shows gets no yes in advance, however the card is made up afterwards', async () => {
  const s = await startApi();
  try {
    await strangers(s, 300);
    const ta = await save(s, ANA_POSTED, true);
    const te = await save(s, FROM_POSTER);
    const attempt = async (what: string): Promise<void> => {
      const l = (await me(s, ta)).status.links[0];
      assert.equal(l?.kind, 'mutual', `${what}: the card is shown to Ana as a link, as it always was`);
      assert.deepEqual([l?.me.confirm, l?.me.early, l?.connected], [null, false, false], `${what}: but no yes was given for Ana`);
      const own = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: l?.pair, confirm: true, share: true }, te);
      assert.equal(own.json.status.links[0]?.connected ?? false, false, `${what}: and the yes of the other card opens nothing`);
      assert.equal((await chat(s, ta, l?.pair ?? '')).open, false, `${what}: no chat`);
    };
    await attempt('a blank card');
    // It reads what the link shows about it (Ana's description of the person she is looking for) and copies that into its own details.
    const seen = (await me(s, te)).status.links[0]?.aboutMe?.card;
    assert.ok(seen, 'the link tells the card what Ana says about her twin');
    const copied = { ...FROM_POSTER, self: { country: seen.country, place: { lat: seen.place ? 52.52 : 0, lon: 13.4 }, age: seen.age, sign: seen.sign, listen: seen.listen, joined: seen.joined } };
    assert.equal((await s.call('PUT', '/api/me', copied, te)).code, 200);
    await attempt('a card with the details Ana says about her twin');
    // It also guesses what is common about a person.
    assert.equal((await s.call('PUT', '/api/me', { ...copied, claim: { ...copied.claim, country: 'ES', age: 30, sign: 'virgo', listen: 'evening' } }, te)).code, 200);
    await attempt('a card that guesses the commonest details');
  } finally {
    await s.close();
  }
});

test('advance: a stranger who knows only two of a person\'s details cannot spend the yes either, and two cards that tell three of them each can', async () => {
  const s = await startApi();
  try {
    await strangers(s, 300);
    const ta = await save(s, ANA_POSTED, true);
    // Somebody who knows where Ana lives and how old she is: two facts, the rest of the card is the poster's.
    const acquaintance = { ...FROM_POSTER, self: { country: 'ES' }, claim: { country: 'DE', age: 29, link: POSTER } };
    const tf = await save(s, acquaintance);
    const l = (await me(s, ta)).status.links[0];
    assert.equal(l?.me.confirm ?? null, null, 'two facts are not enough');
    assert.equal((await me(s, tf)).status.links[0]?.me.confirm ?? null, null);
    // The twin, who told the site about herself and describes Ana on three facts or more (as Bea does): the yes is given.
    await s.call('DELETE', '/api/me', undefined, tf);
    const tb = await save(s, { ...BEA, claim: { ...BEA.claim, link: POSTER } }, true);
    const a = (await me(s, ta)).status.links[0], b = (await me(s, tb)).status.links[0];
    assert.equal(a?.sure, true);
    assert.deepEqual([a?.me.confirm, a?.connected, b?.connected], [1, true, true]);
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

// Bea's card after she changed it to someone else entirely: other name, country, age, sign and artists, and a Wrapped about another person.
const BEA_OTHER = { ...BEA_SURE, alias: 'Mallory', self: { ...BEA_SURE.self, country: 'US', age: 61, sign: 'leo', artists: ['Zaz'] }, claim: { ...BEA_SURE.claim, country: 'US', age: 70 } };
// Bea's card with the same two connection artists but nothing else a person could check: no more evidence than a guess would carry.
const BEA_BARE = { ...BEA_SURE, self: { artists: ['Zaz'] }, claim: { link: { artists: ['Trueno', 'Kacey Musgraves'] } } };

test('advance: a yes given in advance counts only while the pair is still beyond doubt: a card changed afterwards cannot keep it', async () => {
  for (const changed of [BEA_OTHER, BEA_BARE]) {
    const s = await startApi();
    try {
      const ta = await save(s, ANA, true), tb = await save(s, BEA_SURE);
      const pair = (await link(s, tb))?.pair ?? '';
      assert.equal((await link(s, tb))?.them.confirm, 1, 'Ana\'s yes stands while the cards mirror each other');
      assert.equal((await s.call('PUT', '/api/me', changed, tb)).code, 200);
      // Bea sees the pair, if at all, as one nobody has said yes to.
      const b = (await me(s, tb)).status.links.find((l) => l.pair === pair);
      assert.deepEqual([b?.them.confirm ?? null, b?.them.open ?? false], [null, false], 'Ana\'s yes is no longer shown to Bea');
      const a = (await me(s, ta)).status.links.find((l) => l.pair === pair);
      assert.deepEqual([a?.me.confirm ?? null, a?.me.early ?? false], [null, false], 'and Ana is asked again, as for any pair');
      // Bea saying yes by hand now opens nothing, and the chat endpoint agrees.
      const done = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
      assert.equal((done.json as Partial<VerdictResponse>).status?.links.find((l) => l.pair === pair)?.connected ?? false, false);
      assert.equal((await me(s, ta)).status.links.find((l) => l.pair === pair)?.connected ?? false, false);
      assert.equal((await chat(s, tb, pair, 'hello')).open, false);
      assert.equal((await chat(s, ta, pair)).open, false);
      assert.deepEqual(await s.store.messages(pair), []);
      // Ana would have to say yes herself, with the facts of the card in front of her.
      if (a) {
        const yes = await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair, confirm: true, share: true }, ta);
        assert.equal(yes.json.status.links.find((l) => l.pair === pair)?.connected, true, 'a yes by hand is a yes');
      }
    } finally {
      await s.close();
    }
  }
});

test('advance: a pair that is already open closes when the card that earned the yes in advance is changed, as far as that yes is concerned', async () => {
  for (const changed of [BEA_OTHER, BEA_BARE]) {
    const s = await startApi();
    try {
      const ta = await save(s, ANA, true), tb = await save(s, BEA_SURE);
      const pair = (await link(s, tb))?.pair ?? '';
      // Bea says yes by hand: the pair is open, Ana's yes having been given in advance.
      await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: true }, tb);
      assert.equal((await chat(s, ta, pair, 'hello')).open, true);
      assert.equal((await s.call('PUT', '/api/me', changed, tb)).code, 200);
      // Ana never looked at the new card: her yes was for the old one. Nothing is open until she says yes herself.
      assert.equal((await chat(s, ta, pair)).open, false);
      assert.equal((await chat(s, tb, pair, 'still there?')).open, false);
      assert.equal((await me(s, ta)).status.links.find((l) => l.pair === pair)?.connected ?? false, false);
      assert.equal((await me(s, tb)).status.links.find((l) => l.pair === pair)?.connected ?? false, false);
      assert.equal((await me(s, ta)).chats.length, 0, 'not in the list of chats either');
    } finally {
      await s.close();
    }
  }
});

test('advance: the choice does not overwrite an answer that was already given, even one without the chat', async () => {
  const s = await startApi();
  try {
    const ta = await save(s, ANA), tb = await save(s, BEA_SURE);
    const pair = (await link(s, tb))?.pair ?? '';
    // Bea said "that is me" by hand but did not want to be contacted yet.
    await s.call('POST', '/api/me/verdict', { pair, confirm: true, share: false }, tb);
    await s.call('PUT', '/api/me/advance', { on: true }, tb);
    assert.deepEqual([(await link(s, tb))?.me.confirm, (await link(s, tb))?.me.share, (await link(s, tb))?.me.early], [1, false, false], 'her own answer stands');
    await s.call('PUT', '/api/me/advance', { on: true }, ta);
    assert.equal((await link(s, ta))?.connected, false, 'Bea is not open to contact: no chat');
  } finally {
    await s.close();
  }
});

test('advance: the person who gave the yes in advance hears about the card that arrived in words that are true, and so does the one whose yes the switch gave', async () => {
  const sent: Mail[] = [];
  const s = await startApi({ send: async (m) => { sent.push(m); } });
  try {
    const confirmed = async (card: object, advance: boolean): Promise<string> => {
      const t = await save(s, card, advance);
      await s.call('POST', '/api/mail', { code: /[?&]c=([A-Za-z0-9_-]+)/.exec(sent.at(-1)?.text ?? '')?.[1] ?? '', action: 'ok' });
      return t;
    };
    await confirmed({ ...ANA, lang: 'en', email: 'ana@example.org' }, true);
    sent.length = 0;
    await save(s, BEA_SURE);
    assert.deepEqual(sent.map((m) => [m.to, m.subject]), [['ana@example.org', 'Wrapped Audio Twin: Your yes is waiting']], 'not "Someone fits your card, decide": her yes is given');
    assert.doesNotMatch(sent[0]?.text ?? '', /decide whether/);
  } finally {
    await s.close();
  }
  const more: Mail[] = [];
  const t = await startApi({ send: async (m) => { more.push(m); } });
  try {
    const confirmed = async (card: object, advance: boolean): Promise<string> => {
      const tok = await save(t, card, advance);
      await t.call('POST', '/api/mail', { code: /[?&]c=([A-Za-z0-9_-]+)/.exec(more.findLast((m) => /confirm your email/.test(m.subject))?.text ?? '')?.[1] ?? '', action: 'ok' });
      return tok;
    };
    // Two identical cards of Bea's make the pair ambiguous: nobody is said yes to. When one is deleted the pair is clear, and
    // the next time Ana switches the choice on, it covers Bea's yes as well: Bea hears that, in the words that are true.
    const ta = await confirmed({ ...ANA, email: 'ana@example.org', lang: 'en' }, false);
    const te = await save(t, { ...BEA_SURE, alias: 'Eve' });
    const tb = await confirmed({ ...BEA_SURE, email: 'bea@example.org', lang: 'en' }, true);
    assert.ok((await me(t, ta)).status.links.length > 0 && (await me(t, ta)).status.links.every((l) => l.me.confirm === null), 'ambiguous: nothing was said');
    assert.equal((await t.call('DELETE', '/api/me', undefined, te)).code, 200);
    assert.deepEqual([(await link(t, tb))?.me.confirm, (await link(t, ta))?.me.confirm], [null, null], 'a deleted card does not trigger it: the choice is applied when a card is saved or the choice is switched on');
    more.length = 0;
    await t.call('PUT', '/api/me/advance', { on: true }, ta);
    assert.deepEqual([(await link(t, ta))?.connected, (await link(t, tb))?.me.early], [true, true]);
    assert.deepEqual(more.map((m) => [m.to, m.subject]), [['bea@example.org', 'Wrapped Audio Twin: You found each other']]);
  } finally {
    await t.close();
  }
});

test('advance: a card that is or was listed for people like its owner never says yes in advance, however well another card mirrors it', async () => {
  // Listed while saved; listed later; and listed once, then taken out of the list again: a card copied in the meantime stays.
  const ways: [string, (s: Server) => Promise<string>][] = [
    ['listed', (s) => save(s, { ...ANA, visible: true }, true)],
    ['listed later', async (s) => { const t = await save(s, ANA, true); await s.call('PUT', '/api/me/visible', { on: true }, t); return t; }],
    ['listed once', async (s) => { const t = await save(s, ANA, true); await s.call('PUT', '/api/me/visible', { on: true }, t); await s.call('PUT', '/api/me/visible', { on: false }, t); return t; }],
  ];
  for (const [name, make] of ways) {
    const s = await startApi();
    try {
      const ana = await make(s);
      // A card that mirrors hers without doubt, as one written with her card in hand would.
      const mirror = await save(s, BEA_SURE);
      const seen = await link(s, mirror);
      assert.deepEqual([seen?.kind, seen?.sure, seen?.them.confirm], ['mutual', true, null], `${name}: beyond doubt, and no yes from her`);
      await s.call<VerdictResponse>('POST', '/api/me/verdict', { pair: seen?.pair, confirm: true, share: true }, mirror);
      assert.equal((await chat(s, mirror, seen?.pair ?? '', 'hi')).open, false, `${name}: the chat stays shut until she says yes herself`);
      // Switching the choice on again, which covers the pairs that wait, says yes to nothing either.
      await s.call('PUT', '/api/me/advance', { on: true }, ana);
      assert.equal((await link(s, mirror))?.them.confirm, null, `${name}: switched on again`);
      assert.equal((await link(s, ana))?.me.confirm, null, `${name}: her page asks her`);
    } finally {
      await s.close();
    }
  }
});
