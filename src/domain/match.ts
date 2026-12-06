// Matching in the style of Fellegi and Sunter (record linkage).
//
// Direction matters: "claim" is what Wrapped showed person C about their twin, "self" is what person D says about
// themselves. score(C.claim -> D.self) and score(D.claim -> C.self) are separate pieces of evidence, because nothing
// proves that twins are always mutual.
//
// Every field contributes log2(m/u) bits:
//   m = P(outcome | true pair)     -> ASSUMPTIONS below, not validated against real pairs
//   u = P(outcome | random pair)   -> estimated from the stored cards (smoothed with a prior)
// Missing fields give 0 bits, never a contradiction. Music fields only count when they are present, because a top-five
// list does not have to contain the connecting artist.
//
// Third piece of evidence, the connection card: Wrapped's "How you're connected" card is the same for both twins (as
// competitor sites report, e.g. audiotwin.co), so A.claim.link and B.claim.link should agree with each other. Unlike
// claim -> self this needs no self details at all. The artist pair is the primary key and has no order.
// The sum is evidence, not a calibrated probability.
import type { Candidate, Checks, ClaimCard, GeoPoint, Link, Outcome, PublicCard, SelfCard, Status, StoredEntry } from './types.ts';

export const M = {
  country: { agree: 0.97, disagree: 0.03 },
  place: [0.7, 0.2, 0.06, 0.04], // bands: <=40 km, <=120 km, <=300 km, further
  age: { agree: 0.85, near: 0.12, disagree: 0.03 },
  sign: { agree: 0.97, disagree: 0.03 },
  listen: { agree: 0.85, disagree: 0.15 },
  joined: { agree: 0.88, near: 0.07, disagree: 0.05, yearAgree: 0.9, yearDisagree: 0.1 },
  linkArtist: 0.6,
  linkGenre: 0.6,
  linkSong: 0.5,
  giftSong: 0.4,
  giftArtist: 0.5,
  // Connection card against connection card. Both twins see the same card, so agreement is expected; the leftover
  // probability covers typos beyond the tolerance of `same()`, a person who typed only one artist, and cards read wrongly
  // from a screenshot. Not validated against real pairs.
  cardPair: { agree: 0.9, near: 0.07, disagree: 0.03 }, // both artists, either order / only one of two / none
  cardArtist: { agree: 0.9, disagree: 0.1 }, // one side shows or typed only one artist
  cardShared: { agree: 0.95, disagree: 0.05 }, // "N of your top artists are the same"
  // Genre names are translated by Spotify per app language, so two twins can see different words for one genre.
  cardGenre: { agree: 0.9, disagree: 0.3 },
  cardSong: { agree: 0.9, disagree: 0.1 },
  // A twin in the same country as oneself. In a public census of 1,541 confirmed pairs (competitor site, not verified by
  // Spotify) 1 pair lived in the same country (0.06 %). Rounded up to 0.2 % for the small sample and the unknown bias.
  sameCountry: 0.002,
} as const;

export const PRIOR_U = { country: 1 / 40, place: [0.004, 0.015, 0.05], age: 1 / 45, sign: 1 / 12, listen: 1 / 4, joinedYM: 1 / 160, joinedY: 1 / 14, artist: 0.02, genre: 0.05, song: 0.005,
  // Connection cards: chance that a random card names a given artist, repeats a shared-artist count, a genre or a song.
  cardArtist: 0.01, cardShared: 0.1, cardGenre: 0.1, cardSong: 0.003 } as const;
/** Floor for the chance that two random cards show the same artist pair, so one lucky coincidence never counts for more than ~16 bits. */
export const MIN_U_PAIR = 1e-5;
/** What two cards of one person weigh against being twins: so many bits against that nothing makes up for it. */
const SAME_TWIN_BITS = -40;
export const BANDS = [40, 120, 300] as const;
const BAND_OUTCOME: readonly Outcome[] = ['agree', 'near', 'near', 'disagree'];
const ALPHA = 50; // weight of the prior against the data until enough cards exist

/** Bits of lead over the runner-up (256:1). Below that the result counts as ambiguous. */
export const MARGIN = 8;
export const threshold = (n: number): number => Math.max(20, Math.log2(Math.max(n, 2)) + 10);
// One-way (only one card fits) needs clearly more: dense cities have accidental lookalikes with the same basics.
// Mirrored pairs (both cards fit) are practically never chance. Measured in test/stress.test.ts.
export const ONE_WAY_EXTRA = 10;
/** A candidate (see `statusFor`) needs this many bits less than a shown connection, or the same artist pair. */
export const CANDIDATE_SLACK = 8;
/**
 * The fewest bits with which a card that does not agree with the connection card can still be `plausible`. The index in
 * `crowd.ts` skips cards that cannot reach it, so a rule that lets in cards with fewer bits has to lower this too: the
 * test "the index finds what the full comparison finds" fails until it does.
 */
export const candidateBar = (n: number): number => Math.max(12, threshold(n) - CANDIDATE_SLACK);
export const MAX_CANDIDATES = 5;
/**
 * Of those, at most this many are cards whose connection card is not the viewer's own (see `oneWayFits`). Each is one more
 * stranger's card on someone's page, so the number stays small however many cards fit.
 */
export const ONE_WAY_OFFERS = 2;
/** The offers a person's page checks for "does this card point at them alone" (each check reads every card). */
const ONE_WAY_LOOKED_AT = 8;

export const blend = (count: number, n: number, prior: number): number => (count + ALPHA * prior) / (n + ALPHA);

const normCache = new Map<string, string>();
/** Folds case, accents, punctuation, "feat." and a leading "the", so names compare by what they say. */
export function norm(s: string | null | undefined): string {
  if (!s) return '';
  let v = normCache.get(s);
  if (v === undefined) {
    if (normCache.size > 100_000) normCache.clear();
    normCache.set(s, (v = normRaw(s)));
  }
  return v;
}

function normRaw(s: string): string {
  return s
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\((feat|ft|with)[^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s(feat|ft)\.?\s.*$/, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '');
}

/** Levenshtein distance. */
function lev(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next.push(Math.min((row[j] ?? 0) + 1, (next[j - 1] ?? 0) + 1, (row[j - 1] ?? 0) + (a[i - 1] === b[j - 1] ? 0 : 1)));
    }
    row = next;
  }
  return row[b.length] ?? 0;
}

/** `same` for names that went through `norm` already. */
export function sameNorm(x: string, y: string): boolean {
  if (!x || !y) return false;
  if (x === y) return true;
  const len = Math.min(x.length, y.length);
  const tol = len >= 12 ? 2 : len >= 7 ? 1 : 0;
  return tol > 0 && Math.abs(x.length - y.length) <= tol && lev(x, y) <= tol;
}

