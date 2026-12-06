// The recognition link ("Is this you?") and the share kit: what travels in the link, what is refused when it comes
// back, which language the post is written in, and what the networks are given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHash } from '../src/client/hash-route.ts';
import { blankDraft } from '../src/client/draft.ts';
import { PlaceIndex } from '../src/client/places.ts';
import { cluesWanted, subscribeClues, wantClues } from '../src/client/poster-pref.ts';
import { carriedOf, cluesOfClaim, ownFacts, readRecognition, recognitionLink, verifyPlace, withClues } from '../src/client/recognition.ts';
import type { Clues } from '../src/client/recognition.ts';
import { clueRows } from '../src/client/poster-text.ts';
import { NETWORKS, findersText, networkUrl, postFor, twinCountry } from '../src/client/share-kit.ts';
import type { Network } from '../src/client/share-kit.ts';
import { LEGAL, legalOperator } from '../src/content/legal.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { buildStats, prepare, score, statusFor } from '../src/domain/match.ts';
import { COUNTRY_LOCALE, twinLocale } from '../src/domain/preferred-locale.ts';
import type { ClaimCard, StoredEntry } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { MESSAGES } from '../src/i18n/index.ts';

const claim = (patch: Partial<ClaimCard> = {}): ClaimCard => ({
  country: 'ES', place: { label: 'Barcelona', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 },
  link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B', song: { title: 'Dry Spell', artist: 'Kacey Musgraves' } },
  gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 },
  ...patch,
});
/** What a reader's browser makes of a link: the part after the "#", read by the hash router. */
const arrive = (link: string): Clues | null => readRecognition(parseHash(new URL(link).hash).params);
const params = (query: string): URLSearchParams => new URLSearchParams(query);

test('the clues of a twin card: place, age, sign, listening time, join date and the first connection artist, nothing else', () => {
  const clues = cluesOfClaim(claim());
  assert.deepEqual(clues, { place: 'Barcelona', country: 'ES', age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artist: 'Trueno' });
  const text = JSON.stringify(clues);
  assert.doesNotMatch(text, /Kacey|Musgraves|Latin|Dry Spell|Bby Wow|Karol/, 'the second artist stays the secret, and the rest of the card stays off');
  // Storage drops empty artist slots, so a single artist could be the second one: it is not named.
  assert.equal(cluesOfClaim(claim({ link: { artists: ['Trueno'], shared: null, genre: null, song: null } }))?.artist, null);
  assert.equal(cluesOfClaim(claim({ link: { artists: ['Same', 'same'], shared: null, genre: null, song: null } }))?.artist, 'Same', 'two slots are two slots');
  assert.equal(cluesOfClaim(claim({ country: null, place: null, age: null, sign: null, listen: null, joined: null, link: { artists: [], shared: null, genre: null, song: null } })), null, 'a card without clues has nothing to recognise');
});

