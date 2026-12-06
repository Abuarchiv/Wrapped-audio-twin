// Browser-side logic that needs no browser: the form's draft, the views behind the "#", the match story.
import test from 'node:test';
import assert from 'node:assert/strict';
import { notePeople, SEEN_MAX } from '../src/client/people-seen.ts';
import { attention, candidateGroups, candidatesTitle, clueSummary, coincidence, twinWaiting, oddsText, sharedMusic, stageOf } from '../src/client/cards.ts';
import { icebreakers } from '../src/client/icebreakers.ts';
import { getText, setText, fieldId } from '../src/client/draft-fields.ts';
import { canonicalArtist, didYouMean, suggestArtists } from '../src/client/artists.ts';
import { limitProblem } from '../src/client/limits.ts';
import { COMPARE_STEP_COUNT, FINISH_STEP, STEP_COUNT, blankDraft, clearDraft, draftCity, draftRequest, draftCoords, fromBirthday, fromEntry, loadDraft, mergeScan, mergeSummary, quickSaveError, quickSaveProblem, replaceScan, sameCountry, stepError, stepIsEmpty, stepProblem, toPayload, typedProblem, withOwnFacts } from '../src/client/draft.ts';
import { hasTwinClue } from '../src/client/draft.ts';
import type { Draft } from '../src/client/draft.ts';
import { parseHash } from '../src/client/hash-route.ts';
import { PUBLIC_INVITE_URL, shareInvitation, xIntent } from '../src/client/invite.ts';
import { shots } from '../src/client/scenes.ts';
import { keyFromHash, keyFromLink, keyLink } from '../src/client/session.ts';
import { storySlides } from '../src/client/story.ts';
import { LOCALES } from '../src/domain/locales.ts';
import type { Checks, Entry, Link, MeResponse, PublicCard } from '../src/domain/types.ts';
import { MESSAGES } from '../src/i18n/index.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { fileIndex } from './helpers/places.ts';

function filledDraft(): Draft {
  const draft = blankDraft();
  Object.assign(draft.claim, { place: 'Barcelona, Spanien', country: 'ES', age: '33', sign: 'virgo', listen: 'latenight', jm: '6', jy: '2020', a1: 'Trueno', a2: 'Kacey Musgraves', shared: '5', genre: 'Latin R&B', giftT: 'Bby Wow', giftA: 'Karol G', plays: '27' });
  Object.assign(draft.self, { place: 'Berlin, Deutschland', country: 'DE', age: '29', sign: 'pisces', artists: 'Trueno\nKacey Musgraves', songs: 'Dry Spell – Kacey Musgraves' });
  return { ...draft, adult: true, store: true };
}

test('form -> server validation: a draft becomes a valid card, and back again for editing', () => {
  const { index } = fileIndex();
  const entry = normalizeEntry(JSON.parse(JSON.stringify(toPayload(filledDraft(), 'de', index))));
  assert.equal(entry.claim.place?.lat, 41.39);
  assert.equal(entry.claim.joined?.m, 6);
  assert.deepEqual(entry.claim.link.artists, ['Trueno', 'Kacey Musgraves']);
  assert.deepEqual(entry.self.songs[0], { title: 'Dry Spell', artist: 'Kacey Musgraves' });
  assert.equal(entry.lang, 'de');
  const back = fromEntry(entry);
  assert.equal(back.claim.a2, 'Kacey Musgraves');
  assert.equal(back.self.songs, 'Dry Spell – Kacey Musgraves');
  assert.equal(back.adult && back.store, true, 'consent was given when the card was created');
  assert.deepEqual(draftCoords(index, back, 'claim'), [2.17, 41.39]);
  assert.equal(back.visible, false, 'not listed unless asked for');
  // Editing a listed card keeps it listed.
  const listed = normalizeEntry(JSON.parse(JSON.stringify(toPayload({ ...filledDraft(), visible: true, bio: ' Vinyl on Sundays ' }, 'de', index))));
  assert.equal(listed.visible, true);
  assert.equal(listed.bio, 'Vinyl on Sundays');
  assert.equal(fromEntry(listed).visible, true);
  assert.equal(fromEntry(listed).bio, 'Vinyl on Sundays', 'editing keeps the bio');
  assert.equal(back.bio, '');
  assert.equal(normalizeEntry(JSON.parse(JSON.stringify(toPayload(fromEntry(listed), 'de', index)))).visible, true);
});

test('a country that was only guessed gives way to the city that is typed; one that was chosen does not', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  const guess = (place: string, guessed: boolean, country = 'DE') => {
    const draft = filledDraft();
    draft.self = { ...draft.self, place, country };
    return { ...draft, guessed: { ...draft.guessed, self: guessed } };
  };
  // Someone on a connection that says Germany types a city of Switzerland.
  assert.equal(draftCity(index, guess('Zürich', true), 'self')?.cc, 'CH');
  assert.deepEqual(draftCoords(index, guess('Zürich', true), 'self')?.map(Math.round), [9, 47]);
  const sent = toPayload(guess('Zürich', true), 'en', index).self;
  assert.equal(sent?.country, 'CH', 'the card says where the city is');
  assert.equal(Math.round(sent?.place?.lat ?? 0), 47);
  // A guess still settles a name that several cities share, as long as it is a city of that country.
  assert.equal(index.resolve('Valencia'), null, 'Valencia in Spain and in Venezuela');
  assert.equal(draftCity(index, guess('Valencia', true, 'ES'), 'self')?.cc, 'ES');
  assert.equal(draftCity(index, guess('Valencia', true, 'VE'), 'self')?.cc, 'VE');
  // Chosen: the country decides, no coordinates of a city abroad.
  assert.equal(draftCity(index, guess('Zürich', false), 'self'), null);
  assert.equal(toPayload(guess('Zürich', false), 'en', index).self?.country, 'DE');
  // Drafts saved before the flag existed load as chosen.
  const store = new Map<string, string>();
  Object.assign(globalThis, { sessionStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } });
  store.set('wat.draft', JSON.stringify({ ...filledDraft(), guessed: undefined }));
  assert.deepEqual(loadDraft().guessed, { claim: false, self: false });
});

