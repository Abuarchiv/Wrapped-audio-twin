import assert from 'node:assert/strict';
import test from 'node:test';
import { MIN_CROWD, ageSpan, artistNames, peekAnswer, peekTable, standOf } from '../src/domain/stand.ts';
import type { Verdict } from '../src/domain/match.ts';
import { SIGNS } from '../src/domain/types.ts';
import type { Sign, StoredEntry } from '../src/domain/types.ts';

const HOUR = 3_600_000, NOW = 1_800_000_000_000;

function card(id: string, o: { country?: string; twin?: string; artists?: string[]; link?: string[]; genres?: string[]; sign?: Sign; age?: number } = {}): StoredEntry {
  const profile = { country: null, place: null, age: null, sign: null, listen: null, joined: null };
  return {
    id, alias: `name-${id}`, contact: `@${id}`, email: null, lang: 'en',
    self: { ...profile, country: o.country ?? null, age: o.age ?? null, sign: o.sign ?? null, artists: o.artists ?? [], genres: o.genres ?? [], songs: [] },
    claim: { ...profile, country: o.twin ?? null, link: { artists: o.link ?? [], shared: null, genre: null, song: null }, gift: { title: null, artist: null, plays: null } },
  };
}
const many = (n: number, make: (i: number) => StoredEntry): StoredEntry[] => Array.from({ length: n }, (_, i) => make(i));

test('Stand: one card reveals nothing but that it exists', () => {
  const one = card('a', { country: 'DE', artists: ['Trueno'], genres: ['latin r&b'], sign: 'pisces', age: 29 });
  const stand = standOf([one], new Map([['a', NOW - HOUR]]), new Map(), NOW);
  assert.deepEqual(stand, { day: 1, week: 1, latest: NOW - HOUR, twins: 0, countries: 1, places: [], wanted: [], artists: [], genres: [], sign: null, listen: null, age: null });
  assert.doesNotMatch(JSON.stringify(stand), /DE|Trueno|latin|pisces|29|name-a|@a/);
});

test('Stand: a country shows from three cards, an artist or genre from five, counted once per card', () => {
  const cards = [
    ...many(3, (i) => card(`de${i}`, { country: 'DE', artists: ['trueno', 'trueno '], link: ['TRUENO'] })), // one card, one vote
    ...many(2, (i) => card(`br${i}`, { country: 'BR', artists: ['Trueno'], genres: ['Latin R&B'] })),
    ...many(5, (i) => card(`us${i}`, { country: 'US', artists: [i < 2 ? 'rosalía' : 'Rosalía'], genres: ['latin r&b'] })),
  ];
  const stand = standOf(cards, new Map(), new Map(), NOW);
  assert.deepEqual(stand.places, [['US', 5], ['DE', 3]], 'Brazil has two cards: too few to name');
  assert.equal(stand.countries, 3);
  assert.deepEqual(stand.artists, [['Rosalía', 5], ['Trueno', 5]], 'repeats within a card do not add up; a spelling with capitals wins over one typed small');
  assert.deepEqual(stand.genres, [['latin r&b', 7]], 'genres are written small');
});

test('Stand: lists stop at five, and a name too long to be an artist never shows', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'x'.repeat(41)];
  const stand = standOf(many(6, (i) => card(`c${i}`, { artists: names.slice(i === 0 ? 1 : 0) })), new Map(), new Map(), NOW);
  assert.deepEqual(stand.artists.map(([name]) => name), ['b', 'c', 'd', 'e', 'f'], '"a" is on five cards, the others on six');
});

test('Stand: new cards by day and week, the newest one, and pairs where both said yes', () => {
  const cards = many(4, (i) => card(`c${i}`));
  const created = new Map([['c0', NOW - HOUR], ['c1', NOW - 30 * HOUR], ['c2', NOW - 8 * 24 * HOUR]]); // c3: unknown age
  const yes: Verdict = { confirm: 1, share: 1 }, no: Verdict = { confirm: 0, share: 0 };
  const verdicts = new Map([['c0:c1|c0', yes], ['c0:c1|c1', yes], ['c2:c3|c2', yes], ['c2:c3|c3', no], ['c0:c2|c0', yes]]);
  const stand = standOf(cards, created, verdicts, NOW);
  assert.deepEqual([stand.day, stand.week, stand.latest, stand.twins], [1, 2, NOW - HOUR, 1]);
});