test('the recognition link: public address, everything after the "#", and it reads back as it was written', () => {
  const clues = cluesOfClaim(claim()) as Clues;
  const link = recognitionLink(clues, 'es');
  const url = new URL(link);
  assert.equal(url.origin, 'https://wrappedaudiotwin.com');
  assert.equal(url.pathname, '/es/you/', 'the language of the post is in the path, where a bot that builds the preview can read it: the clues after the "#" never reach it');
  assert.equal(url.search, '', 'nothing in the part a server sees');
  assert.match(url.hash, /^#\/you\?/);
  assert.deepEqual(arrive(link), clues);
  // Every shape of card: a lone fact, special characters, a month-less join date.
  const shapes: Clues[] = [
    { place: 'São Paulo, Brasil', country: 'BR', age: 18, sign: null, listen: null, joined: null, artist: null },
    { place: null, country: null, age: null, sign: 'pisces', listen: null, joined: null, artist: null },
    { place: null, country: null, age: null, sign: null, listen: null, joined: { y: 2019, m: null }, artist: null },
    { place: 'Zürich & Bern? #1', country: 'CH', age: 110, sign: 'aquarius', listen: 'morning', joined: { y: 2008, m: 12 }, artist: 'AC/DC ñ 東京事変 100%' },
  ];
  for (const shape of shapes) assert.deepEqual(arrive(recognitionLink(shape, 'en')), shape, JSON.stringify(shape));
});

test('the recognition link says nothing about the sender and never the second artist', () => {
  const entry = {
    alias: 'SenderAlias', email: 'sender@mail.example', self: { country: 'IS', age: 47, place: { label: 'Reykjavik', lat: 64.1, lon: -21.9 }, artists: ['OwnTopArtist'], sign: 'taurus' },
    claim: claim(), key: 'K'.repeat(43),
  };
  const link = recognitionLink(cluesOfClaim(entry.claim) as Clues, 'fr');
  for (const secret of ['SenderAlias', 'sender@mail', 'Reykjavik', 'OwnTopArtist', 'taurus', 'KKKK', 'Kacey', 'Musgraves', '47']) assert.ok(!link.includes(secret), `${secret} must not be in ${link}`);
  assert.ok(link.length < 200, 'short enough for a chat');
});

test('a link is untrusted input: wrong types, markup, links, control characters and size are refused field by field', () => {
  const good = { p: 'Berlin', c: 'DE', a: '34', s: 'leo', l: 'evening', j: '2019-6', r: 'Trueno' };
  const parse = (patch: Record<string, string>): Clues | null => readRecognition(params(new URLSearchParams({ ...good, ...patch }).toString()));
  assert.deepEqual(parse({}), { place: 'Berlin', country: 'DE', age: 34, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 }, artist: 'Trueno' });
  // Numbers.
  for (const age of ['17', '111', '3.5', '-30', '34abc', '1e2', '0x22', ' 34', '', '٣٤', 'NaN', 'Infinity', '9'.repeat(400)]) assert.equal(parse({ a: age })?.age, null, `age ${age}`);
  for (const joined of ['2007', '2027', '2019-0', '2019-13', '2019-6-1', '19-6', '2019/6', '2019-', 'x', '2019-06 ', '-2019']) assert.equal(parse({ j: joined })?.joined, null, `joined ${joined}`);
  assert.deepEqual(parse({ j: '2019' })?.joined, { y: 2019, m: null });
  assert.deepEqual(parse({ j: '2019-06' })?.joined, { y: 2019, m: 6 });
  // Names from lists.
  for (const sign of ['Leo', 'LEO', 'leo ', 'lion', '__proto__', 'constructor', '', 'leo,virgo']) assert.equal(parse({ s: sign })?.sign, null, `sign ${sign}`);
  for (const listen of ['Evening', 'noon', 'toString', '']) assert.equal(parse({ l: listen })?.listen, null, `listen ${listen}`);
  for (const country of ['de', 'DEU', 'D', 'ZZ', '<>', '', 'D1']) assert.equal(parse({ c: country })?.country, null, `country ${country}`);
  // Text: no markup, no links, no handles, no phone numbers, no control or direction characters, not long.
  const hostile = [
    '<img src=x onerror=alert(1)>', '<script>alert(1)</script>', 'a<b', 'a>b', 'https://evil.example/login', 'http:evil', 'www.evil.example', 'evil.example/x', 'evil.com',
    '@someone', 'me@mail.example', '+49 170 1234567', 'x'.repeat(200), '\u0000', '   ', '',
  ];
  for (const text of hostile) {
    assert.equal(parse({ r: text })?.artist, null, `artist ${JSON.stringify(text)}`);
    assert.equal(parse({ p: text })?.place, null, `place ${JSON.stringify(text)}`);
  }
  assert.equal(parse({ r: 'Tru‮eno\u0007​' })?.artist, 'Tru eno', 'direction overrides and control characters are not shown');
  assert.equal(parse({ r: '  Two   words ' })?.artist, 'Two words');
  assert.equal(parse({ r: 'Sunn O)))' })?.artist, 'Sunn O)))', 'real names with odd characters pass');
  assert.equal(parse({ r: 'P!nk' })?.artist, 'P!nk');
  assert.equal(parse({ r: 'Ke$ha' })?.artist, 'Ke$ha');
  // A fact that is refused leaves the others as they were; a link with nothing valid in it is no link.
  assert.equal(parse({ r: '<b>' })?.age, 34);
  assert.equal(readRecognition(params('')), null);
  assert.equal(readRecognition(params('a=17&s=nope&r=<b>&c=xx')), null);
  assert.equal(readRecognition(params('v=1&unknown=1&__proto__=x')), null, 'unknown fields are ignored');
  // Repeated fields: the first one counts, the rest cannot smuggle anything in.
  assert.equal(readRecognition(params('a=34&a=99'))?.age, 34);
  // The same through the router, as a browser would deliver a pasted address.
  assert.equal(arrive('https://wrappedaudiotwin.com/#/you?a=34&r=%3Cb%3E')?.artist, null);
  assert.equal(arrive('https://wrappedaudiotwin.com/#/you?a=34&r=%E0%A4%A')?.age, 34, 'broken escapes are survived');
});

