import test from 'node:test';
import assert from 'node:assert/strict';
import { placeText } from '../src/client/places.ts';
import { tidied } from '../src/domain/people.ts';
import { normalizeEntry } from '../src/server/entry.ts';

test('a place is read once and in the reader’s language, however it was saved', () => {
  assert.equal(placeText('Leipzig, Germany', 'DE', 'en'), 'Leipzig, Germany', 'the country is added only when the label has none');
  assert.equal(placeText('Leipzig', 'DE', 'en'), 'Leipzig, Germany');
  assert.equal(placeText('Leipzig, Germany, Germany', 'DE', 'en'), 'Leipzig, Germany');
  assert.equal(placeText(null, 'DE', 'de'), 'Deutschland');
  assert.equal(placeText('Brockton, United States, Vereinigte Staaten', 'US', 'de'), 'Brockton, Vereinigte Staaten');
  assert.equal(placeText('Sint-Oedenrode, Netherlands', 'NL', 'de'), 'Sint-Oedenrode, Niederlande');
  assert.equal(placeText('Germany', 'DE', 'en'), 'Germany');
  assert.equal(placeText('Springfield, Illinois', 'US', 'en'), 'Springfield, Illinois');
});

test('saving cleans the name and the place, and stored cards read clean too', () => {
  const entry = normalizeEntry({ alias: 'Ross,', consent: { adult: true, store: true }, self: {}, claim: { country: 'DE', place: { label: 'Leipzig, Germany, Germany' }, link: { artists: ['A', 'B'] } } });
  assert.equal(entry.alias, 'Ross');
  assert.equal(entry.claim.place?.label, 'Leipzig, Germany');
  const old = tidied({ ...entry, alias: 'Ross,', claim: { ...entry.claim, place: { label: 'Leipzig, Germany, Germany', lat: null, lon: null } } });
  assert.deepEqual([old.alias, old.claim.place?.label], ['Ross', 'Leipzig, Germany']);
});
