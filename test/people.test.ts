import test from 'node:test';
import assert from 'node:assert/strict';
import type { SelfCard, StoredEntry } from '../src/domain/types.ts';
import { peopleFor, profileFor, roundKm, twinSummary } from '../src/domain/people.ts';
import type { HelloState } from '../src/domain/people.ts';

const card = (id: string, self: Partial<SelfCard>, extra: Partial<StoredEntry> = {}): StoredEntry => ({
  id, alias: id.toUpperCase(), contact: '', email: null, lang: 'en', visible: true,
  self: { country: null, place: null, age: null, sign: null, listen: null, joined: null, artists: [], genres: [], songs: [], ...self },
  claim: { country: null, place: null, age: null, sign: null, listen: null, joined: null, link: { artists: [], shared: null, genre: null, song: null }, gift: { title: null, artist: null, plays: null } },
  ...extra,
});
const none = new Map<string, HelloState>();

test('ranks by what two people share and names the reasons, strongest first', () => {
  const me = card('m', { country: 'DE', place: { label: 'Offenburg', lat: 48.47, lon: 7.94 }, age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 3 }, artists: ['Radiohead', 'Bad Bunny', 'Rosalía'], genres: ['indie rock'] });
  const music = card('a', { country: 'PT', age: 40, artists: ['radiohead', 'Rosalia', 'Bad Bunny'], genres: ['Indie Rock'] });
  const local = card('b', { country: 'DE', place: { label: 'Kehl', lat: 48.57, lon: 7.82 }, age: 26, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 9 }, artists: ['Tame Impala'] });
  const nobody = card('c', { country: 'JP', age: 60, artists: ['Fishmans'] });
  const all = [me, music, local, nobody];
  const r = peopleFor(me, all, none, new Set(), {});
  assert.deepEqual(r.people.map((p) => p.pair), ['a:m', 'b:m', 'c:m'], 'everyone listed shows, the one who shares nothing last');
  assert.equal(r.people[0]?.score, 21, 'three artists and a genre that nobody else has');
  assert.deepEqual(r.people[0]?.reasons, ['artists', 'genres']);
  assert.equal(r.people[1]?.score, 1.25, 'city, country, age and year add up to little; star sign and listening time are named, not counted');
  assert.deepEqual(r.people[1]?.reasons, ['city', 'country', 'age', 'joined', 'sign', 'listen']);
  assert.equal(r.total, 3);
  assert.deepEqual(r.countries, ['DE', 'JP', 'PT']);
  assert.deepEqual(r.people[2]?.reasons, [], 'and says no reason');
  const hit = peopleFor(me, all, none, new Set(), { q: 'fishmans' }).people;
  assert.deepEqual([hit.length, hit[0]?.pair, hit[0]?.reasons], [1, 'c:m', []]);
});

test('one artist counts once, however it is written or repeated', () => {
  const me = card('m', { artists: ['Beyoncé', 'Beyoncé'] });
  const x = card('x', { artists: ['beyonce', 'BEYONCE '] });
  const p = peopleFor(me, [me, x], none, new Set(), {}).people[0];
  assert.deepEqual(p?.sharedArtists, ['Beyoncé']);
  assert.deepEqual(p?.artists, ['beyonce']);
  assert.equal(p?.score, 3, 'one artist, shared with everybody listed: the base points');
});

test('shows only what the spec allows', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const x = card('x', { place: { label: 'Lyon', lat: 45.76, lon: 4.84 }, artists: ['Radiohead', 'A', 'B', 'C', 'D', 'E'], songs: [{ title: 'Secret', artist: null }] }, { contact: '@x', email: 'x@example.org' });
  const r = peopleFor(me, [me, x], none, new Set(), {});
  const text = JSON.stringify(r);
  for (const hidden of ['@x', 'x@example.org', 'Secret', '"lat"', '"lon"', 'claim', '45.76']) assert.equal(text.includes(hidden), false, hidden);
  assert.equal(r.people[0]?.place, 'Lyon');
  assert.equal(r.people[0]?.artists.length, 5);
  assert.equal(r.people[0]?.artists[0], 'Radiohead');
});

