// People like you: everyone who opted in and shares something with a card, ranked by what they share.
// Both directions: only people who are listed themselves see the list.
import { km, norm, pairKey, pairSides, same, sameOnCardNorm } from './match.ts';
import type { ClaimCard, Entry, Place, GroupKind, PeopleGroup, PeopleQuery, PeopleReason, PeopleResponse, Person, PersonProfile, StoredEntry, TwinSummary } from './types.ts';

export const PAGE = 20;
export const MAX_OFFSET = 200;
export const MAX_QUERY = 80;
/** 0: hidden for good, 1: said hi. */
export type HelloState = 0 | 1;
/** Key `${pair}|${personId}`, like verdicts. */
export type Hellos = ReadonlyMap<string, HelloState>;

// Music decides who is "like you": a shared artist is worth 3 to 6 points and a shared genre 2 to 3, depending on how rare
// it is among the listed people (see `rarityOf`). Everything about a person's life together stays under 1.25, so one shared
// genre outranks any amount of the same age, city and year. Star sign and listening time are shared by about one person in
// five, which says almost nothing: they only name a reason and never rank.
const POINTS: Record<PeopleReason, number> = { artists: 3, genres: 2, city: 0.5, country: 0.25, age: 0.25, sign: 0, listen: 0, joined: 0.25 };
/** What a rare artist or genre adds on top of its base points. */
const RARE_BONUS = { artists: 3, genres: 1 };
const ORDER = Object.keys(POINTS) as PeopleReason[];
const CITY_KM = 40;
const AGE_GAP = 2;
/** 40 km is never more than this many degrees of latitude (1° is 111.19 km): a cheap test before the distance. */
const CITY_LAT = 0.36;

const uniq = (names: readonly string[]): string[] => names.filter((a, i) => names.findIndex((b) => same(a, b)) === i);
/** The viewer's names (in their spelling) that the other list also has. */
const common = (mine: readonly string[], theirs: readonly string[]): string[] => uniq(mine).filter((a) => theirs.some((b) => same(a, b)));
const geo = (p: StoredEntry['self']['place']) => (p?.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : null);

/**
 * A person's music for this list. A card made from the twin screenshots alone says nothing about the person's own lists,
 * but its connection card does: those artists and that genre are what the two twins share, so they are the person's too.
 */
/** A name as people type it, without the comma or dot it was copied with ("Ross," → "Ross"). */
export const tidyName = (s: string | null): string | null => (s ?? '').replace(/[\s,;:.·–-]+$/u, '').trim() || null;
/** A place label without a part said twice in a row ("Leipzig, Germany, Germany" → "Leipzig, Germany"). */
export function tidyPlace(s: string | null | undefined): string | null {
  const parts = (s ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return parts.filter((x, i) => i === 0 || x.toLowerCase() !== parts[i - 1]!.toLowerCase()).join(', ') || null;
}
const tidyPlaced = (p: Place | null): Place | null => (p ? { ...p, label: tidyPlace(p.label) } : null);
/** A stored card as it should always have been written: cards saved before these clean-ups still read right everywhere (chats, mails). */
export const tidied = <E extends Entry>(e: E): E => ({ ...e, alias: tidyName(e.alias), self: { ...e.self, place: tidyPlaced(e.self.place) }, claim: { ...e.claim, place: tidyPlaced(e.claim.place) } });

/**
 * A text as words, keeping what `norm` drops on purpose: "(feat. …)", "ft. …", "(with …)" and "[… Remix]" name another
 * artist, and the text a stranger reads still shows it.
 */
const wordsOf = (s: string): string[] =>
  s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);
/**
 * `sameOnCardNorm`, after a cheap test it implies: two slips change the count of letters by four at most. Most names that
 * are about as long as a secret fail here, before the full comparison, which costs the product of the two lengths.
 */
