import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cityShards } from '../scripts/prebuild.ts';
import { LOCALES } from '../src/domain/locales.ts';
import { CITY_SHARDS, PlaceIndex, COUNTRIES, cityLineNames, cityName, cityShard, placeLabel, places } from '../src/client/places.ts';
import { ALL_CITY_LINES, fileIndex } from './helpers/places.ts';

test('built-in cities: valid countries and coordinates, no duplicates', () => {
  const { index } = fileIndex(), countries = new Set(COUNTRIES), seen = new Set<string>();
  assert.ok(index.cities.length > 400);
  for (const city of index.cities) {
    assert.ok(countries.has(city.cc), `${city.names[0]}: ${city.cc}`);
    assert.ok(Math.abs(city.lat) <= 90 && Math.abs(city.lon) <= 180, city.names[0]);
    const key = `${city.names[0]}|${city.cc}`;
    assert.ok(!seen.has(key), `duplicate: ${key}`);
    seen.add(key);
  }
});

test('resolving a place: unambiguous or nothing', () => {
  const { index } = fileIndex();
  assert.equal(index.resolve('Barcelona, Spanien')?.cc, 'ES');
  assert.equal(index.resolve('Munich, Germany')?.cc, 'DE');
  assert.equal(index.resolve('münchen')?.cc, 'DE');
  assert.equal(index.resolve('Valencia'), null, 'ambiguous without a country');
  assert.equal(index.resolve('Valencia', 'VE')?.cc, 'VE');
  assert.equal(index.resolve('Atlantis'), null);
  // Names that differ only by an accent must not make a city ambiguous.
  for (const [text, cc] of [['Reykjavik, Iceland', 'IS'], ['Reykjavík, Island', 'IS'], ['Zürich, Schweiz', 'CH'], ['Zurich', 'CH'], ['Sao Paulo, Brazil', 'BR'], ['São Paulo', 'BR'], ['Düsseldorf', 'DE'], ['Bogota, Colombia', 'CO'], ['Montreal, Canada', 'CA'], ['Málaga, Spanien', 'ES']] as const) {
    assert.equal(index.resolve(text)?.cc, cc, `${text} has coordinates`);
  }
  assert.equal(index.nearest(41.5, 2.1)?.names[0], 'Barcelona');
  assert.equal(index.nearest(-48, -120), null, 'the middle of the ocean has no city');
});

test('typing a place loads only its first letter and still finds every city', async () => {
  const { index, fetched } = fileIndex();
  const builtIn = index.cities.length, versionBefore = index.version;
  let notified = 0;
  index.subscribe(() => { notified++; });
  assert.equal(index.resolve('Lahr, Deutschland'), null, 'unknown before loading');
  await index.ensure('Lahr, Deutschland', 'lah', '');
  assert.deepEqual(fetched, ['/cities/l.txt'], 'one letter, one file; empty fields load nothing');
  assert.equal(index.resolve('Lahr, Deutschland')?.cc, 'DE');
  assert.ok(index.cities.length - builtIn < 3000, 'only a fraction of the list');
  assert.ok(index.version > versionBefore && notified === 1, 'subscribers hear about new cities once');
  assert.equal(index.suggest('Lahr', 'de')[0], 'Lahr, Deutschland');
  await index.ensure('Lahr');
  assert.equal(fetched.length, 1, 'never twice');
  // Names with special characters are found under the character itself and under the ASCII spelling.
  await index.ensure('Tuebingen', 'Tübingen', 'Örebro', 'Łódź', 'Lodz');
  assert.deepEqual([...fetched].sort(), ['/cities/0.txt', '/cities/l.txt', '/cities/o.txt', '/cities/t.txt']);
  assert.equal(index.resolve('Tuebingen')?.names[0], 'Tübingen');
  // Then the whole list (text recognition, geolocation): nothing twice, everything there.
  const before = index.cities.length;
  await index.loadAll();
  assert.ok(index.cities.length > 30000 && index.cities.length > before);
  const seen = new Set<string>();
  for (const city of index.cities) { const key = `${city.names.join(';')}|${city.cc}`; assert.ok(!seen.has(key), `duplicate: ${key}`); seen.add(key); }
  assert.equal(index.resolve('Lahr, Deutschland')?.cc, 'DE', 'still unambiguous');
});

test('a city file that did not come is said so, and tried again: an unknown city is not told apart from a failed download', async () => {
  let online = false;
  const { index: loaded } = fileIndex();
  const index = new PlaceIndex(async (path) => { if (!online) throw new Error('offline'); return (await readFile(new URL(`../public${path}`, import.meta.url), 'utf8')); });
  assert.equal(await index.ensure('Lahr, Deutschland'), false);
  assert.equal(index.resolve('Lahr, Deutschland'), null);
  online = true;
  assert.equal(await index.ensure('Lahr, Deutschland'), true, 'the failed file is asked for again');
  assert.equal(index.resolve('Lahr, Deutschland')?.cc, 'DE');
  assert.equal(await loaded.ensure(''), true, 'nothing to load is nothing that failed');
});