test('"use my location" sends rounded coordinates, and typing a place drops them', () => {
  const { index } = fileIndex();
  const located = filledDraft();
  located.self = { ...located.self, place: 'Somewhere', geo: { lat: 48.3, lon: 7.9 } };
  assert.deepEqual(toPayload(located, 'en', index).self?.place, { label: 'Somewhere', lat: 48.3, lon: 7.9 });
  const typed = setText(located, 'self.place', 'Lahr');
  assert.equal(typed.self.geo, null);
  assert.equal(getText(typed, 'self.place'), 'Lahr');
  assert.equal(setText(located, 'claim.age', '34').self.geo, located.self.geo, 'other fields leave the location alone');
  assert.equal(setText(located, 'alias', 'B').alias, 'B');
  assert.equal(fieldId('claim.place'), 'f-claim-place');
});

test('each step of the form names what is missing before it lets you on', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale], blank = blankDraft(), full = filledDraft();
    assert.equal(STEP_COUNT, 6);
    assert.equal(stepError(0, blank, t), null, `${locale}: a card without a place can go on`);
    assert.equal(stepIsEmpty(0, blank), true, `${locale}: the first card can be skipped`);
    assert.equal(stepError(2, blank, t), t.errWhere, `${locale}: but not without any clue`);
    const clue = (claim: Partial<typeof blank.claim>): string | null => stepError(2, { ...blank, claim: { ...blank.claim, ...claim } }, t);
    assert.equal(clue({ a1: 'Neon Heron', a2: 'neon heron' }), t.errWhere, `${locale}: the same artist twice is one clue`);
    assert.equal(clue({ a1: 'Neon Heron', a2: 'Paper Orbit' }), null);
    assert.equal(clue({ giftT: 'Afterlight' }), t.errWhere, `${locale}: a song needs its artist`);
    assert.equal(clue({ giftT: 'Afterlight', giftA: 'Neon Heron' }), null);
    assert.equal(clue({ songT: 'Afterlight', songA: 'Neon Heron' }), null);
    assert.equal(clue({ country: 'PT' }), null);
    assert.equal(stepError(3, blank, t), null, `${locale}: nothing about yourself is required`);
    assert.equal(stepIsEmpty(3, blank), true, `${locale}: so the step can be skipped`);
    assert.equal(stepError(3, { ...blank, self: { ...blank.self, age: '17' } }, t), t.errRange(t.myAge, 18, 110), `${locale}: but an age that is given must be valid`);
    // The form marks the field a step names and puts the cursor there; a reason of no one field names none.
    assert.deepEqual(stepProblem(3, { ...blank, self: { ...blank.self, age: '17' } }, t), { path: 'self.age', text: t.errRange(t.myAge, 18, 110) }, `${locale}: the age is named`);
    assert.deepEqual(stepProblem(2, blank, t), { path: null, text: t.errWhere }, `${locale}: no clue is no one field`);
    assert.deepEqual(stepProblem(5, { ...blank, adult: true, store: true, email: 'not an address' }, t), { path: 'email', text: t.errEmail }, `${locale}: the address is named`);
    assert.deepEqual(stepProblem(5, blank, t), { path: null, text: t.errConsentOne }, `${locale}: the consent is no text field`);
    assert.equal(stepError(5, blank, t), t.errConsentOne, `${locale}: only the one consent is required at the end`);
    assert.equal(stepError(5, { ...blank, adult: true, store: true }, t), null, `${locale}: no contact needed to save`);
    for (let step = 0; step < STEP_COUNT; step++) assert.equal(stepError(step, full, t), null, `${locale}: step ${step + 1} of a complete draft`);
    assert.ok(stepError(5, { ...full, adult: false }, t), `${locale}: no card without being of age`);
    assert.ok(stepError(5, { ...full, store: false }, t), `${locale}: no card without agreeing to store it`);
    assert.ok(stepError(5, { ...full, email: 'not an address' }, t), `${locale}: a malformed email is refused`);
    assert.equal(stepIsEmpty(1, blank), true);
    assert.equal(stepIsEmpty(1, full), false);
  }
});

test('"Save and start searching": the twin\'s cards are enough, nothing about the person is asked', () => {
  const t = MESSAGES.en, draft = blankDraft();
  assert.equal(FINISH_STEP, STEP_COUNT - 1);
  assert.equal(quickSaveError(draft, t), t.errWhere, 'an empty card cannot be saved');
  const twin = (claim: Partial<typeof draft.claim>) => ({ ...draft, claim: { ...draft.claim, ...claim } });
  assert.equal(quickSaveError(twin({ a1: 'Neon Heron', a2: 'Paper Orbit' }), t), null, 'two connection artists');
  assert.equal(quickSaveError(twin({ place: 'Lisbon' }), t), null, 'a place');
  assert.equal(quickSaveError(twin({ place: 'Lisbon', age: '12' }), t), t.errRange(t.age, 18, 110), 'a given age must still be valid');
  const payload = toPayload({ ...twin({ country: 'PT' }), adult: true, store: true }, 'en', fileIndex().index);
  assert.equal('contact' in payload, false, 'no contact is asked for');
  assert.equal(payload.self?.country, null);
  assert.equal(payload.self?.age, null);
  assert.doesNotThrow(() => normalizeEntry(payload), 'the server takes it as it is');
});