test('"That\'s me": the clues become the reader\'s own details, and nothing else of the draft changes', () => {
  const clues = cluesOfClaim(claim()) as Clues;
  const before = blankDraft();
  before.self = { ...before.self, age: '52', place: 'Elsewhere', country: 'NZ', geo: { lat: -41.3, lon: 174.8 }, artists: 'Own Artist' };
  before.claim = { ...before.claim, place: 'Typed twin place', a1: 'Typed artist' };
  before.alias = 'Alias';
  const after = withClues(before, clues);
  assert.deepEqual(
    { place: after.self.place, country: after.self.country, age: after.self.age, sign: after.self.sign, listen: after.self.listen, jm: after.self.jm, jy: after.self.jy, geo: after.self.geo },
    { place: 'Barcelona', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '', jy: '2020', geo: null },
    'the link\'s facts replace the same facts, the old coordinates go with the old place, and the join month is not carried: it is the reader\'s to type',
  );
  assert.equal(after.self.artists, 'Own Artist', 'what the link does not say stays');
  assert.deepEqual(after.claim, before.claim, 'the card about the reader\'s own twin is not touched: the connection artist is not theirs to claim');
  assert.equal(after.alias, 'Alias');
  assert.equal(before.self.age, '52', 'the draft it was given is not changed');
  // A month the reader typed for the same year stays; one typed for another year goes with that year.
  assert.equal(withClues({ ...before, self: { ...before.self, jy: '2020', jm: '3' } }, clues).self.jm, '3');
  assert.equal(withClues({ ...before, self: { ...before.self, jy: '2015', jm: '3' } }, clues).self.jm, '');
  // Facts the link lacks leave the draft alone.
  const some = withClues(before, { place: null, country: null, age: 40, sign: null, listen: null, joined: null, artist: 'Trueno' });
  assert.equal(some.self.age, '40');
  assert.equal(some.self.place, 'Elsewhere');
  assert.equal(some.self.geo?.lat, -41.3);
  assert.equal(some.claim.a1, 'Typed artist', 'the artist is a clue to recognise oneself by, not a detail to carry over');
});

test('the person who says "That\'s me" is told which details came from the link, in their language, and nothing they typed themselves', () => {
  const clues = cluesOfClaim(claim({ country: 'DE', place: { label: 'Berlin', lat: null, lon: null } })) as Clues;
  const carried = carriedOf(clues);
  assert.deepEqual(carried, { place: 'Berlin', country: 'DE', age: '33', sign: 'virgo', listen: 'latenight', jy: '2020' });
  assert.equal(ownFacts(carried, MESSAGES.en, 'en'), 'Berlin, Germany, Age 33, Virgo, Late night, Joined 2020');
  assert.equal(ownFacts(carried, MESSAGES.de, 'de'), 'Berlin, Deutschland, Alter 33, Jungfrau, Spät nachts, Dabei seit 2020');
  assert.equal(ownFacts({}, MESSAGES.en, 'en'), '', 'nothing carried, nothing said');
  // What a draft already held is not what the link carried: only the link's own facts are named.
  assert.equal(ownFacts(carriedOf({ place: null, country: null, age: 40, sign: null, listen: null, joined: null, artist: 'Trueno' }), MESSAGES.en, 'en'), 'Age 40');
});

test('the language of a post: the main language of the twin\'s country when we have it, otherwise English', () => {
  assert.equal(twinLocale('DE'), 'de');
  assert.equal(twinLocale('at'), 'de', 'any case');
  assert.equal(twinLocale('MX'), 'es');
  assert.equal(twinLocale('BR'), 'pt');
  assert.equal(twinLocale('TR'), 'tr');
  assert.equal(twinLocale('NL'), 'nl');
  assert.equal(twinLocale('PL'), 'pl');
  assert.equal(twinLocale('IT'), 'it');
  assert.equal(twinLocale('US'), 'en');
  for (const country of ['CH', 'BE', 'CA', 'LU'] as const) assert.equal(twinLocale(country), 'en', `${country} reads several of our languages: no guess`);
  for (const country of ['JP', 'IS', 'NZ', 'ZZ', '', null, undefined]) assert.equal(twinLocale(country), 'en', String(country));
  for (const [country, locale] of COUNTRY_LOCALE) assert.equal(twinLocale(country), locale, country);
});

