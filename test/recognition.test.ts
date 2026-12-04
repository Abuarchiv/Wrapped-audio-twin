// The recognition link ("Is this you?") and the share kit: what travels in the link, what is refused when it comes
// back, which language the post is written in, and what the networks are given.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHash } from '../src/client/hash-route.ts';
import { blankDraft } from '../src/client/draft.ts';
import { cluesOfClaim, ownFacts, readRecognition, recognitionLink, withClues } from '../src/client/recognition.ts';
import type { Clues } from '../src/client/recognition.ts';
import { clueRows } from '../src/client/poster-text.ts';
import { NETWORKS, networkUrl, postFor } from '../src/client/share-kit.ts';
import type { Network } from '../src/client/share-kit.ts';
import { LEGAL, legalOperator } from '../src/content/legal.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { COUNTRY_LOCALE, twinLocale } from '../src/domain/preferred-locale.ts';
import type { ClaimCard } from '../src/domain/types.ts';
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
  const link = recognitionLink(clues);
  const url = new URL(link);
  assert.equal(url.origin, 'https://wrappedaudiotwin.com');
  assert.equal(url.pathname, '/', 'no language in the address: the reader\'s device decides');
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
  for (const shape of shapes) assert.deepEqual(arrive(recognitionLink(shape)), shape, JSON.stringify(shape));
});

test('the recognition link says nothing about the sender and never the second artist', () => {
  const entry = {
    alias: 'SenderAlias', email: 'sender@mail.example', self: { country: 'IS', age: 47, place: { label: 'Reykjavik', lat: 64.1, lon: -21.9 }, artists: ['OwnTopArtist'], sign: 'taurus' },
    claim: claim(), key: 'K'.repeat(43),
  };
  const link = recognitionLink(cluesOfClaim(entry.claim) as Clues);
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
    { place: 'Barcelona', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', geo: null },
    'the link\'s facts replace the same facts, and the old coordinates go with the old place',
  );
  assert.equal(after.self.artists, 'Own Artist', 'what the link does not say stays');
  assert.deepEqual(after.claim, before.claim, 'the card about the reader\'s own twin is not touched: the connection artist is not theirs to claim');
  assert.equal(after.alias, 'Alias');
  assert.equal(before.self.age, '52', 'the draft it was given is not changed');
  // Facts the link lacks leave the draft alone.
  const some = withClues(before, { place: null, country: null, age: 40, sign: null, listen: null, joined: null, artist: 'Trueno' });
  assert.equal(some.self.age, '40');
  assert.equal(some.self.place, 'Elsewhere');
  assert.equal(some.self.geo?.lat, -41.3);
  assert.equal(some.claim.a1, 'Typed artist', 'the artist is a clue to recognise oneself by, not a detail to carry over');
});

test('the person who says "That\'s me" is told what was carried over, in their language', () => {
  const draft = withClues(blankDraft(), cluesOfClaim(claim({ country: 'DE', place: { label: 'Berlin', lat: null, lon: null } })) as Clues);
  assert.equal(ownFacts(draft.self, MESSAGES.en, 'en'), 'Berlin, Germany, 33, Virgo, Late night, June 2020');
  assert.equal(ownFacts(draft.self, MESSAGES.de, 'de'), 'Berlin, Deutschland, 33, Jungfrau, Spät nachts, Juni 2020');
  assert.equal(ownFacts(blankDraft().self, MESSAGES.en, 'en'), '', 'nothing carried, nothing said');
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
    assert.equal(post.url, recognitionLink(cluesOfClaim(claim()) as Clues));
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
    for (const key of ['shareWanted', 'shareAsk', 'copyPost', 'shareAdvice', 'recTitle', 'recLede', 'recYes', 'recNo', 'recNote', 'recThanks', 'recThanksText', 'recAdd', 'recBad', 'recBadText'] as const) {
      assert.ok(t[key].trim().length > 2, `${locale}.${key}`);
      assert.doesNotMatch(t[key], /undefined|\$\{|\{\}/, `${locale}.${key}`);
    }
    assert.match(t.shareOn('WhatsApp'), /WhatsApp/, `${locale}: names the network`);
    assert.match(t.shareLangNote('Deutsch'), /Deutsch/, `${locale}: names the language`);
    assert.match(t.recCarried('Berlin, 34'), /Berlin, 34/, `${locale}`);
    if (locale !== 'en') for (const key of ['shareWanted', 'shareAsk', 'shareAdvice', 'recTitle', 'recYes', 'recNo', 'recThanks'] as const) assert.notEqual(t[key], MESSAGES.en[key], `${locale}.${key} is not the English text`);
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