function close(x: string, y: string): boolean {
  if (Math.abs(x.length - y.length) > 2) return false;
  const count = new Map<string, number>();
  for (const c of x) count.set(c, (count.get(c) ?? 0) + 1);
  for (const c of y) count.set(c, (count.get(c) ?? 0) - 1);
  let off = 0;
  for (const v of count.values()) off += Math.abs(v);
  return off <= 4 && sameOnCardNorm(x, y);
}
/** Letters that print nothing (a zero-width space, a soft hyphen): a name holding one looks unchanged on screen. */
const INVISIBLE = /\p{Cf}/gu;

/**
 * Whether a name or a song from a person's own lists would tell a stranger what keeps anybody from posing as this person's
 * twin: the second artist on the connection card (the check question, and half of the pair a card needs to mirror theirs
 * beyond doubt), the song that card names and the gifted song (the other check question). Twins share their taste, so a
 * person's own top artists and songs usually hold all three.
 *
 * A secret counts when the whole text, or any run of its words (credits and brackets included, invisible letters left
 * out), is the secret as the two connection cards compare names (`sameOnCard`): a run of one word fewer or more than the
 * secret is compared without its spaces, so a space too many or too few is the slip of one letter it looks like, and a run
 * of as many words in another order counts too ("Musgraves, Kacey"). Not caught: initials ("K. Musgraves"), another
 * script (a transliteration) and letters spaced out one by one. A short secret hides every name that holds it as a word:
 * hidden "Air" also hides "Air Supply". That is more than needed, and accepted, because "Air Supply" could as well be a
 * credit of Air, and hiding too much costs a name in a list, too little a twin.
 */
export function givesAway(e: Pick<StoredEntry, 'claim'>, ...texts: (string | null | undefined)[]): boolean {
  const { link, gift } = e.claim;
  // A secret in its own credited form ("Mamichula (feat. X)") is found by its title alone, which is what `norm` keeps.
  const secrets = [pairSides(link.artists).hidden, link.song?.title, gift.title].map(norm).filter(Boolean).map((k) => {
    const words = k.split(' ');
    return { k, n: words.length, tight: words.join(''), sorted: [...words].sort().join(' ') };
  });
  if (!secrets.length) return false;
  return texts.some((raw) => {
    const t = (raw ?? '').replace(INVISIBLE, '');
    const whole = norm(t);
    if (!whole) return false;
    const forms = [wordsOf(t), whole.split(' ')];
    return secrets.some(({ k, n, tight, sorted }) => close(whole, k) || forms.some((w) => {
      for (let i = 0; i < w.length; i++) {
        let letters = 0;
        for (let m = 1; m <= n + 1 && i + m <= w.length; m++) {
          letters += w[i + m - 1]!.length;
          // `sameOnCard` allows two letters at most: a run that is longer or shorter by more is never joined or sorted.
          if (m < n - 1 || Math.abs(letters - tight.length) > 2) continue;
          const run = w.slice(i, i + m);
          if (close(run.join(''), tight) || (m === n && n > 1 && close([...run].sort().join(' '), sorted))) return true;
        }
      }
      return false;
    }));
  });
}

/**
 * The music of each card as lists show it, worked out once: `givesAway` reads every name, and the people list asks for every
 * listed card several times a request. A card that changes is a new object (the store replaces it, never edits it), so the
 * answer cannot go stale.
 */
const musicKept = new WeakMap<Pick<StoredEntry, 'self' | 'claim'>, { artists: string[]; genres: string[] }>();
export function musicOf(e: Pick<StoredEntry, 'self' | 'claim'>): { artists: string[]; genres: string[] } {
  let kept = musicKept.get(e);
  if (!kept) {
    const { link } = e.claim;
    musicKept.set(e, (kept = {
      // Only the connection artist anyone may see: the hidden one (`pairSides`) is what makes a twin match and must never be learnable from this
      // list, not even as one of the person's own top artists (see `givesAway`).
      artists: (e.self.artists.length ? e.self.artists : [pairSides(link.artists).shown ?? '']).filter((a) => a && !givesAway(e, a)),
      genres: e.self.genres.length ? e.self.genres : link.genre ? [link.genre] : [],
    }));
  }
  return kept;
}

