// The holes on a person's way through the site: what the pages hand on, and what the server lets a person do while filling in a card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { blankDraft, hasOwnWords } from '../src/client/draft.ts';
import { yesWithoutChatText } from '../src/client/cards.ts';
import { LOCALES } from '../src/domain/locales.ts';
import type { CreateEntryResponse, Link, MeResponse } from '../src/domain/types.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { onlyFills } from '../src/server/entry.ts';
import { startApi } from './helpers/api-server.ts';

test('a draft that is only the guess of the own country is no card in progress: the comparison keeps the saved card', () => {
  const blank = blankDraft();
  assert.equal(hasOwnWords(blank), false);
  // Opening the form writes this much into the tab's draft, with the country the connection came from.
  assert.equal(hasOwnWords({ ...blank, self: { ...blank.self, country: 'GB' }, guessed: { claim: false, self: true } }), false);
  // The same country, once the person chose it, is theirs.
  assert.equal(hasOwnWords({ ...blank, self: { ...blank.self, country: 'GB' } }), true);
  assert.equal(hasOwnWords({ ...blank, self: { ...blank.self, age: '31' }, guessed: { claim: false, self: true } }), true);
  // A city the person typed about themselves is theirs, whatever the country beside it is.
  assert.equal(hasOwnWords({ ...blank, self: { ...blank.self, country: 'GB', place: 'Leeds' }, guessed: { claim: false, self: true } }), true);
  assert.equal(hasOwnWords({ ...blank, claim: { ...blank.claim, a1: 'Trueno', a2: 'Kacey Musgraves' } }), true);
});

test('a one-way yes says what is true: "both confirmed" only once the other side has said yes', () => {
  const t = MESSAGES.en;
  const link = (them: Link['them']): Link => ({ pair: 'a:b', kind: 'inbound', aboutMe: null, myCard: null, contradictions: 0, me: { confirm: 1, share: false }, them, connected: false, bits: 20, alias: null, together: [] });
  // The chat needs the twin's yes and this person's own opening: "as soon as your twin says yes" would promise it without the second.
  assert.equal(yesWithoutChatText(link({ confirm: null, open: false }), t), t.waitYesFirst);
  assert.equal(yesWithoutChatText(link({ confirm: 0, open: false }), t), t.waitYesFirst);
  assert.equal(yesWithoutChatText(link({ confirm: 1, open: false }), t), t.waitShare);
  for (const locale of LOCALES) assert.notEqual(MESSAGES[locale].waitYesFirst, MESSAGES[locale].cn.sent, locale);
});

test('the second artist field has a name of its own in every language, and the answer limit names a time', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const name = (visible: string, who: string): string => `${visible} ${who}`.trim();
    assert.notEqual(name(t.linkFrom, t.linkFromWho), name(t.linkTo, t.linkToWho), locale);
    // A bare preposition ("to") names nothing: either the words say more, or the hidden words do.
    assert.ok(t.linkToWho !== '' || t.linkTo.split(/\s+/).length > 1, `${locale}: the field must be named`);
    // Where the visible words already say "artist", the hidden ones would be heard as a stutter ("First link artist, first artist").
    for (const [visible, hidden] of [[t.linkFrom, t.linkFromWho], [t.linkTo, t.linkToWho]] as const) {
      const noun = hidden.toLowerCase().split(/\s+/).pop()?.slice(0, 5) ?? '';
      assert.ok(!hidden || !visible.toLowerCase().includes(noun), `${locale}: "${visible}" already names the field, so "${hidden}" is said twice`);
    }
    assert.ok(t.saving.length > 0 && t.loading.length > 0, locale);
  }
  assert.match(MESSAGES.en.candLimit, /hour/);
  assert.match(MESSAGES.en.candLimit, /tomorrow/);
});

test('onlyFills: a save that adds to what is empty, and nothing else', () => {
  const before = { age: null, sign: 'leo', self: { artists: [], place: { label: 'Oslo', lat: 59.9, lon: 10.7 }, joined: null } };
  assert.equal(onlyFills(before, before), true, 'nothing changed');
  assert.equal(onlyFills(before, { ...before, age: 30 }), true);
  assert.equal(onlyFills(before, { ...before, self: { ...before.self, artists: ['A'] } }), true);
  assert.equal(onlyFills(before, { ...before, self: { ...before.self, joined: { y: 2020, m: 1 } } }), true);
  assert.equal(onlyFills(before, { ...before, sign: 'aries' }), false, 'a fact that is there is changed');
  assert.equal(onlyFills(before, { ...before, sign: null }), false, 'a fact that is there is taken away');
  assert.equal(onlyFills(before, { ...before, self: { ...before.self, place: { label: 'Bergen', lat: 60.4, lon: 5.3 } } }), false);
  assert.equal(onlyFills({ self: { artists: ['A'] } }, { self: { artists: ['A', 'B'] } }), false, 'a list that has entries is not filled');
});

test('"make the match surer" can answer all nine questions and a few more, and the ten saves for changing a fact stay whole', async () => {
  const s = await startApi();
  try {
    const card = { lang: 'en', consent: { adult: true, store: true }, self: { artists: [], genres: [], songs: [] }, claim: { place: { label: 'Oslo', lat: 59.9, lon: 10.7 }, link: { artists: ['Paper Orbit', 'Neon Heron'] } } };
    const token = (await s.call<CreateEntryResponse>('POST', '/api/entries', card)).json.token;
    const answers: ((c: typeof card) => unknown)[] = [
      (c) => ({ ...c, self: { ...c.self, country: 'DE' } }),
      (c) => ({ ...c, self: { ...c.self, age: 30 } }),
      (c) => ({ ...c, self: { ...c.self, sign: 'leo' } }),
      (c) => ({ ...c, self: { ...c.self, listen: 'evening' } }),
      (c) => ({ ...c, self: { ...c.self, joined: { y: 2016, m: 3 } } }),
      (c) => ({ ...c, self: { ...c.self, artists: ['Trueno'] } }),
      (c) => ({ ...c, self: { ...c.self, genres: ['dream pop'] } }),
      (c) => ({ ...c, claim: { ...c.claim, country: 'NO' } }),
      (c) => ({ ...c, claim: { ...c.claim, age: 40 } }),
      (c) => ({ ...c, claim: { ...c.claim, sign: 'aries' } }),
      (c) => ({ ...c, claim: { ...c.claim, listen: 'morning' } }),
      (c) => ({ ...c, claim: { ...c.claim, joined: { y: 2020, m: 1 } } }),
    ];
    let current: unknown = card;
    const codes: number[] = [];
    for (const answer of answers) { current = answer(current as typeof card); codes.push((await s.call('PUT', '/api/me', current, token)).code); }
    assert.deepEqual(codes, Array<number>(12).fill(200), 'twelve answers, each a save that fills an empty place');
    // Changing what is on the card is what the limit of ten is for, and the answers above did not use any of it.
    const changes: number[] = [];
    for (let i = 0; i < 11; i++) changes.push((await s.call('PUT', '/api/me', { ...(current as typeof card), self: { ...(current as typeof card).self, age: 31 + i } }, token)).code);
    assert.deepEqual(changes, [...Array<number>(10).fill(200), 429]);
    const me = await s.call<MeResponse>('GET', '/api/me', undefined, token);
    assert.equal(me.json.entry.self.age, 40, 'the eleventh change was refused');
  } finally {
    await s.close();
  }
});
