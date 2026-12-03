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
// The sum is evidence, not a calibrated probability.
import type { Checks, ClaimCard, GeoPoint, Link, Outcome, PublicCard, SelfCard, Status, StoredEntry } from '../domain/types.ts';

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
} as const;

const PRIOR_U = { country: 1 / 40, place: [0.004, 0.015, 0.05], age: 1 / 45, sign: 1 / 12, listen: 1 / 4, joinedYM: 1 / 160, joinedY: 1 / 14, artist: 0.02, genre: 0.05, song: 0.005 } as const;
const BANDS = [40, 120, 300] as const;
const BAND_OUTCOME: readonly Outcome[] = ['agree', 'near', 'near', 'disagree'];
const ALPHA = 50; // weight of the prior against the data until enough cards exist

/** Bits of lead over the runner-up (256:1). Below that the result counts as ambiguous. */
export const MARGIN = 8;
export const threshold = (n: number): number => Math.max(20, Math.log2(Math.max(n, 2)) + 10);
// One-way (only one card fits) needs clearly more: dense cities have accidental lookalikes with the same basics.
// Mirrored pairs (both cards fit) are practically never chance. Measured in test/stress.test.ts.
export const ONE_WAY_EXTRA = 10;

const blend = (count: number, n: number, prior: number): number => (count + ALPHA * prior) / (n + ALPHA);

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

/** Equal up to typos: one error from 7 characters, two from 12. Short names must match exactly. */
export function same(a: string | null | undefined, b: string | null | undefined): boolean {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const len = Math.min(x.length, y.length);
  const tol = len >= 12 ? 2 : len >= 7 ? 1 : 0;
  return tol > 0 && Math.abs(x.length - y.length) <= tol && lev(x, y) <= tol;
}

/** Great-circle distance in kilometres. */
export function km(a: GeoPoint, b: GeoPoint): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const geo = (p: { lat: number | null; lon: number | null } | null): GeoPoint | null => (p && p.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : null);
const bandOf = (d: number): number => { const i = BANDS.findIndex((b) => d <= b); return i < 0 ? 3 : i; };
const cellKey = (lat: number, lon: number): string => `${Math.floor(lat * 2)}:${Math.floor(lon * 2)}`; // 0.5° grid

type Counts<K> = Map<K, number>;
function bump<K>(map: Counts<K>, key: K | null | undefined | ''): void { if (key) map.set(key, (map.get(key) ?? 0) + 1); }

/** How common each value is among the stored cards. Built once per data generation. */
export interface Stats {
  n: number;
  country: Counts<string>; age: Counts<number>; sign: Counts<string>; listen: Counts<string>;
  joinedYM: Counts<string>; joinedY: Counts<number>;
  artists: Counts<string>; genres: Counts<string>; songs: Counts<string>; grid: Counts<string>;
  prepared: WeakMap<ClaimCard, Query>;
}

export function buildStats(entries: readonly StoredEntry[]): Stats {
  const st: Stats = { n: entries.length, country: new Map(), age: new Map(), sign: new Map(), listen: new Map(), joinedYM: new Map(), joinedY: new Map(), artists: new Map(), genres: new Map(), songs: new Map(), grid: new Map(), prepared: new WeakMap() };
  for (const { self: s } of entries) {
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
  }
  return st;
}

type Bands = [number, number, number, number];
/** Share of cards per distance band around a point, estimated from the grid (O(cells), not O(N)). */
function placeU(p: GeoPoint, st: Stats): Bands {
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
  place: GeoPoint | null;
  uCountry: number; uPlace: Bands | null; uAge: number; uAgeNear: number; uSign: number; uListen: number; uY: number; uYM: number;
  linkArtists: { a: string; u: number }[];
  uGenre: number; uLinkSong: number; uGiftSong: number; uGiftArtist: number;
}

export function prepare(claim: ClaimCard, st: Stats): Query {
  let q = st.prepared.get(claim);
  if (!q) st.prepared.set(claim, (q = prepareUncached(claim, st)));
  return q;
}