test('the whole list: small cities resolve, and a country in the text decides', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  for (const [text, cc] of [['Reykjavik, Iceland', 'IS'], ['Zürich, Schweiz', 'CH'], ['Sao Paulo, Brazil', 'BR'], ['Bogota, Colombia', 'CO'], ['Montreal, Canada', 'CA'], ['Wellington, New Zealand', 'NZ']] as const) {
    assert.equal(index.resolve(text)?.cc, cc, `${text} still has coordinates after loading everything`);
  }
  assert.equal(index.resolve('Valencia'), null, 'still ambiguous without a country');
  assert.equal(index.resolve('Valencia, Spain')?.cc, 'ES', 'an English country name in the text is enough');
  assert.equal(index.resolve('Valencia, Spanien', 'DE')?.cc, 'ES', 'the country in the text beats the selected country');
  assert.equal(index.resolve('Löhne, Deutschland')?.names[0], 'Löhne', 'the exact spelling tells Löhne from Lohne');
  assert.equal(index.resolve('Lohne, Deutschland')?.names[0], 'Lohne');
  assert.ok(index.suggest('reutl', 'de').includes('Reutlingen, Deutschland'));
  assert.equal(index.suggest('Lahr', 'de')[0], 'Lahr, Deutschland', 'the exact name comes before longer names');
  assert.equal(index.suggest('mun', 'de')[0], 'München, Deutschland', 'large city first, in the language of the page');
  assert.equal(index.suggest('mun', 'en')[0], 'Munich, Germany');
  assert.deepEqual(index.suggest('', 'en'), []);
  const countries = new Set(COUNTRIES);
  for (const city of index.cities) assert.ok(countries.has(city.cc) && Math.abs(city.lat) <= 90 && Math.abs(city.lon) <= 180, city.names[0]);
});

test('every suggestion resolves: what the list offers also has coordinates', async () => {
  for (const locale of LOCALES) {
    const { index } = fileIndex();
    await index.loadAll();
    const bad: string[] = [];
    for (const city of index.cities) {
      const hit = index.resolve(placeLabel(city, locale), '');
      if (!hit || Math.hypot(hit.lat - city.lat, hit.lon - city.lon) > 1) bad.push(placeLabel(city, locale));
    }
    assert.equal(bad.length, 0, `${locale}: ${bad.length} suggestions without coordinates, e.g. ${bad.slice(0, 8).join(' | ')}`);
  }
});

test('city files by first letter: every city is filed under each letter one of its names or aliases starts with', () => {
  const shards = cityShards(ALL_CITY_LINES.join('\n'));
  assert.deepEqual(Object.keys(shards).sort(), CITY_SHARDS.map((key) => `cities/${key}.txt`).sort());
  const sets = new Map(Object.entries(shards).map(([file, text]) => [file, new Set(text.split('\n'))]));
  for (const line of ALL_CITY_LINES) {
    for (const name of cityLineNames(line)) assert.ok(sets.get(`cities/${cityShard(name)}.txt`)?.has(line), `${name} is missing under ${cityShard(name)}`);
  }
  const sizes = Object.values(shards).map((text) => text.length);
  assert.ok(Math.max(...sizes) < 130_000, `largest letter: ${Math.max(...sizes)} characters`);
  assert.ok(sizes.reduce((a, b) => a + b, 0) < 1.08 * ALL_CITY_LINES.join('\n').length, 'hardly any duplication across letters (the large cities repeat under the letters of their names in other languages)');
});