test('a birthday gives a star sign and an age, on the first and the last day of every sign', () => {
  const today = new Date(2026, 11, 3); // 3 December 2026
  const edges: [string, string, string][] = [
    ['1990-01-19', 'capricorn', 'aquarius'], ['1990-02-18', 'aquarius', 'pisces'], ['1990-03-20', 'pisces', 'aries'], ['1990-04-19', 'aries', 'taurus'],
    ['1990-05-20', 'taurus', 'gemini'], ['1990-06-20', 'gemini', 'cancer'], ['1990-07-22', 'cancer', 'leo'], ['1990-08-22', 'leo', 'virgo'],
    ['1990-09-22', 'virgo', 'libra'], ['1990-10-22', 'libra', 'scorpio'], ['1990-11-21', 'scorpio', 'sagittarius'], ['1990-12-21', 'sagittarius', 'capricorn'],
  ];
  for (const [lastDay, sign, next] of edges) {
    assert.equal(fromBirthday(lastDay, today)?.sign, sign, `${lastDay} is still ${sign}`);
    const [y, m, d] = lastDay.split('-').map(Number) as [number, number, number];
    const after = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
    assert.equal(fromBirthday(after, today)?.sign, next, `${after} is already ${next}`);
  }
  assert.equal(fromBirthday('2000-12-31', today)?.sign, 'capricorn', 'the year end');
  assert.equal(fromBirthday('2000-01-01', today)?.sign, 'capricorn', 'the year start');
  assert.equal(fromBirthday('2000-02-29', today)?.sign, 'pisces', 'a leap day');
  // The age counts whole years: the birthday itself counts, the day before does not.
  assert.equal(fromBirthday('1990-12-03', today)?.age, 36);
  assert.equal(fromBirthday('1990-12-04', today)?.age, 35);
  assert.equal(fromBirthday('1991-01-01', today)?.age, 35);
  assert.equal(fromBirthday('2008-12-03', today)?.age, 18);
  assert.equal(fromBirthday('2008-12-04', today)?.age, null, 'under 18: a card does not take it, the sign still comes');
  assert.equal(fromBirthday('2008-12-04', today)?.sign, 'sagittarius');
  assert.equal(fromBirthday('1900-01-01', today)?.age, null, 'over 110');
  for (const bad of ['', '1990-02-30', '1990-13-01', '90-01-01', '1990/01/01', 'tomorrow']) assert.equal(fromBirthday(bad, today), null, `"${bad}" is no date`);
  // The date goes nowhere: neither the answer nor a draft has a field for it.
  assert.deepEqual(Object.keys(fromBirthday('1990-06-15', today) ?? {}).sort(), ['age', 'sign']);
  assert.equal(JSON.stringify(blankDraft()).includes('birth'), false);
});

test('equal countries for the twin and for yourself are flagged, nothing else is', () => {
  const draft = blankDraft();
  const countries = (claim: string, self: string) => ({ ...draft, claim: { ...draft.claim, country: claim }, self: { ...draft.self, country: self } });
  assert.equal(sameCountry(countries('DE', 'DE')), true);
  assert.equal(sameCountry(countries('DE', 'ES')), false);
  assert.equal(sameCountry(countries('DE', '')), false, 'nothing to compare yet');
  assert.equal(sameCountry(countries('', '')), false, 'two blanks are not the same country');
  for (const locale of LOCALES) assert.ok(MESSAGES[locale].sameCountry.length > 20, `${locale}: the warning is written`);
});

test('a screenshot scan fills what is empty and never overwrites what was typed', () => {
  const empty = blankDraft().claim;
  assert.deepEqual(mergeScan(empty, { place: 'Lisbon, Portugal', country: 'PT', age: '26' }), { ...empty, place: 'Lisbon, Portugal', country: 'PT', age: '26' });
  const typed = { ...empty, country: 'ES', age: '33', a1: ' ' };
  const merged = mergeScan(typed, { place: 'Lisbon, Portugal', country: 'PT', age: '26', a1: 'Neon Heron', giftT: 'Afterlight' });
  assert.equal(merged.country, 'ES', 'a country that was chosen stays');
  assert.equal(merged.place, '', 'and no place from elsewhere is put next to it');
  assert.equal(merged.age, '33');
  assert.equal(merged.a1, 'Neon Heron', 'blank counts as empty');
  assert.equal(merged.giftT, 'Afterlight');
  assert.equal(typed.age, '33', 'the draft itself is not changed');
});

test('one-screen way: a card from another place starts over, a connection card adds to the same twin', () => {
  const old = { ...blankDraft().claim, place: 'Stuttgart, Germany', country: 'DE', age: '24', a1: 'Neon Heron', a2: 'Glass Owl' };
  const other = replaceScan(old, { place: 'Lima, Peru', country: 'PE', age: '31' });
  assert.equal(other.place, 'Lima, Peru');
  assert.equal(other.a1, '', 'the old twin\'s artists do not stay on the new twin');
  const linked = replaceScan({ ...old, a1: '', a2: '' }, { a1: 'Rose Tide', a2: 'Pale Fox' });
  assert.equal(linked.place, 'Stuttgart, Germany', 'the location card stays when the connection card is added');
  assert.equal(linked.a2, 'Pale Fox');
});