/** How rare a name is among the listed people, from 0 (everybody has it) to 1 (one person has it). */
export type Rarity = (kind: 'artists' | 'genres', name: string) => number;
const flat: Rarity = () => 0;
/** The rarity of artists and genres among these cards: one vote per card and name. */
function rarityOf(crowd: readonly StoredEntry[]): Rarity {
  const votes = { artists: new Map<string, number>(), genres: new Map<string, number>() };
  for (const x of crowd) {
    const m = musicOf(x);
    for (const kind of ['artists', 'genres'] as const) for (const key of new Set(m[kind].map(norm))) if (key) votes[kind].set(key, (votes[kind].get(key) ?? 0) + 1);
  }
  const n = crowd.length;
  return (kind, name) => (n > 1 ? Math.min(1, Math.max(0, 1 - Math.log(Math.max(1, votes[kind].get(norm(name)) ?? 1)) / Math.log(n))) : 0);
}

interface Row { x: StoredEntry; person: Person; /** Their artists, shared ones first. */ ordered: string[]; shared: number }

function compare(u: StoredEntry, x: StoredEntry, pair: string, hellos: Hellos, rare: Rarity = flat): Row {
  const a = u.self, b = x.self, am = musicOf(u), bm = musicOf(x);
  const sharedArtists = common(am.artists, bm.artists), sharedGenres = common(am.genres, bm.genres);
  const ga = geo(a.place), gb = geo(b.place);
  const why: Record<PeopleReason, boolean> = {
    artists: sharedArtists.length > 0,
    genres: sharedGenres.length > 0,
    city: Boolean(ga && gb && km(ga, gb) <= CITY_KM),
    country: Boolean(a.country && a.country === b.country),
    age: a.age != null && b.age != null && Math.abs(a.age - b.age) <= AGE_GAP,
    sign: Boolean(a.sign && a.sign === b.sign),
    listen: Boolean(a.listen && a.listen === b.listen),
    joined: Boolean(a.joined && a.joined.y === b.joined?.y),
  };
  const points: Record<PeopleReason, number> = {
    ...Object.fromEntries(ORDER.map((r) => [r, why[r] ? POINTS[r] : 0])) as Record<PeopleReason, number>,
    artists: sharedArtists.reduce((sum, n) => sum + POINTS.artists + RARE_BONUS.artists * rare('artists', n), 0),
    genres: sharedGenres.reduce((sum, n) => sum + POINTS.genres + RARE_BONUS.genres * rare('genres', n), 0),
  };
  // Strongest reason first. A reason that is only named (sign, listening time) has no points: it keeps its place in ORDER.
  const reasons = ORDER.filter((r) => why[r]).sort((p, q) => points[q] - points[p]); // stable: ties keep ORDER
  const theirs = uniq(bm.artists), isShared = (n: string): boolean => sharedArtists.some((s) => same(n, s));
  const ordered = [...theirs.filter(isShared), ...theirs.filter((n) => !isShared(n))];
  const me = hellos.get(`${pair}|${u.id}`) === 1, them = hellos.get(`${pair}|${x.id}`) === 1;
  return {
    x, ordered, shared: theirs.filter(isShared).length,
    person: {
      pair, alias: tidyName(x.alias), age: b.age, country: b.country, place: tidyPlace(b.place?.label), sign: b.sign, listen: b.listen,
      artists: ordered.slice(0, 5), artistsShared: Math.min(theirs.filter(isShared).length, 5),
      sharedArtists, sharedGenres, reasons,
      score: Math.round(ORDER.reduce((sum, r) => sum + points[r], 0) * 100) / 100,
      hi: { me, them },
      photo: null, // filled in by the API, which reads photos only for the people listed
    },
  };
}