/** Equal up to typos: one error from 7 characters, two from 12. Short names must match exactly. */
export function same(a: string | null | undefined, b: string | null | undefined): boolean {
  return sameNorm(norm(a), norm(b));
}

/**
 * Equal up to typos, for the two connection cards against each other. They show identical text, so a difference is a
 * reading slip (a look-alike letter, a dropped one), and both artists of the pair have to agree anyway. That allows what
 * `same` withholds from short names: one error from 4 characters, two from 9. Not used for what a guesser may type.
 */
export function sameOnCard(a: string | null | undefined, b: string | null | undefined): boolean {
  return sameOnCardNorm(norm(a), norm(b));
}
/** `sameOnCard` for names that went through `norm` already. Never stricter than `sameNorm`, so one lookup serves both. */
export function sameOnCardNorm(x: string, y: string): boolean {
  if (!x || !y) return false;
  if (x === y) return true;
  const len = Math.min(x.length, y.length);
  const tol = len >= 9 ? 2 : len >= 4 ? 1 : 0;
  return tol > 0 && Math.abs(x.length - y.length) <= tol && lev(x, y) <= tol;
}

/** Great-circle distance in kilometres. */
export function km(a: GeoPoint, b: GeoPoint): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** The artists of a card without repeats (the same artist twice is one clue). */
export const uniq = (names: readonly string[]): string[] => names.filter((a, i) => names.findIndex((b) => same(a, b)) === i);

const geo = (p: { lat: number | null; lon: number | null } | null): GeoPoint | null => (p && p.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : null);
export const bandOf = (d: number): number => { const i = BANDS.findIndex((b) => d <= b); return i < 0 ? 3 : i; };
const cellKey = (lat: number, lon: number): string => `${Math.floor(lat * 2)}:${Math.floor(lon * 2)}`; // 0.5° grid

/**
 * Two connection cards that name the same artists, one card seen by two people. Both twins see one card, so this is also what
 * two copies of one person's card look like.
 */
export const sameCard = (a: readonly string[], b: readonly string[]): boolean => {
  const x = uniq(a), y = uniq(b);
  return x.length > 0 && x.length === y.length && x.every((n) => y.some((m) => sameOnCard(n, m)));
};

/**
 * Do two twin descriptions (claims) with the same connection card describe one and the same twin? The place the twin lives in is
 * the same city (within the first band, 40 km), or, where a card has no place, three of age, star sign, listening time and join
 * year are the same; and no fact differs. Two cards that do cannot be twins of each other: twins live in different countries, so
 * the description each holds is of a place the other is not in. It is what two cards of one person look like.
 */
function sameTwinFacts(a: ClaimCard, b: ClaimCard): boolean {
  if (a.country && b.country && a.country !== b.country) return false;
  if (a.age != null && b.age != null && a.age !== b.age) return false;
  if (a.sign && b.sign && a.sign !== b.sign) return false;
  if (a.listen && b.listen && a.listen !== b.listen) return false;
  if (a.joined && b.joined && (a.joined.y !== b.joined.y || (a.joined.m && b.joined.m && a.joined.m !== b.joined.m))) return false;
  const pa = geo(a.place), pb = geo(b.place);
  if (pa && pb) return km(pa, pb) <= (BANDS[0] as number);
  const equal = [a.age != null && a.age === b.age, Boolean(a.sign && a.sign === b.sign), Boolean(a.listen && a.listen === b.listen), Boolean(a.joined && b.joined && a.joined.y === b.joined.y)];
  return equal.filter(Boolean).length >= 3;
}

/**
 * Two cards of one person: the same connection card, the same twin, and nothing the person says about themselves that differs
 * (country, star sign, an age within a year, a city within 120 km; the listening time and the join date are typed from memory
 * and are not held against it). The same device keys are known only to the browser, so equal cards are the test. A copy leaves
 * the runner-up of a search (the best is clear against other people, not against oneself), is never offered to its own person
 * and is told once among the possible twins.
 */
export function samePerson(a: StoredEntry, b: StoredEntry): boolean {
  if (!sameCard(a.claim.link.artists, b.claim.link.artists) || !sameTwinFacts(a.claim, b.claim)) return false;
  const s = a.self, t = b.self;
  if (s.country && t.country && s.country !== t.country) return false;
  if (s.age != null && t.age != null && Math.abs(s.age - t.age) > 1) return false;
  if (s.sign && t.sign && s.sign !== t.sign) return false;
  const pa = geo(s.place), pb = geo(t.place);
  return !(pa && pb && km(pa, pb) > (BANDS[1] as number));
}

/** Letters of a name as bits (folded to 32): names that differ in more than two kinds of letter are more than two edits apart. */
const letters = (s: string): number => { let m = 0; for (let i = 0; i < s.length; i++) m |= 1 << (s.charCodeAt(i) & 31); return m; };
const kinds = (x: number): number => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24; };

/** A name seen on this many cards or more is its own artist: it is rated by its own count. The public list of artists names those from five cards on. */
export const FIRM_SPELLING = 5;

/**
 * How many cards name an artist, where a spelling that hardly anyone uses is rated by its nearest known one. A name read with
 * a wrong letter would otherwise count as an artist nobody else names, and a pair that is one popular pair with a slip in it
 * as the rarest pair there is: a typo would add bits. Two names are near when `sameOnCardNorm` says they are one name, the rule
 * that compares the two connection cards, so the rarity counts what the comparison counts. Only the most common of the near
 * spellings is taken, never a sum, so the result is never above the most common name of the crowd (the index in `crowd.ts`
 * bounds the weights by that).
 */
export class Spellings {
  private byLength = new Map<number, { s: string; mask: number; n: number }[]>();
  private known = new Map<string, number>();
  private counts: ReadonlyMap<string, number>;
  constructor(counts: ReadonlyMap<string, number>) {
    this.counts = counts;
    for (const [s, n] of counts) { const list = this.byLength.get(s.length) ?? []; list.push({ s, mask: letters(s), n }); this.byLength.set(s.length, list); }
  }
  count(name: string): number {
    const own = this.counts.get(name) ?? 0;
    if (own >= FIRM_SPELLING || !name) return own;
    const hit = this.known.get(name);
    if (hit !== undefined) return hit;
    const mask = letters(name);
    let most = own;
    for (let d = -2; d <= 2; d++) {
      for (const k of this.byLength.get(name.length + d) ?? []) {
        if (k.n > most && kinds(mask & ~k.mask) <= 2 && kinds(k.mask & ~mask) <= 2 && sameOnCardNorm(name, k.s)) most = k.n;
      }
    }
    if (this.known.size > 50_000) this.known.clear();
    this.known.set(name, most);
    return most;
  }
}
const spellingsOf = (st: Stats, kind: 'cardArtists' | 'artists'): Spellings => (st.spelled[kind] ??= new Spellings(st[kind]));