test('own Wrapped summary: typed music stays, the screenshot adds what is new', () => {
  const self = { ...blankDraft().self, artists: 'Bad Bunny\nKATSEYE', genres: 'Dance Pop' };
  const merged = mergeSummary(self, { artists: 'bad bunny\nKarol G', songs: 'Papasito\nAnimal', genres: 'dance  pop' });
  assert.equal(merged.artists, 'Bad Bunny\nKATSEYE\nKarol G', 'a duplicate in other spelling is skipped');
  assert.equal(merged.songs, 'Papasito\nAnimal');
  assert.equal(merged.genres, 'Dance Pop', 'nothing new: the field stays as typed');
  assert.equal(self.artists, 'Bad Bunny\nKATSEYE', 'the draft itself is not changed');
  assert.equal(COMPARE_STEP_COUNT, STEP_COUNT - 1, 'the comparison stops before contact and consent');
});

test('"Is a card already describing you?" hands its three facts to the person\'s own half of the card and touches nothing else', () => {
  const draft = filledDraft();
  const carried = withOwnFacts(draft, { country: 'NO', age: '41', sign: 'leo' });
  assert.deepEqual([carried.self.country, carried.self.age, carried.self.sign], ['NO', '41', 'leo']);
  assert.deepEqual({ ...carried.self, country: 'DE', age: '29', sign: 'pisces' }, draft.self, 'the rest of the own half is as it was');
  assert.deepEqual(carried.claim, draft.claim, 'what was typed about the twin stays');
  // And the card that comes out of it says so to the server.
  const payload = toPayload(withOwnFacts(blankDraft(), { country: 'NO', age: '41', sign: 'leo' }), 'en', fileIndex().index);
  assert.deepEqual([payload.self?.country, payload.self?.age, payload.self?.sign], ['NO', 41, 'leo']);
});

test('views behind the "#": English names, and the German ones from links already sent', () => {
  assert.equal(parseHash('').view, null);
  assert.equal(parseHash('#/').view, null);
  assert.equal(parseHash('#/add').view, 'add');
  assert.equal(parseHash('#/peek').view, 'peek');
  assert.equal(parseHash('#/nonsense').view, null);
  for (const [old, view] of [['eintragen', 'add'], ['bearbeiten', 'edit'], ['ich', 'me'], ['schluessel', 'key'], ['gespeichert', 'saved'], ['impressum', 'imprint'], ['datenschutz', 'privacy'], ['vergleichen', 'compare'], ['vergleichen/karte', 'compare/card']] as const) {
    assert.equal(parseHash(`#/${old}`).view, view, old);
  }
  assert.equal(parseHash('#/compare/card').view, 'compare/card');
  const profile = parseHash('#/p/abc:def');
  assert.deepEqual([profile.view, profile.params.get('pair')], ['profile', 'abc:def'], 'a person\'s profile');
  assert.equal(parseHash('#/vergleichen?c=abc').params.get('c'), 'abc', 'a comparison link sent before the rename still carries its card');
  const mail = parseHash('#/mail?c=abc&do=stop');
  assert.equal(mail.view, 'mail');
  assert.equal(mail.params.get('c'), 'abc');
  assert.equal(mail.params.get('do'), 'stop');
});

test('the key travels in the link: pasted in any form, never mistaken', () => {
  const key = 'A'.repeat(43);
  assert.equal(keyLink('https://twin.example', 'en', key), `https://twin.example/#/me?k=${key}`);
  assert.equal(keyLink('https://twin.example', 'de', key), `https://twin.example/de/#/me?k=${key}`, 'the link back keeps the language');
  assert.equal(keyFromLink(keyLink('https://twin.example', 'fr', key)), key);
  assert.equal(keyFromHash(`#/me?k=${key}`), key);
  assert.equal(keyFromHash(`#/ich?k=${key}`), key, 'links from the German version');
  assert.equal(keyFromHash('#/me'), null);
  assert.equal(keyFromLink(`  https://twin.example/#/me?k=${key} `), key);
  assert.equal(keyFromLink(key), key);
  assert.equal(keyFromLink('https://twin.example/'), null);
  assert.equal(keyFromLink('too-short'), null);
});

test('the public invitation never carries the private key or anything from a card', async () => {
  assert.equal(PUBLIC_INVITE_URL, 'https://wrappedaudiotwin.com/#/add', 'no language either: the receiving device decides');
  assert.doesNotMatch(PUBLIC_INVITE_URL, /[?&]k=|\?/, 'no key, no query string');
  for (const locale of LOCALES) assert.match(MESSAGES[locale].inviteMsg, /Spotify Wrapped/, `${locale}: says what it is about`);
  // The share sheet gets exactly the public text and link; where it is unavailable, the same two are copied.
  const invitation = { text: MESSAGES.en.inviteMsg, url: PUBLIC_INVITE_URL, poster: null };
  const shared: unknown[] = [];
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async (data: unknown) => { shared.push(data); } } });
  assert.equal(await shareInvitation(invitation), null);
  assert.deepEqual(shared, [{ text: MESSAGES.en.inviteMsg, url: 'https://wrappedaudiotwin.com/#/add' }]);
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { share: async () => { throw new DOMException('cancelled', 'AbortError'); } } });
  assert.equal(await shareInvitation(invitation), null, 'cancelling is not a reason to copy');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: {} });
  assert.equal(await shareInvitation(invitation), `${MESSAGES.en.inviteMsg} https://wrappedaudiotwin.com/#/add`);
});

