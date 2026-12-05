// People like you: everyone who opted in and shares something with a card, ranked by what they share.
// Both directions: only people who are listed themselves see the list.
import { km, norm, pairKey, same } from './match.ts';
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

export function musicOf(e: Pick<StoredEntry, 'self' | 'claim'>): { artists: string[]; genres: string[] } {
  const { link } = e.claim;
  return {
    // Only the first artist: profiles show it anyway (see `twinSummary`), while the second one is what makes a twin
    // match and must never be learnable from this list.
    artists: e.self.artists.length ? e.self.artists : link.artists.slice(0, 1),
    genres: e.self.genres.length ? e.self.genres : link.genre ? [link.genre] : [],
  };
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
    country: c.country, place: tidyPlace(c.place?.label), age: c.age, sign: c.sign, listen: c.listen, joined: c.joined,
    artist: c.link.artists[0] ?? null, shared: c.link.shared, genre: c.link.genre, song: c.link.song,
    gift: c.gift.title ? { title: c.gift.title, artist: c.gift.artist, plays: c.gift.plays } : null,
  };
  return Object.values(t).some((v) => v != null) ? t : null;
}

/** The profile of `x` as `u` sees it, or null when `x` is not listed for `u`. `x` itself with `u === x`: how others see it. */
export function profileFor(u: StoredEntry, x: StoredEntry, hellos: Hellos, twinPairs: ReadonlySet<string>, fits = false): PersonProfile | null {
  const own = u.id === x.id;
  if (own ? x.visible !== true : !listed(u, x, hellos, twinPairs)) return null;
  // Seen by someone who shares nothing: one's own profile shows exactly what others see, without "in common".
  const viewer: StoredEntry = own ? { ...u, id: '', self: { ...u.self, artists: [], genres: [], songs: [], place: null, country: null, age: null, sign: null, listen: null, joined: null }, claim: { ...u.claim, link: { ...u.claim.link, artists: [], genre: null } } } : u;
  const { person, ordered, shared } = compare(viewer, x, own ? '' : pairKey(u.id, x.id), hellos);
  const songs = x.self.songs.slice(0, 10).map((s) => ({ ...s, shared: viewer.self.songs.some((m) => same(m.title, s.title) && (!m.artist || !s.artist || same(m.artist, s.artist))) }));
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