test('the post is written in the twin\'s language, names the clues, ends in the recognition link, and keeps the secret', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const post = postFor(t, locale, claim());
    assert.equal(post.url, recognitionLink(cluesOfClaim(claim()) as Clues, locale));
    assert.equal(new URL(post.url).pathname, locale === 'en' ? '/you/' : `/${locale}/you/`, `${locale}: the preview of the link is in the language of the text beside it`);
    assert.equal(new URL(post.url).search, '', `${locale}: the language is all the path says`);
    assert.ok(post.text.includes(t.shareWanted) && post.text.includes(t.shareAsk), `${locale}: says what it is and asks`);
    assert.ok(post.text.includes('33') && post.text.includes('Trueno'), `${locale}: age and first artist are in the text`);
    assert.ok(post.text.includes(t.signs[SIGNS_INDEX.virgo] ?? '?'), `${locale}: the sign in that language`);
    assert.doesNotMatch(post.text + post.url, /Kacey|Musgraves/, `${locale}: second artist`);
    assert.ok(!post.text.includes('http'), `${locale}: the link is the networks' business, not the text's`);
    assert.ok([...post.text].length <= 245, `${locale}: fits a post on X together with its link`);
  }
  const de = postFor(MESSAGES.de, 'de', claim({ country: 'DE', place: { label: 'Berlin', lat: 52.5, lon: 13.4 } }));
  assert.match(de.text, /Berlin/);
  assert.match(de.text, /Jungfrau/);
  // Facts the card lacks are left out; a card without any clue is invited with the plain, link-free text.
  const bare = postFor(MESSAGES.en, 'en', claim({ country: null, place: null, age: null, sign: null, listen: null, joined: null, link: { artists: [], shared: null, genre: null, song: null } }));
  assert.equal(bare.text, MESSAGES.en.inviteMsg);
  assert.equal(bare.url, 'https://wrappedaudiotwin.com/#/add');
  assert.equal(postFor(MESSAGES.en, 'en', null).url, 'https://wrappedaudiotwin.com/#/add');
  // Very long names drop the last clues rather than the room for the link.
  const long = postFor(MESSAGES.en, 'en', claim({ place: { label: 'A'.repeat(70), lat: null, lon: null }, link: { artists: ['B'.repeat(55), 'x'], shared: null, genre: null, song: null } }));
  assert.ok([...long.text].length <= 245);
  assert.ok(long.text.includes(MESSAGES.en.shareAsk));
});

const SIGNS_INDEX = { virgo: 5 } as const;

test('the networks get plain links: the text and the recognition link, nothing from the card\'s owner, nothing sent until a tap', () => {
  const post = postFor(MESSAGES.en, 'en', claim());
  const urls = Object.fromEntries(NETWORKS.map((network) => [network, new URL(networkUrl(network, post))])) as Record<Network, URL>;
  assert.deepEqual([...NETWORKS], ['whatsapp', 'telegram', 'reddit', 'x']);
  assert.equal(urls.whatsapp.origin + urls.whatsapp.pathname, 'https://wa.me/', 'no phone number: the person picks the chat');
  assert.equal(urls.whatsapp.searchParams.get('text'), `${post.text}\n${post.url}`);
  assert.equal(urls.telegram.origin + urls.telegram.pathname, 'https://t.me/share/url');
  assert.equal(urls.telegram.searchParams.get('url'), post.url);
  assert.equal(urls.telegram.searchParams.get('text'), post.text);
  assert.equal(urls.reddit.origin + urls.reddit.pathname, 'https://www.reddit.com/submit');
  assert.equal(urls.reddit.searchParams.get('url'), post.url);
  assert.equal(urls.reddit.searchParams.get('title'), post.text);
  assert.equal(urls.x.origin + urls.x.pathname, 'https://x.com/intent/post');
  assert.equal(urls.x.searchParams.get('text'), post.text);
  assert.equal(urls.x.searchParams.get('url'), post.url);
  assert.equal(urls.x.searchParams.get('hashtags'), 'AudioTwin');
  for (const network of ['whatsapp', 'telegram', 'reddit'] as const) assert.ok(!networkUrl(network, post).includes('+'), `${network}: spaces are %20, a "+" would be read literally by some apps`);
});

test('the page that opens: the rows of the clues in the reader\'s language, the first artist as a hop with its blank, nothing else', () => {
  const clues = cluesOfClaim(claim()) as Clues;
  const en = clueRows(clues, MESSAGES.en, 'en');
  assert.deepEqual(en.rows.map((row) => row.value), ['Barcelona, Spain', '33', 'Virgo', 'Late night', 'June 2020']);
  assert.equal(en.hop, 'You two hop from Trueno to');
  const de = clueRows(clues, MESSAGES.de, 'de');
  assert.equal(de.rows[0]?.value, 'Barcelona, Spanien', 'the country in the reader\'s language');
  assert.equal(de.rows[2]?.value, 'Jungfrau');
  assert.match(de.rows[4]?.value ?? '', /Juni 2020/);
  assert.equal(clueRows({ ...clues, artist: null }, MESSAGES.en, 'en').hop, null);
});

