// Füllt die lokale Datenbank mit erfundenen Karten, damit der Prototyp lebt: Punkte auf der Erde, ein offenes Beispiel
// und ein Paar, das sich spiegelt. Nur für die lokale Vorführung. Danach den Server neu starten.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { SIGNS, LISTEN, normalizeEntry } from './lib/entry.js';
import { openStore, sqliteDriver } from './lib/store.js';

mkdirSync(new URL('./data/', import.meta.url), { recursive: true });
const store = await openStore(await sqliteDriver(new URL('./data/twin.db', import.meta.url).pathname));
await store.sync();
const add = async (entry) => {
  const token = randomBytes(32).toString('base64url');
  await store.insert(randomUUID(), createHash('sha256').update(token).digest('hex'), normalizeEntry(entry), Date.now());
  return `http://localhost:${process.env.PORT || 4173}/#/ich?k=${token}`;
};

const CITIES = [['DE', 'Berlin', 52.52, 13.4], ['DE', 'München', 48.14, 11.58], ['ES', 'Barcelona', 41.39, 2.17], ['ES', 'Madrid', 40.42, -3.7], ['FR', 'Paris', 48.86, 2.35], ['GB', 'London', 51.51, -0.13], ['IT', 'Rom', 41.9, 12.5], ['NL', 'Amsterdam', 52.37, 4.9], ['SE', 'Stockholm', 59.33, 18.07], ['PL', 'Warschau', 52.23, 21.01], ['TR', 'Istanbul', 41.01, 28.98], ['US', 'New York', 40.71, -74.01], ['US', 'Los Angeles', 34.05, -118.24], ['US', 'Chicago', 41.88, -87.63], ['CA', 'Toronto', 43.65, -79.38], ['MX', 'Mexiko-Stadt', 19.43, -99.13], ['BR', 'São Paulo', -23.55, -46.63], ['AR', 'Buenos Aires', -34.6, -58.38], ['CO', 'Bogotá', 4.71, -74.07], ['NG', 'Lagos', 6.52, 3.38], ['ZA', 'Kapstadt', -33.92, 18.42], ['EG', 'Kairo', 30.04, 31.24], ['IN', 'Mumbai', 19.08, 72.88], ['ID', 'Jakarta', -6.21, 106.85], ['JP', 'Tokio', 35.68, 139.69], ['KR', 'Seoul', 37.57, 126.98], ['PH', 'Manila', 14.6, 120.98], ['AU', 'Sydney', -33.87, 151.21]];
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const int = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
for (let i = 0; i < 70; i++) {
  const [cc, label, lat, lon] = pick(CITIES), [tcc, tlabel, tlat, tlon] = pick(CITIES);
  await add({
    contact: `demo${i}@example.org`, consent: { adult: true, store: true },
    self: { country: cc, place: { label, lat, lon }, age: int(18, 44), sign: pick(SIGNS), listen: pick(LISTEN), joined: { y: int(2012, 2025), m: int(1, 12) } },
    claim: { country: tcc, place: { label: tlabel, lat: tlat, lon: tlon }, age: int(18, 44), sign: pick(SIGNS), listen: pick(LISTEN), joined: { y: int(2012, 2025), m: int(1, 12) } },
  });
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
  alias: 'Cem', contact: '@cem', lang: 'de', consent: { adult: true, store: true },
  self: { country: 'DE', place: { label: 'Offenburg, Deutschland', lat: 48.47, lon: 7.94 }, age: 24, sign: 'leo', listen: 'latenight', joined: { y: 2019, m: 3 } },
  claim: { country: 'BR', place: { label: 'São Paulo, Brasilien', lat: -23.55, lon: -46.63 }, age: 26, sign: 'gemini', listen: 'morning', joined: { y: 2018, m: 11 }, gift: { title: 'Evidências', artist: 'Chitãozinho & Xororó', plays: 41 } },
});
await store.close();
console.log(`73 Karten angelegt.\n\nOffene Suche:      ${open}\nTreffer, Seite Ana: ${ana}\nTreffer, Seite Bea: ${bea}\n\nJetzt den Server neu starten: npm start`);