/** Whether a person has anything to show: a name or at least one fact the list displays. Otherwise the screen would say "Someone" and nothing else. */
const shows = (p: Person): boolean => Boolean(p.alias || p.place || p.country || p.age != null || p.sign || p.listen || p.artists.length || p.sharedGenres.length);

const FILTER: Record<NonNullable<PeopleQuery['by']>, (p: Person) => boolean> = {
  all: () => true,
  music: (p) => p.sharedArtists.length > 0 || p.sharedGenres.length > 0,
  country: (p) => p.reasons.includes('country'),
  age: (p) => p.reasons.includes('age'),
  sign: (p) => p.reasons.includes('sign'),
  listen: (p) => p.reasons.includes('listen'),
};

/**
 * Whether `x` is listed for `u`: both switched on (`u` need not be with `anyViewer`), not a twin pair unless `x` said hi,
 * and neither hid the other. The one rule behind the list, hellos and profiles. A hello stays answerable where `u`'s twin
 * search holds the pair: `x` cannot be told that it does (whether it does turns on both cards' hidden artist), so `x` may
 * say hi, and a hello nobody could see or answer would wait forever.
 */
export function listed(u: StoredEntry, x: StoredEntry, hellos: Hellos, twinPairs: ReadonlySet<string>, anyViewer = false): boolean {
  const pair = pairKey(u.id, x.id), hi = hellos.get(`${pair}|${x.id}`);
  return x.id !== u.id && (anyViewer || u.visible === true) && x.visible === true && (!twinPairs.has(pair) || hi === 1)
    && hellos.get(`${pair}|${u.id}`) !== 0 && hi !== 0;
}

/** A distance as a profile shows it: under 10 km is 0, then steps of 10 km up to 100, of 50 up to 1,000, of 100 above. */
export function roundKm(d: number): number {
  if (d < 10) return 0;
  const step = d < 100 ? 10 : d < 1000 ? 50 : 100;
  return Math.max(10, Math.round(d / step) * step);
}

/**
 * The twin card for a profile: the connection artist anyone may see (`pairSides`) and nothing else, or null when the card names none. Never the
 * twin's own facts: put next to the person's own facts, which the profile shows, they are both halves of a card that
 * mirrors theirs. That artist is no secret: the card's own invitations show it, and the person's top artists hold it.
 */
export function twinSummary(c: ClaimCard): TwinSummary | null {
  const artist = pairSides(c.link.artists).shown;
  return artist ? { artist } : null;
}

/** The profile of `x` as `u` sees it, or null when `x` is not listed for `u`. `x` itself with `u === x`: how others see it. */
export function profileFor(u: StoredEntry, x: StoredEntry, hellos: Hellos, twinPairs: ReadonlySet<string>, fits = false): PersonProfile | null {
  const own = u.id === x.id;
  if (own ? x.visible !== true : !listed(u, x, hellos, twinPairs)) return null;
  // Seen by someone who shares nothing: one's own profile shows exactly what others see, without "in common".
  const viewer: StoredEntry = own ? { ...u, id: '', self: { ...u.self, artists: [], genres: [], songs: [], place: null, country: null, age: null, sign: null, listen: null, joined: null }, claim: { ...u.claim, link: { ...u.claim.link, artists: [], genre: null } } } : u;
  const { person, ordered, shared } = compare(viewer, x, own ? '' : pairKey(u.id, x.id), hellos);
  const songs = x.self.songs.filter((s) => !givesAway(x, s.title, s.artist)).slice(0, 10).map((s) => ({ ...s, shared: viewer.self.songs.some((m) => same(m.title, s.title) && (!m.artist || !s.artist || same(m.artist, s.artist))) }));
  const a = geo(viewer.self.place), b = geo(x.self.place);
  return {
    ...person, artists: ordered.slice(0, 10), artistsShared: Math.min(shared, 10), bio: x.bio ?? null, genres: uniq(musicOf(x).genres), joined: x.self.joined, songs,
    // Only for someone whose card names a place: for a card with coordinates alone, a viewer who moves their own place can read the distance
    // back as a search for the coordinates, and nothing else of that card says where the person is.
    distance: a && b && tidyPlace(x.self.place?.label) ? roundKm(km(a, b)) : null, twin: twinSummary(x.claim), twinFits: !own && fits,
  };
}

