// The index behind the twin search, for when the cards become many.
//
// `statusFor` compares one card with every other card, in both directions. That is the plain, slow, obviously right
// version and it stays (`bestFor`, `plainScan`): the tests hold this file to it. Here the cards are kept in an index
// that is built once per change of the data, and a comparison is only run where it can matter. "Can matter" is never a
// guess. A card is shown, offered or mailed only if it reaches one of two bars (`threshold`, `candidateBar`) or agrees
// with the connection card (`cardAgree`). For every other card this file shows, field by field, that no outcome of
// `score` can reach a bar: it adds up the most each field could give that card. The plain facts (country, age, ...) are
// worked out as `score` does. A field that gives something only for a shared name (artist, genre, song) gives its most
// to the cards that hold a name that could be the same, found in a dictionary of names, typos included, and nothing to
// the others.
//
// The bound has to hold for any population, so it never assumes that disagreement costs bits: where the weights say
// otherwise (everybody lives in one country), the bound says so too.
import { musicOf } from './people.ts';
import type { StoredEntry } from './types.ts';
import { bandOf, blend, candidateBar, km, M, MARGIN, MIN_U_PAIR, norm, placeU, prepare, PRIOR_U, sameOnCardNorm, samePerson, score, strong, threshold, uniq } from './match.ts';
import type { Bands, Best, Query, Scan, Score, Stats } from './match.ts';

const SELF_ARTIST = 0, SELF_GENRE = 1, SELF_SONG = 2, CLAIM_ARTIST = 3, CLAIM_GENRE = 4, CLAIM_SONG = 5, GIFT_TITLE = 6, GIFT_ARTIST = 7;
/** The people list's own view of a person's music (`musicOf`): the own lists, or the connection card's where they are empty. */
const LIST_ARTIST = 8, LIST_GENRE = 9;
const KINDS = 10;
/**
 * A name that more than a fifth of the cards hold (and more than this many) is not looked up: its cards all count as possible
 * hits. Such a name is worth little (its weight is the log of its share), so counting it for everybody costs little too.
 */
const LOOKUP_LIMIT = 300;
const POPULAR = 5;
/** A bound is a sum of floating point numbers added in another order than `score` adds them. */
const EPS = 1e-9;
/** How many twin searches asked the index who describes a person (one per `statusFor`). Tests read it; nothing else does. */
export const work = { searches: 0 };
/** Beyond this latitude distance a pair is surely further than the last band (300 km): 1° is 111.19 km. */
const FAR_LAT = 2.71;

/**
 * What the index needs of one card, in a form that is cheap to compare. Words (countries, signs, listening times) are numbers
 * from a table of the crowd, 0 for none; missing numbers are -1 or NaN.
 */
interface Row {
  e: StoredEntry;
  idx: number;
  sCountry: number; sLat: number; sLon: number; sAge: number; sSign: number; sListen: number; sJY: number; sJM: number;
  cCountry: number; cLat: number; cLon: number; cAge: number; cSign: number; cListen: number; cJY: number; cJM: number; cShared: number;
  /**
   * What `lowSum` needs: how many different artists the connection card names (0 to 2), and whether it names a genre and a song.
   * Whether it names one is what `score` asks (the text is there), not whether the name is left after `norm`: a genre that is only
   * an emoji still disagrees with every other genre there, and where nearly every card shares one genre, that disagreement is worth bits.
   */
  code: number;
  /** The claim's place as a map key ('' without coordinates). */
  spot: string;
  /** Per kind: the normalised names, as many as listed. */
  keys: string[][];
}

const names = (list: readonly (string | null | undefined)[]): string[] => list.map(norm).filter(Boolean);
const geo = (p: { lat: number | null; lon: number | null } | null): [number, number] => (p && p.lat != null && p.lon != null ? [p.lat, p.lon] : [NaN, NaN]);

function rowOf(e: StoredEntry, word: (s: string | null) => number): Row {
  const { self: s, claim: c } = e;
  const keys: string[][] = Array.from({ length: KINDS }, () => []);
  keys[SELF_ARTIST] = names(s.artists);
  keys[SELF_GENRE] = names(s.genres);
  keys[SELF_SONG] = names(s.songs.map((x) => x.title));
  keys[CLAIM_ARTIST] = names(c.link.artists);
  keys[CLAIM_GENRE] = names([c.link.genre]);
  keys[CLAIM_SONG] = names([c.link.song?.title]);
  keys[GIFT_TITLE] = names([c.gift.title]);
  keys[GIFT_ARTIST] = names([c.gift.artist]);
  const music = musicOf(e);
  keys[LIST_ARTIST] = names(music.artists);
  keys[LIST_GENRE] = names(music.genres);
  const [sLat, sLon] = geo(s.place), [cLat, cLon] = geo(c.place);
  return {
    e, idx: -1, keys, code: uniq(c.link.artists).length | (c.link.genre ? 4 : 0) | (c.link.song ? 8 : 0), spot: cLat === cLat ? `${cLat},${cLon}` : '',
    sCountry: word(s.country), sLat, sLon, sAge: s.age ?? -1, sSign: word(s.sign), sListen: word(s.listen), sJY: s.joined?.y ?? 0, sJM: s.joined?.m ?? 0,
    cCountry: word(c.country), cLat, cLon, cAge: c.age ?? -1, cSign: word(c.sign), cListen: word(c.listen), cJY: c.joined?.y ?? 0, cJM: c.joined?.m ?? 0, cShared: c.link.shared ?? -1,
  };
}