// What people type is the name of their own language. Each row: language, what is typed, the country it is typed with
// (empty: none chosen yet), the city's name in the German list and its country.
const NATIVE_NAMES: ReadonlyArray<readonly [string, string, string, string, string]> = [
  ['es', 'Viena', '', 'Wien', 'AT'], ['es', 'Londres', '', 'London', 'GB'], ['es', 'Moscú', '', 'Moscow', 'RU'], ['es', 'Nueva York', '', 'New York', 'US'],
  ['es', 'Ginebra', '', 'Genf', 'CH'], ['es', 'Praga', '', 'Prag', 'CZ'], ['es', 'Florencia', 'IT', 'Florenz', 'IT'], ['es', 'Múnich', '', 'München', 'DE'],
  ['pt', 'Viena', '', 'Wien', 'AT'], ['pt', 'Munique', '', 'München', 'DE'], ['pt', 'Nova York', '', 'New York', 'US'], ['pt', 'Londres', '', 'London', 'GB'],
  ['pt', 'Genebra', '', 'Genf', 'CH'], ['pt', 'Florença', '', 'Florenz', 'IT'], ['pt', 'Milão', '', 'Mailand', 'IT'], ['pt', 'Colônia', 'DE', 'Köln', 'DE'],
  ['fr', 'Londres', '', 'London', 'GB'], ['fr', 'Lisbonne', '', 'Lissabon', 'PT'], ['fr', 'Moscou', '', 'Moscow', 'RU'], ['fr', 'Vienne', 'AT', 'Wien', 'AT'],
  ['it', 'Londra', '', 'London', 'GB'], ['it', 'Monaco di Baviera', '', 'München', 'DE'], ['it', 'Mosca', '', 'Moscow', 'RU'], ['it', 'Varsavia', '', 'Warschau', 'PL'],
  ['nl', 'Wenen', '', 'Wien', 'AT'], ['nl', 'Praag', '', 'Prag', 'CZ'], ['nl', 'Londen', '', 'London', 'GB'], ['nl', 'Keulen', '', 'Köln', 'DE'],
  ['pl', 'Wiedeń', '', 'Wien', 'AT'], ['pl', 'Londyn', '', 'London', 'GB'], ['pl', 'Moskwa', '', 'Moscow', 'RU'], ['pl', 'Nowy Jork', '', 'New York', 'US'], ['pl', 'Praga', 'CZ', 'Prag', 'CZ'],
  ['tr', 'Viyana', '', 'Wien', 'AT'], ['tr', 'Londra', '', 'London', 'GB'], ['tr', 'Moskova', '', 'Moscow', 'RU'], ['tr', 'Prag', '', 'Prag', 'CZ'],
  ['de', 'Moskau', '', 'Moscow', 'RU'], ['de', 'Wien', '', 'Wien', 'AT'], ['en', 'Rome', '', 'Rom', 'IT'],
];

test('a city is found under its name in every language of the site, also the ones that GeoNames files in the big list', async () => {
  const { index } = fileIndex();
  await index.ensure(...NATIVE_NAMES.map(([, typed]) => typed));
  for (const [locale, typed, country, , cc] of NATIVE_NAMES) {
    const city = index.resolve(typed, country);
    assert.equal(city?.cc, cc, `${locale}: ${typed}${country ? `, ${country}` : ''} resolves to ${city?.names[0]} (${city?.cc})`);
    assert.equal(index.suggest(typed, locale)[0]?.split(',')[0], typed, `${locale}: ${typed} is the first suggestion, spelled as typed`);
  }
});

test('a city is shown in the language of the reader, not half in English', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  const named = (german: string, cc: string) => index.cities.find((c) => c.names[0] === german && c.cc === cc);
  const rows: ReadonlyArray<readonly [string, string, string, string]> = [
    ['es', 'Rom', 'IT', 'Roma, Italia'], ['es', 'Lissabon', 'PT', 'Lisboa, Portugal'], ['es', 'Sevilla', 'ES', 'Sevilla, España'], ['es', 'Prag', 'CZ', 'Praga, Chequia'],
    ['pt', 'München', 'DE', 'Munique, Alemanha'], ['pt', 'Sevilla', 'ES', 'Sevilha, Espanha'], ['fr', 'Köln', 'DE', 'Cologne, Allemagne'], ['fr', 'Wien', 'AT', 'Vienne, Autriche'],
    ['it', 'München', 'DE', 'Monaco di Baviera, Germania'], ['nl', 'Wien', 'AT', 'Wenen, Oostenrijk'], ['pl', 'Rom', 'IT', 'Rzym, Włochy'], ['tr', 'Wien', 'AT', 'Viyana, Avusturya'],
    ['de', 'Moscow', 'RU', 'Moskau, Russland'], ['en', 'Wien', 'AT', 'Vienna, Austria'], ['en', 'Köln', 'DE', 'Cologne, Germany'], ['de', 'Köln', 'DE', 'Köln, Deutschland'],
  ];
  for (const [locale, german, cc, label] of rows) {
    const city = named(german, cc);
    assert.ok(city, `${german} is in the list`);
    assert.equal(placeLabel(city, locale), label);
  }
  assert.equal(cityName(named('Berlin', 'DE')!, 'pl'), 'Berlin', 'a city that is spelled the same keeps its name');
  assert.equal(cityName(named('Berlin', 'DE')!, 'es'), 'Berlín');
  // GeoNames' preferred entry is sometimes an office's name; a label is stored on a card and read by other people.
  const plain: ReadonlyArray<readonly [string, string, string, string]> = [
    ['en', 'Setagaya', 'JP', 'Setagaya, Japan'], ['en', 'Itabashi', 'JP', 'Itabashi, Japan'], ['de', 'Iloilo', 'PH', 'Iloilo, Philippinen'],
    ['es', 'Miguel Hidalgo', 'MX', 'Miguel Hidalgo, México'], ['pt', 'Macau', 'MO', 'Macau, Macau, RAE da China'], ['fr', 'Islington', 'GB', 'Islington, Royaume-Uni'],
    ['en', 'Mexiko-Stadt', 'MX', 'Mexico City, Mexico'], ['en', 'Jilin', 'CN', 'Jilin, China'],
  ];
  for (const [locale, german, cc, label] of plain) {
    const city = named(german, cc);
    assert.ok(city, `${german} is in the list`);
    assert.equal(placeLabel(city, locale), label);
  }
  assert.equal(index.resolve('Setagaya City')?.names[0], 'Setagaya', 'the office name still finds the city');
});