test('every text of the recognition link and the share kit exists in every language and is filled in', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    for (const key of ['shareWanted', 'shareAsk', 'copyPost', 'shareAdvice', 'shareCluesOff', 'findersOpen', 'findersCopy', 'findersCopied', 'findersNote', 'recTitle', 'recLede', 'recYes', 'recNo', 'recNote', 'recThanks', 'recThanksText', 'recAdd', 'recBad', 'recBadText'] as const) {
      assert.ok(t[key].trim().length > 2, `${locale}.${key}`);
      assert.doesNotMatch(t[key], /undefined|\$\{|\{\}/, `${locale}.${key}`);
    }
    assert.match(t.shareOn('WhatsApp'), /WhatsApp/, `${locale}: names the network`);
    assert.match(t.shareLangNote('Deutsch'), /Deutsch/, `${locale}: names the language`);
    assert.match(t.recCarried('Berlin, 34'), /Berlin, 34/, `${locale}`);
    assert.match(t.shareLangFailed('Deutsch', 'English'), /Deutsch.*English|English.*Deutsch/, `${locale}: names both languages`);
    assert.match(t.recHaveCard(t.mine), new RegExp(t.mine), `${locale}: names where the first card is`);
    for (const text of [t.shareAdvice, t.shareLangFailed('A', 'B'), t.recHaveCard('M'), t.shareCluesOff]) assert.doesNotMatch(text, /undefined|\$\{|\{\}/, locale);
    if (locale !== 'en') for (const key of ['shareWanted', 'shareAsk', 'shareAdvice', 'shareCluesOff', 'findersOpen', 'findersCopy', 'findersCopied', 'findersNote', 'recTitle', 'recYes', 'recNo', 'recThanks'] as const) assert.notEqual(t[key], MESSAGES.en[key], `${locale}.${key} is not the English text`);
  }
});

test('the privacy text of every language says what the post\'s link carries, and that it travels after the "#"', () => {
  for (const locale of LOCALES) {
    const html = LEGAL[locale].privacy[1](legalOperator(locale));
    const at = html.search(/(?<![&/])#(?!\/)/);
    assert.ok(at > 0, `${locale}: names the part after the #`);
    assert.match(html.slice(Math.max(0, at - 400), at), /Wrapped/, `${locale}: the clues are what Wrapped printed on the twin's card`);
  }
});

// ---- "That's me" must not be evidence --------------------------------------------------------------------------------
// The clues in a link are the sender's claim word for word. A person who only opened the public link and tapped "That's
// me" agrees with the sender's card on everything the link says, so those details cannot be what proves they are the twin.

let seed = 11;
const random = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)] as T;
const SIGN_NAMES = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const;
const CITIES = [['ES', 41.39, 2.17, 'Barcelona'], ['DE', 52.52, 13.4, 'Berlin'], ['MX', 19.43, -99.13, 'Mexico City'], ['US', 40.71, -74.01, 'New York'], ['BR', -23.55, -46.63, 'São Paulo'], ['FR', 48.86, 2.35, 'Paris'], ['TR', 41.0, 28.97, 'Istanbul'], ['PL', 52.2, 21.0, 'Warsaw'], ['IT', 41.9, 12.5, 'Rome'], ['NL', 52.37, 4.9, 'Amsterdam'], ['GB', 51.5, -0.12, 'London'], ['JP', 35.7, 139.7, 'Tokyo']] as const;
const ARTISTS = Array.from({ length: 300 }, (_, i) => `Artist ${i}`);
const entry = (id: string, card: object): StoredEntry => ({ ...normalizeEntry({ contact: `@${id}`, alias: id, consent: { adult: true, store: true }, ...card }), id });
const crowdMember = (id: string): StoredEntry => {
  const [cc, lat, lon, label] = pick(CITIES), [tcc, tlat, tlon, tlabel] = pick(CITIES);
  return entry(id, {
    self: { country: cc, place: { label, lat: lat + random() * 0.3, lon: lon + random() * 0.3 }, age: 18 + Math.floor(random() * 30), sign: pick(SIGN_NAMES), listen: pick(['morning', 'afternoon', 'evening', 'latenight']), joined: { y: 2012 + Math.floor(random() * 12), m: 1 + Math.floor(random() * 12) }, artists: [pick(ARTISTS), pick(ARTISTS), pick(ARTISTS)], genres: ['pop'] },
    claim: { country: tcc, place: { label: tlabel, lat: tlat, lon: tlon }, age: 18 + Math.floor(random() * 30), sign: pick(SIGN_NAMES), listen: pick(['morning', 'evening']), joined: { y: 2015, m: 3 }, link: { artists: [pick(ARTISTS), pick(ARTISTS)], shared: 4, genre: 'pop' } },
  });
};
const SECRET = 'SECRET-SECOND';
const SIZES = [0, 50, 300, 700, 900, 1100, 1200, 1500];
/** The same crowd for the same size in every test, so the control and the test it controls see the same cards. */
const crowds = new Map<number, StoredEntry[]>();
function crowdOf(size: number): StoredEntry[] {
  let crowd = crowds.get(size);
  if (!crowd) {
    seed = 1000 + size;
    crowds.set(size, (crowd = Array.from({ length: size }, (_, i) => crowdMember(`c${i}`))));
  }
  return crowd;
}
/** The sender's twin lives in a place nobody else in the crowd does: the case where basics alone are the most convincing. */
const sender = (): StoredEntry => entry('sender', {
  self: { country: 'PT', place: { label: 'Porto', lat: 41.15, lon: -8.61 }, age: 31, sign: 'taurus', listen: 'morning', joined: { y: 2018, m: 2 }, artists: ['Own1'] },
  claim: { country: 'NO', place: { label: 'Tromso', lat: 69.65, lon: 18.96 }, age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 }, link: { artists: ['Trueno', SECRET], shared: 4, genre: 'indie', song: { title: 'Song', artist: 'X' } }, gift: { title: 'Gift', artist: 'G', plays: 3 } },
});
/** A card saved by someone whose own details come from the link, with `typed` added by hand (nothing, the month, an own artist). */
function strangerFromLink(link: string, typed: { joined?: { y: number; m: number }; artists?: string[] } = {}): StoredEntry {
  const own = withClues(blankDraft(), arrive(link) as Clues).self;
  return entry('stranger', {
    self: { country: own.country, place: { label: own.place, lat: 69.65, lon: 18.96 }, age: Number(own.age), sign: own.sign, listen: own.listen, joined: typed.joined ?? { y: Number(own.jy), m: own.jm ? Number(own.jm) : null }, ...(typed.artists ? { artists: typed.artists } : {}) },
    // Their own card says nothing about the sender: the stranger has seen no connection card.
    claim: { country: 'JP', place: { label: 'Tokyo', lat: 35.7, lon: 139.7 }, age: 40, link: { artists: ['Foo', 'Bar'] } },
  });
}