/**
 * The people list for `u`. `twinPairs`: pairs the twin search shows or has ruled out; they stay out of this list.
 * The query is trusted here: the API validates it.
 */
export function peopleFor(u: StoredEntry, entries: readonly StoredEntry[], hellos: Hellos, twinPairs: ReadonlySet<string>, query: PeopleQuery): PeopleResponse {
  const rows: Row[] = [];
  const countries = new Set<string>();
  const crowd = entries.filter((x) => x.id !== u.id && listed(u, x, hellos, twinPairs, true));
  const rare = rarityOf(crowd);
  for (const x of crowd) {
    const row = compare(u, x, pairKey(u.id, x.id), hellos, rare);
    if (!shows(row.person) && !row.person.hi.them) continue; // someone who said hi stays listed
    if (x.self.country) countries.add(x.self.country);
    rows.push(row);
  }
  if (u.visible !== true) return { visible: false, total: rows.filter((r) => r.person.reasons.length > 0).length, hi: 0, people: [], countries: [], teaser: teaserOf(rows) };

  // Everyone who is listed shows, the ones who share most first. The search text is compared as text, never as a pattern.
  const q = norm(query.q), country = query.country ?? null;
  const hit = (x: StoredEntry): boolean => !q || [...musicOf(x).artists, ...musicOf(x).genres, x.self.place?.label ?? ''].some((s) => norm(s).includes(q));
  const keep = FILTER[query.by ?? 'all'];
  const found = rows
    .filter(({ x, person }) => keep(person) && hit(x) && (!country || x.self.country === country))
    .map((r) => r.person)
    .sort((a, b) => b.score - a.score || Number(b.hi.them) - Number(a.hi.them) || (a.pair < b.pair ? -1 : 1));
  const offset = query.offset ?? 0;
  const hi = rows.filter((r) => r.person.hi.them && !r.person.hi.me).length;
  if (query.rows) return { visible: true, total: found.length, hi, people: [], countries: [], groups: groupsOf(u, found) };
  return { visible: true, total: found.length, hi, people: found.slice(offset, offset + PAGE), countries: [...countries].sort() };
}

/**
 * What a card says about its person in the list without comparing it with anybody: a name or a fact the list displays.
 * Cached per card, because the answer never depends on who looks (`compare` and `shows` give the rest, the shared genres).
 */
const showsAlone = new WeakMap<StoredEntry, boolean>();
function aloneShows(x: StoredEntry): boolean {
  let v = showsAlone.get(x);
  if (v === undefined) {
    const s = x.self;
    showsAlone.set(x, (v = Boolean(tidyName(x.alias) || tidyPlace(s.place?.label) || s.country || s.age != null || s.sign || s.listen || uniq(musicOf(x).artists).length)));
  }
  return v;
}

/** The cards that are listed at all (they switched it on), for the counts of everyone's list: built once per change of the cards. */
export interface PeoplePool {
  /** Everyone who is listed, in the order of the cards. */
  listed: StoredEntry[];
  /** How many of them show without being compared with anybody (see `aloneShows`). */
  alone: number;
  /** Those who do not: they show only by a genre they share with the viewer, or by having said hi. */
  loose: StoredEntry[];
  /** For viewers who are not listed themselves: how many of the listed people share anything with them, by viewer. The card is kept to be sure it is still the one counted. */
  shared: Map<string, { u: StoredEntry; count: number }>;
}
/** How many viewers' counts one pool keeps. */
const KEPT_COUNTS = 20_000;
export function peoplePool(entries: Iterable<StoredEntry>): PeoplePool {
  const pool: PeoplePool = { listed: [], alone: 0, loose: [], shared: new Map() };
  for (const x of entries) {
    if (x.visible !== true) continue;
    pool.listed.push(x);
    if (aloneShows(x)) pool.alone++; else pool.loose.push(x);
  }
  return pool;
}