test('the match story: every picture is complete, in every language', () => {
  const entry = normalizeEntry({
    contact: '@ana', alias: 'Ana', consent: { adult: true, store: true }, self: { country: 'DE', age: 29, place: { label: 'Berlin', lat: 52.52, lon: 13.4 } },
    claim: { country: 'ES', place: { label: 'Barcelona, Spanien', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', joined: { y: 2020, m: 6 }, link: { artists: ['Trueno'] }, gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 } },
  });
  const card: PublicCard = { country: 'DE', place: 'Berlin', age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: 'latin r&b', song: null }, gift: { title: 'Dry Spell', artist: 'Kacey Musgraves', plays: 4 } };
  const checks: Checks = { country: 'agree', place: 'agree', age: 'agree', sign: 'near', joined: 'disagree', linkArtist0: 'agree', giftSong: 'unknown' };
  const link = (kind: Link['kind'], me: Link['me'], them: { confirm: 0 | 1 | null; open?: boolean }): Link => {
    const open = Boolean(them.open ?? (them.confirm === 1 && me.share));
    return { pair: 'a:b', kind, aboutMe: kind === 'outbound' ? null : { card, checks }, myCard: kind === 'inbound' ? null : checks, contradictions: 1, me, them: { confirm: them.confirm, open }, connected: me.confirm === 1 && me.share && them.confirm === 1 && open, bits: 31.4, alias: null, together: [] };
  };
  const open = { confirm: null, share: false } as const;
  const cases: [name: string, link: Link, slides: number, stage: number][] = [
    ['mutual', link('mutual', open, { confirm: null }), 5, 1],
    ['inbound', link('inbound', open, { confirm: null }), 4, 1],
    ['outbound', link('outbound', open, { confirm: 1 }), 5, 1],
    ['both confirmed', link('mutual', { confirm: 1, share: false }, { confirm: 1 }), 5, 2],
    ['found', link('mutual', { confirm: 1, share: true }, { confirm: 1 }), 2, 3],
  ];
  for (const locale of LOCALES) {
    for (const viewport of [{ W: 1440, H: 900 }, { W: 390, H: 844 }]) {
      for (const [name, l, count, stage] of cases) {
        const slides = storySlides(l, entry, shots(viewport), MESSAGES[locale], locale);
        assert.equal(slides.length, count, `${locale} ${name}: number of pictures`);
        assert.equal(stageOf(l), stage, name);
        assert.ok(slides.at(-1)?.last, `${locale} ${name}: the last picture names its button`);
        for (const [i, slide] of slides.entries()) {
          const text = JSON.stringify(slide);
          assert.ok(slide.title.length > 3, `${locale} ${name} ${i}: title`);
          assert.doesNotMatch(text, /undefined|NaN|\[object /, `${locale} ${name} ${i}`);
          if (slide.facts) assert.ok(slide.facts.length >= 3 && slide.facts.every((row) => row.label && row.value), `${locale} ${name} ${i}: facts`);
        }
      }
    }
  }
});

test('the match story leaves out the facts when none of them can be checked: the short way in asks nothing about you', () => {
  const entry = normalizeEntry({ consent: { adult: true, store: true }, claim: { country: 'ES', place: { label: 'Barcelona, Spanien', lat: 41.39, lon: 2.17 }, age: 33, link: { artists: ['Trueno', 'Kacey Musgraves'] } } });
  const card: PublicCard = { country: 'DE', place: 'Berlin', age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: null, song: null }, gift: { title: null, artist: null, plays: null } };
  const unknown: Checks = { country: 'unknown', place: 'unknown', age: 'unknown', sign: 'unknown', joined: 'unknown' };
  const l: Link = { pair: 'a:b', kind: 'inbound', aboutMe: { card, checks: unknown }, myCard: null, contradictions: 0, me: { confirm: null, share: false }, them: { confirm: 1, open: true }, connected: false, bits: 20, alias: null, together: [] };
  const slides = storySlides(l, entry, shots({ W: 390, H: 844 }), MESSAGES.en, 'en');
  assert.equal(slides.filter((x) => x.facts).length, 0);
  assert.equal(slides.at(-1)?.kind, 'connect', 'the question to connect still ends it');
});

test('one line before the evidence: how many clues fit, how many differ, which card describes whom, in every language; none without a clue to check', () => {
  const entry = normalizeEntry({ consent: { adult: true, store: true }, claim: { country: 'ES', age: 33, link: { artists: ['Trueno', 'Kacey Musgraves'] } } });
  const card: PublicCard = { country: 'DE', place: 'Berlin', age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: null, song: null }, gift: { title: null, artist: null, plays: null } };
  const checks: Checks = { country: 'agree', place: 'agree', age: 'agree', sign: 'disagree', joined: 'unknown' };
  const link = (over: Partial<Link>): Link => ({ pair: 'a:b', kind: 'mutual', aboutMe: { card, checks }, myCard: checks, contradictions: 1, me: { confirm: null, share: false }, them: { confirm: null, open: false }, connected: false, bits: 30, alias: null, together: [], ...over });
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const line = clueSummary(link({}), entry.claim, t, locale);
    assert.ok(line?.includes(t.clues.fit(2, 3, 1)), `${locale}: two of the three clues that can be checked fit, one differs (those with no check are not counted)`);
    assert.ok(line?.endsWith(t.clues.mutual), `${locale}: which card describes whom`);
    assert.doesNotMatch(String(line), /undefined|NaN/, locale);
    assert.ok(clueSummary(link({ kind: 'inbound' }), entry.claim, t, locale)?.endsWith(t.clues.inbound), `${locale}: inbound`);
    assert.equal(clueSummary(link({ aboutMe: { card, checks: { country: 'unknown', age: 'unknown' } } }), entry.claim, t, locale), null, `${locale}: nothing that can be checked, no line`);
    const slides = storySlides(link({}), entry, shots({ W: 390, H: 844 }), t, locale);
    assert.equal(slides[0]?.summary, line, `${locale}: the story starts with it`);
    assert.ok(slides.slice(1).every((slide) => slide.summary === undefined), `${locale}: and only there`);
  }
  assert.match(clueSummary(link({}), entry.claim, MESSAGES.en, 'en') ?? '', /2 of 3/);
});