test('Stand: star sign, listening time and age only speak for a crowd', () => {
  const few = standOf(many(9, (i) => card(`c${i}`, { sign: 'leo', age: 20 + i })), new Map(), new Map(), NOW);
  assert.deepEqual([few.sign, few.age], [null, null]);
  const crowd = standOf(many(11, (i) => card(`c${i}`, { sign: i < 3 ? 'leo' : i < 5 ? 'virgo' : SIGN_REST[i - 5] ?? 'aries', age: 20 + i })), new Map(), new Map(), NOW);
  assert.deepEqual([crowd.sign, crowd.age, crowd.listen], ['leo', 25, null]);
});
const SIGN_REST: Sign[] = ['aries', 'taurus', 'gemini', 'cancer', 'libra', 'scorpio'];

test('News since a visit: cards added since then exactly, and the twin\'s country only as "several", from whole days before today', async () => {
  const { newsSince } = await import('../src/domain/stand.ts');
  const me = { ...card('me', { country: 'DE' }), claim: { ...card('me').claim, country: 'IS' } };
  const day = 24 * HOUR, today = Math.floor(NOW / day) * day;
  const cards = [me, card('old', { country: 'IS' }), ...many(5, (i) => card(`is${i}`, { country: 'IS' })), ...many(2, (i) => card(`no${i}`, { country: 'NO' }))];
  const created = new Map<string, number>([
    ['me', today - 9 * day], ['old', today - 8 * day],
    ['is0', today - 3 * day + HOUR], ['is1', today - 2 * day + HOUR], ['is2', today - 2 * day + 2 * HOUR], ['is3', today - day + HOUR], ['is4', today - day + 2 * HOUR],
    ['no0', today - 2 * day], ['no1', NOW - HOUR],
  ]);
  const since = today - 4 * day + 5 * HOUR;
  assert.deepEqual(newsSince(cards, created, me, since, NOW), { added: 7, inCountry: true, country: 'IS' }, 'the own card and older cards are not news');
  assert.equal(JSON.stringify(newsSince(cards, created, me, since, NOW)).includes('name-'), false);
  assert.equal(newsSince(cards, created, me, today - 2 * day + 90 * 60_000, NOW).inCountry, false, 'four cards from Iceland from that day on are too few to say');
  assert.deepEqual(newsSince(cards, created, me, NOW, NOW), { added: 0, inCountry: false, country: 'IS' });
  const noCountry = { ...me, claim: { ...me.claim, country: null } };
  assert.deepEqual(newsSince(cards, created, noCountry, since, NOW), { added: 7, inCountry: false, country: null }, 'a twin card without a country has no country to count');
});

test('News since a visit: one more card from the twin\'s country gives the same answer, at any hour of the day and for any time asked about', async () => {
  // Anyone can point their own twin's country at a country with few cards, and the cards counted include those of people who
  // never chose to be listed. A number that moves by one card, or an answer that changes within the day, would show when one arrives.
  const { newsSince } = await import('../src/domain/stand.ts');
  const me = { ...card('me'), claim: { ...card('me').claim, country: 'IS' } };
  const day = 24 * HOUR, today = Math.floor(NOW / day) * day;
  const ask = (n: number, now: number, since: number) => {
    const cards = [me, ...many(n, (i) => card(`is${i}`, { country: 'IS' }))];
    const { inCountry, country } = newsSince(cards, new Map(cards.map((c, i) => [c.id, today - day + i * 60_000] as const)), me, since, now);
    return { inCountry, country }; // the count of all cards is public and may move by one
  };
  for (const [a, b] of [[6, 7], [9, 10], [20, 21]] as const) assert.deepEqual(ask(a, NOW, today - 5 * day), ask(b, NOW, today - 5 * day), `${a} and ${b} cards`);
  // A card of today does not count before midnight; yesterday's cards count the whole day through.
  const [early, late] = [today + HOUR, today + 23 * HOUR];
  assert.deepEqual(ask(5, early, today - 5 * day), ask(5, late, today - 5 * day));
  // The time asked about only counts in whole days: a minute earlier or later in the same day makes no difference to the country.
  const noon = today - 5 * day + 12 * HOUR;
  assert.equal(ask(5, NOW, noon - 60_000).inCountry, ask(5, NOW, noon + 60_000).inCountry);
  assert.equal(ask(4, NOW, today - 5 * day).inCountry, false);
  assert.equal(ask(5, NOW, today - 5 * day).inCountry, true);
});