// ---- The dictionary of names ------------------------------------------------------------------------------------------

/** One name and the cards that hold it. */
interface Key { s: string; mask: number; rows: Set<Row> }

/** One bit per letter (folded to 32 bits). */
function maskOf(s: string): number {
  let m = 0;
  for (let i = 0; i < s.length; i++) m |= 1 << (s.charCodeAt(i) & 31);
  return m;
}
function ones(x: number): number {
  x -= (x >>> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
  return Math.imul((x + (x >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24;
}

/**
 * Every name of one kind, with its cards. `expand` finds the names that could be "the same" as another one under the most
 * generous rule of the matcher (`sameOnCardNorm`, which is never stricter than `same`). Names further apart than two
 * edits are never the same, so only names of nearly the same length are looked at, and of those only the ones whose letters
 * differ in at most two kinds of letter: every edit removes at most one kind of letter from a name.
 */
class Dictionary {
  private keys = new Map<string, Key>();
  private byLength = new Map<number, Set<Key>>();
  private found = new Map<string, Key[]>();

  add(row: Row, name: string): void {
    let k = this.keys.get(name);
    if (!k) {
      this.keys.set(name, (k = { s: name, mask: maskOf(name), rows: new Set() }));
      const same = this.byLength.get(name.length) ?? new Set<Key>();
      same.add(k);
      this.byLength.set(name.length, same);
      this.found.clear();
    }
    k.rows.add(row);
  }

  remove(row: Row, name: string): void {
    const k = this.keys.get(name);
    if (!k) return;
    k.rows.delete(row);
    if (k.rows.size) return;
    this.keys.delete(name);
    this.byLength.get(name.length)?.delete(k);
    this.found.clear();
  }

  expand(needle: string): Key[] {
    const known = this.found.get(needle);
    if (known) return known;
    const mask = maskOf(needle), out: Key[] = [];
    for (let d = -2; d <= 2; d++) {
      for (const k of this.byLength.get(needle.length + d) ?? []) {
        if (ones(mask & ~k.mask) <= 2 && ones(k.mask & ~mask) <= 2 && sameOnCardNorm(needle, k.s)) out.push(k);
      }
    }
    if (this.found.size > 20_000) this.found.clear();
    this.found.set(needle, out);
    return out;
  }
}

// ---- Bounds -----------------------------------------------------------------------------------------------------------

const lg = (m: number, u: number): number => Math.log2(m / Math.max(u, 1e-6));
const pos = (x: number): number => Math.max(0, x);

/**
 * What one field of `score` can add. `gain(key)`: at most this, for a card that holds the name `key` (a name that could be the
 * same as a needle). `lo(row)`: what it gives a card that holds no such name (a disagreement: 0 when the card says nothing,
 * else a weight that may be negative).
 */
/** What a card gives where it holds no name in common with the connection card: a disagreement, or nothing where it says nothing. */
interface Lows { artist: readonly [number, number, number]; genre: number; song: number }
const loOf = (l: Lows, kind: Field['lo'], row: Row): number => (kind === 'artist' ? l.artist[row.code & 3] ?? 0 : kind === 'genre' ? (row.code & 4 ? l.genre : 0) : kind === 'song' ? (row.code & 8 ? l.song : 0) : 0);
/** What every card gives before its names are looked at, by `Row.code`. */
function tableOf(l: Lows, always: readonly { top: number; lo: Field['lo'] }[]): Float64Array {
  const t = new Float64Array(16);
  for (let code = 0; code < 16; code++) {
    const row = { code } as Row;
    t[code] = (l.artist[code & 3] ?? 0) + (code & 4 ? l.genre : 0) + (code & 8 ? l.song : 0);
    for (const a of always) t[code] = (t[code] ?? 0) + pos(a.top - loOf(l, a.lo, row));
  }
  return t;
}

interface Field {
  kind: number;
  needles: readonly string[];
  gain(key: string): number;
  /** What a card gives where it holds no such name, by which part of the connection card that is. */
  lo?: 'artist' | 'genre' | 'song';
  /** One gain per name the card holds (the connection artists count each), not one gain for the best name. */
  each?: number;
}

/** Upper bounds, per row, of what a claim can reach, and the rows that may agree with the whole connection card. */
interface Bound { ub: Float64Array; full: Uint8Array }

/** The most common value of each fact among the stored cards, for the largest weight a disagreement can have. */
interface Peaks { country: number; sign: number; listen: number; joinedY: number; age: number; cardArtist: number; cardGenre: number; cardSong: number }
const peaks = new WeakMap<Stats, Peaks>();
function peaksOf(st: Stats): Peaks {
  let p = peaks.get(st);
  if (p) return p;
  const n = st.n;
  const top = (map: ReadonlyMap<unknown, number>, prior: number): number => { let most = 0; for (const c of map.values()) if (c > most) most = c; return blend(most, n, prior); };
  // The age weights use the neighbours too: the largest sum of "this age" and "next to it" over every age that can occur.
  let age = 0;
  for (const a of st.age.keys()) for (const x of [a - 1, a, a + 1]) age = Math.max(age, blend(st.age.get(x) ?? 0, n, PRIOR_U.age) + blend((st.age.get(x - 1) ?? 0) + (st.age.get(x + 1) ?? 0), n, 2 * PRIOR_U.age));
  p = { country: top(st.country, PRIOR_U.country), sign: top(st.sign, PRIOR_U.sign), listen: top(st.listen, PRIOR_U.listen), joinedY: top(st.joinedY, PRIOR_U.joinedY), age,
    cardArtist: top(st.cardArtists, PRIOR_U.cardArtist), cardGenre: top(st.cardGenres, PRIOR_U.cardGenre), cardSong: top(st.cardSongs, PRIOR_U.cardSong) };
  peaks.set(st, p);
  return p;
}

/** `placeU` per place, for the data it was worked out from: cities repeat, so most places are looked up. */
const placeMemo = new WeakMap<Stats, Map<string, Bands>>();

export class Crowd implements Scan {
  private rows: Row[] = [];
  private byEntry = new Map<StoredEntry, Row>();
  private byId = new Map<string, StoredEntry>();
  private words = new Map<string, number>();
  private dicts = Array.from({ length: KINDS }, () => new Dictionary());
  // The rows' plain facts side by side, one array per fact, so that a pass over all cards reads memory in order.
  private c = {
    sCountry: new Int32Array(0), sLat: new Float64Array(0), sLon: new Float64Array(0), sAge: new Int16Array(0), sSign: new Int32Array(0), sListen: new Int32Array(0), sJY: new Int16Array(0), sJM: new Int8Array(0),
    cCountry: new Int32Array(0), cLat: new Float64Array(0), cLon: new Float64Array(0), cAge: new Int16Array(0), cSign: new Int32Array(0), cListen: new Int32Array(0), cJY: new Int16Array(0), cJM: new Int8Array(0), cShared: new Int16Array(0),
    code: new Uint8Array(0),
  };
  // Scratch space for one bound at a time. A bound is used before the next one is made.
  private ub = new Float64Array(0);
  private bonus = new Float64Array(0);
  /** What `bonus` holds for the fields that are not about the connection cards (see `describing`). */
  private plain = new Float64Array(0);
  private full = new Uint8Array(0);
  private seen = new Int32Array(0);
  private stamp = 0;

  get size(): number { return this.rows.length; }

  /** Brings the index up to date with the cards, in their order. Cards that did not change cost nothing but their place in the list. */
  update(entries: Iterable<StoredEntry>): void {
    const rows: Row[] = [], next = new Map<StoredEntry, Row>();
    for (const e of entries) {
      const row = this.byEntry.get(e) ?? rowOf(e, (w) => this.word(w));
      row.idx = rows.length;
      rows.push(row);
      next.set(e, row);
    }
    for (const [e, row] of this.byEntry) if (!next.has(e)) this.forget(row);
    for (const [e, row] of next) if (!this.byEntry.has(e)) this.remember(row);
    this.rows = rows;
    this.byEntry = next;
    this.byId = new Map(rows.map((r) => [r.e.id, r.e]));
    if (this.ub.length < rows.length) {
      const room = Math.ceil(rows.length * 1.25) + 64;
      this.ub = new Float64Array(room); this.bonus = new Float64Array(room); this.plain = new Float64Array(room); this.full = new Uint8Array(room); this.seen = new Int32Array(room);
      const make = <T extends { constructor: new (n: number) => T }>(a: T): T => new a.constructor(room);
      for (const key of Object.keys(this.c) as (keyof typeof this.c)[]) (this.c as Record<string, unknown>)[key] = make(this.c[key] as never);
    }
    const col = this.c;
    for (const row of rows) {
      const i = row.idx;
      col.sCountry[i] = row.sCountry; col.sLat[i] = row.sLat; col.sLon[i] = row.sLon; col.sAge[i] = row.sAge; col.sSign[i] = row.sSign; col.sListen[i] = row.sListen; col.sJY[i] = row.sJY; col.sJM[i] = row.sJM;
      col.cCountry[i] = row.cCountry; col.cLat[i] = row.cLat; col.cLon[i] = row.cLon; col.cAge[i] = row.cAge; col.cSign[i] = row.cSign; col.cListen[i] = row.cListen; col.cJY[i] = row.cJY; col.cJM[i] = row.cJM; col.cShared[i] = row.cShared;
      col.code[i] = row.code;
    }
  }

  /** A word's number: stable for as long as this crowd lives. */
  private word(s: string | null): number {
    if (!s) return 0;
    let w = this.words.get(s);
    if (w === undefined) this.words.set(s, (w = this.words.size + 1));
    return w;
  }
  /** The number of a word the query holds: one that no card holds is -1, which no card has. */
  private known(s: string | null | undefined): number { return s ? this.words.get(s) ?? -1 : 0; }

  private remember(row: Row): void { row.keys.forEach((list, kind) => { for (const n of list) this.dicts[kind]?.add(row, n); }); }
  private forget(row: Row): void { row.keys.forEach((list, kind) => { for (const n of list) this.dicts[kind]?.remove(row, n); }); }

  get(id: string): StoredEntry | undefined { return this.byId.get(id); }

  /**
   * The cards that may hold an artist or a genre that `u`'s list has too, for the people list (`peopleCounts`): every card
   * that does, and some that only almost do (the caller checks with `same`).
   */
  sharing(u: StoredEntry): Set<StoredEntry> {
    const out = new Set<StoredEntry>(), music = musicOf(u);
    for (const [kind, list] of [[LIST_ARTIST, music.artists], [LIST_GENRE, music.genres]] as const) {
      for (const needle of names(list)) for (const k of this.dicts[kind]?.expand(needle) ?? []) for (const row of k.rows) out.add(row.e);
    }
    return out;
  }

  /**
   * Puts the fields of a bound into the rows: a card that holds a name that could be a needle's gets the field's gain (above
   * what it gives anyway, `lows`) in `bonus`. Names on very many cards are not listed: they count for every card, through
   * `constant` and `always`.
   */
  private apply(fields: readonly Field[], lows: Lows): { constant: number; always: { top: number; lo: Field['lo'] }[] } {
    this.bonus.fill(0, 0, this.rows.length);
    let constant = 0;
    const always: { top: number; lo: Field['lo'] }[] = [];
    const limit = Math.max(LOOKUP_LIMIT, this.rows.length / POPULAR);
    for (const f of fields) {
      const small = new Map<string, Key>();
      let popular = -Infinity;
      for (const needle of f.needles) {
        for (const k of this.dicts[f.kind]?.expand(needle) ?? []) {
          if (k.rows.size > limit) popular = Math.max(popular, f.gain(k.s));
          else small.set(k.s, k);
        }
      }
      if (popular > -Infinity) {
        const top = popular * (f.each ?? 1);
        if (f.lo) always.push({ top, lo: f.lo }); else constant += pos(top);
      }
      if (!small.size) continue;
      if (this.stamp > 2_000_000_000) { this.stamp = 0; this.seen.fill(0); }
      const stamp = ++this.stamp;
      for (const k of small.values()) {
        for (const row of k.rows) {
          if (this.seen[row.idx] === stamp) continue;
          this.seen[row.idx] = stamp;
          let g = 0;
          for (const key of row.keys[f.kind] ?? []) {
            if (!small.has(key)) continue;
            g = f.each ? g + pos(f.gain(key)) : Math.max(g, f.gain(key));
          }
          this.bonus[row.idx] = (this.bonus[row.idx] ?? 0) + pos(g - loOf(lows, f.lo, row));
        }
      }
    }
    return { constant, always };
  }

  /**
   * Rows that may agree with a whole two-artist connection card, among the cards that hold a name that could be one of the
   * card's two artists (the dictionary's generous rule). `eachNeedle`: both of the card's artists need a name of the other
   * card (the claim is ours); otherwise both names of the other card need an artist of ours (the claim is theirs).
   */
  private bothArtists(needles: readonly string[], eachNeedle: boolean): Uint8Array {
    this.full.fill(0, 0, this.rows.length);
    const dict = this.dicts[CLAIM_ARTIST];
    if (needles.length !== 2 || !dict) return this.full;
    const found = needles.map((n) => dict.expand(n)), groups = found.map((ks) => new Set(ks.map((k) => k.s)));
    const size = (ks: Key[]): number => ks.reduce((n, k) => n + k.rows.size, 0);
    const walk = eachNeedle ? ((size(found[0] ?? []) <= size(found[1] ?? [])) ? found[0] : found[1]) : [...new Set(found.flat())];
    for (const k of walk ?? []) {
      for (const row of k.rows) {
        const own = row.keys[CLAIM_ARTIST] ?? [];
        if (own.length !== 2) continue;
        const ok = eachNeedle ? groups.every((g) => own.some((x) => g.has(x))) : own.every((x) => groups.some((g) => g.has(x)));
        if (ok) this.full[row.idx] = 1;
      }
    }
    return this.full;
  }

  // ---- Which cards can the claim of `q` reach? ----------------------------------------------------------------------------

  /** An upper bound of `score(q, row.e).bits` for every row. */
  private forward(q: Query): Bound {
    const n = this.rows.length, c = q.claim, m = q.card;
    const fields: Field[] = [];
    // What the other person's own lists could add: a link artist, genre or song that they hold as well.
    const own = (kind: number, text: string | null | undefined, gain: number): void => { const needle = norm(text); if (needle) fields.push({ kind, needles: [needle], gain: () => gain }); };
    for (const { a, u } of q.linkArtists) own(SELF_ARTIST, a, pos(lg(M.linkArtist, u)));
    if (c.gift.artist) own(SELF_ARTIST, c.gift.artist, pos(lg(M.giftArtist, q.uGiftArtist)));
    if (c.link.genre) own(SELF_GENRE, c.link.genre, pos(lg(M.linkGenre, q.uGenre)));
    if (c.link.song) own(SELF_SONG, c.link.song.title, pos(lg(M.linkSong, q.uLinkSong)));
    if (c.gift.title) own(SELF_SONG, c.gift.title, pos(lg(M.giftSong, q.uGiftSong)));
    // The connection card against theirs. A card that agrees in full is scored whatever its bits are, so it is not bounded here.
    const lows: Lows = { artist: [0, 0, 0], genre: 0, song: 0 };
    if (m.artists.length >= 1) {
      const disagree2 = lg(M.cardPair.disagree, Math.max(0.05, 1 - m.uPair - m.uNear)), disagree1 = lg(M.cardArtist.disagree, Math.max(0.05, 1 - (m.uArtists[0] ?? 0)));
      lows.artist = [0, disagree1, m.artists.length === 2 ? disagree2 : disagree1];
      const near = lg(M.cardPair.near, m.uNear);
      // One field per artist (each has its own rarity), all with the same "nothing in common" outcome.
      m.artists.forEach((a, i) => { const needle = norm(a); if (needle) fields.push({ kind: CLAIM_ARTIST, needles: [needle], gain: () => Math.max(near, lg(M.cardArtist.agree, m.uArtists[i] ?? PRIOR_U.cardArtist)), lo: 'artist' }); });
    }
    if (c.link.genre) {
      lows.genre = lg(M.cardGenre.disagree, Math.max(0.05, 1 - m.uGenre));
      const gain = lg(M.cardGenre.agree, m.uGenre), needle = norm(c.link.genre);
      if (needle) fields.push({ kind: CLAIM_GENRE, needles: [needle], gain: () => gain, lo: 'genre' });
    }
    if (c.link.song) {
      lows.song = lg(M.cardSong.disagree, Math.max(0.05, 1 - m.uSong));
      const gain = lg(M.cardSong.agree, m.uSong), needle = norm(c.link.song.title);
      if (needle) fields.push({ kind: CLAIM_SONG, needles: [needle], gain: () => gain, lo: 'song' });
    }
    const { constant, always } = this.apply(fields, lows);
    const tab = tableOf(lows, always);
    const full = m.artists.length === 2 ? this.bothArtists(m.artists.map(norm), true) : (this.full.fill(0, 0, n), this.full);

    // The plain facts, as `score` weighs them: every row's outcome is known, so the weight is exact.
    const wShare = [lg(M.cardShared.agree, m.uShared), lg(M.cardShared.disagree, Math.max(0.05, 1 - m.uShared))] as const;
    const wCountry = [lg(M.country.agree, q.uCountry), lg(M.country.disagree, 1 - q.uCountry)] as const;
    const wSign = [lg(M.sign.agree, q.uSign), lg(M.sign.disagree, 1 - q.uSign)] as const;
    const wListen = [lg(M.listen.agree, q.uListen), lg(M.listen.disagree, 1 - q.uListen)] as const;
    const wAge = [lg(M.age.agree, q.uAge), lg(M.age.near, q.uAgeNear), lg(M.age.disagree, Math.max(0.05, 1 - q.uAge - q.uAgeNear))] as const;
    const place = q.place, bands = q.uPlace;
    const wPlace = bands ? ([0, 1, 2, 3] as const).map((b) => lg(M.place[b] ?? M.place[3], bands[b] ?? bands[3])) : [0, 0, 0, 0];
    const j = c.joined, wJoin = j ? joinedWeights(q) : null;
    const pa = { lat: place?.lat ?? 0, lon: place?.lon ?? 0 }, pb = { lat: 0, lon: 0 };
    const country = this.known(c.country), sign = this.known(c.sign), listen = this.known(c.listen), age = c.age ?? -1, shared = c.link.shared ?? -1;
    const { sCountry, sLat, sLon, sAge, sSign, sListen, sJY, sJM, cShared, code } = this.c;
    const { ub, bonus } = this;

    for (let i = 0; i < n; i++) {
      let d = constant + (bonus[i] as number) + (tab[code[i] as number] as number);
      // A place within 300 km says the country already, so then the country adds nothing (as in `score`).
      let covered = false;
      if (place && bands) {
        const lat = sLat[i] as number;
        if (lat === lat) {
          let b = 3;
          if (Math.abs(place.lat - lat) <= FAR_LAT) { pb.lat = lat; pb.lon = sLon[i] as number; b = bandOf(km(pa, pb)); }
          d += wPlace[b] as number;
          covered = b < 3;
        }
      }
      const sc = sCountry[i] as number;
      if (country !== 0 && sc !== 0) { if (sc !== country) d += wCountry[1]; else if (!covered) d += wCountry[0]; }
      const sa = sAge[i] as number;
      if (age >= 0 && sa >= 0) { const diff = Math.abs(age - sa); d += diff === 0 ? wAge[0] : diff === 1 ? wAge[1] : wAge[2]; }
      const ss = sSign[i] as number;
      if (sign !== 0 && ss !== 0) d += ss === sign ? wSign[0] : wSign[1];
      const sl = sListen[i] as number;
      if (listen !== 0 && sl !== 0) d += sl === listen ? wListen[0] : wListen[1];
      const jy = sJY[i] as number;
      if (wJoin && j && jy) d += joinedWeight(wJoin, j.y, j.m, jy, sJM[i] as number);
      // The count of shared top artists: a gap of one is no evidence against a card that agrees in full, and those are scored anyway.
      const sh = cShared[i] as number;
      if (shared >= 0 && sh >= 0) d += sh === shared ? wShare[0] : wShare[1];
      ub[i] = d + EPS;
    }
    return { ub, full };
  }

  private select(b: Bound, floor: number, withFull: boolean): Row[] {
    const out: Row[] = [];
    for (let i = 0; i < this.rows.length; i++) if ((b.ub[i] ?? 0) >= floor || (withFull && b.full[i] === 1)) out.push(this.rows[i] as Row);
    return out;
  }

  // ---- Who fits a claim best, scored exactly where it can matter ------------------------------------------------------------

  best(c: StoredEntry, st: Stats, isBlocked: (a: string, b: string) => boolean): Best {
    const q = prepare(c, st), bound = this.forward(q), t = threshold(st.n);
    const scored = new Map<Row, Score>();
    const take = (rows: Row[]): void => {
      for (const row of rows) if (!scored.has(row) && row.e.id !== c.id && !isBlocked(c.id, row.e.id)) scored.set(row, score(q, row.e));
    };
    const top = (): { row: Row; r: Score } | null => {
      let best: { row: Row; r: Score } | null = null;
      for (const [row, r] of scored) if (!best || r.bits > best.r.bits || (r.bits === best.r.bits && row.idx < best.row.idx)) best = { row, r };
      return best;
    };
    // A best that is not shown, and does not agree with the connection card either, changes nothing: it is reported as none.
    const none: Best = { best: null, second: -Infinity, valid: false, clear: false };
    // Whatever can matter reaches `threshold` (strong) or agrees with the connection card (a pair that agrees from both sides).
    take(this.select(bound, t, true));
    const best = top();
    if (!best) return none;
    if (best.r.bits < t) {
      // Only cards that agree with the connection card are scored, with few bits. A card left out may be as good or better,
      // and then this is not the best.
      const before = best.r.bits, known = new Set(scored.keys());
      take(this.select(bound, before, false));
      for (const [row, r] of scored) if (!known.has(row) && r.bits >= before) return none;
    }
    // Who else comes within the margin? Whoever is further behind cannot change `clear`.
    take(this.select(bound, best.r.bits - MARGIN, false));
    let second = -Infinity;
    // Another person, as in `bestFor`: a second card of the best one is no rival of it.
    for (const [row, r] of scored) if (row !== best.row && r.bits > second && !samePerson(best.row.e, row.e)) second = r.bits;
    const clear = best.r.bits - second >= MARGIN;
    return { best: { x: best.row.e, r: best.r }, second, valid: clear && strong(best.r, st.n), clear };
  }

  /** The cards that `q` may reach strongly enough to be mailed about (the caller still decides). */
  reaching(q: Query, st: Stats): StoredEntry[] {
    return this.select(this.forward(q), candidateBar(st.n), true).map((r) => r.e);
  }

  // ---- Whose claim could describe u -----------------------------------------------------------------------------------------

  describing(u: StoredEntry, st: Stats): StoredEntry[] {
    work.searches++;
    const n = this.rows.length, s = u.self, k = u.claim.link, size = st.n, top = peaksOf(st);
    const fields: Field[] = [];
    const artists = names(s.artists), genres = names(s.genres), songs = names(s.songs.map((x) => x.title));
    const rate = (map: ReadonlyMap<string, number>, prior: number) => (key: string): number => blend(map.get(key) ?? 0, size, prior);
    const ofArtist = rate(st.artists, PRIOR_U.artist), ofGenre = rate(st.genres, PRIOR_U.genre), ofSong = rate(st.songs, PRIOR_U.song);
    const ofCardArtist = rate(st.cardArtists, PRIOR_U.cardArtist), ofCardGenre = rate(st.cardGenres, PRIOR_U.cardGenre), ofCardSong = rate(st.cardSongs, PRIOR_U.cardSong);
    // Their claim's own artists, genre, song and gift against our own lists.
    fields.push({ kind: CLAIM_ARTIST, needles: artists, gain: (key) => lg(M.linkArtist, ofArtist(key)), each: 2 });
    fields.push({ kind: GIFT_ARTIST, needles: artists, gain: (key) => lg(M.giftArtist, ofArtist(key)) });
    fields.push({ kind: CLAIM_GENRE, needles: genres, gain: (key) => lg(M.linkGenre, ofGenre(key)) });
    fields.push({ kind: CLAIM_SONG, needles: songs, gain: (key) => lg(M.linkSong, ofSong(key)) });
    fields.push({ kind: GIFT_TITLE, needles: songs, gain: (key) => lg(M.giftSong, ofSong(key)) });
    // The two connection cards. Theirs is the query (`mine` in `score`), ours is what it is compared with.
    const lows: Lows = { artist: [0, 0, 0], genre: 0, song: 0 };
    const cardArtists = names(uniq(k.artists)), theirs = uniq(k.artists).length;
    if (theirs > 0) {
      // Their uPair and uNear can only be as large as the most common artist makes them.
      const most = top.cardArtist, uNear = Math.min(0.5, 2 * most), uPair = Math.max(MIN_U_PAIR, (most * most) / 2);
      const disagree2 = lg(M.cardPair.disagree, Math.max(0.05, 1 - uPair - uNear)), disagree1 = lg(M.cardArtist.disagree, Math.max(0.05, 1 - most));
      lows.artist = [0, disagree1, theirs === 2 ? disagree2 : disagree1];
      if (cardArtists.length) fields.push({ kind: CLAIM_ARTIST, needles: cardArtists, gain: (key) => Math.max(lg(M.cardPair.near, Math.min(0.5, ofCardArtist(key))), lg(M.cardArtist.agree, ofCardArtist(key))), lo: 'artist' });
    }
    if (k.genre) {
      lows.genre = lg(M.cardGenre.disagree, Math.max(0.05, 1 - top.cardGenre));
      const genre = norm(k.genre);
      if (genre) fields.push({ kind: CLAIM_GENRE, needles: [genre], gain: (key) => lg(M.cardGenre.agree, ofCardGenre(key)), lo: 'genre' });
    }
    if (k.song) {
      lows.song = lg(M.cardSong.disagree, Math.max(0.05, 1 - top.cardSong));
      const song = norm(k.song.title);
      if (song) fields.push({ kind: CLAIM_SONG, needles: [song], gain: (key) => lg(M.cardSong.agree, ofCardSong(key)), lo: 'song' });
    }
    // A card that describes `u` although its connection card is another one is offered behind the gifted song (`oneWayFits`),
    // and that is judged without the comparison of the two connection cards, which can cost it up to a dozen bits. Its
    // bits can then lie far under both bars while its evidence without the cards is over `threshold`: so the cards that can
    // reach `threshold` on the other fields alone are offered too. Those fields are bounded here on their own.
    const blind = this.apply(fields.filter((f) => !f.lo), { artist: [0, 0, 0], genre: 0, song: 0 }).constant;
    this.plain.set(this.bonus.subarray(0, n));
    const { constant, always } = this.apply(fields, lows);
    const tab = tableOf(lows, always);
    const full = cardArtists.length === 2 ? this.bothArtists(cardArtists, false) : (this.full.fill(0, 0, n), this.full);

    const demo = reverseWeights(u, st), bar = Math.min(candidateBar(size), threshold(size));
    let places = placeMemo.get(st);
    if (!places) placeMemo.set(st, (places = new Map()));
    const there = s.place?.lat != null && s.place.lon != null;
    const pa = { lat: 0, lon: 0 }, pb = { lat: s.place?.lat ?? 0, lon: s.place?.lon ?? 0 };
    const country = this.known(s.country), sign = this.known(s.sign), listen = this.known(s.listen), age = s.age ?? -1, shared = k.shared ?? -1, joined = s.joined;
    const { cCountry, cLat, cLon, cAge, cSign, cListen, cJY, cJM, cShared, code } = this.c;
    const { bonus, plain } = this;
    const out: StoredEntry[] = [];
    const offer = threshold(size);
    for (let i = 0; i < n; i++) {
      let d = 0, covered = false; // a place within 300 km says the country already (as in `score`)
      if (there) {
        const lat = cLat[i] as number;
        if (lat === lat) {
          let b = 3;
          if (Math.abs(lat - pb.lat) <= FAR_LAT) { pa.lat = lat; pa.lon = cLon[i] as number; b = bandOf(km(pa, pb)); }
          if (b === 3) d += demo.farPlace;
          else {
            const row = this.rows[i] as Row;
            let bands = places.get(row.spot);
            if (!bands) places.set(row.spot, (bands = placeU({ lat, lon: row.cLon }, st)));
            d += lg(M.place[b] ?? M.place[3], bands[b] ?? bands[3]);
            covered = true;
          }
        }
      }
      const cc = cCountry[i] as number;
      if (country !== 0 && cc !== 0) { if (cc !== country) d += demo.country[1]; else if (!covered) d += demo.country[0]; }
      const ca = cAge[i] as number;
      if (age >= 0 && ca >= 0) { const diff = ca - age; d += diff === 0 ? demo.age[0] : diff === 1 ? demo.age[1] : diff === -1 ? demo.age[2] : demo.age[3]; }
      const cs = cSign[i] as number;
      if (sign !== 0 && cs !== 0) d += cs === sign ? demo.sign[0] : demo.sign[1];
      const cl = cListen[i] as number;
      if (listen !== 0 && cl !== 0) d += cl === listen ? demo.listen[0] : demo.listen[1];
      const jy = cJY[i] as number;
      if (joined && jy) d += demo.joined(jy, cJM[i] as number);
      // `d` is now the plain facts: with the other fields it is a bound of the bits, with the plain fields alone of `blindBits`.
      const sh = cShared[i] as number;
      const total = d + constant + (bonus[i] as number) + (tab[code[i] as number] as number) + (shared >= 0 && sh >= 0 && sh === shared ? demo.shared : 0);
      if (total + EPS >= bar || d + blind + (plain[i] as number) + EPS >= offer || full[i] === 1) { const row = this.rows[i] as Row; if (row.e.id !== u.id) out.push(row.e); }
    }
    return out;
  }
}

/** The weights `score` gives the facts about the other person, for the plain facts of the claim in `q`. */
function joinedWeights(q: Query): { agree: number; near: number; far: number; yearAgree: number; yearFar: number } {
  return {
    agree: lg(M.joined.agree, q.uYM), near: lg(M.joined.near, Math.max(0.01, q.uY - q.uYM)), far: lg(M.joined.disagree, 1 - q.uY),
    yearAgree: lg(M.joined.yearAgree, q.uY), yearFar: lg(M.joined.yearDisagree, 1 - q.uY),
  };
}
function joinedWeight(w: ReturnType<typeof joinedWeights>, y: number, m: number | null, sy: number, sm: number): number {
  if (m && sm) return y === sy ? (m === sm ? w.agree : w.near) : w.far;
  return y === sy ? w.yearAgree : w.yearFar;
}

/**
 * At most what `score(prepare(x), u)` gives for the plain facts, whoever `x` is. An agreement is worth what the value of
 * `u` is worth, which is known. A disagreement is worth the most where the value of `x` is the most common one.
 */
function reverseWeights(u: StoredEntry, st: Stats): {
  country: readonly [number, number]; sign: readonly [number, number]; listen: readonly [number, number];
  age: readonly [number, number, number, number]; joined(y: number, m: number | null): number; shared: number; farPlace: number;
} {
  const s = u.self, n = st.n, top = peaksOf(st);
  const pair = (m: { agree: number; disagree: number }, map: ReadonlyMap<string, number>, value: string | null, prior: number, peak: number): readonly [number, number] =>
    [value ? lg(m.agree, blend(map.get(value) ?? 0, n, prior)) : 0, lg(m.disagree, 1 - peak)];
  const age = s.age;
  const near = (x: number): number => lg(M.age.near, blend((st.age.get(x - 1) ?? 0) + (st.age.get(x + 1) ?? 0), n, 2 * PRIOR_U.age));
  const j = s.joined;
  const yearAgree = j ? lg(M.joined.yearAgree, blend(st.joinedY.get(j.y) ?? 0, n, PRIOR_U.joinedY)) : 0;
  const monthAgree = j?.m ? lg(M.joined.agree, blend(st.joinedYM.get(`${j.y}-${j.m}`) ?? 0, n, PRIOR_U.joinedYM)) : 0;
  const far = lg(M.joined.disagree, 1 - top.joinedY), yearFar = lg(M.joined.yearDisagree, 1 - top.joinedY), monthNear = lg(M.joined.near, 0.01);
  return {
    country: pair(M.country, st.country, s.country, PRIOR_U.country, top.country),
    sign: pair(M.sign, st.sign, s.sign, PRIOR_U.sign, top.sign),
    listen: pair(M.listen, st.listen, s.listen, PRIOR_U.listen, top.listen),
    // Their age is ours (agree), one more than ours or one less (near, with their own neighbours), or further away.
    age: [age != null ? lg(M.age.agree, blend(st.age.get(age) ?? 0, n, PRIOR_U.age)) : 0, age != null ? near(age + 1) : 0, age != null ? near(age - 1) : 0, lg(M.age.disagree, Math.max(0.05, 1 - top.age))],
    joined: (y, m) => (!j ? 0 : m && j.m ? (y === j.y ? (m === j.m ? monthAgree : monthNear) : far) : y === j.y ? yearAgree : yearFar),
    shared: u.claim.link.shared != null ? lg(M.cardShared.agree, blend(st.cardShared.get(u.claim.link.shared) ?? 0, n, PRIOR_U.cardShared)) : 0,
    // The last band is never worth more than its probability over the smallest u that `placeU` leaves it (0.05).
    farPlace: lg(M.place[3], 0.05),
  };
}
