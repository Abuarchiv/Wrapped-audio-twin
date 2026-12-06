// The dense populations of the stress tests, as functions: the stress tests measure what they find, and the test of the
// index (crowd.test.ts) holds the index to the plain search on the same populations.
import type { StoredEntry } from '../../src/domain/types.ts';
import { normalizeEntry } from '../../src/server/entry.ts';
import { pairKey } from '../../src/domain/match.ts';
import { STRESS_PAIRS, STRESS_STRANGERS } from '../../src/domain/stress-figures.ts';

let seed = 42;
export const reseed = (n: number): void => { seed = n; };
export const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = <T>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)] as T;
const int = (a: number, b: number): number => a + Math.floor(rnd() * (b - a + 1));
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const LISTEN = ['morning', 'afternoon', 'evening', 'latenight'];
const CITIES = [['ES', 41.39, 2.17], ['DE', 52.52, 13.4], ['MX', 19.43, -99.13], ['US', 40.71, -74.01], ['BR', -23.55, -46.63], ['FR', 48.86, 2.35]] as const;
export const POP = ['Taylor Swift', 'Bad Bunny', 'Karol G', 'Kendrick Lamar', 'Rosalía', 'SZA', 'Peso Pluma', 'Billie Eilish', 'Drake', 'The Weeknd', 'Feid', 'Dua Lipa'];
export const NICHE = Array.from({ length: 4000 }, (_, i) => `Niche Artist ${i}`);

interface Person { country: string; place: { lat: number; lon: number }; age: number; sign: string; listen: string; joined: { y: number; m: number } }
const person = (): Person => {
  const [cc, lat, lon] = pick(CITIES);
  return { country: cc, place: { lat: lat + (rnd() - 0.5) * 0.4, lon: lon + (rnd() - 0.5) * 0.4 }, age: int(18, 40), sign: pick(SIGNS), listen: pick(LISTEN), joined: { y: int(2014, 2024), m: int(1, 12) } };
};
// What Wrapped shows about a person: the city (nearest big one), the basics, two shared artists.
const cardOf = (s: Person, shared: string[]): object => {
  const city = CITIES.find(([cc]) => cc === s.country) ?? CITIES[0];
  return { country: s.country, place: { label: 'x', lat: city[1], lon: city[2] }, age: s.age, sign: s.sign, listen: s.listen, joined: s.joined, link: { artists: shared, genre: 'pop' } };
};
const make = (id: string, self: object, claim: object): StoredEntry => ({ ...normalizeEntry({ contact: `@${id}`, consent: { adult: true, store: true }, self, claim }), id });

export function population({ niche, slips = false }: { niche: boolean; slips?: boolean }): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  const sharedArtists = (): string[] => (niche ? [pick(NICHE), pick(POP)] : [pick(POP), pick(POP)]);
  // With `slips` the connection card is the whole card: the count of shared artists and the song as well.
  const more = (): object => (slips ? { shared: int(3, 50), song: { title: `Song ${int(1, 400)}`, artist: pick(POP) } } : {});
  const withMore = (card: object, extra: object): object => ({ ...card, link: { ...(card as { link: object }).link, ...extra } });
  // People whose twin has not signed up: their Wrapped describes a person who is not here.
  for (let i = 0; i < STRESS_STRANGERS; i++) {
    const self = { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] };
    const ghost = person();
    list.push(make(`solo${i}`, self, withMore(cardOf(ghost, sharedArtists()), more())));
  }
  // Real, mutual pairs.
  const pairs = new Set<string>();
  for (let i = 0; i < STRESS_PAIRS; i++) {
    const shared = sharedArtists(), extra = more();
    const a = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    const b = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    // What people type from memory goes wrong: the listening time and the year they joined.
    const typed = (p: Person): Person => (slips ? { ...p, listen: LISTEN[(LISTEN.indexOf(p.listen) + 1) % LISTEN.length] as string, joined: { ...p.joined, y: p.joined.y + 1 } } : p);
    list.push(make(`a${i}`, typed(a), withMore(cardOf(b, shared), extra)), make(`b${i}`, typed(b), withMore(cardOf(a, shared), extra)));
    pairs.add(pairKey(`a${i}`, `b${i}`));
  }
  return { list, pairs };
}

// The one-screen way in: only the twin's cards, plus one's own country and age. A connection card of two popular
// artists can not tell a pair apart on its own; the two own facts, checked against the twin's card, do.
export function quickPopulation(own: boolean): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  const selfOf = (p: Person): object => (own ? { country: p.country, age: p.age } : {});
  // Real connection cards also say how many top artists the two share.
  const card = (p: Person, artists: string[], shared: number): object => ({ ...(cardOf(p, artists) as { link: object }), link: { artists, genre: 'pop', shared } });
  for (let i = 0; i < 700; i++) list.push(make(`q${i}`, selfOf(person()), card(person(), [pick(POP), pick(POP)], int(3, 50))));
  const pairs = new Set<string>();
  for (let i = 0; i < 30; i++) {
    const shared = [pick(POP), pick(POP)], a = person(), b = person(), n = int(3, 50);
    list.push(make(`qa${i}`, selfOf(a), card(b, shared, n)), make(`qb${i}`, selfOf(b), card(a, [shared[1] as string, shared[0] as string], n)));
    pairs.add(pairKey(`qa${i}`, `qb${i}`));
  }
  return { list, pairs };
}