test('Artist names for suggestions: the floor of the public totals, one spelling, the most named first', () => {
  const cards = [
    ...many(5, (i) => card(`a${i}`, { artists: [i < 2 ? 'rosalía' : 'Rosalía'], link: ['Trueno'] })),
    ...many(4, (i) => card(`b${i}`, { artists: ['Only Four'] })),
    ...many(6, (i) => card(`c${i}`, { link: ['Trueno', 'x'.repeat(41)] })),
  ];
  assert.deepEqual(artistNames(cards), ['Trueno', 'Rosalía'], 'four cards are too few to name, a name too long for an artist never shows, and the spelling is the one the totals use');
  assert.deepEqual(artistNames(cards, 1), ['Trueno'], 'the list is cut at its limit');
  assert.deepEqual(artistNames(many(4, (i) => card(`d${i}`, { artists: ['Trueno'] }))), [], 'nothing below the floor, whatever the limit');
});

test('Artist names and totals: a name that points elsewhere gets no votes, however many cards write it', () => {
  const ads = ['Free tix: tix-scam.example/x', 'follow @someone', 'call +49 170 1234567', 'mail me bea at gmail dot com', 'https://tix.example'];
  const cards = many(5, (i) => card(`a${i}`, { artists: [...ads, 'Blink-182'], link: ['21 Savage', 'The 1975'] }));
  assert.deepEqual(artistNames(cards).sort(), ['21 Savage', 'Blink-182', 'The 1975'], 'names with digits are artists; links, handles and numbers to call are not');
  assert.deepEqual(standOf(cards, new Map(), new Map(), NOW).artists.map(([name]) => name).sort(), ['21 Savage', 'Blink-182', 'The 1975'], 'the pulse shows the same');
});

test('Artist names: the list is short, so that it says little about the cards behind it', () => {
  // Ten artists a card, fifteen cards of five apiece: 150 names that each reach the floor.
  const cards = Array.from({ length: 15 }, (_, g) => many(5, (i) => card(`g${g}-${i}`, { artists: Array.from({ length: 10 }, (_, k) => `Band ${g * 10 + k}`) }))).flat();
  assert.equal(artistNames(cards).length, 100, 'at most one hundred');
  assert.equal(artistNames(cards, 150).length, 150, 'the cut is the limit, not the floor');
});

test('Stand: where twins are wanted names a country only from ten twin cards of the last days, and never a card', () => {
  const DAY = 24 * HOUR;
  const fresh = (prefix: string, n: number, twin: string, own = 'DE'): [StoredEntry[], [string, number][]] => {
    const cards = many(n, (i) => card(`${prefix}${i}`, { country: own, twin, age: 20 + i }));
    return [cards, cards.map((c, i) => [c.id, NOW - HOUR * (i + 1)])];
  };
  const [us, usAt] = fresh('us', 12, 'US'), [br, brAt] = fresh('br', 9, 'BR'), [pl, plAt] = fresh('pl', 10, 'PL');
  // Ten cards that name Spain, but from before the window: a wish of last month is not today's.
  const old = many(10, (i) => card(`old${i}`, { twin: 'ES' }));
  const oldAt: [string, number][] = old.map((c) => [c.id, NOW - 5 * DAY]);
  const stand = standOf([...us, ...br, ...pl, ...old], new Map([...usAt, ...brAt, ...plAt, ...oldAt]), new Map(), NOW);
  assert.deepEqual(stand.wanted, [['US', 12], ['PL', 10]], 'nine is no crowd; five days is not "the last days"');
  assert.equal(standOf([...us, ...br], new Map(), new Map(), NOW).wanted.length, 0, 'a card whose age is unknown counts for nothing');
  // The country the person lives in is not what is wanted: only the twin's side of the card counts.
  const home = many(12, (i) => card(`h${i}`, { country: 'FR' }));
  assert.deepEqual(standOf(home, new Map(home.map((c) => [c.id, NOW - HOUR])), new Map(), NOW).wanted, []);
  // At most three countries, the most named first; nothing else about the cards comes with them.
  const four = ['US', 'GB', 'MX', 'JP'].flatMap((cc, k) => { const [cards, at] = fresh(cc, 10 + k, cc); return cards.map((c, i) => [c, at[i]] as const); });
  const top = standOf(four.map(([c]) => c), new Map(four.map(([c, at]) => [c.id, at?.[1] ?? 0])), new Map(), NOW);
  assert.deepEqual(top.wanted, [['JP', 13], ['MX', 12], ['GB', 11]]);
  assert.doesNotMatch(JSON.stringify(top.wanted), /name-|@|2\d{3}/);
});