test('someone who only opened the link and said "That\'s me" never sees the sender\'s card, whatever the crowd or how rare the place', () => {
  const link = recognitionLink(cluesOfClaim(sender().claim) as Clues, 'en');
  for (const size of SIZES) {
    const crowd = crowdOf(size);
    const stranger = strangerFromLink(link);
    const all = [...crowd, sender(), stranger];
    const seen = statusFor(stranger, all, new Map(), buildStats(all));
    assert.deepEqual(seen.links, [], `${size} cards: the stranger is shown no card`);
    assert.doesNotMatch(JSON.stringify(seen), new RegExp(SECRET), `${size} cards: the second artist is the proof and is not on their screen`);
  }
});

test('the same test has teeth: a person who also types the join month and the one artist the link shows does reach a one-way match in some crowds, as with the poster before', () => {
  const link = recognitionLink(cluesOfClaim(sender().claim) as Clues, 'en');
  let reached = 0;
  for (const size of SIZES) {
    const crowd = crowdOf(size);
    // A place and its country count once now, so the month alone no longer gets there: the artist the link shows has to be typed too.
    const typed = strangerFromLink(link, { joined: { y: 2019, m: 6 }, artists: ['Trueno'] });
    const all = [...crowd, sender(), typed];
    reached += statusFor(typed, all, new Map(), buildStats(all)).links.length;
  }
  assert.ok(reached > 0, 'the month typed from the poster\'s own words is what the rule cannot tell from knowing it: if no crowd shows it, the test above proves nothing');
});

test('a join year is not a rare detail just because the other card names a month', () => {
  const claimer = entry('claimer', { self: { country: 'PT', age: 30 }, claim: { country: 'NO', place: { label: 'Tromso', lat: 69.65, lon: 18.96 }, age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 }, link: { artists: ['A', 'B'] } } });
  const yearOnly = entry('year', { self: { country: 'NO', place: { label: 'Tromso', lat: 69.65, lon: 18.96 }, age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: null } }, claim: { country: 'JP', age: 40, link: { artists: ['X', 'Y'] } } });
  const withMonth = entry('month', { self: { country: 'NO', place: { label: 'Tromso', lat: 69.65, lon: 18.96 }, age: 28, sign: 'leo', listen: 'evening', joined: { y: 2019, m: 6 } }, claim: { country: 'JP', age: 40, link: { artists: ['X', 'Y'] } } });
  const stats = buildStats([claimer, yearOnly, withMonth]);
  const rare = (target: StoredEntry): number => prepareScore(claimer, target, stats).rareAgree;
  assert.equal(rare(yearOnly), 0);
  assert.equal(rare(withMonth), 1);
});

const prepareScore = (claimant: StoredEntry, target: StoredEntry, stats: ReturnType<typeof buildStats>): ReturnType<typeof score> => score(prepare(claimant, stats), target);

// ---- Text and places from a link ---------------------------------------------------------------------------------------