type Counts<K> = Map<K, number>;
function bump<K>(map: Counts<K>, key: K | null | undefined | ''): void { if (key != null && key !== '') map.set(key, (map.get(key) ?? 0) + 1); }

/** How common each value is among the stored cards. Built once per data generation. */
export interface Stats {
  n: number;
  country: Counts<string>; age: Counts<number>; sign: Counts<string>; listen: Counts<string>;
  joinedYM: Counts<string>; joinedY: Counts<number>;
  artists: Counts<string>; genres: Counts<string>; songs: Counts<string>; grid: Counts<string>;
  /** The same for the connection cards (what the claims say, not what people say about themselves). */
  cardArtists: Counts<string>; cardShared: Counts<number>; cardGenres: Counts<string>; cardSongs: Counts<string>;
  prepared: WeakMap<ClaimCard, Query>;
  /** The artist names of the two lists above, to rate a spelling by its nearest known one (see `Spellings`). Built when first asked. */
  spelled: { cardArtists?: Spellings; artists?: Spellings };
  /** Per card: the person it describes best without the connection cards, and by how many bits. Read at most once a generation. */
  pointed: WeakMap<ClaimCard, { who: StoredEntry | undefined; lead: number }>;
}

export function buildStats(entries: readonly StoredEntry[]): Stats {
  const st: Stats = { n: entries.length, country: new Map(), age: new Map(), sign: new Map(), listen: new Map(), joinedYM: new Map(), joinedY: new Map(), artists: new Map(), genres: new Map(), songs: new Map(), grid: new Map(), cardArtists: new Map(), cardShared: new Map(), cardGenres: new Map(), cardSongs: new Map(), prepared: new WeakMap(), spelled: {}, pointed: new WeakMap() };
  for (const { self: s, claim } of entries) {
    bump(st.country, s.country);
    bump(st.age, s.age);
    bump(st.sign, s.sign);
    bump(st.listen, s.listen);
    if (s.joined) { bump(st.joinedY, s.joined.y); if (s.joined.m) bump(st.joinedYM, `${s.joined.y}-${s.joined.m}`); }
    new Set(s.artists.map(norm)).forEach((k) => bump(st.artists, k));
    new Set(s.genres.map(norm)).forEach((k) => bump(st.genres, k));
    new Set(s.songs.map((x) => norm(x.title))).forEach((k) => bump(st.songs, k));
    const p = geo(s.place);
    if (p) bump(st.grid, cellKey(p.lat, p.lon));
    const { link } = claim;
    uniq(link.artists).forEach((a) => bump(st.cardArtists, norm(a)));
    bump(st.cardShared, link.shared);
    bump(st.cardGenres, norm(link.genre));
    bump(st.cardSongs, norm(link.song?.title));
  }
  return st;
}

export type Bands = [number, number, number, number];
/** Share of cards per distance band around a point, estimated from the grid (O(cells), not O(N)). */
export function placeU(p: GeoPoint, st: Stats): Bands {
  const counts: [number, number, number] = [0, 0, 0];
  const dLat = 3, dLon = Math.min(180, 3 / Math.max(0.1, Math.cos((p.lat * Math.PI) / 180)));
  for (let la = Math.floor((p.lat - dLat) * 2); la <= Math.floor((p.lat + dLat) * 2); la++) {
    for (let lo = Math.floor((p.lon - dLon) * 2); lo <= Math.floor((p.lon + dLon) * 2); lo++) {
      const c = st.grid.get(`${la}:${lo}`); // ponytail: ignores the date line (Fiji, eastern Siberia); u is only an estimate there
      if (!c) continue;
      const b = bandOf(km(p, { lat: la / 2 + 0.25, lon: lo / 2 + 0.25 }));
      if (b === 0 || b === 1 || b === 2) counts[b] += c;
    }
  }
  const u0 = blend(counts[0], st.n, PRIOR_U.place[0]), u1 = blend(counts[1], st.n, PRIOR_U.place[1]), u2 = blend(counts[2], st.n, PRIOR_U.place[2]);
  return [u0, u1, u2, Math.max(0.05, 1 - u0 - u1 - u2)];
}

/** A claim with its u-probabilities worked out, so comparing it with N people stays cheap. */
export interface Query {
  claim: ClaimCard;
  /** The claimant's own data: needed for the country rule. */
  own: SelfCard;
  uOwnCountry: number;
  place: GeoPoint | null;
  uCountry: number; uPlace: Bands | null; uAge: number; uAgeNear: number; uSign: number; uListen: number; uY: number; uYM: number;
  linkArtists: { a: string; u: number }[];
  uGenre: number; uLinkSong: number; uGiftSong: number; uGiftArtist: number;
  card: { artists: string[]; uArtists: number[]; uPair: number; uNear: number; uShared: number; uGenre: number; uSong: number };
}

/** One person's two cards. */
export interface Party { self: SelfCard; claim: ClaimCard }

export function prepare(origin: Party, st: Stats): Query {
  let q = st.prepared.get(origin.claim);
  if (!q) st.prepared.set(origin.claim, (q = prepareUncached(origin, st)));
  return q;
}