test('both directions: an invisible card is not listed, and an invisible viewer gets a count only', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const shown = card('a', { artists: ['Radiohead'] });
  const hidden = card('b', { artists: ['Radiohead'] }, { visible: false });
  const old = card('c', { artists: ['Radiohead'] });
  delete old.visible; // stored before the switch existed
  assert.deepEqual(peopleFor(me, [me, shown, hidden, old], none, new Set(), {}).people.map((p) => p.pair), ['a:m']);
  for (const query of [{}, { by: 'music' as const }, { q: 'radio' }, { country: 'DE' }]) {
    const off = peopleFor({ ...me, visible: false }, [me, shown], none, new Set(), query);
    assert.deepEqual([off.visible, off.total, off.hi, off.people, off.countries], [false, 1, 0, [], []]);
    assert.deepEqual(off.teaser?.map((p) => [p.pair, p.age, p.place, p.sign, p.reasons, p.sharedArtists]), [['a:m', null, null, null, [], ['Radiohead']]], 'a first look: name and shared artists, nothing else');
  }
});

test('the first look of someone who is not listed carries no score: it would tell how many listed people have an artist', () => {
  // The score weighs a shared artist by how rare it is among the listed. For a person who did not opt in, one number per
  // artist could be turned back into that count, with no floor.
  const spy = card('s', { artists: ['Rare Name', 'Common Name'] }, { visible: false });
  const crowd = [card('a', { artists: ['Rare Name', 'Common Name'] }), ...Array.from({ length: 9 }, (_, i) => card(`c${i}`, { artists: ['Common Name'] }))];
  const teaser = peopleFor(spy, [spy, ...crowd], none, new Set(), {}).teaser ?? [];
  assert.ok(teaser.length > 0);
  assert.deepEqual(teaser.map((p) => p.score), teaser.map(() => 0));
});

test('twins, hidden pairs and the viewer are left out', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const twin = card('a', { artists: ['Radiohead'] }), hid = card('b', { artists: ['Radiohead'] }), hidMe = card('c', { artists: ['Radiohead'] });
  const hellos = new Map<string, HelloState>([['b:m|m', 0], ['c:m|c', 0]]);
  const r = peopleFor(me, [me, twin, hid, hidMe], hellos, new Set(['a:m']), {});
  assert.equal(r.total, 0);
  assert.deepEqual(r.countries, []);
});

test('filters, search and paging', () => {
  const me = card('m', { country: 'DE', age: 24, artists: ['Radiohead'] });
  const many = Array.from({ length: 25 }, (_, i) => card(`p${String(i).padStart(2, '0')}`, { country: 'DE', age: 50, artists: ['Radiohead'] }));
  const far = card('z', { country: 'BR', place: { label: 'São Paulo', lat: -23.5, lon: -46.6 }, age: 24, artists: ['Anitta'], genres: ['funk carioca'] });
  const all = [me, ...many, far];
  const run = (query: object) => peopleFor(me, all, none, new Set(), query);
  assert.equal(run({}).people.length, 20);
  assert.equal(run({ offset: 20 }).people.length, 6);
  assert.equal(run({ by: 'music' }).total, 25);
  assert.deepEqual(run({ by: 'age' }).people.map((p) => p.pair), ['m:z']);
  assert.deepEqual(run({ q: 'sao paulo' }).people.map((p) => p.pair), ['m:z']);
  assert.deepEqual(run({ q: 'ANITTA' }).people.map((p) => p.pair), ['m:z']);
  assert.equal(run({ q: 'an.tta' }).total, 0, 'the text is no pattern');
  assert.equal(run({ q: '(' }).total, 26, 'punctuation alone is no search');
  assert.equal(run({ q: '   ' }).total, 26);
  assert.deepEqual(run({ country: 'BR' }).people.map((p) => p.pair), ['m:z']);
});

