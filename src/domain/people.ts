// People like you: everyone who opted in and shares something with a card, ranked by what they share.
// Both directions: only people who are listed themselves see the list.
import { km, norm, pairKey, same } from './match.ts';
import type { ClaimCard, PeopleQuery, PeopleReason, PeopleResponse, Person, PersonProfile, StoredEntry, TwinSummary } from './types.ts';

export const PAGE = 20;
export const MAX_OFFSET = 200;
export const MAX_QUERY = 80;
/** 0: hidden for good, 1: said hi. */
export type HelloState = 0 | 1;
/** Key `${pair}|${personId}`, like verdicts. */
export type Hellos = ReadonlyMap<string, HelloState>;

const POINTS: Record<PeopleReason, number> = { artists: 3, genres: 2, city: 3, country: 2, age: 1, sign: 1, listen: 1, joined: 1 };
const ORDER = Object.keys(POINTS) as PeopleReason[];
const CITY_KM = 40;
const AGE_GAP = 2;

const uniq = (names: readonly string[]): string[] => names.filter((a, i) => names.findIndex((b) => same(a, b)) === i);
/** The viewer's names (in their spelling) that the other list also has. */
const common = (mine: readonly string[], theirs: readonly string[]): string[] => uniq(mine).filter((a) => theirs.some((b) => same(a, b)));
const geo = (p: StoredEntry['self']['place']) => (p?.lat != null && p.lon != null ? { lat: p.lat, lon: p.lon } : null);

interface Row { x: StoredEntry; person: Person; /** Their artists, shared ones first. */ ordered: string[]; shared: number }

function compare(u: StoredEntry, x: StoredEntry, pair: string, hellos: Hellos): Row {
  const a = u.self, b = x.self;
  const sharedArtists = common(a.artists, b.artists), sharedGenres = common(a.genres, b.genres);
  const ga = geo(a.place), gb = geo(b.place);
  const why: Record<PeopleReason, number> = {
    artists: sharedArtists.length * POINTS.artists,
    genres: sharedGenres.length * POINTS.genres,
    city: ga && gb && km(ga, gb) <= CITY_KM ? POINTS.city : 0,
    country: a.country && a.country === b.country ? POINTS.country : 0,
    age: a.age != null && b.age != null && Math.abs(a.age - b.age) <= AGE_GAP ? POINTS.age : 0,
    sign: a.sign && a.sign === b.sign ? POINTS.sign : 0,
    listen: a.listen && a.listen === b.listen ? POINTS.listen : 0,
    joined: a.joined && a.joined.y === b.joined?.y ? POINTS.joined : 0,
  };
  const reasons = ORDER.filter((r) => why[r] > 0).sort((p, q) => why[q] - why[p]); // stable: ties keep ORDER
  const theirs = uniq(b.artists), isShared = (n: string): boolean => sharedArtists.some((s) => same(n, s));
  const ordered = [...theirs.filter(isShared), ...theirs.filter((n) => !isShared(n))];
  const me = hellos.get(`${pair}|${u.id}`) === 1, them = hellos.get(`${pair}|${x.id}`) === 1;
  return {
    x, ordered, shared: theirs.filter(isShared).length,
    person: {
      pair, alias: x.alias, age: b.age, country: b.country, place: b.place?.label ?? null, sign: b.sign, listen: b.listen,
      artists: ordered.slice(0, 5), artistsShared: Math.min(theirs.filter(isShared).length, 5),
      sharedArtists, sharedGenres, reasons,
      score: ORDER.reduce((sum, r) => sum + why[r], 0),
      hi: { me, them },
      contact: me && them && x.contact ? x.contact : null,
      photo: null, // filled in by the API, which reads photos only for the people listed
    },
  };
}

const FILTER: Record<NonNullable<PeopleQuery['by']>, (p: Person) => boolean> = {
  all: () => true,
  music: (p) => p.sharedArtists.length > 0 || p.sharedGenres.length > 0,
  country: (p) => p.reasons.includes('country'),
  age: (p) => p.reasons.includes('age'),
  sign: (p) => p.reasons.includes('sign'),
  listen: (p) => p.reasons.includes('listen'),
};

/**
 * Whether `x` is listed for `u`: both switched on (`u` need not be with `anyViewer`), not a twin pair, and neither hid
 * the other. The one rule behind the list, hellos and profiles.
 */