test('invisible format characters are not shown, but the joiners that hold an emoji or a name together stay', () => {
  const artist = (text: string): string | null => readRecognition(params(new URLSearchParams({ r: text }).toString()))?.artist ?? null;
  assert.equal(artist('👨\u200D🎤 Band'), '👨\u200D🎤 Band', 'an emoji sequence is one picture');
  assert.equal(artist('می\u200Cخواهم'), 'می\u200Cخواهم', 'the Persian half-space is part of the word');
  for (const [text, shown] of [['A\u202EB', 'A B'], ['A\u2066B\u2069', 'A B'], ['A\u200BB', 'A B'], ['A\u200EB\u200F', 'A B'], ['A\uFEFFB', 'A B'], ['A\u2060B', 'A B'], ['A\u00ADB', 'A B'], ['A\u{E0041}B', 'A B']] as const) {
    assert.equal(artist(text), shown, JSON.stringify(text));
  }
  // The joiners are invisible, so they must not hide what the link filter looks for.
  for (const hidden of ['evil\u200D.com', 'ev\u200Cil.com/x', 'ht\u200Dtps://evil.example', 'ww\u200Dw.evil.example', '\u200D@someone']) assert.equal(artist(hidden), null, JSON.stringify(hidden));
});

test('a place from a link is shown and carried only when it is a city we know in the country the link names', () => {
  const index = new PlaceIndex(async () => '');
  const of = (query: string): Clues => readRecognition(params(query)) as Clues;
  assert.deepEqual(verifyPlace(of('p=Berlin&c=DE&a=28'), index, 'en'), { ...of('p=Berlin&c=DE&a=28'), place: 'Berlin' });
  assert.equal(verifyPlace(of('p=Berlin&a=28'), index, 'en').country, 'DE', 'a link with a city and no country gets the city\'s');
  assert.equal(verifyPlace(of('p=M%C3%BCnchen&c=DE'), index, 'en').place, 'Munich', 'in the reader\'s language');
  assert.equal(verifyPlace(of('p=M%C3%BCnchen&c=DE'), index, 'de').place, 'München');
  // Anything else is not a place: a sentence, a city in the wrong country, a city we do not know.
  for (const text of ['Your Spotify account is locked: reply to support', 'Call us now', 'Nowhereville', 'Berlin Hbf Gleis 4']) {
    const checked = verifyPlace(of(`p=${encodeURIComponent(text)}&a=28`), index, 'en');
    assert.equal(checked.place, null, text);
    assert.equal(checked.age, 28, 'the rest of the link is still there');
  }
  const wrong = verifyPlace(of('p=Berlin&c=US'), index, 'en');
  assert.equal(wrong.place, null, 'Berlin is not in the United States');
  assert.equal(wrong.country, 'US', 'what the link said about the country stays; it is a country from our list');
  assert.equal(verifyPlace(of('a=28'), index, 'en').place, null);
});

test('the country a post is written for: the card\'s own, or the one its place is in', () => {
  const index = new PlaceIndex(async () => '');
  assert.equal(twinCountry(claim({ country: 'JP' }), index), 'JP');
  assert.equal(twinCountry(claim({ country: null, place: { label: 'Berlin', lat: null, lon: null } }), index), 'DE', 'a card with only a place still gets the language of that place');
  assert.equal(twinCountry(claim({ country: null, place: { label: 'Nowhereville', lat: 10, lon: 10 } }), index), null, 'no guess from coordinates');
  assert.equal(twinCountry(claim({ country: null, place: null }), index), null);
  assert.equal(twinLocale(twinCountry(claim({ country: null, place: { label: 'München', lat: null, lon: null } }), index)), 'de');
});

test('the switch for the twin\'s clues is one choice for the picture, the text and the link, and it tells whoever listens', () => {
  const heard: boolean[] = [];
  const stop = subscribeClues(() => heard.push(cluesWanted()));
  assert.equal(cluesWanted(), true, 'on unless its owner turned it down');
  wantClues(false);
  assert.equal(cluesWanted(), false, 'it holds even where nothing can be stored');
  wantClues(true);
  stop();
  wantClues(false);
  assert.deepEqual(heard, [false, true], 'and nobody hears it after they stopped listening');
  wantClues(true);
});