function prepareUncached({ self, claim }: Party, st: Stats): Query {
  const n = st.n, place = geo(claim.place);
  const uArtist = (a: string): number => blend(spellingsOf(st, 'artists').count(norm(a)), n, PRIOR_U.artist);
  const { age, joined } = claim;
  const cardArtists = uniq(claim.link.artists);
  const uCard = cardArtists.map((a) => blend(spellingsOf(st, 'cardArtists').count(norm(a)), n, PRIOR_U.cardArtist));
  // Chance that a random card shows exactly this pair: both artists in the two slots, in either order. The exact pair is
  // too rare to count reliably, so it is built from the single artists (assumed independent).
  const uPair = Math.max(MIN_U_PAIR, ((uCard[0] ?? 0) * (uCard[1] ?? 0)) / 2);
  const { shared, genre, song } = claim.link;
  return {
    claim, place,
    own: self,
    uOwnCountry: self.country ? blend(st.country.get(self.country) ?? 0, n, PRIOR_U.country) : 0,
    card: {
      artists: cardArtists, uArtists: uCard, uPair,
      uNear: Math.min(0.5, (uCard[0] ?? 0) + (uCard[1] ?? 0)),
      uShared: shared != null ? blend(st.cardShared.get(shared) ?? 0, n, PRIOR_U.cardShared) : 0,
      uGenre: genre ? blend(st.cardGenres.get(norm(genre)) ?? 0, n, PRIOR_U.cardGenre) : 0,
      uSong: song ? blend(st.cardSongs.get(norm(song.title)) ?? 0, n, PRIOR_U.cardSong) : 0,
    },
    uCountry: claim.country ? blend(st.country.get(claim.country) ?? 0, n, PRIOR_U.country) : 0,
    uPlace: place ? placeU(place, st) : null,
    uAge: age != null ? blend(st.age.get(age) ?? 0, n, PRIOR_U.age) : 0,
    uAgeNear: age != null ? blend((st.age.get(age - 1) ?? 0) + (st.age.get(age + 1) ?? 0), n, 2 * PRIOR_U.age) : 0,
    uSign: claim.sign ? blend(st.sign.get(claim.sign) ?? 0, n, PRIOR_U.sign) : 0,
    uListen: claim.listen ? blend(st.listen.get(claim.listen) ?? 0, n, PRIOR_U.listen) : 0,
    uY: joined ? blend(st.joinedY.get(joined.y) ?? 0, n, PRIOR_U.joinedY) : 0,
    uYM: joined?.m ? blend(st.joinedYM.get(`${joined.y}-${joined.m}`) ?? 0, n, PRIOR_U.joinedYM) : 0,
    linkArtists: claim.link.artists.map((a) => ({ a, u: uArtist(a) })),
    uGenre: claim.link.genre ? blend(st.genres.get(norm(claim.link.genre)) ?? 0, n, PRIOR_U.genre) : 0,
    uLinkSong: claim.link.song ? blend(st.songs.get(norm(claim.link.song.title)) ?? 0, n, PRIOR_U.song) : 0,
    uGiftSong: claim.gift.title ? blend(st.songs.get(norm(claim.gift.title)) ?? 0, n, PRIOR_U.song) : 0,
    uGiftArtist: claim.gift.artist ? uArtist(claim.gift.artist) : 0,
  };
}

export interface FieldResult { f: string; o: Outcome; w: number }
export interface Score {
  bits: number; fields: FieldResult[]; demoAgree: number; rareAgree: number; contradictions: number;
  /** Rare details that agree, not counting the comparison of the two connection cards. */
  rareOwn: number;
  /** Both connection cards name the same two artists (either order). */
  cardAgree: boolean;
}

const DEMO = new Set(['country', 'place', 'age', 'sign', 'listen', 'joined']);
/** The fields that compare the two connection cards with each other. */
const CARD = new Set(['cardPair', 'cardArtist', 'cardShared', 'cardGenre', 'cardSong']);

