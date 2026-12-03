// The private comparison: what travels in the link, and how two cards are judged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCard, compareCards, compareCode, compareLink, readCompareCode } from '../src/client/compare.ts';
import type { CompareCard } from '../src/client/compare.ts';
import { blankDraft, toPayload } from '../src/client/draft.ts';
import type { ClaimDraft, SelfDraft } from '../src/client/draft.ts';
import { fileIndex } from './helpers/places.ts';

const { index } = fileIndex();
function card(claim: Partial<ClaimDraft>, self: Partial<SelfDraft>): CompareCard {
  const draft = blankDraft();
  Object.assign(draft.claim, claim);
  Object.assign(draft.self, self);
  return cleanCard(toPayload({ ...draft, alias: 'Secret', contact: '@secret', email: 'secret@example.org' }, 'en', index));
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
  const link = compareLink('https://twin.example', 'en', ana);
  assert.match(link, /^https:\/\/twin\.example\/#\/compare\?c=[A-Za-z0-9_-]+$/, 'in the fragment, never in a query string the server sees');
  assert.ok(compareLink('https://twin.example', 'de', ana).startsWith('https://twin.example/de/#/compare?c='), 'the link opens in the sender\'s language');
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
