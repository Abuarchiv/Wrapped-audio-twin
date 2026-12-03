// The public state of the search: totals only, so that no single card can be read from them. A country is named
// from three cards on, an artist or genre from five (they are typed freely), star sign, listening time and age only
// for a crowd of ten.
// ponytail: one pass over all cards per request, behind the CDN's five minutes. Keep running totals if that ever shows.
import { norm } from './match.ts';
import type { Verdicts } from './match.ts';
import type { Stand, StoredEntry } from './types.ts';

const DAY = 86_400_000, MIN_PLACE = 3, MIN_NAME = 5, MIN_CROWD = 10, TOP = 5, NAME_MAX = 40;

type Tally = Map<string, { name: string; n: number }>;
const top = (tally: Tally, min: number): [string, number][] => [...tally.values()].filter((x) => x.n >= min)
  .sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)).slice(0, TOP).map((x) => [x.name, x.n]);
/** One vote per card and name, whatever the spelling; the first spelling seen is the one shown. */
function vote(tally: Tally, names: readonly (string | null)[]): void {
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw?.trim() ?? '', key = norm(name);
    if (!key || name.length > NAME_MAX || seen.has(key)) continue;
    seen.add(key);
    const row = tally.get(key);
    if (row) row.n++; else tally.set(key, { name, n: 1 });
  }
}
/** The most common value, if a crowd answered and at least three agree. */
function favourite<T extends string>(tally: Map<T, number>): T | null {
  let total = 0, best: T | null = null, most = 0;
  for (const [value, n] of tally) { total += n; if (n > most) { most = n; best = value; } }
  return total >= MIN_CROWD && most >= MIN_PLACE ? best : null;
}
const count = <T>(tally: Map<T, number>, value: T | null): void => { if (value != null) tally.set(value, (tally.get(value) ?? 0) + 1); };

export function standOf(entries: Iterable<StoredEntry>, created: ReadonlyMap<string, number>, verdicts: Verdicts, now: number): Stand {
  const places: Tally = new Map(), artists: Tally = new Map(), genres: Tally = new Map();
  const signs = new Map<NonNullable<StoredEntry['self']['sign']>, number>(), listens = new Map<NonNullable<StoredEntry['self']['listen']>, number>();
  const ages: number[] = [];
  let day = 0, week = 0, latest: number | null = null;
  for (const e of entries) {
    const at = created.get(e.id);
    if (at != null) {
      if (at > now - DAY) day++;
      if (at > now - 7 * DAY) week++;
      if (latest == null || at > latest) latest = at;
    }
    if (e.self.country) vote(places, [e.self.country]);
    vote(artists, [...e.self.artists, ...e.claim.link.artists]);
    vote(genres, [...e.self.genres, e.claim.link.genre]);
    count(signs, e.self.sign);
    count(listens, e.self.listen);
    if (e.self.age != null) ages.push(e.self.age);
  }
  // A pair has found each other once both said "that's me".
  const yes = new Map<string, number>();
  for (const [key, v] of verdicts) if (v.confirm === 1) count(yes, key.split('|')[0] ?? '');
  ages.sort((a, b) => a - b);
  return {
    day, week, latest,
    twins: [...yes.values()].filter((n) => n >= 2).length,
    countries: places.size,
    places: top(places, MIN_PLACE), artists: top(artists, MIN_NAME), genres: top(genres, MIN_NAME),
    sign: favourite(signs), listen: favourite(listens),
    age: ages.length >= MIN_CROWD ? ages[Math.floor(ages.length / 2)] ?? null : null,
  };
}