test('said hi first; two hellos are visible as such, never as a contact', () => {
  const me = card('m', { artists: ['Radiohead'] }, { contact: '@me' });
  const x = card('x', { artists: ['Radiohead'] }, { contact: '@x' }), y = card('y', { artists: ['Radiohead'] }, { contact: '@y' });
  const one = peopleFor(me, [me, x, y], new Map<string, HelloState>([['m:y|y', 1]]), new Set(), {}).people;
  assert.deepEqual(one.map((p) => p.pair), ['m:y', 'm:x'], 'whoever said hi comes first among equals');
  assert.deepEqual(one[0]?.hi, { me: false, them: true });
  // Someone who found the viewer through a search and said hi stays listed, even sharing nothing.
  const stranger = card('s', { artists: ['Fishmans'] });
  const r = peopleFor(me, [me, stranger], new Map<string, HelloState>([['m:s|s', 1]]), new Set(), {});
  assert.deepEqual([r.total, r.hi, r.people[0]?.pair], [1, 1, 'm:s']);
  const both = peopleFor(me, [me, x], new Map<string, HelloState>([['m:x|x', 1], ['m:x|m', 1]]), new Set(), {}).people[0];
  assert.deepEqual(both?.hi, { me: true, them: true });
  assert.equal(JSON.stringify(both).includes('@x'), false);
});

test('a profile shows more of the card, under the same rules as the list', () => {
  const me = card('m', { artists: ['Radiohead', 'Björk'], genres: ['art pop'] }, { contact: '@me' });
  const x = card('x', { artists: ['A1', 'A2', 'A3', 'A4', 'A5', 'A6', 'A7', 'A8', 'bjork', 'A10', 'A11'], genres: ['Art Pop', 'trip hop'], joined: { y: 2014, m: 2 } }, { bio: 'Hi there', contact: '@x', email: 'x@example.org' });
  const p = profileFor(me, x, none, new Set());
  assert.ok(p);
  assert.deepEqual([p.artists.length, p.artists[0], p.artistsShared], [10, 'bjork', 1]);
  assert.deepEqual([p.bio, p.genres, p.joined, p.twinFits], ['Hi there', ['Art Pop', 'trip hop'], { y: 2014, m: 2 }, false]);
  assert.deepEqual(p.reasons, ['artists', 'genres']);
  const text = JSON.stringify(p);
  for (const hidden of ['@x', 'x@example.org', '"lat"', 'claim']) assert.equal(text.includes(hidden), false, hidden);
  // The same rules as the list.
  assert.equal(profileFor(me, { ...x, visible: false }, none, new Set()), null);
  assert.equal(profileFor({ ...me, visible: false }, x, none, new Set()), null);
  assert.equal(profileFor(me, x, none, new Set(['m:x'])), null);
  assert.equal(profileFor(me, x, new Map<string, HelloState>([['m:x|x', 0]]), new Set()), null);
  // One's own profile shows what others see, without anything "in common".
  const own = profileFor(x, x, none, new Set());
  assert.deepEqual([own?.pair, own?.reasons, own?.sharedArtists, own?.artistsShared, own?.twinFits, own?.bio, own?.artists.length], ['', [], [], 0, false, 'Hi there', 10]);
  assert.equal(profileFor({ ...x, visible: false }, { ...x, visible: false }, none, new Set()), null);
});

test('a profile shows the top songs and marks the ones the viewer has too', () => {
  const me = card('m', { artists: ['Radiohead'], songs: [{ title: 'Nude', artist: 'Radiohead' }, { title: 'Hyperballad', artist: null }] });
  const x = card('x', { artists: ['Radiohead'], songs: [{ title: 'nude', artist: 'radiohead' }, { title: 'Hyperballad', artist: 'Björk' }, { title: 'Nude', artist: 'Someone Else' }] });
  const p = profileFor(me, x, none, new Set());
  assert.deepEqual(p?.songs.map((s) => s.shared), [true, true, false]);
  assert.deepEqual(profileFor(x, x, none, new Set())?.songs.map((s) => s.shared), [false, false, false], 'one\'s own: nothing marked');
  assert.equal(peopleFor(me, [me, x], none, new Set(), {}).people[0]?.photo, null, 'the list itself never reads photos');
});

