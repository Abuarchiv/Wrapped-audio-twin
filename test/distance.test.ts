// "My Audio Twin lives 4,300 km away": the number on the picture is rounded and never gives away more than the card says.
import test from 'node:test';
import assert from 'node:assert/strict';
import { farApart, farPlaces } from '../src/client/distance.ts';
import type { Entry } from '../src/domain/types.ts';

const side = (country: string | null, place: { label: string | null; lat: number | null; lon: number | null } | null = null) => ({ country, place });
const card = (self: ReturnType<typeof side>, claim: ReturnType<typeof side>) => ({ self, claim }) as unknown as Pick<Entry, 'self' | 'claim'>;
const berlin = { label: 'Berlin', lat: 52.5, lon: 13.4 }, lisbon = { label: 'Lisbon', lat: 38.7, lon: -9.1 }, auckland = { label: 'Auckland', lat: -36.8, lon: 174.8 };

test('far: two cities are rounded to 100 km', () => {
  assert.deepEqual(farApart(card(side('DE', berlin), side('PT', lisbon))), { km: 2300, rough: false });
  assert.deepEqual(farApart(card(side('DE', berlin), side('NZ', auckland))), { km: 17700, rough: false });
  // A hair either side of the step: the number is the nearest hundred, never the exact distance.
  const near = (lon: number) => farApart(card(side('DE', { label: 'A', lat: 0, lon: 0 }), side('PT', { label: 'B', lat: 0, lon }))) ?? { km: 0 };
  assert.equal(near(30.1).km, 3300);
  assert.equal(near(30.16).km, 3400);
});

test('far: a country that stands in for a city says so and is rounded to 500 km', () => {
  const both = farApart(card(side('DE'), side('PT')));
  assert.deepEqual(both, { km: 2500, rough: true });
  assert.deepEqual(farApart(card(side('DE', berlin), side('PT'))), { km: 2500, rough: true }, 'one side is enough to make it rough');
  assert.equal(farApart(card(side('DE', berlin), side('PT', { label: null, lat: null, lon: null })))?.rough, true, 'a place without coordinates is a country');
});

test('far: no number where there is nothing worth posting', () => {
  assert.equal(farApart(card(side(null), side('PT'))), null, 'one side unknown');
  assert.equal(farApart(card(side('DE', berlin), side(null))), null);
  assert.equal(farApart(card(side('DE'), side('DE'))), null, 'the same country: no distance');
  assert.equal(farApart(card(side('DE', berlin), side('DE', { label: 'Potsdam', lat: 52.4, lon: 13.06 }))), null, 'under 100 km');
  assert.equal(farApart(card(side('ZZ'), side('PT'))), null, 'a country the list does not know');
});

test('far: a country too wide for one city to stand in for it gives no number without a city', () => {
  assert.equal(farApart(card(side('DE'), side('US'))), null, 'a twin in the US could be 6,500 or 9,000 km away');
  assert.equal(farApart(card(side('RU'), side('PT'))), null);
  assert.equal(farApart(card(side('AU'), side('NZ'))), null);
  assert.deepEqual(farApart(card(side('DE', berlin), side('US', { label: 'Seattle', lat: 47.6, lon: -122.3 }))), { km: 8100, rough: false }, 'with a city the number is as exact as the card');
  assert.equal(farApart(card(side('DE'), side('US', { label: 'Seattle', lat: 47.6, lon: -122.3 })))?.rough, true, 'a city on one side only keeps the picture rough, but only if the other country is not wide');
});

test('far: the picture names its places only when the card names both, in the reader’s language', () => {
  assert.equal(farPlaces(card(side('DE', berlin), side('PT', lisbon)), 'en'), 'Berlin, Germany – Lisbon, Portugal');
  assert.equal(farPlaces(card(side('DE', berlin), side('PT', lisbon)), 'de'), 'Berlin, Deutschland – Lisbon, Portugal');
  assert.equal(farPlaces(card(side('DE'), side('PT')), 'en'), 'Germany – Portugal');
  assert.equal(farPlaces(card(side(null), side('PT', lisbon)), 'en'), null);
});