// "Is a card already describing you?" ---------------------------------------------------------------------------

/** A card whose twin is described as `claim` says. */
const twin = (id: string, claim: { country?: string; age?: number; sign?: Sign }): StoredEntry => {
  const c = card(id);
  return { ...c, claim: { ...c.claim, country: claim.country ?? null, age: claim.age ?? null, sign: claim.sign ?? null } };
};
/** Small deterministic random numbers, so that a failure names a population that can be built again. */
const lcg = (seed: number) => () => (seed = (seed * 1_664_525 + 1_013_904_223) % 4_294_967_296) / 4_294_967_296;

test('peek: ages fall into fixed bands of three and six, never a window that follows the asker', () => {
  assert.deepEqual(ageSpan(18, 3), [18, 20]);
  assert.deepEqual(ageSpan(20, 3), [18, 20]);
  assert.deepEqual(ageSpan(21, 3), [21, 23]);
  assert.deepEqual(ageSpan(26, 6), [24, 29]);
  assert.deepEqual(ageSpan(29, 6), [24, 29]);
  assert.deepEqual(ageSpan(110, 6), [108, 110], 'nobody is older than 110');
});

test('peek: a crowd is told when it has ten cards and the rest of its parent is ten or more, so that the smallest crowd is left out if it is not', () => {
  const crowd = (n: number, prefix: string, claim: { country?: string; age?: number; sign?: Sign }) => many(n, (i) => twin(`${prefix}${i}`, claim));
  const base = [...crowd(10, 'a', { country: 'DE', age: 25, sign: 'leo' }), ...crowd(11, 'b', { country: 'DE', age: 31, sign: 'leo' })];
  // Two told bands of 10 and 11 would leave no card in the country: subtracting them from the country's count would give
  // nothing, and a single card more would give 1. Zero is treated like one to nine, so that the card does not show.
  let told = peekTable(base);
  assert.deepEqual([...told.keys()].sort(), ['A|DE|2', 'C|DE'], 'the band of ten is left out; the band of eleven stays');
  assert.deepEqual(peekAnswer(told, 'DE', 25, 'leo'), { count: 21, scope: 'country', ages: null });
  assert.deepEqual(peekAnswer(told, 'DE', 31, 'leo'), { count: 11, scope: 'age', ages: [30, 35] });
  // The same with the card that is the rest: the answers do not move, so one card more or less outside the crowds shows nothing.
  told = peekTable([...base, twin('rest', { country: 'DE' })]);
  assert.deepEqual(peekAnswer(told, 'DE', 31, 'leo'), { count: 11, scope: 'age', ages: [30, 35] });
  assert.deepEqual(peekAnswer(told, 'DE', 25, 'leo'), { count: 22, scope: 'country', ages: null });
  // Ten others in the country: both bands can stay.
  told = peekTable([...base, ...crowd(10, 'rest', { country: 'DE' })]);
  assert.deepEqual(peekAnswer(told, 'DE', 25, 'leo'), { count: 10, scope: 'age', ages: [24, 29] }, 'the Leos are all of the band: the same rule, one level down');
  assert.deepEqual(peekAnswer(told, 'DE', 31, 'virgo'), { count: 11, scope: 'age', ages: [30, 35] });
  told = peekTable([...base, ...crowd(10, 'rest', { country: 'DE' }), ...crowd(10, 'aries', { country: 'DE', age: 26, sign: 'aries' })]);
  assert.deepEqual(peekAnswer(told, 'DE', 25, 'leo'), { count: 10, scope: 'sign', ages: [24, 26] }, 'with ten other cards in the band the Leos are a crowd of their own');
});