test('people seen before: none new on the first visit, then only the unknown ones, per card and capped', () => {
  const data = new Map<string, string>();
  const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); } };
  assert.deepEqual(notePeople('cardA-123456', ['a:b', 'a:c'], store), [], 'first visit');
  assert.deepEqual(notePeople('cardA-123456', ['a:b', 'a:d', 'a:e'], store), ['a:d', 'a:e']);
  assert.deepEqual(notePeople('cardA-123456', ['a:d'], store), []);
  assert.deepEqual(notePeople('cardB-123456', ['a:d'], store), [], 'another card on the same device has its own first visit');
  const many = Array.from({ length: SEEN_MAX + 10 }, (_, i) => `x:${i}`);
  notePeople('cardA-123456', many, store);
  assert.deepEqual(notePeople('cardA-123456', ['a:b', `x:${SEEN_MAX + 9}`], store), ['a:b'], 'the oldest fall out');
  data.set('wat.people', 'not json');
  assert.deepEqual(notePeople('cardA-123456', ['a:b'], store), [], 'broken storage starts afresh');
});

test('connected twins: shared music, honest odds, and first lines from what they share', () => {
  const base: Link = { pair: 'a:b', kind: 'mutual', aboutMe: null, myCard: {}, contradictions: 0, me: { confirm: 1, share: true }, them: { confirm: 1, open: true }, connected: false, bits: 30, alias: null, together: [] };
  const entry = { claim: { link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'latin r&b', song: { title: 'Bby Wow', artist: 'Karol G' } } } } as unknown as Entry;
  assert.deepEqual(sharedMusic(entry, base).artists, ['Trueno', 'Kacey Musgraves'], 'before connecting only what the connection card named');
  const music = sharedMusic(entry, { ...base, connected: true, together: ['trueno', 'Rosalía'] });
  assert.deepEqual(music.artists, ['Trueno', 'Kacey Musgraves', 'Rosalía'], 'no artist twice, whatever the spelling');
  assert.equal(coincidence(30, 1000), 1073741.824);
  assert.equal(oddsText(coincidence(25, 1000), 'en'), '34 thousand');
  // The chances behind the number are assumptions, so it never claims more than a million: "1 in 6.7 billion" was precision nobody had.
  assert.equal(oddsText(coincidence(30, 1000), 'en'), '1 million+', 'capped at a million, and says so');
  assert.equal(oddsText(1e40, 'de'), '1 Million+');
  const lines = icebreakers(music, MESSAGES.en);
  assert.equal(lines.length, 3);
  assert.match(lines[0] ?? '', /Bby Wow/);
  assert.deepEqual(icebreakers({ artists: [], song: null, genre: null }, MESSAGES.de), [MESSAGES.de.chat.ice.time]);
});

test('the home dot counts unanswered connections, hellos and unread messages in every chat', () => {
  const base: Link = { pair: 'a:b', kind: 'mutual', aboutMe: null, myCard: {}, contradictions: 0, me: { confirm: null, share: false }, them: { confirm: null, open: false }, connected: false, bits: 30, alias: null, together: [] };
  const links: Link[] = [
    base,
    { ...base, pair: 'a:c', me: { confirm: 0, share: false } },
    { ...base, pair: 'a:d', me: { confirm: 1, share: true } },
    { ...base, pair: 'a:e', me: { confirm: 1, share: true }, them: { confirm: 1, open: true }, connected: true },
  ];
  const chat = (pair: string, kind: 'twin' | 'person', unread: number) => ({ pair, kind, alias: null, photo: null, unread, shared: [], last: null });
  assert.equal(attention({ status: { links } as unknown as MeResponse['status'], chats: [chat('a:e', 'twin', 3), chat('f:g', 'person', 1)], people: { visible: true, total: 5, hi: 2 } }), 7, 'one unanswered, four new messages (twin and person), two hellos');
  assert.equal(attention({ status: { links: [] } as unknown as MeResponse['status'], chats: [], people: { visible: false, total: 0, hi: 0 } }), 0);
  assert.equal(attention({ status: { links: [], candidates: [{}, {}] } as unknown as MeResponse['status'], chats: [], people: { visible: false, total: 0, hi: 0 } }), 2, 'a possible twin waits for an answer too');
});

test('the Twin tab dot counts unanswered twins and possible twins, but not possible twins next to a connected twin', () => {
  const link = (confirm: 0 | 1 | null, connected = false) => ({ me: { confirm, share: false }, connected }) as unknown as Link;
  const candidates = [{}, {}] as unknown as MeResponse['status']['candidates'];
  assert.equal(twinWaiting({ links: [], candidates }), 2, 'a possible twin waits for an answer');
  assert.equal(twinWaiting({ links: [link(null), link(1)], candidates }), 3);
  assert.equal(twinWaiting({ links: [link(1, true)], candidates }), 0, 'the page hides possible twins once a twin is connected');
  assert.equal(twinWaiting({ links: [], candidates: [] }), 0);
});