/** Evidence that `target` is the person described by the claim in `q`. */
export function score(q: Query, target: Party): Score {
  const c = q.claim, s = target.self;
  const fields: FieldResult[] = [];
  const add = (f: string, o: Outcome, m: number, u: number): void => { fields.push({ f, o, w: Math.log2(m / Math.max(u, 1e-6)) }); };
  const unknown = (f: string): void => { fields.push({ f, o: 'unknown', w: 0 }); };
  const exact = (f: 'country' | 'sign' | 'listen', agree: boolean, u: number): void => { if (agree) add(f, 'agree', M[f].agree, u); else add(f, 'disagree', M[f].disagree, 1 - u); };

  if (c.country && s.country) exact('country', c.country === s.country, q.uCountry);
  const there = geo(s.place);
  // A place within 300 km already says the country: the chance of that place is worked out over all cards, so the country is in it.
  // Counting both would count one fact twice, and the second time with a weight no rare place needs.
  let placeSaysCountry = false;
  if (q.place && q.uPlace && there) {
    const b = bandOf(km(q.place, there));
    add('place', BAND_OUTCOME[b] ?? 'disagree', M.place[b] ?? M.place[3], q.uPlace[b] ?? q.uPlace[3]);
    placeSaysCountry = b < 3;
  }
  const countryField = placeSaysCountry ? fields.find((x) => x.f === 'country' && x.o === 'agree') : undefined;
  if (countryField) countryField.w = 0;
  if (c.age != null && s.age != null) {
    const d = Math.abs(c.age - s.age);
    if (d === 0) add('age', 'agree', M.age.agree, q.uAge);
    else if (d === 1) add('age', 'near', M.age.near, q.uAgeNear);
    else add('age', 'disagree', M.age.disagree, Math.max(0.05, 1 - q.uAge - q.uAgeNear));
  }
  if (c.sign && s.sign) exact('sign', c.sign === s.sign, q.uSign);
  if (c.listen && s.listen) exact('listen', c.listen === s.listen, q.uListen);
  if (c.joined && s.joined) {
    const sameY = c.joined.y === s.joined.y;
    if (c.joined.m && s.joined.m) {
      if (sameY && c.joined.m === s.joined.m) add('joined', 'agree', M.joined.agree, q.uYM);
      else if (sameY) add('joined', 'near', M.joined.near, Math.max(0.01, q.uY - q.uYM));
      else add('joined', 'disagree', M.joined.disagree, 1 - q.uY);
    } else if (sameY) add('joined', 'agree', M.joined.yearAgree, q.uY);
    else add('joined', 'disagree', M.joined.yearDisagree, 1 - q.uY);
  }

  // Music: only agreement counts, absence is not a contradiction.
  const hit = (f: string, found: boolean, m: number, u: number): void => { if (found) add(f, 'agree', m, u); else unknown(f); };
  const hasSong = (song: { title: string | null; artist: string | null }): boolean =>
    s.songs.some((x) => same(x.title, song.title) && (!song.artist || !x.artist || same(x.artist, song.artist)));
  // An artist that is also on the other person's own connection card is on their top list by construction (the card lists
  // artists they share with their twin). That fact is already counted as `cardPair`/`cardArtist`: no second time.
  q.linkArtists.forEach(({ a, u }, i) => {
    if (!s.artists.some((x) => same(x, a))) { unknown(`linkArtist${i}`); return; }
    if (target.claim.link.artists.some((x) => same(x, a))) fields.push({ f: `linkArtist${i}`, o: 'agree', w: 0 });
    else add(`linkArtist${i}`, 'agree', M.linkArtist, u);
  });
  const { genre, song } = c.link, gift = c.gift;
  if (genre) hit('linkGenre', s.genres.some((g) => same(g, genre)), M.linkGenre, q.uGenre);
  if (song) hit('linkSong', hasSong(song), M.linkSong, q.uLinkSong);
  if (gift.title) hit('giftSong', hasSong(gift), M.giftSong, q.uGiftSong);
  if (gift.artist) hit('giftArtist', s.artists.some((x) => same(x, gift.artist)), M.giftArtist, q.uGiftArtist);

  // The connection card against the other person's connection card. Both twins see the same card.
  const theirs = target.claim.link, mine = q.card;
  const other = uniq(theirs.artists);
  let cardFull = false, sameArtists = false;
  if (mine.artists.length === 2 && other.length === 2) {
    const hits = mine.artists.filter((a) => other.some((b) => sameOnCard(a, b))).length;
    if (hits === 2) { add('cardPair', 'agree', M.cardPair.agree, mine.uPair); cardFull = sameArtists = true; }
    else if (hits === 1) add('cardPair', 'near', M.cardPair.near, mine.uNear);
    else add('cardPair', 'disagree', M.cardPair.disagree, Math.max(0.05, 1 - mine.uPair - mine.uNear));
  } else if (mine.artists.length >= 1 && other.length >= 1) {
    // One side shows (or typed) a single artist: it has to be one of the other side's.
    const small = mine.artists.length <= other.length ? mine.artists : other, big = small === mine.artists ? other : mine.artists;
    const found = small.every((x) => big.some((y) => sameOnCard(x, y)));
    const i = mine.artists.findIndex((a) => other.some((b) => sameOnCard(a, b)));
    if (found) { add('cardArtist', 'agree', M.cardArtist.agree, mine.uArtists[Math.max(i, 0)] ?? PRIOR_U.cardArtist); sameArtists = mine.artists.length === 1 && other.length === 1; }
    else add('cardArtist', 'disagree', M.cardArtist.disagree, Math.max(0.05, 1 - (mine.uArtists[0] ?? 0)));
  }
  const cardSide = (f: string, both: boolean, agree: boolean, m: { agree: number; disagree: number }, u: number): boolean => {
    if (!both) return true;
    if (agree) add(f, 'agree', m.agree, u); else add(f, 'disagree', m.disagree, Math.max(0.05, 1 - u));
    return agree;
  };
  // Where the artist pair agrees, the cards are the same card, so a genre named in another language and a count read one
  // off ("7 of your top artists" against "8") are slips of language and of reading, recorded but no evidence against the
  // pair. Where the pair differs they still count.
  const bothShared = c.link.shared != null && theirs.shared != null;
  const sharedOff1 = cardFull && bothShared && Math.abs((c.link.shared as number) - (theirs.shared as number)) === 1;
  if (sharedOff1) unknown('cardShared');
  const sharedOk = sharedOff1 || cardSide('cardShared', bothShared, c.link.shared === theirs.shared, M.cardShared, mine.uShared);
  const genreSame = same(c.link.genre, theirs.genre);
  if (cardFull && c.link.genre && theirs.genre && !genreSame) unknown('cardGenre');
  else cardSide('cardGenre', Boolean(c.link.genre && theirs.genre), genreSame, M.cardGenre, mine.uGenre);
  const sa = c.link.song, sb = theirs.song;
  const songOk = cardSide('cardSong', Boolean(sa && sb), Boolean(sa && sb && same(sa.title, sb.title) && (!sa.artist || !sb.artist || same(sa.artist, sb.artist))), M.cardSong, mine.uSong);
  // "Agrees fully": the artist pair, and nothing else on the card that both show contradicts it. Genre is left out
  // because its name depends on the app language.
  // Two cards that describe one twin are one person's two cards, not two twins: not evidence, the opposite (see `samePerson`).
  const copy = sameArtists && sameTwinFacts(c, target.claim);
  if (copy) fields.push({ f: 'sameTwin', o: 'disagree', w: SAME_TWIN_BITS });
  const cardAgree = cardFull && !copy;
  const full = cardFull && sharedOk && songOk;

  // A twin in the same country as oneself is very unlikely (see M.sameCountry). Only a fully agreeing connection card
  // outweighs it. Counts as two contradictions, so `strong` rejects it.
  const sameCountry = Boolean(q.own.country && s.country && q.own.country === s.country) && !full && !copy;
  if (sameCountry) add('sameCountry', 'disagree', M.sameCountry, Math.max(0.05, q.uOwnCountry));

  const bits = fields.reduce((a, x) => a + x.w, 0);
  const demo = fields.filter((x) => DEMO.has(x.f));
  // Country and place are one fact: a city within 300 km that agrees is one basic, not two, and together they are at most one contradiction.
  const demoAgree = demo.filter((x) => x.o === 'agree' && !(placeSaysCountry && x.f === 'country')).length;
  const contradictions = new Set(demo.filter((x) => x.o === 'disagree').map((x) => (x.f === 'place' ? 'country' : x.f))).size + (sameCountry ? 2 : 0) + (copy ? 2 : 0);
  // A join month is rare only when both cards name one and they agree: a year that matches a claim's month says no more than the year.
  let rareAgree = 0, rareOwn = 0;
  for (const x of fields) {
    if (x.o !== 'agree' || !(x.f === 'joined' ? Boolean(c.joined?.m && s.joined?.m) : !DEMO.has(x.f))) continue;
    rareAgree++;
    if (!CARD.has(x.f)) rareOwn++;
  }
  return { bits, fields, demoAgree, rareAgree, rareOwn, contradictions, cardAgree };
}

/**
 * A connection card that agrees completely, so much evidence that two wrong own details (typed from memory, as the
 * listening time and the join year often are) do not hide the pair. Never together with the same-country rule. The bar was
 * measured when a city and its country counted twice (2.5 bits in the dense stress population, where six cities hold
 * everybody); it is that much lower now that they count once, so the evidence asked for is the same.
 */
export const CARD_SLIPS_EXTRA = 7;
const cardAgreesDespiteSlips = (r: Score, n: number): boolean =>
  r.cardAgree && r.contradictions === 2 && r.bits >= threshold(n) + CARD_SLIPS_EXTRA && !r.fields.some((f) => f.f === 'sameCountry');

/**
 * The strict criterion: enough evidence, and either
 *  - at least three matching basics, one rare detail (join month or a music detail) and at most one deviating field
 *    (typo tolerance), or
 *  - both connection cards name the same artist pair and no basic contradicts. Then sparse self details are enough,
 *    because the pair itself is the rare detail. How rare it is already shows in the bits.
 */
export const strong = (r: Score, n: number): boolean =>
  (r.bits >= threshold(n) && r.contradictions <= 1 && ((r.demoAgree >= 3 && r.rareAgree >= 1) || (r.cardAgree && r.contradictions === 0))) ||
  cardAgreesDespiteSlips(r, n);

/** Does this score make `target` a plausible person behind the claim, even though it is not strong? */
export const plausible = (r: Score, n: number): boolean =>
  r.cardAgree ? r.contradictions === 0 || cardAgreesDespiteSlips(r, n) : r.contradictions <= 1 && r.bits >= candidateBar(n);

/** Does a card carry enough detail to be found unambiguously at all? */
export const claimHasRareDetail = (c: ClaimCard): boolean =>
  Boolean(c.joined?.m || c.link.artists.length || c.link.genre || c.link.song || c.gift.title || c.gift.artist);