export function listed(u: StoredEntry, x: StoredEntry, hellos: Hellos, twinPairs: ReadonlySet<string>, anyViewer = false): boolean {
  const pair = pairKey(u.id, x.id);
  return x.id !== u.id && (anyViewer || u.visible === true) && x.visible === true && !twinPairs.has(pair)
    && hellos.get(`${pair}|${u.id}`) !== 0 && hellos.get(`${pair}|${x.id}`) !== 0;
}

/** A distance as a profile shows it: under 10 km is 0, then steps of 10 km up to 100, of 50 up to 1,000, of 100 above. */
export function roundKm(d: number): number {
  if (d < 10) return 0;
  const step = d < 100 ? 10 : d < 1000 ? 50 : 100;
  return Math.max(10, Math.round(d / step) * step);
}

/** The twin card for a profile: never the second connection artist. Null when the card says none of this. */
export function twinSummary(c: ClaimCard): TwinSummary | null {
  const t: TwinSummary = {
    country: c.country, place: c.place?.label ?? null, age: c.age, sign: c.sign, listen: c.listen, joined: c.joined,
    artist: c.link.artists[0] ?? null, shared: c.link.shared, genre: c.link.genre, song: c.link.song,
    gift: c.gift.title ? { title: c.gift.title, artist: c.gift.artist, plays: c.gift.plays } : null,
  };
  return Object.values(t).some((v) => v != null) ? t : null;
}

/** The profile of `x` as `u` sees it, or null when `x` is not listed for `u`. `x` itself with `u === x`: how others see it. */
export function profileFor(u: StoredEntry, x: StoredEntry, hellos: Hellos, twinPairs: ReadonlySet<string>): PersonProfile | null {
  const own = u.id === x.id;
  if (own ? x.visible !== true : !listed(u, x, hellos, twinPairs)) return null;
  // Seen by someone who shares nothing: one's own profile shows exactly what others see, without "in common".
  const viewer: StoredEntry = own ? { ...u, id: '', self: { ...u.self, artists: [], genres: [], songs: [], place: null, country: null, age: null, sign: null, listen: null, joined: null } } : u;
  const { person, ordered, shared } = compare(viewer, x, own ? '' : pairKey(u.id, x.id), hellos);
  const songs = x.self.songs.slice(0, 10).map((s) => ({ ...s, shared: viewer.self.songs.some((m) => same(m.title, s.title) && (!m.artist || !s.artist || same(m.artist, s.artist))) }));
  const a = geo(viewer.self.place), b = geo(x.self.place);
  return {
    ...person, artists: ordered.slice(0, 10), artistsShared: Math.min(shared, 10), bio: x.bio ?? null, genres: uniq(x.self.genres), joined: x.self.joined, songs,
    distance: a && b ? roundKm(km(a, b)) : null, twin: twinSummary(x.claim),
  };
}

/**
 * The people list for `u`. `twinPairs`: pairs the twin search shows or has ruled out; they stay out of this list.
 * The query is trusted here: the API validates it.
 */
export function peopleFor(u: StoredEntry, entries: readonly StoredEntry[], hellos: Hellos, twinPairs: ReadonlySet<string>, query: PeopleQuery): PeopleResponse {
  const rows: Row[] = [];
  const countries = new Set<string>();
  for (const x of entries) {
    if (x.id === u.id || !listed(u, x, hellos, twinPairs, true)) continue;
    const pair = pairKey(u.id, x.id);
    if (x.self.country) countries.add(x.self.country);
    rows.push(compare(u, x, pair, hellos));
  }
  if (u.visible !== true) return { visible: false, total: rows.filter((r) => r.person.score > 0).length, hi: 0, people: [], countries: [] };

  // A search (text or country) also finds people who share nothing, and whoever said hi stays listed for the person
  // they said it to. The text is compared as text, never as a pattern.
  const q = norm(query.q), country = query.country ?? null;
  const hit = (x: StoredEntry): boolean => !q || [...x.self.artists, ...x.self.genres, x.self.place?.label ?? ''].some((s) => norm(s).includes(q));
  const keep = FILTER[query.by ?? 'all'];
  const found = rows
    .filter(({ x, person }) => (q || country || person.score > 0 || person.hi.them) && keep(person) && hit(x) && (!country || x.self.country === country))
    .map((r) => r.person)
    .sort((a, b) => b.score - a.score || Number(b.hi.them) - Number(a.hi.them) || (a.pair < b.pair ? -1 : 1));
  const offset = query.offset ?? 0;
  const hi = rows.filter((r) => r.person.hi.them && !r.person.hi.me).length;
  return { visible: true, total: found.length, hi, people: found.slice(offset, offset + PAGE), countries: [...countries].sort() };
}