test('distances are rounded so that no place can be worked out', () => {
  for (const [d, r] of [[0, 0], [9.9, 0], [10, 10], [14.9, 10], [15, 20], [96, 100], [99.9, 100], [100, 100], [124, 100], [125, 150], [999, 1000], [1000, 1000], [1049, 1000], [1051, 1100], [9876, 9900]] as const) assert.equal(roundKm(d), r, String(d));
});

test('a profile has the distance and what Wrapped showed about the twin, never the second connection artist', () => {
  const me = card('m', { place: { label: 'Offenburg', lat: 48.47, lon: 7.94 }, artists: ['Radiohead'] });
  const x = card('x', { place: { label: 'Kehl', lat: 48.57, lon: 7.82 }, artists: ['Radiohead'] }, {
    claim: { country: 'BR', place: { label: 'São Paulo', lat: -23.55, lon: -46.63 }, age: 26, sign: 'gemini', listen: 'morning', joined: { y: 2018, m: 11 }, link: { artists: ['First Artist', 'Secret Second'], shared: 7, genre: 'mpb', song: { title: 'Águas de Março', artist: 'Elis Regina' } }, gift: { title: 'Evidências', artist: 'Chitãozinho & Xororó', plays: 41 } },
  });
  const p = profileFor(me, x, none, new Set());
  assert.equal(p?.distance, 10);
  assert.deepEqual(p?.twin, { country: 'BR', place: 'São Paulo', age: 26, sign: 'gemini', listen: 'morning', joined: { y: 2018, m: 11 }, artist: 'First Artist', shared: 7, genre: 'mpb', song: { title: 'Águas de Março', artist: 'Elis Regina' }, gift: { title: 'Evidências', artist: 'Chitãozinho & Xororó', plays: 41 } });
  const text = JSON.stringify(p);
  for (const hidden of ['Secret Second', '"lat"', '"lon"', '-23.55', '48.57']) assert.equal(text.includes(hidden), false, hidden);
  assert.equal(profileFor(card('n', { artists: ['Radiohead'] }), x, none, new Set())?.distance, null, 'no place, no distance');
  assert.equal(profileFor(x, x, none, new Set())?.distance, null, 'one\'s own: no distance');
  assert.equal(twinSummary(card('e', {}).claim), null, 'nothing about the twin: no section');
});

test('a card made from the twin screenshots alone still finds people: its first connection artist and genre stand in, the second artist never shows', () => {
  const bare = (id: string, artists: string[], genre: string | null): StoredEntry => {
    const c = card(id, {});
    return { ...c, claim: { ...c.claim, link: { ...c.claim.link, artists, genre } } };
  };
  const me = bare('m', ['Rosalía', 'Secret Second'], 'flamenco pop');
  const full = card('a', { artists: ['rosalia', 'Secret Second'], genres: ['Flamenco Pop'] });
  const other = bare('b', ['Rosalía', 'Their Second'], null);
  const r = peopleFor(me, [me, full, other], none, new Set(), {});
  assert.deepEqual(r.people.map((p) => [p.pair, p.sharedArtists, p.sharedGenres]), [['a:m', ['Rosalía'], ['flamenco pop']], ['b:m', ['Rosalía'], []]]);
  assert.ok(!JSON.stringify(peopleFor(full, [me, full, other], none, new Set(), {})).includes('Second'));
  // One's own profile, as others see it, shares nothing with itself.
  assert.deepEqual(profileFor(me, me, none, new Set())?.sharedArtists, []);
});

test('names and places are shown without what they were copied with', async () => {
  const { tidyName, tidyPlace } = await import('../src/domain/people.ts');
  assert.equal(tidyName('Ross,'), 'Ross');
  assert.equal(tidyName(' , '), null);
  assert.equal(tidyPlace('Leipzig, Germany, Germany'), 'Leipzig, Germany');
  assert.equal(tidyPlace('Leipzig, Germany,'), 'Leipzig, Germany');
  assert.equal(tidyPlace('Georgia, United States'), 'Georgia, United States');
});

