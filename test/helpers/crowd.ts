// Invented populations for the matching tests and the load measurements. Two kinds:
//  - small and crowded: few cities, few artists, typos, missing fields, blocked pairs, so that every rule of the matcher
//    meets cards that agree with it and cards that only almost do (the reference test needs that to catch a pruning
//    rule that is too tight);
//  - large and realistic: hundreds of cities that repeat their coordinates, a long tail of artists, mostly sparse cards.
import type { StoredEntry } from '../../src/domain/types.ts';
import { LISTEN_TIMES, SIGNS } from '../../src/domain/types.ts';
import { normalizeEntry, ValidationError } from '../../src/server/entry.ts';
import { pairKey } from '../../src/domain/match.ts';
import type { Verdict } from '../../src/domain/match.ts';

/** A small deterministic random source (mulberry32). */
export function random(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface Shape {
  /** How many cards. */
  n: number;
  seed: number;
  /** How many different cities (each with its own coordinates, shared by every card that names it). */
  cities: number;
  /** How many different artists, songs and genres exist. */
  artists: number;
  songs: number;
  genres: number;
  /** Share of cards that say nothing about their own music, and of cards that give only the connection card's artists. */
  bare: number;
  /** Chance that a name is written with a slip (a letter more or less, another case, an accent). */
  slip: number;
  /** Cards that are planted as twins of each other, as a share of all cards. */
  twins: number;
  /** Pairs that blocked, confirmed or rejected each other, as a share of all cards. */
  verdicts: number;
}

export const CROWDED: Shape = { n: 120, seed: 1, cities: 5, artists: 12, songs: 8, genres: 4, bare: 0.4, slip: 0.12, twins: 0.2, verdicts: 0.05 };
export const REALISTIC: Shape = { n: 2000, seed: 7, cities: 400, artists: 6000, songs: 4000, genres: 40, bare: 0.55, slip: 0.04, twins: 0.02, verdicts: 0.002 };

const CONSONANTS = 'bcdfghjklmnprstvwz', VOWELS = 'aeiouy';

export interface Crowd { list: StoredEntry[]; verdicts: Map<string, Verdict> }

export function crowd(shape: Shape): Crowd {
  const rnd = random(shape.seed);
  const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
  const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
  const chance = (p: number): boolean => rnd() < p;
  const word = (): string => {
    let s = '';
    for (let i = int(2, 5); i > 0; i--) s += pick([...CONSONANTS]) + pick([...VOWELS]) + (chance(0.3) ? pick([...CONSONANTS]) : '');
    return s[0]?.toUpperCase() + s.slice(1);
  };
  const names = (count: number): string[] => Array.from({ length: count }, (_, i) => `${word()}${i % 7 === 0 ? ` ${word()}` : ''}`);
  const artists = names(shape.artists), songs = names(shape.songs), genres = Array.from({ length: shape.genres }, (_, i) => (i % 3 === 0 ? `${word()} pop` : word().toLowerCase()));
  // A heavy head: a few names appear on a great many cards.
  const head = <T>(a: readonly T[]): T => a[Math.min(a.length - 1, Math.floor(a.length ** rnd() - 1))] as T;
  const slipped = (s: string): string => {
    if (!chance(shape.slip)) return s;
    const i = int(0, s.length - 1);
    switch (int(0, 5)) {
      case 0: return s.slice(0, i) + s.slice(i + 1); // a letter missing
      case 1: return s.slice(0, i) + pick([...CONSONANTS, ...VOWELS]) + s.slice(i); // a letter too many
      case 2: return s.slice(0, i) + pick([...CONSONANTS, ...VOWELS]) + s.slice(i + 1); // another letter
      case 3: return s.toUpperCase();
      case 4: return `The ${s}`;
      default: return `${s} (feat. ${pick(artists)})`;
    }
  };
  const countries = Array.from({ length: Math.max(2, Math.ceil(shape.cities / 4)) }, (_, i) => `${String.fromCharCode(65 + (i % 26))}${String.fromCharCode(65 + (Math.floor(i / 26) % 26))}`);
  const cityList = Array.from({ length: shape.cities }, (_, i) => ({ country: countries[i % countries.length] as string, label: `City ${i}`, lat: Math.round((rnd() * 140 - 70) * 10) / 10, lon: Math.round((rnd() * 340 - 170) * 10) / 10 }));
  // A few cities lie close together, as they do in Europe: the distance bands then matter.
  for (let i = 1; i < cityList.length; i += 5) { const c = cityList[i] as (typeof cityList)[number], b = cityList[i - 1] as (typeof cityList)[number]; c.lat = Math.round((b.lat + (rnd() - 0.5) * 3) * 10) / 10; c.lon = Math.round((b.lon + (rnd() - 0.5) * 3) * 10) / 10; c.country = b.country; }
  const cityOf = (): (typeof cityList)[number] => pick(cityList);
  const place = (c: (typeof cityList)[number]): { label: string; lat: number; lon: number } => ({ label: c.label, lat: c.lat, lon: c.lon });

  interface Facts { country: string; city: (typeof cityList)[number]; age: number; sign: string; listen: string; joined: { y: number; m: number } }
  const facts = (): Facts => { const city = cityOf(); return { country: city.country, city, age: int(18, 26), sign: pick(SIGNS), listen: pick(LISTEN_TIMES), joined: { y: int(2016, 2022), m: int(1, 12) } }; };
  const maybe = <T>(p: number, v: T): T | null => (chance(p) ? v : null);

  const cards: StoredEntry[] = [];
  const add = (self: object, claim: object, extra: object = {}): void => {
    try {
      const entry = normalizeEntry({ consent: { adult: true, store: true }, email: maybe(0.1, `p${cards.length}@example.org`), visible: chance(0.5), alias: maybe(0.7, `Pat${cards.length}`), self, claim, ...extra });
      cards.push({ ...entry, id: `c${String(cards.length).padStart(5, '0')}` });
    } catch (e) { if (!(e instanceof ValidationError)) throw e; }
  };
  const selfOf = (f: Facts, music: { artists: string[]; genres: string[]; songs: string[] } | null): object => {
    const sparse = chance(shape.bare) ? 'quick' : chance(0.3) ? 'few' : 'full';
    const base: Record<string, unknown> = { country: maybe(0.95, f.country), age: maybe(0.9, f.age) };
    if (sparse !== 'quick') Object.assign(base, { place: maybe(0.8, place(f.city)), sign: maybe(0.8, f.sign), listen: maybe(0.8, f.listen), joined: maybe(0.8, f.joined) });
    if (sparse === 'full' && music) Object.assign(base, { artists: music.artists.map(slipped), genres: music.genres.map(slipped), songs: music.songs });
    return base;
  };
  // What a twin's Wrapped says: the other person's basics (some fields missing, some wrong), the connection card, the gift.
  const claimOf = (f: Facts, link: { artists: string[]; shared: number; genre: string | null; song: { title: string; artist: string } | null }, wrong: number): object => {
    const w = (): boolean => chance(wrong);
    const city = w() ? cityOf() : f.city;
    return {
      country: maybe(0.9, w() ? city.country : f.country), place: maybe(0.85, place(city)), age: maybe(0.9, w() ? int(18, 26) : f.age), sign: maybe(0.85, w() ? pick(SIGNS) : f.sign),
      listen: maybe(0.8, w() ? pick(LISTEN_TIMES) : f.listen), joined: maybe(0.8, w() ? { y: int(2016, 2022), m: int(1, 12) } : f.joined),
      link: { artists: link.artists.slice(0, chance(0.1) ? 1 : 2).map(slipped), shared: maybe(0.8, link.shared), genre: maybe(0.7, link.genre ? slipped(link.genre) : null), song: maybe(0.5, link.song) },
      gift: chance(0.6) ? { title: pick(songs), artist: head(artists), plays: int(1, 99) } : {},
    };
  };
  const linkOf = (): { artists: string[]; shared: number; genre: string | null; song: { title: string; artist: string } | null } => {
    const a = head(artists);
    let b = head(artists);
    if (b === a) b = pick(artists);
    return { artists: [a, b], shared: int(2, 30), genre: pick(genres), song: { title: pick(songs), artist: head(artists) } };
  };
  const music = (): { artists: string[]; genres: string[]; songs: string[] } => ({ artists: Array.from({ length: int(2, 7) }, () => head(artists)), genres: Array.from({ length: int(1, 3) }, () => pick(genres)), songs: Array.from({ length: int(0, 3) }, () => `${pick(songs)} - ${head(artists)}`) });

  const planted = Math.floor((shape.n * shape.twins) / 2);
  const kinds = ['mutual', 'oneway', 'noisy'] as const;
  for (let i = 0; i < planted; i++) {
    const a = facts(), b = facts(), link = linkOf(), kind = pick(kinds);
    const ma = music(), mb = music();
    // Both own lists hold the connection artists with some probability: the person has them in their top list.
    if (chance(0.7)) { ma.artists.push(...link.artists); mb.artists.push(...link.artists); }
    const noise = kind === 'noisy' ? 0.3 : 0.05;
    add(selfOf(a, ma), claimOf(b, link, noise));
    add(selfOf(b, mb), kind === 'oneway' ? claimOf(facts(), linkOf(), 0.05) : claimOf(a, link, noise));
  }
  while (cards.length < shape.n) { const f = facts(); add(selfOf(f, music()), claimOf(facts(), linkOf(), 0.05)); }

  const verdicts = new Map<string, Verdict>();
  const noted = Math.floor(shape.n * shape.verdicts);
  for (let i = 0; i < noted && cards.length > 2; i++) {
    const a = pick(cards), b = pick(cards);
    if (a.id === b.id) continue;
    const pair = pairKey(a.id, b.id), roll = rnd();
    if (roll < 0.4) verdicts.set(`${pair}|${a.id}`, { confirm: 0, share: 0 });
    else { verdicts.set(`${pair}|${a.id}`, { confirm: 1, share: chance(0.7) ? 1 : 0 }); if (chance(0.6)) verdicts.set(`${pair}|${b.id}`, { confirm: chance(0.85) ? 1 : 0, share: chance(0.7) ? 1 : 0 }); }
  }
  // Order is part of the input: the matcher breaks ties by it. Shuffle once so planted pairs are not neighbours.
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [cards[i], cards[j]] = [cards[j] as StoredEntry, cards[i] as StoredEntry]; }
  return { list: cards, verdicts };
}
