// Belastungsprobe: dichte, ähnliche Bevölkerung. Misst, ob zufällige Doppelgänger als Twin gemeldet werden.
import test from 'node:test';
import assert from 'node:assert/strict';
import { statusFor, buildStats, pairKey } from '../lib/match.js';
import { normalizeEntry } from '../lib/entry.js';

let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const pick = (a) => a[Math.floor(rnd() * a.length)];
const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
const LISTEN = ['morning', 'afternoon', 'evening', 'latenight'];
const CITIES = [['ES', 41.39, 2.17], ['DE', 52.52, 13.4], ['MX', 19.43, -99.13], ['US', 40.71, -74.01], ['BR', -23.55, -46.63], ['FR', 48.86, 2.35]];
const POP = ['Taylor Swift', 'Bad Bunny', 'Karol G', 'Kendrick Lamar', 'Rosalía', 'SZA', 'Peso Pluma', 'Billie Eilish', 'Drake', 'The Weeknd', 'Feid', 'Dua Lipa'];
const NICHE = Array.from({ length: 4000 }, (_, i) => `Niche Artist ${i}`);

const person = () => {
  const [cc, lat, lon] = pick(CITIES);
  return { country: cc, place: { lat: lat + (rnd() - 0.5) * 0.4, lon: lon + (rnd() - 0.5) * 0.4 }, age: int(18, 40), sign: pick(SIGNS), listen: pick(LISTEN), joined: { y: int(2014, 2024), m: int(1, 12) } };
};
// Was ein Rückblick über eine Person zeigt: Stadt (nächste Großstadt), Eckdaten, zwei geteilte Artists.
const cardOf = (s, shared) => {
  const city = CITIES.find(([cc]) => cc === s.country);
  return { country: s.country, place: { label: 'x', lat: city[1], lon: city[2] }, age: s.age, sign: s.sign, listen: s.listen, joined: s.joined, link: { artists: shared, genre: 'pop' } };
};
const make = (id, self, claim) => ({ id, ...normalizeEntry({ contact: `@${id}`, consent: { adult: true, store: true }, self, claim }) });

function population({ niche }) {
  const list = [];
  // 1400 Menschen, deren Twin nicht eingetragen ist: ihr Rückblick beschreibt eine Person, die es hier nicht gibt.
  for (let i = 0; i < 1400; i++) {
    const self = { ...person(), artists: [pick(POP), pick(POP), pick(POP)], genres: ['pop'] };
    const ghost = person();
    list.push(make(`solo${i}`, self, cardOf(ghost, niche ? [pick(NICHE), pick(POP)] : [pick(POP), pick(POP)])));
  }
  // 50 echte, gegenseitige Paare.
  const pairs = [];
  for (let i = 0; i < 50; i++) {
    const shared = niche ? [pick(NICHE), pick(POP)] : [pick(POP), pick(POP)];
    const a = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    const b = { ...person(), artists: [...shared, pick(POP)], genres: ['pop'] };
    list.push(make(`a${i}`, a, cardOf(b, shared)), make(`b${i}`, b, cardOf(a, shared)));
    pairs.push(pairKey(`a${i}`, `b${i}`));
  }
  return { list, pairs: new Set(pairs) };
}

function measure(opts) {
  const { list, pairs } = population(opts);
  const st = buildStats(list);
  const found = new Set(), wrong = new Set();
  for (const u of list) {
    for (const l of statusFor(u, list, new Map(), st).links) (pairs.has(l.pair) ? found : wrong).add(l.pair);
  }
  return { recall: found.size / pairs.size, wrong: wrong.size };
}

test('dichte Bevölkerung, nur populäre Artists: kein falscher Treffer', () => {
  const r = measure({ niche: false });
  console.log(`  populär: ${Math.round(r.recall * 100)} % der echten Paare gefunden, ${r.wrong} falsche Verbindungen`);
  assert.equal(r.wrong, 0);
});

test('dichte Bevölkerung, ein spezieller Artist auf der Karte: kein falscher Treffer, fast alle gefunden', () => {
  const r = measure({ niche: true });
  console.log(`  speziell: ${Math.round(r.recall * 100)} % der echten Paare gefunden, ${r.wrong} falsche Verbindungen`);
  assert.equal(r.wrong, 0);
  assert.ok(r.recall >= 0.9);
});