test('a card made from the twin screenshots only: the one who shares a genre comes first and says so, the other has no reason', () => {
  const link = (artists: string[], genre: string | null) => ({ link: { artists, shared: null, genre, song: null } });
  const claim = (artists: string[], genre: string | null): StoredEntry['claim'] => ({ ...card('z', {}).claim, ...link(artists, genre) });
  const me = card('m', {}, { claim: claim(['Durand Jones & The Indications', 'Other'], 'Dance Pop') });
  const peaches = card('a', {}, { alias: 'Ross', claim: claim(['Peaches', 'Else'], 'Rock') });
  const pop = card('b', {}, { alias: 'Kim', claim: claim(['Peaches', 'Else'], 'dance pop') });
  const r = peopleFor(me, [me, peaches, pop], none, new Set(), {});
  assert.deepEqual(r.people.map((p) => [p.alias, p.reasons]), [['Kim', ['genres']], ['Ross', []]], 'Ross shares nothing with this card');
  assert.equal(peopleFor({ ...me, visible: false }, [me, peaches, pop], none, new Set(), {}).total, 1, 'the count before listing counts overlap only');
  assert.deepEqual([r.people[0]?.sharedArtists, r.people[0]?.sharedGenres], [[], ['Dance Pop']]);
});

test('a person with nothing to show is not listed, unless they said hi', () => {
  const me = card('m', { joined: { y: 2019, m: 1 } });
  const blank = card('x', { joined: { y: 2019, m: 5 } }, { alias: null });
  const named = card('y', { joined: { y: 2019, m: 5 } }, { alias: 'Yan' });
  assert.deepEqual(peopleFor(me, [me, blank, named], none, new Set(), {}).people.map((p) => p.alias), ['Yan']);
  const hi = new Map<string, HelloState>([['m:x|x', 1]]);
  assert.equal(peopleFor(me, [me, blank], hi, new Set(), {}).people.length, 1);
});

test('a rare shared artist ranks above a common one', () => {
  const me = card('m', { artists: ['Taylor Swift', 'Beach House'] });
  const crowd = Array.from({ length: 30 }, (_, i) => card(`c${String(i).padStart(2, '0')}`, { artists: ['Taylor Swift'] }));
  const rare = card('z', { artists: ['Beach House'] });
  const r = peopleFor(me, [me, ...crowd, rare], none, new Set(), {}).people;
  assert.equal(r[0]?.pair, 'm:z', 'sorted by pair id the rare one would come last: only its rarity puts it first');
  assert.ok((r[0]?.score ?? 0) > (r[1]?.score ?? 0) + 2);
  assert.ok((r[1]?.score ?? 0) >= 3 && (r[1]?.score ?? 0) < 3.5, 'a common artist is still worth its base points');
});

test('one shared artist beats a stranger with the same country, age, year, sign and listening time', () => {
  const me = card('m', { country: 'DE', age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 3 }, artists: ['Radiohead'] });
  const music = card('a', { country: 'JP', age: 50, artists: ['Radiohead'] });
  const life = card('b', { country: 'DE', place: { label: 'Kehl', lat: 48.57, lon: 7.82 }, age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 9 } });
  const withCity = { ...me, self: { ...me.self, place: { label: 'Offenburg', lat: 48.47, lon: 7.94 } } };
  const r = peopleFor(withCity, [withCity, music, life], none, new Set(), {}).people;
  assert.deepEqual(r.map((p) => p.pair), ['a:m', 'b:m']);
  assert.deepEqual(r[1]?.reasons.slice(0, 4), ['city', 'country', 'age', 'joined'], 'and still says why');
  assert.ok((r[1]?.score ?? 9) < 1.5);
});

test('sign and listening time still filter, though they do not rank', () => {
  const me = card('m', { sign: 'leo', listen: 'latenight', artists: ['Radiohead'] });
  const x = card('x', { sign: 'leo', listen: 'latenight', artists: ['Fishmans'] });
  assert.deepEqual(peopleFor(me, [me, x], none, new Set(), { by: 'sign' }).people.map((p) => p.pair), ['m:x']);
  assert.deepEqual(peopleFor(me, [me, x], none, new Set(), { by: 'listen' }).people.map((p) => p.pair), ['m:x']);
  assert.equal(peopleFor({ ...me, visible: false }, [me, x], none, new Set(), {}).total, 1, 'the count before listing still counts a shared sign');
});