test('peek: whatever is asked, differencing the answers never leaves one to nine cards', () => {
  // The attack of the #114 reviews: ask for neighbouring ages and signs and subtract. Every question a person can ask is asked here,
  // each answer's crowd is rebuilt from the cards alone, and the cards that one crowd holds and none of the crowds inside it do
  // (what subtracting leaves) must be ten or more. Crowds are nested or apart, so that these are all the differences there are.
  const scopes = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const next = lcg(seed), cards: StoredEntry[] = [];
    const countries = ['DE', 'US', 'IS'].slice(0, 1 + Math.floor(next() * 3)), size = 20 + Math.floor(next() * 380);
    for (let i = 0; i < size; i++) {
      const spread = next() < 0.5 ? 2 : 6; // some populations pile up on a few ages, some are wide
      cards.push(twin(`c${i}`, {
        country: next() < 0.9 ? countries[Math.floor(next() * next() * countries.length)] : undefined,
        age: next() < 0.9 ? 18 + Math.floor(next() * spread * 2) + (next() < 0.1 ? 20 : 0) : undefined,
        sign: next() < 0.9 ? SIGNS[Math.floor(next() * 12)] : undefined,
      }));
    }
    const told = peekTable(cards);
    const crowds = new Map<string, Set<string>>();
    for (const country of [...countries, 'FR']) for (let age = 18; age <= 110; age++) for (const sign of SIGNS) {
      const answer = peekAnswer(told, country, age, sign);
      if (answer.count === null) { assert.deepEqual(answer, { count: null }); continue; }
      scopes.add(answer.scope);
      const [from, to] = answer.ages ?? [0, 200];
      const members = new Set(cards.filter(({ id, claim }) => claim.country === country && (answer.scope === 'country' || (claim.age !== null && claim.age >= from && claim.age <= to && (answer.scope === 'age' || claim.sign === sign))) && id).map(({ id }) => id));
      assert.equal(members.size, answer.count, `seed ${seed}: the number is the size of the crowd it names`);
      assert.ok(answer.count >= MIN_CROWD, `seed ${seed}: a crowd of ${answer.count}`);
      crowds.set(`${answer.scope}|${country}|${from}|${answer.scope === 'sign' ? sign : ''}`, members);
    }
    const all = [...crowds.values()];
    for (const crowd of all) {
      const inside = all.filter((other) => other !== crowd && other.size < crowd.size && [...other].every((id) => crowd.has(id)));
      for (const other of all) if (other !== crowd) {
        const shared = [...other].filter((id) => crowd.has(id)).length;
        assert.ok(shared === 0 || shared === other.size || shared === crowd.size, `seed ${seed}: two crowds are nested or apart`);
      }
      const covered = new Set(inside.flatMap((other) => [...other]));
      assert.ok(crowd.size - covered.size >= MIN_CROWD, `seed ${seed}: what is left of a crowd of ${crowd.size} when the crowds inside it are taken away is ${crowd.size - covered.size}`);
    }
  }
  assert.deepEqual([...scopes].sort(), ['age', 'country', 'sign'], 'the populations were such that every rung of the ladder was answered');
});

test('peek: up to nine cards of one kind are told like none at every rung, and one more card moves only the crowd it is in', () => {
  const nine = many(9, (i) => twin(`n${i}`, { country: 'IS', age: 30 + (i % 3), sign: 'aries' }));
  const crowd = many(12, (i) => twin(`d${i}`, { country: 'DE', age: 25, sign: 'leo' }));
  const before = peekTable([...nine, ...crowd]);
  for (let age = 18; age <= 60; age++) for (const sign of SIGNS) assert.deepEqual(peekAnswer(before, 'IS', age, sign), { count: null }, `Iceland ${age} ${sign}`);
  // A card in the German rest changes no German answer that it is not part of, and an Icelandic card moves nothing in Germany.
  const after = peekTable([...nine, ...crowd, twin('x', { country: 'IS', age: 30, sign: 'aries' })]);
  assert.deepEqual(peekAnswer(after, 'DE', 25, 'leo'), peekAnswer(before, 'DE', 25, 'leo'));
  assert.deepEqual(peekAnswer(after, 'IS', 31, 'leo'), { count: 10, scope: 'country', ages: null }, 'the tenth card is the first the country tells');
});
