import test from 'node:test';
import assert from 'node:assert/strict';
import { cityShards } from '../scripts/prebuild.ts';
import { CITY_SHARDS, COUNTRIES, cityShard, placeLabel } from '../src/client/places.ts';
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
  for (const locale of ['en', 'de']) {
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

test('city files by first letter: every city is filed under each letter one of its names starts with', () => {
  const shards = cityShards(ALL_CITY_LINES.join('\n'));
  assert.deepEqual(Object.keys(shards).sort(), CITY_SHARDS.map((key) => `cities/${key}.txt`).sort());
  const sets = new Map(Object.entries(shards).map(([file, text]) => [file, new Set(text.split('\n'))]));
  for (const line of ALL_CITY_LINES) {
    for (const name of (line.split('|')[0] ?? '').split(';')) assert.ok(sets.get(`cities/${cityShard(name)}.txt`)?.has(line), `${name} is missing under ${cityShard(name)}`);
  }
  const sizes = Object.values(shards).map((text) => text.length);
  assert.ok(Math.max(...sizes) < 130_000, `largest letter: ${Math.max(...sizes)} characters`);
  assert.ok(sizes.reduce((a, b) => a + b, 0) < 1.05 * ALL_CITY_LINES.join('\n').length, 'hardly any duplication across letters');
});
