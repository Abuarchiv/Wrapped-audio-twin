# People Like You Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The twin search runs first, as today. When it finds no twin, "My search" lists real people who are
connected to the visitor through anything on their card (music, place, age, star sign, listening time, join year),
lets the visitor filter and search them, and lets two people say hi to each other.

**Architecture:** A pure ranking module `src/domain/people.ts` turns the cards that opted in into a list for one
viewer, with the reason for every entry. Three new routes under `/api/me` serve the list, the opt-in switch and
"say hi". A `hellos` table holds who said hi to or hid whom. `Me.tsx` gets one new panel built from existing CSS
classes. There are no accounts, no third-party requests and no new runtime dependencies.

**Tech Stack:** Next.js Pages Router, React, strict TypeScript, PostgreSQL and SQLite through `src/server/store.ts`,
`node:test` unit tests, Playwright e2e.

**Spec:** This plan carries its own spec in the next section. It records what the owner asked for on 2026-12-03:
"someone hands in their twin card with age, music taste, country and so on. We search for the twin first. If there
is no twin, we show people who have this taste, this age, this country, any data that connects them. We list those
people so that people can find similar people, or search by interest. More social, more to find." and "in both
directions".

## Spec

1. **Twin first.** Nothing in the twin matching changes (`src/domain/match.ts` is not edited). The people panel is
   an addition to "My search".
2. **Both directions.** A person appears in other people's lists only after switching on "Show me to people like
   me". Only people who switched it on see the list. Someone who has it off sees how many people they would see and
   the switch, nothing else.
3. **What a listed person shows:** name (alias, or "Someone"), age, country, city label, star sign, listening
   time, the artists and genres shared with the viewer, and up to five of their top artists in total. Never their
   contact, email, songs, coordinates or anything from their twin card (that card describes a third person).
4. **Why they are listed.** Every entry names its reasons, strongest first: shared artists, shared genres, same
   city (within 40 km), same country, close in age (at most 2 years apart), same star sign, same listening time,
   same Spotify join year.
5. **Ranking:** 3 points per shared artist, 2 per shared genre, 3 for the same city, 2 for the same country, 1
   each for age, star sign, listening time and join year. Highest first; ties by pair id. Without a search, only
   people with at least 1 point are listed.
6. **Filter chips:** All, Same music, My country, My age, My star sign, My listening time.
7. **Search:** free text over artists, genres and city labels, and a country picker with the countries that have
   visible people. A search also lists people who share nothing with the viewer.
