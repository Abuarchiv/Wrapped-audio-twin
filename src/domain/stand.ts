// The public state of the search: totals only, so that no single card can be read from them. A country is named
// from three cards on, an artist or genre from five (they are typed freely), star sign, listening time and age only
// for a crowd of ten.
// ponytail: one pass over all cards per request, behind the CDN's five minutes. Keep running totals if that ever shows.
import { pointsElsewhere } from './chat.ts';
import { norm } from './match.ts';
import type { Verdicts } from './match.ts';
import type { NewsResponse, Stand, StoredEntry } from './types.ts';

/** The least number of cards any public total may rest on: below it a total could be one card. */
export const MIN_PLACE = 3;
/**
 * The crowd a total about a person's own kind (age, star sign, listening time) rests on. Three would be enough for a country; a
 * crowd that is told by age and sign is a few dozen people at best, so one card in ten is no longer a number to guess.
 */
export const MIN_CROWD = 10;
const DAY = 86_400_000, MIN_NAME = 5, TOP = 5, NAME_MAX = 40;
/** "The last days" of where twins are wanted, and how many countries it names. */
export const WANTED_DAYS = 3;
const WANTED_TOP = 3;
// The form's suggestions. A list this short says little about the cards: it answers "does another card name X" for the
// popular artists only, not for a name somebody typed five times to look whether a stranger has typed it too.
const SUGGEST_MAX = 100;

type Tally = Map<string, { n: number; spellings: Map<string, number> }>;
const small = (s: string): number => Number(s === s.toLowerCase());
/** A spelling with capitals before one typed all small ("Bad Bunny" before "bad bunny"), then the one most cards use. */
const spelling = (spellings: Map<string, number>): string => [...spellings].sort((a, b) => small(a[0]) - small(b[0]) || b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
const top = (tally: Tally, min: number, limit = TOP): [string, number][] => [...tally.values()].filter((x) => x.n >= min)
  .map((x): [string, number] => [spelling(x.spellings), x.n]).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, limit);
/**
 * One vote per card and name, whatever the spelling. A name that points elsewhere (a link, a handle, an address, a phone
 * number) gets none: artists and genres are typed freely and the result is shown to everybody (the pulse, the suggestions
 * in the form), so five cards could otherwise put an advertisement in front of every visitor.
 */
function vote(tally: Tally, names: readonly (string | null)[]): void {
  const seen = new Set<string>();
  for (const raw of names) {
    const name = raw?.trim() ?? '', key = norm(name);
    if (!key || name.length > NAME_MAX || seen.has(key) || pointsElsewhere(name)) continue;
    seen.add(key);
    const row = tally.get(key) ?? { n: 0, spellings: new Map<string, number>() };
    row.n++;
    row.spellings.set(name, (row.spellings.get(name) ?? 0) + 1);
    tally.set(key, row);
  }
}
/** The most common value, if a crowd answered and at least three agree. */
function favourite<T extends string>(tally: Map<T, number>): T | null {
  let total = 0, best: T | null = null, most = 0;
  for (const [value, n] of tally) { total += n; if (n > most) { most = n; best = value; } }
  return total >= MIN_CROWD && most >= MIN_PLACE ? best : null;
}
const count = <T>(tally: Map<T, number>, value: T | null): void => { if (value != null) tally.set(value, (tally.get(value) ?? 0) + 1); };

/**
 * The artists that at least five cards name, spelled the way the public totals spell them, the most named first. The form
 * suggests these while someone types, so everybody writes a name one way and the two cards of a pair agree. Names only,
 * from the same floor as `standOf`: nothing here says more about a card than the totals already do.
 */
export function artistNames(entries: Iterable<StoredEntry>, limit = SUGGEST_MAX): string[] {
  const artists: Tally = new Map();
  for (const e of entries) vote(artists, [...e.self.artists, ...e.claim.link.artists]);
  return top(artists, MIN_NAME, limit).map(([name]) => name);
}