test('invite: the post on X carries the text, the public link and the tag, and nothing else', () => {
  const u = new URL(xIntent(MESSAGES.de.inviteMsg, PUBLIC_INVITE_URL));
  assert.equal(u.origin + u.pathname, 'https://x.com/intent/post');
  assert.deepEqual([...u.searchParams.keys()], ['text', 'url', 'hashtags']);
  assert.equal(u.searchParams.get('text'), MESSAGES.de.inviteMsg);
  assert.equal(u.searchParams.get('url'), 'https://wrappedaudiotwin.com/#/add');
});

test('offers: a page with one card that only describes the person never says "your twin", and the two kinds are told apart', () => {
  const offer = (pair: string, ask: 'artist' | 'song') => ({ pair, ask, artist: ask === 'artist' ? 'Zeta Moon' : '', card: { country: 'DE', place: null, age: 29, sign: null, listen: null, joined: null }, checks: {} });
  const artist = offer('a', 'artist'), song = offer('b', 'song');
  for (const lang of Object.keys(MESSAGES) as (keyof typeof MESSAGES)[]) {
    const t = MESSAGES[lang];
    assert.equal(candidatesTitle([artist], t), t.candTitle);
    assert.equal(candidatesTitle([song], t), t.candOneTitle);
    assert.equal(candidatesTitle([artist, song], t), t.candOneTitle, `${lang}: one song offer among artist offers is still a card that describes someone like them`);
  }
  assert.deepEqual(candidateGroups([artist, song, offer('c', 'song')]), { artist: [artist], song: [song, offer('c', 'song')] });
});

const withClaim = (claim: Partial<Draft['claim']>, self: Partial<Draft['self']> = {}): Draft => { const d = blankDraft(); return { ...d, claim: { ...d.claim, ...claim }, self: { ...d.self, ...self }, adult: true, store: true }; };

test('typing a card on one screen: the place and the two artists, and a refusal names the field in every language', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    assert.deepEqual(typedProblem(withClaim({ place: 'Lisbon', a1: 'Neon Heron', a2: 'Paper Orbit' }), t), null, `${locale}: three fields are enough`);
    assert.deepEqual(typedProblem(withClaim({ a1: 'Neon Heron', a2: 'Paper Orbit' }), t), { path: 'claim.place', text: t.errTypePlace }, `${locale}: no place`);
    assert.deepEqual(typedProblem(withClaim({ place: ' , ', a1: 'Neon Heron', a2: 'Paper Orbit' }), t)?.path, 'claim.place', `${locale}: a place of commas is none`);
    assert.deepEqual(typedProblem(withClaim({ place: 'Lisbon', a2: 'Paper Orbit' }), t), { path: 'claim.a1', text: t.errTypeArtists }, `${locale}: the first artist is missing`);
    assert.deepEqual(typedProblem(withClaim({ place: 'Lisbon', a1: 'Neon Heron' }), t), { path: 'claim.a2', text: t.errTypeArtists }, `${locale}: the second artist is missing`);
    assert.deepEqual(typedProblem(withClaim({ place: 'Lisbon', a1: 'The Neon Heron', a2: 'neon  heron' }), t), { path: 'claim.a2', text: t.errTypeSame }, `${locale}: one artist in two spellings is one`);
    assert.deepEqual(typedProblem(withClaim({ place: 'x'.repeat(81), a1: 'A1', a2: 'A2' }), t), { path: 'claim.place', text: t.errLong(t.twinPlace, 80) }, `${locale}: too long, with its limit`);
  }
});

test('a field the server would refuse is named by what the form calls it, so the person is not told only "check your details"', () => {
  for (const locale of LOCALES) {
    const t = MESSAGES[locale];
    const problem = (claim: Partial<Draft['claim']>, self: Partial<Draft['self']> = {}, paths?: Parameters<typeof limitProblem>[2]) => limitProblem(withClaim(claim, self), t, paths);
    assert.deepEqual(problem({ shared: '99' }), { path: 'claim.shared', text: t.errRange(t.linkShared, 0, 50) }, `${locale}: shared artists above 50`);
    assert.deepEqual(problem({ plays: '100001' }), { path: 'claim.plays', text: t.errRange(t.plays, 0, 100_000) }, `${locale}: plays`);
    assert.deepEqual(problem({ age: '17' }), { path: 'claim.age', text: t.errRange(t.age, 18, 110) }, `${locale}: the twin's age`);
    assert.deepEqual(problem({}, { age: '120' }), { path: 'self.age', text: t.errRange(t.myAge, 18, 110) }, `${locale}: one's own age is another field`);
    assert.equal(problem({ shared: 'abc' })?.path, 'claim.shared', `${locale}: letters in a number would leave as nothing and the field would silently stay empty`);
    assert.equal(problem({ genre: 'g'.repeat(81) })?.text, t.errLong(t.linkGenre, 80), `${locale}: a genre`);
    assert.equal(problem({}, { songs: `Fine – Song\n${'s'.repeat(241)}` })?.path, 'self.songs', `${locale}: one long line in a list`);
    assert.equal(limitProblem({ ...withClaim({}), alias: 'a'.repeat(41) }, t)?.path, 'alias', `${locale}: the name`);
    assert.deepEqual(limitProblem({ ...withClaim({}), alias: '0151/2345/67/89' }, t), { path: 'alias', text: `${t.alias}: ${t.chat.refused}` }, `${locale}: a number in the name is named with its field`);
    assert.equal(limitProblem({ ...withClaim({}), bio: '0151/2345/67/89' }, t), null, `${locale}: the profile text is not edited in this form, so it does not stop it`);
    assert.equal(problem({ shared: '99', age: '17' }, {}, ['claim.age'])?.path, 'claim.age', `${locale}: only the asked fields count`);
    assert.equal(limitProblem(withClaim({ place: 'Lisbon', age: '33', shared: '50', plays: '100000', a1: 'Neon Heron', a2: 'Paper Orbit' }, { age: '110' }), t), null, `${locale}: the limits themselves are fine`);
    // Each step names its own fields before it lets the person on.
    assert.equal(stepError(1, withClaim({ shared: '99' }), t), t.errRange(t.linkShared, 0, 50), `${locale}: step two`);
    assert.equal(stepError(2, withClaim({ place: 'Lisbon', plays: '100001' }), t), t.errRange(t.plays, 0, 100_000), `${locale}: step three`);
    assert.equal(quickSaveError(withClaim({ place: 'Lisbon', shared: '99' }), t), t.errRange(t.linkShared, 0, 50), `${locale}: saving from step one passes the step it skipped`);
    assert.equal(quickSaveError(withClaim({ place: 'Lisbon' }, { age: '17' }), t), t.errRange(t.myAge, 18, 110), `${locale}: the one-screen way asks for one's own age`);
    assert.equal(quickSaveProblem(withClaim({ place: 'Lisbon' }, { age: '17' }), t)?.path, 'self.age', `${locale}: and names the field, so the screen can mark it`);
  }
});