/**
 * `visible`, `total` and `hi` of `peopleFor(u, entries, hellos, twinPairs, {})`, without building the list: what the
 * page asks for every time it looks at the card. `sharing` may name the cards that could share an artist or a genre with
 * `u` (more is fine, fewer is not): it only saves comparing the others.
 */
export function peopleCounts(
  u: StoredEntry, byId: ReadonlyMap<string, StoredEntry>, pool: PeoplePool, hellos: Hellos, twinPairs: ReadonlySet<string>,
  sharing?: () => ReadonlySet<StoredEntry>,
): { visible: boolean; total: number; hi: number } {
  // Who is out for this viewer (a twin pair, or one of the two hid the other) and who said hi: both lists are short.
  const out = new Set<string>(), said = new Set<string>();
  const partner = (pair: string): string | null => { const ids = pair.split(':'); const x = ids.length === 2 ? ids.find((id) => id !== u.id) : undefined; return x !== undefined && ids.includes(u.id) && pairKey(u.id, x) === pair ? x : null; };
  for (const [key, state] of hellos) {
    const [pair = '', person = ''] = key.split('|'), x = partner(pair);
    if (!x) continue;
    if (state === 0) out.add(x);
    else if (person === x) said.add(x);
  }
  // A twin pair is out of the list, unless the other one said hi (see `listed`).
  for (const pair of twinPairs) { const x = partner(pair); if (x && !said.has(x)) out.add(x); }
  const isListed = (x: StoredEntry | undefined): x is StoredEntry => x !== undefined && x.visible === true && x.id !== u.id && !out.has(x.id);
  const um = musicOf(u), mineArtists = uniq(um.artists), mineGenres = uniq(um.genres);
  const meets = (mine: readonly string[], theirs: readonly string[]): boolean => mine.some((a) => theirs.some((b) => same(a, b)));
  const shareGenre = (x: StoredEntry): boolean => meets(mineGenres, musicOf(x).genres);
  if (u.visible === true) {
    // Everyone who shows, except the people who are out; whoever said hi stays listed. `hi`: those who still wait for an answer.
    let total = pool.alone, hi = 0;
    for (const id of out) { const x = byId.get(id); if (x && x.visible === true && x.id !== u.id && aloneShows(x)) total--; }
    const own = byId.get(u.id);
    if (own?.visible === true && aloneShows(own)) total--; // the viewer's own card is in the pool
    for (const x of pool.loose) if (isListed(x) && (said.has(x.id) || shareGenre(x))) total++;
    for (const id of said) if (isListed(byId.get(id)) && hellos.get(`${pairKey(u.id, id)}|${u.id}`) !== 1) hi++;
    return { visible: true, total, hi };
  }
  // Not listed oneself: the people who share anything with the viewer, as a number.
  const a = u.self, ga = geo(a.place);
  const anyShared = (x: StoredEntry, near?: ReadonlySet<StoredEntry>): boolean => {
    const b = x.self;
    if ((a.country && a.country === b.country) || (a.sign && a.sign === b.sign) || (a.listen && a.listen === b.listen)
      || (a.age != null && b.age != null && Math.abs(a.age - b.age) <= AGE_GAP) || (a.joined && a.joined.y === b.joined?.y)) return true;
    if (ga) { const gb = geo(b.place); if (gb !== null && Math.abs(ga.lat - gb.lat) <= CITY_LAT && km(ga, gb) <= CITY_KM) return true; }
    return (!near || near.has(x)) && (meets(mineArtists, musicOf(x).artists) || shareGenre(x));
  };
  const counts = (x: StoredEntry, near?: ReadonlySet<StoredEntry>): boolean => anyShared(x, near) && (aloneShows(x) || shareGenre(x));
  // The count over everyone listed is the long part and moves only with the cards: kept, and then corrected for the few
  // who are out and the few who said hi (they show without sharing a genre).
  let kept = pool.shared.get(u.id);
  if (kept?.u !== u) {
    const near = sharing?.();
    let count = 0;
    for (const x of pool.listed) if (x.id !== u.id && counts(x, near)) count++;
    if (pool.shared.size >= KEPT_COUNTS) pool.shared.clear();
    pool.shared.set(u.id, (kept = { u, count }));
  }
  let total = kept.count;
  for (const id of out) { const x = byId.get(id); if (x && x.visible === true && x.id !== u.id && counts(x)) total--; }
  for (const id of said) { const x = byId.get(id); if (isListed(x) && !counts(x) && anyShared(x)) total++; }
  return { visible: false, total, hi: 0 };
}

