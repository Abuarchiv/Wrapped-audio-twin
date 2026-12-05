// The private comparison: what travels in the link, and how two cards are judged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCard, compareCards, compareCode, compareLink, readCompareCode, readTasteCode, tasteCut, tasteLink, tasteList, tasteOverlap } from '../src/client/compare.ts';
import type { CompareCard } from '../src/client/compare.ts';
import { blankDraft, toPayload } from '../src/client/draft.ts';
import type { ClaimDraft, SelfDraft } from '../src/client/draft.ts';
import { fileIndex } from './helpers/places.ts';

const { index } = fileIndex();
function card(claim: Partial<ClaimDraft>, self: Partial<SelfDraft>): CompareCard {
  const draft = blankDraft();
  Object.assign(draft.claim, claim);
  Object.assign(draft.self, self);
  return cleanCard(toPayload({ ...draft, alias: 'Secret', email: 'secret@example.org' }, 'en', index));
}
const ana = card(
  { place: 'Barcelona, Spain', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', a1: 'Trueno', a2: 'Kacey Musgraves', giftT: 'Bby Wow', giftA: 'Karol G' },
  { place: 'Berlin, Germany', country: 'DE', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016', artists: 'Trueno\nKacey Musgraves', genres: 'latin r&b' },
);
const bea = card(
  { place: 'Berlin, Germany', country: 'DE', age: '29', sign: 'pisces', listen: 'evening', jm: '9', jy: '2016', a1: 'Trueno', a2: 'Kacey Musgraves' },
  { place: 'Barcelona, Spain', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', artists: 'Trueno\nKacey Musgraves\nKarol G', songs: 'Bby Wow – Karol G' },
);
const decoded = (code: string): string => Buffer.from(code, 'base64url').toString();

test('comparison link: the card travels behind the "#", without alias, contact or email, and reads back unchanged', () => {
  const link = compareLink('https://twin.example', ana);
  assert.match(link, /^https:\/\/twin\.example\/#\/compare\?c=[A-Za-z0-9_-]+$/, 'in the fragment, never in a query string the server sees');
  assert.doesNotMatch(decoded(compareCode(ana)), /Secret|@secret|secret@example/);
  assert.deepEqual(readCompareCode(link), ana, 'a pasted link');
  assert.deepEqual(readCompareCode(compareCode(ana)), ana, 'the bare code');
  assert.deepEqual(readCompareCode(`https://twin.example/#/vergleichen?c=${compareCode(ana)}`), ana, 'a link from before the views were renamed');
  assert.deepEqual(cleanCard(ana), ana, 'cleaning a clean card changes nothing');
  assert.equal(bea.self.songs[0]?.artist, 'Karol G', 'a song typed as "Title – Artist" keeps its artist');
});

test('comparison: both directions are scored by the rules of the search', () => {
  const both = compareCards(ana, bea);
  assert.equal(both.verdict, 'both');
  assert.ok(both.rare >= 2, 'music and the month someone joined count as rare clues');
  assert.equal(both.outbound.checks.place, 'agree');
  assert.equal(both.inbound.empty, false);

  const stranger = card({ country: 'ES', age: '33' }, { country: 'DE', age: '29' });
  assert.equal(compareCards(stranger, bea).verdict, 'thin', 'country and age alone never count as a match');
  assert.equal(compareCards(card({}, { country: 'DE', age: '29' }), bea).outbound.empty, true, 'an empty twin card has nothing to check');

  const other = card({ place: 'Lisbon, Portugal', country: 'PT', age: '51', sign: 'leo', a1: 'Trueno', a2: 'Kacey Musgraves' }, { country: 'DE', age: '29' });
  const contra = compareCards(other, bea);
  assert.equal(contra.verdict, 'contra', 'a contradiction outweighs every agreement');
  assert.ok(contra.contradicting.includes('age') && contra.contradicting.includes('sign'));
});

test('comparison link: whatever is pasted is untrusted and can never break the comparison', () => {
  const encode = (text: string): string => Buffer.from(text).toString('base64url');
  for (const junk of ['', 'abc', 'not a link at all', `c=${encode('{"v":2,"self":{},"claim":{}}')}`, encode('[1,2,3,4,5,6,7,8,9]'), encode('this is no JSON at all')]) {
    assert.equal(readCompareCode(junk), null, junk);
  }
  const odd = readCompareCode(encode('{"v":1,"self":{"artists":"x","age":"<img>","country":"Germany","sign":"dragon","songs":[{"title":7}],"place":{"label":"X","lat":999,"lon":0}},"claim":{"link":{"artists":[1,2,3]},"gift":null,"joined":{"y":"2020"}}}'));
  assert.ok(odd);
  assert.deepEqual(odd.self, { country: null, place: { label: 'X', lat: null, lon: null }, age: null, sign: null, listen: null, joined: null, artists: [], genres: [], songs: [] });
  assert.deepEqual(odd.claim.link, { artists: [], shared: null, genre: null, song: null });
  assert.deepEqual(odd.claim.gift, { title: null, artist: null, plays: null });
  assert.equal(compareCards(odd, bea).verdict, 'thin', 'broken input does not crash scoring');
});

test('taste link: "How alike do we listen?" carries the artists the sender chose and nothing else, behind the "#"', () => {
  const link = tasteLink('https://twin.example', ['Trueno', ' Kacey Musgraves ', '', 'trueno']);
  assert.match(link, /^https:\/\/twin\.example\/#\/compare\?a=[A-Za-z0-9_-]+$/, 'in the fragment, never in a query string the server sees');
  assert.deepEqual(JSON.parse(decoded(link.split('a=')[1] ?? '')), { v: 1, a: ['Trueno', 'Kacey Musgraves'] }, 'names only, tidied, no repeat');
  assert.deepEqual(readTasteCode(link), ['Trueno', 'Kacey Musgraves'], 'a pasted link');
  assert.deepEqual(readTasteCode(link.split('a=')[1] ?? ''), ['Trueno', 'Kacey Musgraves'], 'the bare code');
  // The two kinds of link are not mistaken for each other: a taste link is no card, and a card is no list of artists.
  assert.equal(readCompareCode(link), null);
  assert.equal(readTasteCode(compareLink('https://twin.example', ana)), null);
});

test('taste link: whatever is pasted is untrusted; names that point elsewhere and long lists are cut', () => {
  const encode = (text: string): string => Buffer.from(text).toString('base64url');
  for (const junk of ['', 'abc', 'no link', encode('{"v":2,"a":["x"]}'), encode('{"v":1,"a":"x"}'), encode('{"v":1}'), encode('[1,2,3,4,5,6,7,8,9]'), encode('nope nope nope nope')]) assert.equal(readTasteCode(junk), null, junk);
  const many = ['Trueno', 'Karol G', 'Sade', 'Mitski', 'Rosalía', 'Burna Boy', 'Fela Kuti', 'Nina Simone', 'Rammstein', 'Yaeji', 'Caetano Veloso', 'Aya Nakamura'];
  const read = readTasteCode(encode(JSON.stringify({ v: 1, a: [...many, 7, null, 'visit https://evil.example now', '@handle', `x${'y'.repeat(200)}`] })));
  assert.deepEqual(read, many.slice(0, 10), 'ten names at most, in order');
  assert.deepEqual(readTasteCode(encode(JSON.stringify({ v: 1, a: ['Fine', 'call 0176 1234567', 'me@example.org', 'Also fine'] }))), ['Fine', 'Also fine']);
  assert.equal(readTasteCode(encode(JSON.stringify({ v: 1, a: [`x${'y'.repeat(200)}`] })))?.[0]?.length, 60, 'a name is cut at 60 characters');
  assert.equal(readTasteCode(encode(JSON.stringify({ v: 1, a: [] }))), null, 'a list without a name says nothing to compare');
});

test('taste link: a name is cut by characters, and the sender is told when the link carries less than they typed', () => {
  const emoji = `${'a'.repeat(59)}🎵b`;
  const [cut] = tasteList([emoji]);
  assert.equal(Array.from(cut ?? '').length, 60);
  assert.ok(!/[\ud800-\udbff]$/.test(cut ?? ''), 'no half of an emoji at the end');
  assert.equal(tasteCut(['Trueno', 'Sade', 'trueno', '']), false, 'a repeat and a blank line are not a loss');
  assert.equal(tasteCut('Alma Bela Cato Dora Elio Fina Gaia Hugo Iris Jano Kira'.split(' ')), true, 'the eleventh name is left out');
  assert.equal(tasteCut('Alma Bela Cato Dora Elio Fina Gaia Hugo Iris Jano'.split(' ')), false);
  assert.equal(tasteCut(['Fine', 'https://evil.example']), true, 'a link is left out');
  assert.equal(tasteCut(['x'.repeat(61)]), true, 'a long name is shortened');
});

test('taste: the artists two people share, by the standard of the search, and a score that is plain arithmetic', () => {
  const mine = ['Trueno', 'Kacey Musgraves', 'Karol G', 'Bad Bunny', 'Sade'];
  const theirs = ['karol g', 'Kacey Musgraves', 'Taylor Swift', 'Rosalía'];
  const result = tasteOverlap(mine, theirs);
  assert.deepEqual(result.shared, ['Kacey Musgraves', 'Karol G'], 'the order and spelling of the first list');
  assert.equal(result.percent, Math.round(100 * 2 * 2 / (5 + 4)), 'twice the shared over both lists');
  assert.deepEqual(tasteOverlap(mine, mine), { shared: mine, percent: 100 });
  assert.deepEqual(tasteOverlap(mine, ['Nobody Here']), { shared: [], percent: 0 });
  assert.deepEqual(tasteOverlap([], theirs), { shared: [], percent: 0 }, 'nothing to compare');
  assert.deepEqual(tasteOverlap(['Karol G', 'karol g'], ['KAROL G']), { shared: ['Karol G'], percent: 100 }, 'one artist typed twice is one artist');
  assert.deepEqual(tasteOverlap(['Beyoncé'], ['Beyonce']).shared, ['Beyoncé'], 'accents do not matter');
});