/**
 * The countries that the twin cards of the last days name most, each only from a crowd of ten (the floor of every
 * total about a kind of person, not the three of a country that lives on a card of its own): a visitor who looks at
 * the totals cannot tell one card from them. The country of the twin, not of the person who wrote the card.
 */
const wantedTop = (tally: Map<string, number>): [string, number][] =>
  [...tally].filter(([, n]) => n >= MIN_CROWD).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, WANTED_TOP);

export function standOf(entries: Iterable<StoredEntry>, created: ReadonlyMap<string, number>, verdicts: Verdicts, now: number): Stand {
  const places: Tally = new Map(), artists: Tally = new Map(), genres: Tally = new Map();
  const signs = new Map<NonNullable<StoredEntry['self']['sign']>, number>(), listens = new Map<NonNullable<StoredEntry['self']['listen']>, number>();
  const ages: number[] = [];
  const wanted = new Map<string, number>();
  let day = 0, week = 0, latest: number | null = null;
  for (const e of entries) {
    const at = created.get(e.id);
    if (at != null) {
      if (at > now - DAY) day++;
      if (at > now - 7 * DAY) week++;
      if (at > now - WANTED_DAYS * DAY && e.claim.country) wanted.set(e.claim.country, (wanted.get(e.claim.country) ?? 0) + 1);
      if (latest == null || at > latest) latest = at;
    }
    if (e.self.country) vote(places, [e.self.country]);
    vote(artists, [...e.self.artists, ...e.claim.link.artists]);
    vote(genres, [...e.self.genres, e.claim.link.genre].map((genre) => genre?.toLowerCase() ?? null)); // genres are written small, as Wrapped writes them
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
    places: top(places, MIN_PLACE), wanted: wantedTop(wanted), artists: top(artists, MIN_NAME), genres: top(genres, MIN_NAME),
    sign: favourite(signs), listen: favourite(listens),
    age: ages.length >= MIN_CROWD ? ages[Math.floor(ages.length / 2)] ?? null : null,
  };
}

/** A country is only said to be among the news when this many cards name it: "several", never a number that moves by one card. */
const MIN_NEWS_COUNTRY = 5;

/**
 * What is new for one person since a time, from totals only: cards added since then (exactly, like the public count of
 * all cards), and whether several of the recent ones name the country the person's twin lives in.
 *
 * The country part is the one that could single out a card, because anyone can point their own twin's country at any
 * country, and the cards counted include those of people who did not choose to be listed. So it answers a yes or no
 * from five cards on, over whole UTC days, and leaves out today: the answer for a country changes at most once a day,
 * at midnight, the same for everybody who asks. No one can tell the minute a card came from asking again, or from
 * choosing a different `since`.
 *
 * One thing the day does not stop: somebody who writes four cards of their own into a country (a day old by now) and
 * asks about it could see the fifth card flip the answer, and so learn that one more card from that country exists. So
 * the count is moved by `jitter` (from -2 to 2, see `newsJitter` in the API: the same for everybody that day, and not
 * known without the server's salt) before it meets the floor. The flip then needs between three and seven cards on a
 * given day, and four planted cards plus a fifth read "several" on three days in five, against two in five for the four
 * alone. That is no proof against a crowd of cards, nothing is; it makes the answer too uncertain to read one card from.
 */
export function newsSince(entries: Iterable<StoredEntry>, created: ReadonlyMap<string, number>, viewer: StoredEntry, since: number, now: number, jitter = 0): NewsResponse {
  const country = viewer.claim.country;
  const today = Math.floor(now / DAY) * DAY, firstDay = Math.floor(since / DAY) * DAY;
  let added = 0, inCountry = 0;
  for (const e of entries) {
    if (e.id === viewer.id) continue;
    const at = created.get(e.id) ?? 0;
    if (at > since) added++;
    if (country && e.self.country === country && at >= firstDay && at < today) inCountry++;
  }
  return { added, inCountry: inCountry + jitter >= MIN_NEWS_COUNTRY, country };
}
