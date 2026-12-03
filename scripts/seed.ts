// Fills the local development database with invented cards so the prototype has something to show: a crowd spread
// over the last weeks that names a few artists and genres often enough for the public totals, one open search and
// one pair that mirror each other. For local demos only.
// Usage: npm run seed   (then start the dev server: npm run dev)
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { LISTEN_TIMES, SIGNS } from '../src/domain/types.ts';
import { normalizeEntry } from '../src/server/entry.ts';
import { openStore, sqliteDriver } from '../src/server/store.ts';

mkdirSync(new URL('../data/', import.meta.url), { recursive: true });
const store = await openStore(await sqliteDriver(new URL('../data/twin.db', import.meta.url).pathname));
await store.sync();
const add = async (entry: object, at = Date.now()): Promise<string> => {
  const token = randomBytes(32).toString('base64url');
  await store.insert(randomUUID(), createHash('sha256').update(token).digest('hex'), normalizeEntry(entry), at);
  return `http://localhost:${process.env.PORT ?? 4173}/#/me?k=${token}`;
};

const CITIES = [['DE', 'Berlin', 52.52, 13.4], ['DE', 'Munich', 48.14, 11.58], ['ES', 'Barcelona', 41.39, 2.17], ['ES', 'Madrid', 40.42, -3.7], ['FR', 'Paris', 48.86, 2.35], ['GB', 'London', 51.51, -0.13], ['IT', 'Rome', 41.9, 12.5], ['NL', 'Amsterdam', 52.37, 4.9], ['SE', 'Stockholm', 59.33, 18.07], ['PL', 'Warsaw', 52.23, 21.01], ['TR', 'Istanbul', 41.01, 28.98], ['US', 'New York', 40.71, -74.01], ['US', 'Los Angeles', 34.05, -118.24], ['US', 'Chicago', 41.88, -87.63], ['CA', 'Toronto', 43.65, -79.38], ['MX', 'Mexico City', 19.43, -99.13], ['BR', 'São Paulo', -23.55, -46.63], ['AR', 'Buenos Aires', -34.6, -58.38], ['CO', 'Bogotá', 4.71, -74.07], ['NG', 'Lagos', 6.52, 3.38], ['ZA', 'Cape Town', -33.92, 18.42], ['EG', 'Cairo', 30.04, 31.24], ['IN', 'Mumbai', 19.08, 72.88], ['ID', 'Jakarta', -6.21, 106.85], ['JP', 'Tokyo', 35.68, 139.69], ['KR', 'Seoul', 37.57, 126.98], ['PH', 'Manila', 14.6, 120.98], ['AU', 'Sydney', -33.87, 151.21]] as const;
const pick = <T>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)] as T;
const int = (a: number, b: number): number => a + Math.floor(Math.random() * (b - a + 1));
const profile = (): object => {
  const [country, label, lat, lon] = pick(CITIES);
  return { country, place: { label, lat, lon }, age: int(18, 44), sign: pick(SIGNS), listen: pick(LISTEN_TIMES), joined: { y: int(2012, 2025), m: int(1, 12) } };
};
const NAMES = ['Lina', 'Jonas', 'Mara', 'Theo', 'Nia', 'Elias', 'Sofía', 'Kenji', 'Amara', 'Luca', 'Ida', 'Omar'];
const BIOS = ['Vinyl on Sundays.', 'Concert buddy wanted.', 'Night bus playlists.', 'Always one more song.', null];
const some = <T>(a: readonly T[], n: number): T[] => [...a].sort(() => Math.random() - 0.5).slice(0, n);
const CROWD = 70;
const ARTISTS = ['Trueno', 'Karol G', 'Rosalía', 'Bad Bunny', 'Kacey Musgraves', 'Tame Impala', 'Fred again..', 'Charli xcx'];
const GENRES = ['latin r&b', 'reggaeton', 'indie pop', 'house', 'country pop'];
const DAY = 86_400_000;
// A third of the crowd came in the last day, the rest over three weeks. Every second card is listed for people like
// you, with a name and music that overlaps with the others.
for (let i = 0; i < CROWD; i++) {
  const listed = i % 2 === 0;
  const self = { ...profile(), artists: listed ? some(ARTISTS, int(3, 6)) : [pick(ARTISTS), pick(ARTISTS)], genres: listed ? some(GENRES, int(1, 3)) : [pick(GENRES)] };
  await add({
    consent: { adult: true, store: true }, self, claim: profile(), visible: listed,
    ...(listed ? { alias: NAMES[i % NAMES.length], bio: pick(BIOS) } : {}),
  }, Date.now() - Math.random() * (i % 3 ? 21 : 1) * DAY);
}

const ana = await add({
  alias: 'Ana', contact: 'ana@example.org', lang: 'de', consent: { adult: true, store: true },
  self: { country: 'DE', place: { label: 'Berlin, Deutschland', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, artists: ['Trueno', 'Kacey Musgraves'], genres: ['latin r&b'] },
  claim: { country: 'ES', place: { label: 'Barcelona, Spanien', lat: 41.39, lon: 2.17 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, link: { artists: ['Trueno', 'Kacey Musgraves'], shared: 5, genre: 'Latin R&B' }, gift: { title: 'Bby Wow', artist: 'Karol G', plays: 27 } },
});
const bea = await add({
  alias: 'Bea', contact: '@bea.listens', lang: 'en', consent: { adult: true, store: true },
  self: { country: 'ES', place: { label: 'Barcelona, Spain', lat: 41.5, lon: 2.1 }, age: 33, sign: 'virgo', listen: 'latenight', joined: { y: 2020, m: 6 }, artists: ['Trueno', 'Kacey Musgraves', 'Karol G'], genres: ['latin r&b'], songs: ['Bby Wow – Karol G'] },
  claim: { country: 'DE', place: { label: 'Berlin, Germany', lat: 52.52, lon: 13.4 }, age: 29, sign: 'pisces', listen: 'evening', joined: { y: 2016, m: 9 }, link: { artists: ['Trueno'], shared: 5, genre: 'latin r&b' } },
});
const open = await add({
  alias: 'Cem', contact: '@cem', lang: 'en', consent: { adult: true, store: true }, visible: true,
  self: { country: 'DE', place: { label: 'Offenburg, Germany', lat: 48.47, lon: 7.94 }, age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 3 }, artists: ['Rosalía', 'Bad Bunny', 'Radiohead', 'Mitski'], genres: ['reggaeton', 'alt rock'] },
  claim: { country: 'BR', place: { label: 'São Paulo, Brazil', lat: -23.55, lon: -46.63 }, age: 26, sign: 'gemini', listen: 'morning', joined: { y: 2018, m: 11 }, gift: { title: 'Evidências', artist: 'Chitãozinho & Xororó', plays: 41 } },
});
await store.close();
console.log(`${CROWD + 3} cards created.\n\nOpen search:        ${open}\nMatch, Ana's side:  ${ana}\nMatch, Bea's side:  ${bea}`);