test('the form lets through exactly the cards the server takes: a clue the server would not count is no clue here either', () => {
  const t = MESSAGES.en;
  const cases: Partial<Draft['claim']>[] = [
    {}, { place: 'Lisbon' }, { place: ' ,, ' }, { place: '\u0007' }, { country: 'PT' },
    { a1: 'Neon Heron', a2: 'Paper Orbit' }, { a1: 'Neon Heron', a2: 'neon heron' }, { a1: 'Neon  Heron', a2: 'Neon Heron' }, { a1: 'Neon\u0007Heron', a2: 'neon heron' }, { a1: 'Neon Heron' },
    { songT: 'Afterlight', songA: 'Neon Heron' }, { songT: 'Afterlight' }, { giftT: 'Afterlight', giftA: ' ' }, { giftT: 'Afterlight', giftA: 'Neon Heron' },
  ];
  for (const claim of cases) {
    const draft = withClaim(claim);
    const server = ((): boolean => { try { normalizeEntry(toPayload(draft, 'en', fileIndex().index)); return true; } catch { return false; } })();
    assert.equal(hasTwinClue(draft.claim), server, `${JSON.stringify(claim)}: form and server agree`);
    assert.equal(quickSaveError(draft, t) === null, server, `${JSON.stringify(claim)}: and so does the button`);
  }
});

test('artists are suggested from the cards\' own spellings, taken over when typed otherwise, and a slip of a letter is noticed', () => {
  const known = ['Bring Me The Horizon', 'Beach House', 'Beyoncé', 'Bad Bunny', 'The Weeknd', 'Karol G'];
  assert.deepEqual(suggestArtists(known, 'be'), ['Beach House', 'Beyoncé'], 'what starts like the text');
  assert.deepEqual(suggestArtists(known, 'bu'), ['Bad Bunny'], 'or a word that does');
  assert.deepEqual(suggestArtists(known, 'b'), [], 'one letter suggests nothing');
  assert.deepEqual(suggestArtists(known, 'beach house'), [], 'an exact spelling needs no suggestion');
  assert.deepEqual(suggestArtists(known, 'be', 1), ['Beach House'], 'at most as many as asked');
  assert.equal(canonicalArtist(known, 'bring me the horizon'), 'Bring Me The Horizon', 'the spelling the other cards use');
  assert.equal(canonicalArtist(known, 'beyonce'), 'Beyoncé');
  assert.equal(canonicalArtist(known, 'Weeknd'), 'The Weeknd', 'also without the leading "the", as matching reads it');
  assert.equal(canonicalArtist(known, '  Unlisted Band '), 'Unlisted Band', 'an artist nobody listed stays as typed');
  assert.equal(canonicalArtist([], 'Neon Heron'), 'Neon Heron', 'with no list at all the field is a plain field');
  assert.equal(didYouMean(known, 'Beach Hous'), 'Beach House', 'a dropped letter');
  assert.equal(didYouMean(known, 'Bad Bunyn'), 'Bad Bunny', 'a swapped one');
  assert.equal(didYouMean(known, 'Beach House'), null, 'a listed name is right');
  assert.equal(didYouMean(known, 'Unlisted Band'), null, 'nothing is near');
  assert.equal(didYouMean(known, 'Bad'), null, 'too short to guess');
});

test('The save of a draft keeps one request id for every try, across a reload of the tab, and a new card gets a new one', () => {
  const tab = new Map<string, string>();
  Object.assign(globalThis, { sessionStorage: { getItem: (k: string) => tab.get(k) ?? null, setItem: (k: string, v: string) => void tab.set(k, v), removeItem: (k: string) => void tab.delete(k) } });
  const first = draftRequest();
  assert.match(first, /^[A-Za-z0-9_-]{43}$/, '32 random bytes, as the server expects them');
  assert.equal(draftRequest(), first, 'a retry sends the same id');
  assert.equal(tab.get('wat.draft.request'), first, 'kept in the tab with the draft, so a reload keeps it');
  const renamed = draftRequest(true);
  assert.notEqual(renamed, first, 'a draft the server knew with another card is named anew');
  assert.equal(draftRequest(), renamed);
  clearDraft();
  assert.equal(tab.has('wat.draft.request'), false, 'saved: the id goes with the draft');
  assert.notEqual(draftRequest(), renamed, 'the next card has an id of its own');
});