function prepareUncached(claim: ClaimCard, st: Stats): Query {
  const n = st.n, place = geo(claim.place);
  const uArtist = (a: string): number => blend(st.artists.get(norm(a)) ?? 0, n, PRIOR_U.artist);
  const { age, joined } = claim;
  return {
    claim, place,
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
export interface Score { bits: number; fields: FieldResult[]; demoAgree: number; rareAgree: number; contradictions: number }

const DEMO = new Set(['country', 'place', 'age', 'sign', 'listen', 'joined']);

/** Evidence that the person described by a claim is `self`. */
export function score(q: Query, self: SelfCard): Score {
  const c = q.claim, s = self;
  const fields: FieldResult[] = [];
  const add = (f: string, o: Outcome, m: number, u: number): void => { fields.push({ f, o, w: Math.log2(m / Math.max(u, 1e-6)) }); };
  const unknown = (f: string): void => { fields.push({ f, o: 'unknown', w: 0 }); };
  const exact = (f: 'country' | 'sign' | 'listen', agree: boolean, u: number): void => { if (agree) add(f, 'agree', M[f].agree, u); else add(f, 'disagree', M[f].disagree, 1 - u); };

  if (c.country && s.country) exact('country', c.country === s.country, q.uCountry);
  const there = geo(s.place);
  if (q.place && q.uPlace && there) {
    const b = bandOf(km(q.place, there));
    add('place', BAND_OUTCOME[b] ?? 'disagree', M.place[b] ?? M.place[3], q.uPlace[b] ?? q.uPlace[3]);
  }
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
  q.linkArtists.forEach(({ a, u }, i) => hit(`linkArtist${i}`, s.artists.some((x) => same(x, a)), M.linkArtist, u));
  const { genre, song } = c.link, gift = c.gift;
  if (genre) hit('linkGenre', s.genres.some((g) => same(g, genre)), M.linkGenre, q.uGenre);
  if (song) hit('linkSong', hasSong(song), M.linkSong, q.uLinkSong);
  if (gift.title) hit('giftSong', hasSong(gift), M.giftSong, q.uGiftSong);
  if (gift.artist) hit('giftArtist', s.artists.some((x) => same(x, gift.artist)), M.giftArtist, q.uGiftArtist);

  const bits = fields.reduce((a, x) => a + x.w, 0);
  const demo = fields.filter((x) => DEMO.has(x.f));
  const demoAgree = demo.filter((x) => x.o === 'agree').length;
  // Country and place are one fact: together at most one contradiction.
  const contradictions = new Set(demo.filter((x) => x.o === 'disagree').map((x) => (x.f === 'place' ? 'country' : x.f))).size;
  const rareAgree = fields.filter((x) => x.o === 'agree' && (x.f === 'joined' ? Boolean(c.joined?.m) : !DEMO.has(x.f))).length;
  return { bits, fields, demoAgree, rareAgree, contradictions };
}

/**
 * The strict criterion: enough evidence, at least three matching basics, at least one rare detail (join month or a
 * music detail) and at most one deviating field (typo tolerance).
 */
export const strong = (r: Score, n: number): boolean => r.bits >= threshold(n) && r.demoAgree >= 3 && r.rareAgree >= 1 && r.contradictions <= 1;

/** Does a card carry enough detail to be found unambiguously at all? */
export const claimHasRareDetail = (c: ClaimCard): boolean =>
  Boolean(c.joined?.m || c.link.artists.length || c.link.genre || c.link.song || c.gift.title || c.gift.artist);

export const pairKey = (a: string, b: string): string => (a < b ? `${a}:${b}` : `${b}:${a}`);

export interface Verdict { confirm: 0 | 1 | null; share: 0 | 1 }
/** Verdicts keyed by `${pair}|${personId}`. */
export type Verdicts = ReadonlyMap<string, Verdict>;

interface Best { best: { x: StoredEntry; r: Score } | null; second: number; valid: boolean }
/** Who fits the claim of `c` best? Only valid when strong AND unambiguous. */
export function bestFor(c: StoredEntry, entries: readonly StoredEntry[], st: Stats, isBlocked: (a: string, b: string) => boolean): Best {
  const q = prepare(c.claim, st);
  let best: { x: StoredEntry; r: Score } | null = null, second = -Infinity;
  for (const x of entries) {
    if (x.id === c.id || isBlocked(c.id, x.id)) continue;
    const r = score(q, x.self);
    if (!best || r.bits > best.r.bits) { if (best) second = Math.max(second, best.r.bits); best = { x, r }; }
    else second = Math.max(second, r.bits);
  }
  const valid = best !== null && strong(best.r, st.n) && best.r.bits - second >= MARGIN;
  return { best, second, valid };
}

interface Found { out: Score | null; in: Score | null }

/**
 * Everything person `u` may see. Never another person's data, except what that person's Wrapped says about `u`,
 * and their contact only once both confirmed and both agreed to share.
 */
export function statusFor(u: StoredEntry, entries: readonly StoredEntry[], verdicts: Verdicts, st: Stats = buildStats(entries)): Status {
  const v = (pair: string, person: string): Verdict | null => verdicts.get(`${pair}|${person}`) ?? null;
  const isBlocked = (a: string, b: string): boolean => { const p = pairKey(a, b); return v(p, a)?.confirm === 0 || v(p, b)?.confirm === 0; };
  const byId = new Map(entries.map((e) => [e.id, e]));
  const links = new Map<string, Found>(); // other id -> evidence in each direction

  const mine = bestFor(u, entries, st, isBlocked);
  const myTarget = mine.valid && mine.best ? mine.best.x.id : null;
  if (mine.best && myTarget) links.set(myTarget, { out: mine.best.r, in: null });

  // Whose claim points unambiguously at u?
  for (const x of entries) {
    if (x.id === u.id || isBlocked(u.id, x.id)) continue;
    const r = score(prepare(x.claim, st), u.self);
    if (!strong(r, st.n)) continue;
    const mutual = x.id === myTarget;
    if (!mutual && r.bits < threshold(st.n) + ONE_WAY_EXTRA) continue;
    const b = bestFor(x, entries, st, isBlocked);
    if (b.valid && b.best?.x.id === u.id) links.set(x.id, { out: links.get(x.id)?.out ?? null, in: b.best.r });
  }

  // Confirmed pairs stay visible even when similar cards arrive later.
  for (const [key, val] of verdicts) {
    const [pair = '', person] = key.split('|');
    const ids = pair.split(':');
    if (val.confirm !== 1 || !ids.includes(u.id)) continue;
    const other = ids.find((id) => id !== u.id);
    const x = other ? byId.get(other) : undefined;
    if (!other || !x || isBlocked(u.id, other) || links.has(other)) continue;
    const out = score(prepare(u.claim, st), x.self);
    const inn = score(prepare(x.claim, st), u.self);
    // Pinned in the direction in which someone confirmed that the card describes them.
    links.set(other, { out: person === other || strong(out, st.n) ? out : null, in: person === u.id || strong(inn, st.n) ? inn : null });
  }

  const result: Link[] = [];
  for (const [id, l] of links) {
    const x = byId.get(id);
    if (!x) continue;
    const pair = pairKey(u.id, id);
    const me = v(pair, u.id), them = v(pair, id);
    const mutual = Boolean(l.in && l.out);
    // Outbound-only is shown once the described person has confirmed ("that's me").
    if (!l.in && them?.confirm !== 1) continue;
    const bothConfirmed = me?.confirm === 1 && them?.confirm === 1;
    result.push({
      pair,
      kind: mutual ? 'mutual' : l.in ? 'inbound' : 'outbound',
      aboutMe: l.in ? { card: publicCard(x.claim), checks: checks(l.in) } : null,
      myCard: l.out ? checks(l.out) : null,
      contradictions: Math.max(l.in?.contradictions ?? 0, l.out?.contradictions ?? 0),
      me: { confirm: me?.confirm ?? null, share: Boolean(me?.share) },
      them: { confirm: them?.confirm ?? null },
      contact: bothConfirmed && me?.share && them?.share ? { alias: x.alias, contact: x.contact } : null,
    });
  }
  return { links: result, search: { hasRareDetail: claimHasRareDetail(u.claim), entries: st.n } };
}

const checks = (r: Score): Checks => Object.fromEntries(r.fields.map((f) => [f.f, f.o]));

const publicCard = (c: ClaimCard): PublicCard => ({ ...c, place: c.place?.label ?? null });