/**
 * Own details, each way, that a pair must carry before a yes may be given in advance: this many independent facts of
 * country or city, age, star sign, listening time and join date (a city and its country are one) that agree, and these
 * bits in all. The connection card is no evidence of who someone is: whoever saw a shared poster knows it, so a card
 * that copies it and says nothing about its owner matches it fully (an attack that opened the yes of anyone, found by
 * the audit). A stranger does not know the owner's own details, and a twin's description of the other person is one half
 * of them; so each card must carry details of its owner that the other card's twin description agrees with. Measured
 * (`docs/architecture.md`): with these numbers a card that copies a poster, a card that also copies what the link
 * shows about oneself and a card that guesses the commonest details open no yes; a friend who knows a person's country
 * and age opens none; so many of the real pairs that carry own details on both cards still qualify.
 */
export const SURE_FACTS = 3;
export const SURE_BITS = 14;

/** The evidence about who somebody is (country, city, age, sign, listening time, join date), not what a poster shows. */
const ownBits = (r: Score): number => r.fields.reduce((a, f) => a + (DEMO.has(f.f) ? f.w : 0), 0);

/**
 * Evidence that leaves no doubt, for the one direction: the two connection cards name the same two artists, not one thing
 * contradicts, and the other card's twin description agrees with the details this person told about themselves on
 * several independent facts. A pair is sure when both directions are (`Link.sure`).
 */
export const sureScore = (r: Score): boolean => r.cardAgree && r.contradictions === 0 && r.demoAgree >= SURE_FACTS && ownBits(r) >= SURE_BITS;

export const pairKey = (a: string, b: string): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

/** `early`: the yes was given by the person's choice to say yes in advance (see `Entry.advance`), not by a tap. */
export interface Verdict { confirm: 0 | 1 | null; share: 0 | 1; early?: boolean }
/** Verdicts keyed by `${pair}|${personId}`. */
export type Verdicts = ReadonlyMap<string, Verdict>;

export interface Best { best: { x: StoredEntry; r: Score } | null; second: number; valid: boolean; /** The best is clearly ahead of the rest. */ clear: boolean }
/** Who fits the claim of `c` best? Only valid when strong AND unambiguous. */
export function bestFor(c: StoredEntry, entries: readonly StoredEntry[], st: Stats, isBlocked: (a: string, b: string) => boolean): Best {
  const q = prepare(c, st);
  let best: { x: StoredEntry; r: Score } | null = null;
  const bits = new Float64Array(entries.length).fill(-Infinity);
  for (let i = 0; i < entries.length; i++) {
    const x = entries[i] as StoredEntry;
    if (x.id === c.id || isBlocked(c.id, x.id)) continue;
    const r = score(q, x);
    bits[i] = r.bits;
    if (!best || r.bits > best.r.bits) best = { x, r };
  }
  // The runner-up is another person: a second card of the best one is not a rival of it.
  let second = -Infinity;
  if (best) for (let i = 0; i < entries.length; i++) { const x = entries[i] as StoredEntry; if (x !== best.x && (bits[i] as number) > second && !samePerson(best.x, x)) second = bits[i] as number; }
  const clear = best !== null && best.r.bits - second >= MARGIN;
  const valid = clear && best !== null && strong(best.r, st.n);
  return { best, second, valid, clear };
}

/**
 * How `statusFor` looks at the other cards. The plain scan compares with every card. `Crowd` (crowd.ts) keeps an index and
 * leaves out the cards that cannot change the answer: the answers are the same, only the time differs.
 */
export interface Scan {
  get(id: string): StoredEntry | undefined;
  /** Who fits the claim of `c` best (see `bestFor`)? Only `valid` and `clear` and, behind them, `best` are promised. */
  best(c: StoredEntry, st: Stats, isBlocked: (a: string, b: string) => boolean): Best;
  /** Every card whose claim could be strong or plausible for `u` (a few more are fine). */
  describing(u: StoredEntry, st: Stats): Iterable<StoredEntry>;
}

export function plainScan(entries: readonly StoredEntry[]): Scan {
  let byId: Map<string, StoredEntry> | undefined;
  return {
    get: (id) => (byId ??= new Map(entries.map((e) => [e.id, e]))).get(id),
    best: (c, st, isBlocked) => bestFor(c, entries, st, isBlocked),
    describing: () => entries,
  };
}

interface Found { out: Score | null; in: Score | null }

const cardBits = (r: Score): number => r.fields.reduce((a, f) => a + (CARD.has(f.f) ? f.w : 0), 0);
/** The evidence without the comparison of the two connection cards. */
const blindBits = (r: Score): number => r.bits - cardBits(r);
/** Extra evidence a pair found through both directions must carry beyond the one-direction threshold. */
export const PAIR_EXTRA = 4;

/**
 * Two cards that point at each other. Each direction checks the other person's own facts against one's twin card,
 * so the two directions are independent evidence, except the connection card, which both twins see alike and which
 * therefore counts once. Lets a pair through whose single directions fall just short, as with cards that carry only
 * the twin's screenshots and two own facts. Both sides must agree fully on the connection card and contradict nothing.
 */
export const strongPair = (out: Score, inn: Score, n: number): boolean =>
  out.cardAgree && inn.cardAgree && out.contradictions === 0 && inn.contradictions === 0 &&
  out.bits + inn.bits - Math.min(cardBits(out), cardBits(inn)) >= threshold(n) + PAIR_EXTRA;

/**
 * A card that describes `u` although the connection card on `u`'s own card is another one: Spotify's twins are not
 * necessarily mutual, so A's card can describe B while B's card describes somebody else. That cannot be a connection:
 * a differing card costs about 11 bits, and not charging it linked two strangers who share every basic and the genre
 * (see docs/architecture.md). Behind a check question it can be an offer, with the evidence a connection would need
 * (the same bar, the same rule of three matching basics and one rare detail) and without the two cards' comparison.
 */
export const oneWayFits = (r: Score, n: number): boolean =>
  !r.cardAgree && r.contradictions <= 1 && r.demoAgree >= 3 && r.rareOwn >= 1 && blindBits(r) >= threshold(n);

/**
 * Does the card of `c` point at `target` and at nobody else, by the same count without the connection cards? An offer is
 * for the person the card describes best, and only if that person leads the rest by as much as a connection's runner-up
 * rule asks. People who blocked each other still count as rivals, which keeps the answer the same for everyone and lets
 * it be remembered for the generation of the data.
 */