test('the hand-kept cities get their names in the other languages from the files, without becoming a second city', async () => {
  const { index } = fileIndex();
  const inList = () => index.cities.filter((c) => c.names[0] === 'Wien' && c.cc === 'AT');
  assert.equal(index.resolve('Viena', 'AT'), null, 'the page itself ships only the German and international names');
  await index.ensure('Viena');
  assert.equal(inList().length, 1, 'one Vienna, not two');
  assert.equal(index.resolve('Viena', 'AT'), inList()[0], 'the same object, now known as Viena too');
  assert.equal(placeLabel(inList()[0]!, 'es'), 'Viena, Austria');
  await index.ensure('Wenen', 'Viyana', 'Wien');
  await index.loadAll();
  assert.equal(inList().length, 1);
  assert.equal(index.resolve('Wiedeń')?.cc, 'AT');
  assert.equal(index.suggest('Wenen', 'nl').length, 1);
});

test('a country that is given always decides: a city of another country never answers (match-04)', async () => {
  const { index } = fileIndex();
  await index.loadAll();
  // Single hits abroad: a village called Colonia, Pekin in Illinois, Vienne in France, Mexico in the Philippines.
  assert.equal(index.resolve('Colonia, Alemania')?.cc, 'DE', 'Colonia in Germany is Cologne, not New Jersey');
  assert.equal(index.resolve('Pékin, Chine')?.cc, 'CN');
  assert.equal(index.resolve('Vienne, Autriche')?.cc, 'AT');
  assert.equal(index.resolve('Vienne', 'FR')?.cc, 'FR');
  assert.equal(index.resolve('Mexico, Mexique')?.cc, 'MX');
  assert.equal(index.resolve('Lahr', 'FR'), null, 'there is no Lahr in France: no coordinates rather than those of Lahr in Germany');
  assert.equal(index.resolve('Lahr, Frankreich'), null);
  assert.equal(index.resolve('Lahr', 'DE')?.cc, 'DE');
  // "City, Region, Country": the last part is the country, and a city that is not in it does not answer.
  assert.equal(index.resolve('Hamburg, New York, USA'), null, 'not Hamburg in Germany');
  assert.equal(index.resolve('Lahr, Ontario, Canada'), null, 'not Lahr in Germany');
  assert.equal(index.resolve('Wien, Texas, United States'), null, 'not Vienna in Austria');
  assert.equal(index.resolve('Barcelona, Catalunya, Spain')?.cc, 'ES', 'a region in between does not hide the country');
  assert.equal(index.resolve('Hong Kong, Hong Kong, RAE da China')?.cc, 'HK', 'a comma inside the name of the country');
  // Without a country the same name is a question, never a guess.
  assert.equal(index.resolve('Vienne'), null, 'Vienne is Vienna in Austria and a town in France');
  assert.equal(index.resolve('Mexico'), null, 'Mexico City and a town in the Philippines');
});

test('a city file that cannot be had is asked for again, also when the server answered with an error (code-09)', async () => {
  const realFetch = globalThis.fetch;
  const answers = [new Response('', { status: 503 }), new Response('Lahr;Lahr/Schwarzwald|DE|48.34|7.87\n')];
  let asked = 0;
  globalThis.fetch = (async () => answers[asked++] ?? new Response('', { status: 404 })) as typeof fetch;
  try {
    const index = places();
    await index.ensure('Lahr');
    assert.equal(index.resolve('Lahr', 'DE'), null, 'nothing known after the error');
    await index.ensure('Lahr');
    assert.equal(asked, 2, 'the second keystroke tried again');
    assert.equal(index.resolve('Lahr', 'DE')?.cc, 'DE');
  } finally {
    globalThis.fetch = realFetch;
  }
});