test('the copy for other finders carries the twin\'s clues and never the second artist or anything about the owner', () => {
  const full = claim();
  // What the person's own card says, slipped in beside the claim: the text is built from the twin's clues alone.
  const owner = { alias: 'Owner Alias', email: 'owner@example.com', self: { place: { label: 'Porto' }, age: 61, artists: ['Owner Band'] } };
  const minimum = claim({ country: null, place: null, age: null, sign: null, listen: null, joined: null, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: null, genre: null, song: null } });
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const labels = [t.twinPlace, t.age, t.sign, t.listen, t.joined];
    for (const [name, card, facts] of [['full', { ...full, ...owner } as ClaimCard, 5], ['minimum', minimum, 0]] as const) {
      const text = findersText(t, locale, card);
      assert.ok(text, `${locale} ${name}: a card with clues has a text`);
      const lines = text.split('\n');
      assert.equal(lines[0], t.findersOpen, `${locale} ${name}: it opens by saying what it is`);
      assert.equal(lines.at(-1), `${t.shareAsk} ${recognitionLink(cluesOfClaim(card) as Clues, locale)}`, `${locale} ${name}: it ends in the recognition link`);
      const clues = lines.slice(1, -1);
      assert.equal(clues.length, facts + 1, `${locale} ${name}: one line per fact and the hop`);
      for (const line of clues.slice(0, facts)) {
        const label = labels.find((l) => line.startsWith(l));
        assert.ok(label, `${locale} ${name}: "${line}" starts with a label`);
        assert.match(line.slice(label.length), /^\u00a0?: \S/, `${locale} ${name}: "${line}" has a value`);
      }
      assert.equal(clues.at(-1), `${t.storyHop('Trueno')} …`, `${locale} ${name}: the first artist, then the blank`);
      for (const line of lines) assert.ok(line.trim().length > 0, `${locale} ${name}: no empty line`);
      assert.doesNotMatch(text, /undefined|null|NaN|\$\{/, `${locale} ${name}`);
      assert.doesNotMatch(text, /Kacey|Musgraves|Dry Spell|Bby Wow|Karol|Latin R&B|Owner|owner@|Porto|61/, `${locale} ${name}: nothing beyond the clues`);
      assert.doesNotMatch(text, /[?&]k=|#\/me|wat\.key/, `${locale} ${name}: never the private link`);
    }
    assert.ok(findersText(t, locale, full)?.includes('33'), `${locale}: the age is there`);
    assert.ok(findersText(t, locale, full)?.includes(t.signs[SIGNS_INDEX.virgo] ?? '?'), `${locale}: the sign in that language`);
  }
  const en = findersText(MESSAGES.en, 'en', full)?.split('\n');
  assert.deepEqual(en?.slice(1, -1), ['Close to: Barcelona, Spain', 'Age: 33', 'Star sign: Virgo', 'Usually listens: Late night', 'Joined: June 2020', 'You two hop from Trueno to …']);
  // A lone artist may be the second one (storage drops empty slots): it never goes in, and a card with nothing else has no text.
  assert.equal(findersText(MESSAGES.en, 'en', claim({ ...minimum, link: { artists: ['Kacey Musgraves'], shared: null, genre: null, song: null } })), null);
  assert.equal(findersText(MESSAGES.en, 'en', null), null);
});

// The public artist of a card is the one it typed first, everywhere it was ever public: a profile or a post read before a
// change of that rule, put next to one read after, would hold the whole pair. Both orders, so that neither the alphabet
// nor any other fixed order can pass for it.
test('a card typed [A, B] shows A and hides B on its profile, in the people list, the recognition link, the post and the poster, whichever sorts first', async () => {
  const { musicOf, twinSummary, givesAway } = await import('../src/domain/people.ts');
  const { posterClues } = await import('../src/client/poster-text.ts');
  for (const [shown, hidden] of [['Kacey Musgraves', 'Trueno'], ['Trueno', 'Kacey Musgraves']] as const) {
    const c = claim({ link: { artists: [shown, hidden], shared: 5, genre: 'Latin R&B', song: null } });
    const at = `typed ${shown} + ${hidden}`;
    assert.deepEqual(twinSummary(c), { artist: shown }, `${at}: profile`);
    // A card made from the twin screenshots alone: the connection card stands in for the person's own artists.
    assert.deepEqual(musicOf({ self: { artists: [], genres: [] } as unknown as StoredEntry['self'], claim: c }).artists, [shown], `${at}: list`);
    assert.equal(givesAway({ claim: c }, hidden), true, `${at}: the hidden one is the secret`);
    assert.equal(givesAway({ claim: c }, shown), false, `${at}: the shown one is not`);
    assert.equal(cluesOfClaim(c)?.artist, shown, `${at}: clues`);
    const link = recognitionLink(cluesOfClaim(c) as Clues, 'en');
    assert.equal(new URL(link.replace('#/you?', '?')).searchParams.get('r'), shown, `${at}: the link's r=`);
    const post = postFor(MESSAGES.en, 'en', c);
    assert.ok(post.text.includes(shown) && !post.text.includes(hidden) && !post.url.includes(encodeURIComponent(hidden)), `${at}: post ${post.text} ${post.url}`);
    const poster = posterClues(c, MESSAGES.en, 'en');
    assert.ok(JSON.stringify(poster).includes(shown) && !JSON.stringify(poster).includes(hidden), `${at}: poster ${JSON.stringify(poster)}`);
  }
});