8. **Say hi.** One tap. The other person gets one email if they confirmed an address ("Someone who listens like
   you said hi"), and sees a "said hi to you" mark in their list. When both said hi, each sees the other's contact
   detail. Saying hi needs a contact detail on the viewer's own card. "Hide" removes two people from each other's
   lists for good.
9. **Twins stay twins.** A person who is shown as a twin match or a twin candidate, or whom either side rejected
   as a twin, is not in the people list.
10. **Switching off** removes the person from every list at once and hides their contact from people they had
    connected with. Switching on again restores both.

Seam for later: the branch `feature/connect-with-twin` adds a chat keyed by the same pair id and removes the
`contact_missing` rule. When it is merged, "both said hi" opens that chat instead of showing a contact detail, and
item 8's contact requirement goes. That change is not part of this plan.

## Global Constraints

- Runtime dependencies stay `next`, `react`, `react-dom` and `pg`. No new packages.
- CSP stays own-origin only. No images or requests to other hosts.
- All interface text goes in all five locales `en`, `de`, `es`, `pt` and `fr` (`src/i18n/*.ts`); mail text in all
  five in `src/server/mail.ts`. Everything in the repository is English except the translations.
- No new visual language: the panel uses the existing classes `panel`, `link-card`, `facts`, `row`, `btn`,
  `btn-line`, `btn-danger`, `check`, `input`, `quiet`, `hint`, `status-live`. A redesign of the whole site is
  planned separately by the owner.
- A card without `visible: true` behaves exactly as today. Existing stored cards have no `visible` field and count
  as not visible.
- Page size is 20 people; `offset` is at most 200.
- Limits per card and hour: 120 list requests, 30 "say hi".
- No mail ever contains data from a card.
- The repository's `AGENTS.md` applies: read the relevant guide in `node_modules/next/dist/docs/` before writing
  code that touches Next.js.
- Nothing is pushed, merged or deployed without the owner's explicit yes. Task 6 shows the owner local screenshots
  and stops.
- `npm run check` stays green after every task; `npm run test:e2e` after Tasks 5 and 6.

## Review Focus

1. **Visibility switched off after a mutual hi.** The other person no longer sees them or their contact, and gets
   no error. Test in Task 3.
2. **A card deleted while it is on someone's screen.** "Say hi" on that pair answers `404 link_gone`, and the list
   reloads without it. Test in Task 3.
3. **The same artist written differently** ("Beyoncé", "beyonce", "BEYONCE ") counts as one shared artist, and a
   card that lists an artist twice does not count it twice. Test in Task 1.
4. **A search text with regex characters, only spaces, or more than 80 characters.** Regex characters are plain
   text, spaces alone mean no search, more than 80 characters is `400 invalid`. Tests in Tasks 1 and 3.
5. **A viewer who has the switch off** never receives a single field of another person, whatever filter or search
   they send. Test in Task 3.

---

### Task 1: Ranking module

**Files:**
- Create: `src/domain/people.ts`
- Modify: `src/domain/types.ts` (add the types below; add `visible?: boolean` to `Entry` and `EntryInput`)
- Test: `test/people.test.ts`

**Interfaces:**
- Consumes: `same`, `km`, `pairKey` from `src/domain/match.ts`; `StoredEntry` from `src/domain/types.ts`.
- Produces, in `src/domain/types.ts`:

```ts
export type PeopleReason = 'artists' | 'genres' | 'city' | 'country' | 'age' | 'sign' | 'listen' | 'joined';
export type PeopleFilter = 'all' | 'music' | 'country' | 'age' | 'sign' | 'listen';
export interface Person {
  /** Same pair id as for links: the handle for "say hi" and "hide". */
  pair: string;
  alias: string | null;
  age: number | null;
  country: string | null;
  place: string | null;
  sign: Sign | null;
  listen: ListenTime | null;
  /** Shared ones first, at most five. */
  artists: string[];
  sharedArtists: string[];
  sharedGenres: string[];
  /** Strongest first. Empty only for a search hit that shares nothing. */
  reasons: PeopleReason[];
  score: number;
  hi: { me: boolean; them: boolean };
  /** Only when both said hi and the other person gave a contact detail. */
  contact: string | null;
}
export interface PeopleQuery { by?: PeopleFilter; q?: string; country?: string; offset?: number }
export interface PeopleResponse { visible: boolean; total: number; people: Person[]; countries: string[] }
```

- Produces, in `src/domain/people.ts`:

```ts
export const PAGE = 20;
export type HelloState = 0 | 1; // 0 hidden, 1 said hi
/** Key `${pair}|${personId}`, like verdicts. */
export type Hellos = ReadonlyMap<string, HelloState>;
/** Pairs the twin search already shows or has ruled out for this viewer. */
export function peopleFor(u: StoredEntry, entries: readonly StoredEntry[], hellos: Hellos, twinPairs: ReadonlySet<string>, query: PeopleQuery): PeopleResponse;
```

- [ ] **Step 1: Write the failing tests** in `test/people.test.ts`. Build cards with a local helper
  `card(id, self, extra?)` that returns a `StoredEntry` with `visible: true`, an empty claim and the given `self`.

```ts
test('ranks by what two people share and names the reasons, strongest first', () => {
  const me = card('m', { country: 'DE', place: { label: 'Offenburg', lat: 48.47, lon: 7.94 }, age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 3 }, artists: ['Radiohead', 'Bad Bunny', 'Rosalía'], genres: ['indie rock'] });
  const music = card('a', { country: 'PT', age: 40, artists: ['radiohead', 'Rosalia', 'Bad Bunny'], genres: ['Indie Rock'] });
  const local = card('b', { country: 'DE', place: { label: 'Kehl', lat: 48.57, lon: 7.82 }, age: 26, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 9 }, artists: ['Tame Impala'] });
  const none = card('c', { country: 'JP', age: 60, artists: ['Fishmans'] });
  const r = peopleFor(me, [me, music, local, none], new Map(), new Set(), {});
  assert.deepEqual(r.people.map((p) => p.pair), ['a:m', 'b:m']);
  assert.equal(r.people[0]?.score, 11);          // 3 artists x 3 + 1 genre x 2
  assert.deepEqual(r.people[0]?.reasons, ['artists', 'genres']);
  assert.equal(r.people[1]?.score, 9);           // city 3 + country 2 + age + sign + listen + joined
  assert.deepEqual(r.people[1]?.reasons, ['city', 'country', 'age', 'sign', 'listen', 'joined']);
  assert.equal(r.total, 2);
  assert.deepEqual(r.countries, ['DE', 'JP', 'PT']);
  // A search also finds someone who shares nothing.
  const hit = peopleFor(me, [me, music, local, none], new Map(), new Set(), { q: 'fishmans' }).people;
  assert.deepEqual([hit.length, hit[0]?.pair, hit[0]?.reasons], [1, 'c:m', []]);
});

test('one artist counts once, however it is written or repeated', () => {
  const me = card('m', { artists: ['Beyoncé', 'Beyoncé'] });
  const x = card('x', { artists: ['beyonce', 'BEYONCE '] });
  const p = peopleFor(me, [me, x], new Map(), new Set(), {}).people[0];
  assert.deepEqual(p?.sharedArtists, ['Beyoncé']); // the viewer's own spelling
  assert.equal(p?.score, 3);
});

test('shows only what the spec allows', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const x = card('x', { artists: ['Radiohead', 'A', 'B', 'C', 'D', 'E'], songs: [{ title: 'Secret', artist: null }] }, { contact: '@x', email: 'x@example.org' });
  const text = JSON.stringify(peopleFor(me, [me, x], new Map(), new Set(), {}));
  for (const hidden of ['@x', 'x@example.org', 'Secret', '"lat"', '"lon"', 'claim']) assert.equal(text.includes(hidden), false, hidden);
  assert.equal(peopleFor(me, [me, x], new Map(), new Set(), {}).people[0]?.artists.length, 5);
});

test('both directions: an invisible card is not listed, and an invisible viewer gets a count only', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const shown = card('a', { artists: ['Radiohead'] });
  const hiddenCard = { ...card('b', { artists: ['Radiohead'] }), visible: false };
  assert.deepEqual(peopleFor(me, [me, shown, hiddenCard], new Map(), new Set(), {}).people.map((p) => p.pair), ['a:m']);
  const off = peopleFor({ ...me, visible: false }, [me, shown], new Map(), new Set(), {});
  assert.deepEqual([off.visible, off.total, off.people.length, off.countries.length], [false, 1, 0, 0]);
});

test('twins, hidden pairs and the viewer are left out', () => {
  const me = card('m', { artists: ['Radiohead'] });
  const twin = card('a', { artists: ['Radiohead'] }), hid = card('b', { artists: ['Radiohead'] }), hidMe = card('c', { artists: ['Radiohead'] });
  const hellos = new Map<string, HelloState>([['b:m|m', 0], ['c:m|c', 0]]);
  assert.equal(peopleFor(me, [me, twin, hid, hidMe], hellos, new Set(['a:m']), {}).total, 0);
});

test('filters, search and paging', () => {
  const me = card('m', { country: 'DE', age: 24, artists: ['Radiohead'] });
  const many = Array.from({ length: 25 }, (_, i) => card(`p${String(i).padStart(2, '0')}`, { country: 'DE', age: 50, artists: ['Radiohead'] }));
  const far = card('z', { country: 'BR', place: { label: 'São Paulo', lat: -23.5, lon: -46.6 }, age: 24, artists: ['Anitta'], genres: ['funk carioca'] });
  const all = [me, ...many, far];
  assert.equal(peopleFor(me, all, new Map(), new Set(), {}).people.length, 20);
  assert.equal(peopleFor(me, all, new Map(), new Set(), { offset: 20 }).people.length, 6);
  assert.equal(peopleFor(me, all, new Map(), new Set(), { by: 'music' }).total, 25);
  assert.deepEqual(peopleFor(me, all, new Map(), new Set(), { by: 'age' }).people.map((p) => p.pair), ['m:z']);
  assert.deepEqual(peopleFor(me, all, new Map(), new Set(), { q: 'sao paulo' }).people.map((p) => p.pair), ['m:z']);
  assert.deepEqual(peopleFor(me, all, new Map(), new Set(), { q: 'ANITTA' }).people.map((p) => p.pair), ['m:z']);
  assert.equal(peopleFor(me, all, new Map(), new Set(), { q: 'an.tta' }).total, 0, 'the text is no pattern');
  assert.equal(peopleFor(me, all, new Map(), new Set(), { q: '   ' }).total, 26);
  assert.deepEqual(peopleFor(me, all, new Map(), new Set(), { country: 'BR' }).people.map((p) => p.pair), ['m:z']);
});

test('said hi and connected: contact only when both said hi', () => {
  const me = card('m', { artists: ['Radiohead'] }, { contact: '@me' }), x = card('x', { artists: ['Radiohead'] }, { contact: '@x' });
  const one = peopleFor(me, [me, x], new Map([['m:x|x', 1]]), new Set(), {}).people[0];
  assert.deepEqual([one?.hi, one?.contact], [{ me: false, them: true }, null]);
  const both = peopleFor(me, [me, x], new Map([['m:x|x', 1], ['m:x|m', 1]]), new Set(), {}).people[0];
  assert.equal(both?.contact, '@x');
});
```

- [ ] **Step 2: Run** `node --test test/people.test.ts`. Expected: FAIL, `Cannot find module '../src/domain/people.ts'`.

- [ ] **Step 3: Implement `peopleFor`** in `src/domain/people.ts` and add the types to `src/domain/types.ts`.
  Compare artists and genres with `same()`; report each shared name once, in the viewer's own spelling. "Same city" is `km()` of the two `self.place` points at most 40. The text search compares `norm(q)` as a
  substring of `norm(artist)`, `norm(genre)` and `norm(place.label)`; never build a `RegExp` from `q`. People
  who said hi to the viewer sort before everyone else with the same score. `countries` is the sorted list of
  countries of all visible cards except the viewer's, independent of filter and search.

- [ ] **Step 4: Run** `node --test test/people.test.ts`. Expected: PASS, 7 tests.

- [ ] **Step 5: Commit**

```bash
git add src/domain/people.ts src/domain/types.ts test/people.test.ts
git commit -m "Rank the people who share something with a card"
```

### Task 2: Opt-in on the card and storage for hellos

**Files:**
- Modify: `src/server/entry.ts` (`normalizeEntry`), `src/server/store.ts` (DDL, `Store`, `remove`)
- Test: `test/entry.test.ts`, `test/store.test.ts`

**Interfaces:**
- Consumes: `HelloState`, `Hellos` from Task 1.
- Produces: `normalizeEntry` sets `visible: input.visible === true`. `Store` gains:

```ts
/** Every hello and hide that involves this person, keyed `${pair}|${personId}`. */
hellos(person: string): Promise<Map<string, HelloState>>;
setHello(pair: string, person: string, state: HelloState, now: number): Promise<void>;
```

  Table: `CREATE TABLE IF NOT EXISTS hellos (pair TEXT NOT NULL, person TEXT NOT NULL, state INTEGER NOT NULL, at BIGINT NOT NULL, PRIMARY KEY (pair, person))`.

- [ ] **Step 1: Write the failing tests.**

```ts
// test/entry.test.ts
test('visible is true only when it was sent as true', () => {
  assert.equal(normalizeEntry({ ...ANA, visible: true }).visible, true);
  for (const v of [undefined, false, 'true', 1]) assert.equal(normalizeEntry({ ...ANA, visible: v }).visible, false);
});

// test/store.test.ts. Open `store` like the file's first test does (`openStore(await driver())`), insert the cards
// 'a', 'b' and 'c' with the file's `card()` helper, and close the store in `finally`. Use ids unique per run.
test(`Store (${backend}): hellos are set, replaced, read per person, and gone with the card`, async () => {
  await store.setHello('a:b', 'a', 1, 1);
  await store.setHello('a:b', 'b', 1, 2);
  await store.setHello('a:c', 'a', 1, 3);
  await store.setHello('a:c', 'a', 0, 4);
  assert.deepEqual([...(await store.hellos('a'))].sort(), [['a:b|a', 1], ['a:b|b', 1], ['a:c|a', 0]]);
  assert.deepEqual([...(await store.hellos('c'))], [['a:c|a', 0]]);
  await store.remove('a');
  assert.equal((await store.hellos('b')).size, 0);
});
```

- [ ] **Step 2: Run** `node --test test/entry.test.ts test/store.test.ts`. Expected: FAIL on the two new tests.

- [ ] **Step 3: Implement.** `hellos(person)` selects with the same two `LIKE` patterns that `remove` uses for
  verdicts (`${id}:%`, `%:${id}`); `remove` deletes from `hellos` with them too. `setHello` is an upsert on
  `(pair, person)`. Hellos are read per request and are not part of the in-memory snapshot, so neither call
  bumps the revision counter.

- [ ] **Step 4: Run** `node --test test/entry.test.ts test/store.test.ts`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/entry.ts src/server/store.ts test/entry.test.ts test/store.test.ts
git commit -m "Store the opt-in to be listed and who said hi to whom"
```

### Task 3: API routes and the "said hi" mail

**Files:**
- Modify: `src/server/api.ts`, `src/server/mail.ts`, `src/client/api.ts`, `src/domain/types.ts`
- Test: `test/api.test.ts`

**Interfaces:**
- Consumes: `peopleFor`, `PAGE` (Task 1); `store.hellos`, `store.setHello` (Task 2); `statusFor` for the twin
  pairs (`links` and `candidates` of the viewer's status, plus every pair where either side's verdict has
  `confirm === 0`).
- Produces:

| Route | Body | Answer |
|---|---|---|
| `POST /api/me/people` | `PeopleQuery` | `PeopleResponse` |
| `PUT /api/me/visible` | `{ on: boolean }` | `{ visible: boolean }` |
| `POST /api/me/hello` | `{ pair: string, hide?: true }` | `PeopleResponse` for the query `{}` |

  `MailKind` gains `'hello'`. `src/client/api.ts` gains
  `people(query: PeopleQuery)`, `setVisible(on: boolean)`, `sayHi(pair: string)`, `hidePerson(pair: string)`.
  `MeResponse` gains `people: { visible: boolean; total: number; hi: number }`, where `hi` counts people who
  said hi and are still waiting for an answer.

- [ ] **Step 1: Write the failing tests** in `test/api.test.ts`. Use `startApi()` and the cards `ANA` and `BEA`
  as bases; make two non-twin cards by replacing `claim` so that the twin search does not link them (different
  connection artists and places), both with `visible: true` and shared `self.artists`.

```ts
test('people: both directions, say hi, contact after two hellos, mail once', async () => {
  // a and b visible and sharing two artists; c shares them too but is not visible.
  // 1. a lists b only. c gets { visible: false, total: 2, people: [] } for {}, { by: 'music' } and { q: 'a' }.
  // 2. PUT /api/me/visible { on: true } as c -> { visible: true }; now a lists b and c.
  // 3. a says hi to b -> 200, b's list shows hi: { me: false, them: true }, contact null on both sides.
  //    The `send` function given to startApi() has collected exactly one mail to b's confirmed address (confirm it
  //    the way the file's mail test does), subject 'Wrapped Audio Twin: Someone said hi', and its text contains
  //    none of a's alias, artists or contact. A second hi from a sends no second mail.
  // 4. b says hi back -> each sees the other's contact. GET /api/me as b: people.hi === 0.
  // 5. a switches visible off -> b's list no longer contains a; b's request answers 200.
  // 6. a switches on again -> the connection and the contact are back.
});

test('people: what it refuses', async () => {
  // say hi without a contact on the own card -> 400 contact_missing
  // say hi or hide while the own switch is off -> 404 link_gone
  // say hi on a pair that is not in the own list -> 404 link_gone
  // say hi after the other card was deleted -> 404 link_gone, and the next list is 200 without it
  // q longer than 80 characters, by: 'x', offset: 201, offset: -1, country: 'de' -> 400 invalid
  // hide -> both no longer list each other, and a hi on that pair -> 404 link_gone
  // the 31st hi within an hour -> 429 rate_limited
});

test('people: twins and candidates are not listed', async () => {
  // ANA and BEA as they are (a mutual twin link), both visible -> people.total === 0 for both.
});
```

  Write each comment line out as calls and assertions in the style of the file's first test.

- [ ] **Step 2: Run** `node --test test/api.test.ts`. Expected: FAIL, the new routes answer `404 not_found`.

- [ ] **Step 3: Implement the routes** in `src/server/api.ts` after `POST /api/me/candidate`. Validate the body
  before anything else. `hello` checks, in this order: body, rate limit (`hi:${u.id}`, 30 per hour, not for
  `hide`), own `visible` (else `link_gone`), the other card exists, is visible and is not a twin pair or hidden
  (else `link_gone`), own contact (else `contact_missing`, not for `hide`). `people` is limited with the key
  `ppl:${u.id}`, 120 per hour. The mail goes through the existing `tell(otherId, pair, 'hello')`, whose mark
  `${pair}:hello` makes it go out once. Add the `hello` texts to `src/server/mail.ts`:

| Locale | Subject | Body (then the link `${u}/#/me`) |
|---|---|---|
| en | Someone said hi | Someone on Wrapped Audio Twin who shares something with your card said hi.\n\nSee who it is and say hi back: |
| de | Jemand hat Hallo gesagt | Auf Wrapped Audio Twin hat jemand Hallo gesagt, der etwas mit deiner Karte gemeinsam hat.\n\nSchau nach, wer es ist, und sag Hallo zurück: |
| es | Alguien te saludó | En Wrapped Audio Twin te saludó alguien que tiene algo en común con tu tarjeta.\n\nMira quién es y devuelve el saludo: |
| pt | Alguém disse oi | No Wrapped Audio Twin, alguém que tem algo em comum com o seu cartão disse oi.\n\nVeja quem é e diga oi de volta: |
| fr | Quelqu’un t’a dit bonjour | Sur Wrapped Audio Twin, quelqu’un qui a un point commun avec ta carte t’a dit bonjour.\n\nRegarde qui c’est et réponds : |

- [ ] **Step 4: Run** `node --test test/api.test.ts`, then `npm run check`. Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/server/api.ts src/server/mail.ts src/client/api.ts src/domain/types.ts test/api.test.ts
git commit -m "Serve the people list, the opt-in switch and say hi"
```

### Task 4: Interface texts

**Files:**
- Modify: `src/i18n/en.ts`, `de.ts`, `es.ts`, `pt.ts`, `fr.ts`
- Test: `test/content.test.ts` (it already checks that every locale has every key of `en`)

**Interfaces:**
- Produces these keys on `Messages`. English and German are fixed here; translate the other three in the same
  short, second-person tone as their neighbours in each file.

| Key | English | German |
|---|---|---|
| `pplTitle(n)` | `No twin yet. But 1 person is like you.` / `No twin yet. But ${n} people are like you.` | `Noch kein Twin. Aber 1 Mensch ist wie du.` / `Noch kein Twin. Aber ${n} Menschen sind wie du.` |
| `pplTitleTwin` | `People like you` | `Menschen wie du` |
| `pplEmpty` | `Nobody shares anything with your card yet. Come back soon.` | `Noch teilt niemand etwas mit deiner Karte. Schau bald wieder rein.` |
| `pplSwitch` | `Show me to people like me` | `Zeig mich Menschen wie mir` |
| `pplSwitchHint` | `They see your name, age, city, country, star sign, listening time and top artists. Never your contact or email.` | `Sie sehen Name, Alter, Stadt, Land, Sternzeichen, Hörzeit und Top-Artists. Nie deinen Kontakt oder deine E-Mail.` |
| `pplOff(n)` | `${n} people share something with your card. Switch this on to see them and be seen.` | `${n} Menschen haben etwas mit deiner Karte gemeinsam. Schalte das ein, um sie zu sehen und gesehen zu werden.` |
| `pplFilters` | `['All', 'Same music', 'My country', 'My age', 'My star sign', 'My listening time']` | `['Alle', 'Gleiche Musik', 'Mein Land', 'Mein Alter', 'Mein Sternzeichen', 'Meine Hörzeit']` |
| `pplSearch` | `Artist, genre or city` | `Artist, Genre oder Stadt` |
| `pplAnyCountry` | `Any country` | `Alle Länder` |
| `pplSomeone` | `Someone` | `Jemand` |
| `pplHi` | `Say hi` | `Hallo sagen` |
| `pplHiHint` | `If they say hi back, you see each other's contact.` | `Sagt die Person Hallo zurück, seht ihr gegenseitig euren Kontakt.` |
| `pplHiSent` | `You said hi.` | `Du hast Hallo gesagt.` |
| `pplHiThem` | `Said hi to you` | `Hat dir Hallo gesagt` |
| `pplHiBack` | `Say hi back` | `Hallo zurück sagen` |
| `pplHide` | `Hide` | `Ausblenden` |
| `pplHideSure` | `Hide for good?` | `Für immer ausblenden?` |
| `pplMore` | `Show more` | `Mehr zeigen` |
| `pplNeedContact` | `Add a way to reach you first: edit your card, last step.` | `Trag zuerst ein, wie man dich erreicht: Karte bearbeiten, letzter Schritt.` |

  `pplWhy` holds the reasons, keyed by `PeopleReason`:

```ts
// en
pplWhy: {
  artists: (n: number): string => n === 1 ? '1 artist in common' : `${n} artists in common`,
  genres: (n: number): string => n === 1 ? '1 genre in common' : `${n} genres in common`,
  city: 'same city', country: 'same country', age: 'your age', sign: 'same star sign',
  listen: 'listens when you do', joined: 'joined Spotify the same year',
},
// de
pplWhy: {
  artists: (n: number): string => n === 1 ? '1 gemeinsamer Artist' : `${n} gemeinsame Artists`,
  genres: (n: number): string => n === 1 ? '1 gemeinsames Genre' : `${n} gemeinsame Genres`,
  city: 'gleiche Stadt', country: 'gleiches Land', age: 'dein Alter', sign: 'gleiches Sternzeichen',
  listen: 'hört, wenn du hörst', joined: 'im selben Jahr zu Spotify',
},
```

  Also change two existing texts in every locale so they stay true. `consentMore`: after "…only after two
  yeses." add the sentence (English) `If I switch on “Show me to people like me”, they see my name, age, city,
  country, star sign, listening time and top artists.` `store`: the same sentence.

- [ ] **Step 1: Add the keys to all five files.**
- [ ] **Step 2: Run** `npm run check`. Expected: PASS (`tsc` fails if a locale misses a key of `Messages`).
- [ ] **Step 3: Commit**

```bash
git add src/i18n
git commit -m "Add the texts for the people list in five languages"
```

### Task 5: The panel on "My search" and the switch in the form

**Files:**
- Create: `src/components/People.tsx`
- Modify: `src/components/Me.tsx` (`Overview`), `src/components/Flow.tsx` (last step, under the consent box),
  `src/client/draft.ts` (`visible: boolean` in the draft, sent as `visible`, read back from an entry)
- Test: `e2e/site.spec.ts`, `test/client.test.ts` (draft round trip)

**Interfaces:**
- Consumes: `api.people`, `api.setVisible`, `api.sayHi`, `api.hidePerson` and `MeResponse.people` (Task 3); the
  texts of Task 4; `regionName` from `src/client/places.ts`; `signName`, `listenName` from `src/i18n/index.ts`.
- Produces: `export function People({ summary, hasTwin, hasContact }: { summary: MeResponse['people']; hasTwin: boolean; hasContact: boolean })`.

- [ ] **Step 1: Write the failing e2e test** in `e2e/site.spec.ts`, next to the two-people test, reusing
  `addCard` and `skipStory`:

```ts
test('no twin: two people who share artists find each other in the people list and say hi', async ({ browser }) => {
  // Two contexts. Each adds a card whose twin search finds nobody, with the same two top artists and a contact.
  // 1. A opens "my search": heading 'Your search is running.', and the people panel shows the switch, off.
  // 2. A switches on; B opens "my search", sees pplOff(1), switches on, sees one card with A's name,
  //    '2 artists in common', and the button 'Say hi'.
  // 3. B says hi -> 'You said hi.' A reloads -> the card is first, marked 'Said hi to you', button 'Say hi back'.
  // 4. A says hi back -> A sees B's contact; B reloads and sees A's contact.
  // 5. B types A's artist in the search field -> one card; types 'zzzz' -> the empty text.
  // 6. B presses 'Hide' twice -> the list is empty for B, and after a reload for A too.
});
```

  And in `test/client.test.ts`: a draft with `visible: true` sends `visible: true`, and an entry with
  `visible: true` turns back into a draft with `visible: true`.

- [ ] **Step 2: Run** `npx playwright test -g "no twin"` and `node --test test/client.test.ts`. Expected: FAIL.

- [ ] **Step 3: Build `People.tsx`.** One `<section className="panel" aria-labelledby="ppl">`. Order inside:
  heading (`pplTitle(total)` when `hasTwin` is false, else `pplTitleTwin`), the switch as a `label.check` with
  `pplSwitchHint` as `p.hint`, and when the switch is off `pplOff(total)` and nothing else. When on: the six
  filter chips as `button.btn-line` with `aria-pressed`, a `form.row` with the search `input.input`
  (`maxLength={80}`) and a country `<select>` filled from `countries` through `regionName`, then one
  `article.link-card` per person, then `pplMore` while `people.length < total`. A person's card: name, a line
  `age · place, country · sign · listening time` leaving out what is missing, the reasons as `ul.facts`
  (shared artist and genre names as the value of their row), the artists line, and the actions. Actions: with a
  contact visible, show it like `LinkCard` does (`div.contact` with a copy button); else `pplHi` or `pplHiBack`
  plus `pplHiHint`, or `pplHiSent`; always `pplHide`, which arms on the first click like the delete button.
  Without `hasContact`, the hi button is replaced by `pplNeedContact` linking to `#/edit`. Requests follow the
  `live` guard pattern of `Search` in `Me.tsx`; a `404` on hi or hide reloads the list; other errors go through
  `errorText` into a `p.status-live`.

- [ ] **Step 4: Mount it.** In `Overview`, render `<People …/>` directly after `<Candidates …/>` when
  `searchStage === 0`, and directly before the manage panel otherwise. In `Flow.tsx` add a
  second `CheckField name="visible"` under the consent box with `t.pplSwitch` and `t.pplSwitchHint`, unchecked by
  default and never required.

- [ ] **Step 5: Run** `npm run check && npm run test:e2e`. Expected: PASS, including every existing e2e test.

- [ ] **Step 6: Commit**

```bash
git add src/components src/client/draft.ts e2e/site.spec.ts test/client.test.ts
git commit -m "List people like you on my search when there is no twin"
```

### Task 6: Legal text, architecture note, and the owner's preview

**Files:**
- Modify: `src/content/legal.ts` (section "Who sees what", all five locales), `docs/architecture.md` (the row
  "Cards cannot be browsed" and the API table), `scripts/seed.ts` (give half of the seeded cards
  `visible: true` and overlapping top artists)
- Test: `test/content.test.ts` (existing checks), `e2e/site.spec.ts` (existing legal-text test)

- [ ] **Step 1: Legal text.** Replace the first sentence of "Who sees what" with (English; translate for the
  other four): `Cards cannot be browsed publicly. If you switch on “Show me to people like me”, other people who
  switched it on see your name, age, city, country, star sign, listening time and top artists and genres, never
  your contact or email. You can switch it off at any time; you then disappear from every list at once. When you
  and another person both say hi, you see each other's contact detail.`
- [ ] **Step 2: `docs/architecture.md`.** Change the promise row to "Cards cannot be browsed unless their owner
  opts in", point it at `src/domain/people.ts`, and add the three routes to the API table.
- [ ] **Step 3: Run** `npm run check && npm run test:e2e`. Expected: PASS.
- [ ] **Step 4: Commit**

```bash
git add src/content/legal.ts docs/architecture.md scripts/seed.ts
git commit -m "Say in the privacy text and the docs who sees what in the people list"
```

- [ ] **Step 5: Preview for the owner.** Seed a local database (`npm run seed`, see the header of `scripts/seed.ts`), start
  the site locally, open "My search" for a seeded card without a twin, and take screenshots at 390×844 and
  1440×900 of: switch off with the count, the list with filters, a card after one hi, a card after two hellos.
  Show them to the owner.
- [ ] **Step 6: Stop.** Nothing is pushed or merged until the owner says yes. Record the decision in the project
  memory.