function pointsAt(c: StoredEntry, target: StoredEntry, entries: readonly StoredEntry[], st: Stats): boolean {
  let hit = st.pointed.get(c.claim);
  if (!hit) {
    const q = prepare(c, st);
    const bits = new Float64Array(entries.length).fill(-Infinity);
    let top = -Infinity, at = -1;
    entries.forEach((y, i) => {
      if (y.id === c.id) return;
      const b = blindBits(score(q, y));
      bits[i] = b;
      if (b > top) { top = b; at = i; }
    });
    // Two cards of the person it points at are one rival less, not two (see `samePerson`).
    const first = entries[at];
    let second = -Infinity;
    if (first) entries.forEach((y, i) => { if (i !== at && (bits[i] as number) > second && !samePerson(first, y)) second = bits[i] as number; });
    st.pointed.set(c.claim, (hit = { who: first, lead: top - second }));
  }
  // The person it points at may have saved twice: either card of theirs is that person.
  return hit.lead >= MARGIN && hit.who !== undefined && (hit.who.id === target.id || samePerson(hit.who, target));
}

/**
 * Everything person `u` may see. Never another person's data, except what that person's Wrapped says about `u`,
 * and the chat only once both confirmed and both agreed to share.
 */
export function statusFor(u: StoredEntry, entries: readonly StoredEntry[], verdicts: Verdicts, st: Stats = buildStats(entries), scan: Scan = plainScan(entries)): Status {
  const v = (pair: string, person: string): Verdict | null => verdicts.get(`${pair}|${person}`) ?? null;
  const isBlocked = (a: string, b: string): boolean => { const p = pairKey(a, b); return v(p, a)?.confirm === 0 || v(p, b)?.confirm === 0; };
  const links = new Map<string, Found>(); // other id -> evidence in each direction

  const candidates: { x: StoredEntry; r: Score }[] = [];
  const oneWay: { x: StoredEntry; r: Score }[] = [];
  const mine = scan.best(u, st, isBlocked);
  let myTarget = mine.valid && mine.best ? mine.best.x.id : null;
  if (mine.best && myTarget) links.set(myTarget, { out: mine.best.r, in: null });
  else if (mine.best && mine.clear) {
    // Not strong one way, but perhaps both ways: the person u's card points at points back at u.
    const x = mine.best.x, back = scan.best(x, st, isBlocked);
    if (back.clear && back.best?.x.id === u.id && strongPair(mine.best.r, back.best.r, st.n)) {
      myTarget = x.id;
      links.set(x.id, { out: mine.best.r, in: back.best.r });
    }
  }

  // Whose claim points unambiguously at u? A second card of the person u's own search found is no second twin (`samePerson`).
  const target = myTarget ? scan.get(myTarget) : undefined;
  for (const x of scan.describing(u, st)) {
    if (x.id === u.id || isBlocked(u.id, x.id) || (target && x.id !== target.id && samePerson(x, target))) continue;
    const r = score(prepare(x, st), u);
    if (hasPair(x.claim) && plausible(r, st.n)) candidates.push({ x, r });
    else if (hasGift(x.claim) && oneWayFits(r, st.n)) oneWay.push({ x, r });
    if (!strong(r, st.n)) continue;
    const mutual = x.id === myTarget;
    if (!mutual && r.bits < threshold(st.n) + ONE_WAY_EXTRA) continue;
    const b = scan.best(x, st, isBlocked);
    if (b.valid && b.best?.x.id === u.id) links.set(x.id, { out: links.get(x.id)?.out ?? null, in: b.best.r });
  }

  // Confirmed pairs stay visible even when similar cards arrive later.
  for (const [key, val] of verdicts) {
    const [pair = '', person] = key.split('|');
    const ids = pair.split(':');
    if (val.confirm !== 1 || !ids.includes(u.id)) continue;
    const other = ids.find((id) => id !== u.id);
    const x = other ? scan.get(other) : undefined;
    if (!other || !x || isBlocked(u.id, other) || links.has(other)) continue;
    const out = score(prepare(u, st), x);
    const inn = score(prepare(x, st), u);
    // Pinned in the direction in which someone confirmed that the card describes them.
    links.set(other, { out: person === other || strong(out, st.n) ? out : null, in: person === u.id || strong(inn, st.n) ? inn : null });
  }

  const result: Link[] = [];
  for (const [id, l] of links) {
    const x = scan.get(id);
    if (!x) continue;
    const pair = pairKey(u.id, id);
    const me = v(pair, u.id), them = v(pair, id);
    const mutual = Boolean(l.in && l.out);
    // Outbound-only is shown once the described person has confirmed ("that's me").
    if (!l.in && them?.confirm !== 1) continue;
    const connected = me?.confirm === 1 && them?.confirm === 1 && Boolean(me.share) && Boolean(them.share);
    const sure = Boolean(l.in && l.out && sureScore(l.in) && sureScore(l.out));
    result.push({
      pair,
      kind: mutual ? 'mutual' : l.in ? 'inbound' : 'outbound',
      aboutMe: l.in ? { card: publicCard(x.claim), checks: checks(l.in) } : null,
      myCard: l.out ? checks(l.out) : null,
      contradictions: Math.max(l.in?.contradictions ?? 0, l.out?.contradictions ?? 0),
      me: { confirm: me?.confirm ?? null, share: Boolean(me?.share), early: me?.confirm === 1 && me.early === true },
      them: { confirm: them?.confirm ?? null, open: them?.confirm === 1 && Boolean(them.share) },
      connected,
      sure,
      bits: Math.round(Math.max(l.in?.bits ?? 0, l.out?.bits ?? 0) * 10) / 10,
      alias: connected ? x.alias : null,
      together: connected ? u.self.artists.filter((a) => x.self.artists.some((b) => same(a, b))) : [],
    });
  }
  // Cards that might describe u but are not shown as a connection (yet): u can claim one by answering its check question.
  const shown = new Set(result.map((l) => l.pair));
  const linked = result.flatMap((l) => scan.get(l.pair.split(':').find((id) => id !== u.id) ?? '') ?? []);
  const open = ({ x }: { x: StoredEntry }): boolean => !shown.has(pairKey(u.id, x.id)) && v(pairKey(u.id, x.id), u.id) === null && !linked.some((y) => samePerson(x, y));
  /** The cards of this list, best first, one per person: a person who saved twice is one possible twin, not two. */
  const persons = (list: { x: StoredEntry; r: Score }[], max: number): { x: StoredEntry; r: Score }[] => {
    const out: { x: StoredEntry; r: Score }[] = [];
    for (const o of list) { if (out.length < max && !out.some((p) => samePerson(p.x, o.x))) out.push(o); }
    return out;
  };
  // Cards whose own connection card is not u's: the best fits first, and only those that point at u alone.
  const order = (a: { x: StoredEntry; r: Score }, b: { x: StoredEntry; r: Score }): number => blindBits(b.r) - blindBits(a.r) || (a.x.id < b.x.id ? -1 : 1);
  const oneWayOffers = persons(oneWay.filter(open).sort(order), ONE_WAY_LOOKED_AT).filter(({ x }) => pointsAt(x, u, entries, st)).slice(0, ONE_WAY_OFFERS);
  const offered = [
    ...persons(candidates.filter(open).sort((a, b) => b.r.bits - a.r.bits || (a.x.id < b.x.id ? -1 : 1)), MAX_CANDIDATES - oneWayOffers.length).map((o) => ({ ...o, extra: false })),
    ...oneWayOffers.map((o) => ({ ...o, extra: true })),
  ].map(({ x, r, extra }): Candidate => {
    // When the two connection cards are the same card, u's own shows the other artist. When u typed a card that differs,
    // only u's own listening can answer: the gifted song is one of u's top tracks (it is taken from the twin's own). A card
    // u typed only in part (one artist) that still fits is the same card: u is shown that artist and asked for the other.
    // No card at all (u may have it in Wrapped without having typed it) shows no artist and asks for both. A one-way
    // offer is admitted without a pair on the card, so for it the artist question could never be answered.
    const compared = r.fields.some((f) => (f.f === 'cardPair' || f.f === 'cardArtist') && f.o !== 'agree');
    const shown = extra ? null : offeredArtist(u.claim, x.claim);
    const song = hasGift(x.claim) && (extra || (!r.cardAgree && compared));
    return {
      pair: pairKey(u.id, x.id),
      card: echo(u.self, x.claim, r),
      ask: song ? 'song' : shown ? 'artist' : 'pair',
      artist: song ? '' : shown?.shown ?? '',
      checks: Object.fromEntries(r.fields.filter((f) => DEMO.has(f.f) && f.o === 'agree').map((f) => [f.f, f.o])),
    };
  });
  return { links: result, candidates: offered, search: { hasRareDetail: claimHasRareDetail(u.claim), entries: st.n } };
}