// Spotify says twins are "not necessarily mutual": A's card can describe B while B's card describes somebody else, so the
// two connection cards differ. Only B can see that card as "about me", and only if B told the site about themselves.
export type Own = 'full' | 'quick' | 'none';
const withLink = (card: object, extra: object): object => ({ ...card, link: { ...(card as { link: object }).link, ...extra } });
export function oneWayPopulation(own: Own): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  for (let i = 0; i < 800; i++) list.push(make(`w${i}`, { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] }, cardOf(person(), [pick(POP), pick(POP)])));
  const pairs = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const b = person();
    // B's own top artists hold the artists on A's card: that is what the card says about them. One of them is niche.
    const about = [pick(NICHE), pick(POP)];
    const song = { title: `Song ${int(1, 400)}`, artist: about[0] as string };
    const self = own === 'full' ? { ...b, artists: [...about, pick(POP)], genres: ['pop'], songs: [`${song.title} - ${song.artist}`] } : own === 'quick' ? { country: b.country, age: b.age } : {};
    list.push(
      make(`oa${i}`, { ...person(), artists: [pick(POP), pick(POP)], genres: ['pop'] }, withLink(cardOf(b, about), { shared: int(3, 50), song })),
      make(`ob${i}`, self, cardOf(person(), [pick(POP), pick(POP)])),
    );
    pairs.add(pairKey(`oa${i}`, `ob${i}`));
  }
  return { list, pairs };
}

// The same one-way case behind a check: B told the site every basic (not the music), and the card that describes B is
// offered to B, not shown as a connection. A's card names a gifted song; B's own connection card is another one, typed in full.
// With `whole`, the cards are whole connection cards (the count of shared artists, a genre, a song) and B's own names two rare
// artists and another genre: a card that is not the same then costs the most it can (about 14 bits in all), which is where a
// search that leaves out far-off cards is most tempted to leave out this one, though it describes B.
export function oneWayOfferPopulation({ whole = false }: { whole?: boolean } = {}): { list: StoredEntry[]; pairs: Set<string> } {
  const list: StoredEntry[] = [];
  // The song Wrapped gifted is "selected from your Twin's top tracks": with `whole`, B's own top songs hold it (see below).
  let lastGift = { title: '', artist: '' };
  const gift = (): object => (lastGift = { title: `Song ${int(1, 400)}`, artist: pick(POP) });
  // With `whole`, the card does not say when its person listens (a field Wrapped shows only some of the time).
  const claimOf = (about: Person, artists: string[], link: object = {}, noListen = false): object => ({ ...withLink(cardOf(about, artists), link), ...(noListen ? { listen: null } : {}), gift: gift() });
  // A connection card names two different artists; B's own card is typed in full.
  const two = (): string[] => { const pool = whole ? NICHE : POP, first = pick(pool); let second = pick(pool); while (second === first) second = pick(pool); return [first, second]; };
  const GENRES = ['pop', 'rock', 'latin', 'rap', 'indie', 'dance', 'metal', 'jazz', 'country', 'soul', 'k-pop', 'folk'];
  const whole1 = (): object => (whole ? { shared: int(3, 50), song: { title: `Song ${int(1, 400)}`, artist: pick(POP) }, genre: pick(GENRES) } : {});
  for (let i = 0; i < 800; i++) list.push(make(`w${i}`, { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] }, claimOf(person(), [pick(POP), pick(POP)], whole1())));
  const pairs = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const b = person();
    // Twins almost never live in one country, and the matcher counts two people from one country against the pair.
    let a = person();
    while (a.country === b.country) a = person();
    list.push(
      make(`oa${i}`, { ...a, artists: [pick(POP)], genres: ['pop'] }, claimOf(b, [pick(NICHE), pick(POP)], whole1(), whole)),
      // A city and its country count once, so in the dense world (six cities hold everybody) a person's basics alone stay short of the
      // bar of a card that is another one; the gifted song among their own top songs is what a real one-way twin has beyond them.
      make(`ob${i}`, whole ? { ...b, songs: [`${lastGift.title} - ${lastGift.artist}`] } : b, claimOf(person(), two(), whole1())),
    );
    pairs.add(pairKey(`oa${i}`, `ob${i}`));
  }
  return { list, pairs };
}