const TEASER = 3;
/** Someone who is not listed yet gets a first look: up to three people who share artists, with name, photo and those artists. Nothing else. */
function teaserOf(rows: readonly Row[]): Person[] {
  return rows
    .filter((r) => r.person.sharedArtists.length > 0)
    .sort((p, q) => q.person.score - p.person.score || (p.person.pair < q.person.pair ? -1 : 1))
    .slice(0, TEASER)
    .map(({ person: p, ordered }) => ({
      pair: p.pair, alias: p.alias, age: null, country: null, place: null, sign: null, listen: null,
      artists: ordered.slice(0, p.artistsShared), artistsShared: p.artistsShared, sharedArtists: p.sharedArtists.slice(0, 3), sharedGenres: [],
      // No score: it weighs how rare each shared artist is among the listed, so for someone who did not opt in it could be
      // turned back into how many listed people have an artist. The order above is all the teaser says.
      reasons: [], score: 0, hi: { me: false, them: false }, photo: null,
    }));
}

const ROW_SIZE = 12, ARTIST_ROWS = 3;
const BY_REASON: [Exclude<GroupKind, 'hi' | 'artist'>, PeopleReason][] = [['city', 'city'], ['country', 'country'], ['age', 'age'], ['sign', 'sign'], ['listen', 'listen']];
/**
 * The people as rows that name why they are there: whoever said hi first, then the artists most people share with the
 * viewer, then the city, country, age, star sign and listening time. Whoever said hi shows only in the first row, and
 * among the artist rows each person shows once. `found` is already ordered by what they share.
 */
export function groupsOf(u: StoredEntry, found: readonly Person[]): PeopleGroup[] {
  const groups: PeopleGroup[] = [];
  const said = found.filter((p) => p.hi.them && !p.hi.me), saidPairs = new Set(said.map((p) => p.pair));
  const rest = found.filter((p) => !saidPairs.has(p.pair));
  const add = (kind: GroupKind, members: readonly Person[], artist?: string): void => {
    if (members.length) groups.push({ kind, ...(artist ? { artist } : {}), people: members.slice(0, ROW_SIZE) });
  };
  add('hi', said);
  const artists = uniq(musicOf(u).artists)
    .map((name, order) => ({ name, order, members: rest.filter((p) => p.sharedArtists.some((s) => same(s, name))) }))
    .filter((a) => a.members.length > 0)
    .sort((a, b) => b.members.length - a.members.length || a.order - b.order);
  const placed = new Set<string>();
  let artistRows = 0;
  for (const a of artists) {
    const members = a.members.filter((p) => !placed.has(p.pair));
    if (!members.length) continue;
    for (const p of members.slice(0, ROW_SIZE)) placed.add(p.pair);
    add('artist', members, a.name);
    if (++artistRows === ARTIST_ROWS) break;
  }
  for (const [kind, reason] of BY_REASON) add(kind, rest.filter((p) => p.reasons.includes(reason) && (kind !== 'country' || !p.reasons.includes('city'))));
  return groups;
}