/**
 * What an offer shows of the card that might describe `u`: `u`'s own basics, each only where the card says the same about
 * its twin (by the matcher's own "agree"), and nothing where it says something else or nothing. A real twin sees their own
 * facts confirmed; anyone else learns nothing they did not type. Showing the card's own values handed a stranger whose card
 * merely shared the person's music the twin's facts, and with them a card that mirrors the person's. Never the second
 * artist, the shared-artist count, genre, songs, the gift, never anything the card's owner says about themselves.
 */
function echo(own: SelfCard, claim: ClaimCard, r: Score): Candidate['card'] {
  const agrees = (f: string): boolean => r.fields.some((x) => x.f === f && x.o === 'agree');
  const joined = own.joined && agrees('joined') ? { y: own.joined.y, m: claim.joined?.m ? own.joined.m : null } : null;
  return {
    country: agrees('country') ? own.country : null,
    place: agrees('place') ? own.place?.label ?? null : null,
    age: agrees('age') ? own.age : null,
    sign: agrees('sign') ? own.sign : null,
    listen: agrees('listen') ? own.listen : null,
    joined,
  };
}

/**
 * The artist an offer of `x`'s card shows to the viewer whose own twin card is `own`, and the one its check question asks
 * for. An offer shows only what the viewer typed, so it names an artist of the pair only where the viewer's own connection
 * card names it too, in the viewer's spelling (the one the viewer typed first, if theirs names both); the answer is the
 * other artist of the pair. Where the viewer's card names neither, there is nothing of theirs to show and no artist
 * question about one of them: the offer shows no artist and asks for both (`answersPair`). Showing one of the two (the first
 * as typed, say) named, to a card that copied a listed person's public artist, the very artist her profile hides whenever
 * her real twin typed the pair the other way round; asking for one only would be answered from her profile.
 */
export function offeredArtist(own: ClaimCard, x: ClaimCard): { shown: string; answer: string } | null {
  const [a, b] = uniq(x.link.artists);
  if (a === undefined || b === undefined) return null;
  for (const mine of uniq(own.link.artists)) {
    if (same(mine, a)) return { shown: mine, answer: b };
    if (same(mine, b)) return { shown: mine, answer: a };
  }
  return null;
}

/** Does the card name two different connection artists? Only then can it be offered with a check question. */
const hasPair = (c: ClaimCard): boolean => uniq(c.link.artists).length === 2;

/** Does the card carry a gifted song that can be asked for? */
const hasGift = (c: ClaimCard): boolean => norm(c.gift.title).length >= 2;

/**
 * The other artist of a candidate card's pair than the one its offer showed (`shown`, see `offeredArtist`) is `answer`?
 * Typos tolerated like everywhere else. Nothing is right when the offer showed none of the pair.
 */
export const answersCandidate = (x: StoredEntry, shown: string, answer: string): boolean => {
  const [a, b] = uniq(x.claim.link.artists);
  if (a === undefined || b === undefined || !shown) return false;
  const other = same(shown, a) ? b : same(shown, b) ? a : null;
  return other !== null && same(answer, other);
};

/**
 * The gifted song of a candidate card is `answer`: its title, or "Title – Artist" the way songs are written everywhere
 * on the site (then the artist has to fit too, if the card names one). Typos tolerated like everywhere else.
 */
export const answersGift = (x: StoredEntry, answer: string): boolean => {
  const { title, artist } = x.claim.gift;
  if (!hasGift(x.claim)) return false;
  if (same(answer, title)) return true;
  const [name, by, ...more] = answer.split(/\s+[–—-]\s+/);
  return by !== undefined && more.length === 0 && same(name, title) && (!artist || same(by, artist));
};

/**
 * Both artists of a candidate card's pair, in any order, are `answer`: the two names on two lines. For an offer that showed
 * no artist, because the viewer's own card names neither.
 */
export const answersPair = (x: StoredEntry, answer: string): boolean => {
  const [a, b] = uniq(x.claim.link.artists), given = answer.split('\n').map((n) => n.trim()).filter(Boolean);
  if (a === undefined || b === undefined || given.length !== 2) return false;
  const [p = '', q = ''] = given;
  return (same(p, a) && same(q, b)) || (same(p, b) && same(q, a));
};

/** Which of the check questions a candidate asks, answered. */
export const answers = (x: StoredEntry, offer: Pick<Candidate, 'ask' | 'artist'>, answer: string): boolean =>
  offer.ask === 'song' ? answersGift(x, answer) : offer.ask === 'pair' ? answersPair(x, answer) : answersCandidate(x, offer.artist, answer);

const checks = (r: Score): Checks => Object.fromEntries(r.fields.map((f) => [f.f, f.o]));

const publicCard = (c: ClaimCard): PublicCard => ({ ...c, place: c.place?.label ?? null });

/**
 * Could the twin card of `claimant` describe `target`? Weaker than a match (nothing is shown as a connection), enough for
 * "this could be you" on a profile.
 */
export const couldDescribe = (claimant: StoredEntry, target: StoredEntry, st: Stats): boolean => plausible(score(prepare(claimant, st), target), st.n);
