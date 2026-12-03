import { normalizeEntry } from '../lib/entry.js';
import { statusFor, pairKey } from '../lib/match.js';

// These are invented examples, built and evaluated offline. No user data or API.
const paris = { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, sign: 'virgo', listen: 'latenight', joined: { y: 2018, m: 11 } };
const berlin = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.41 }, age: 29, sign: 'pisces', listen: 'morning', joined: { y: 2016, m: 4 } };
const make = (id, self, claim) => ({ id, ...normalizeEntry({ alias: id, contact: '@example-' + id, consent: { store: true, adult: true }, self, claim }) });
const A = make('A', { ...berlin, artists: ['Neon Heron', 'Paper Orbit'], songs: ['Blue Signal - Paper Orbit'] }, { ...paris, link: { artists: ['Neon Heron', 'Paper Orbit'] }, gift: { title: 'Afterlight', artist: 'Neon Heron' } });
const B = make('B', { ...paris, artists: ['Paper Orbit', 'Neon Heron'], songs: ['Afterlight - Neon Heron'] }, { ...berlin, link: { artists: ['Paper Orbit', 'Neon Heron'] }, gift: { title: 'Blue Signal', artist: 'Paper Orbit' } });
const C = make('C', { ...paris, joined: { y: 2022, m: 2 }, artists: ['Silver Grid'] }, { country: 'MX', age: 23, sign: 'leo', gift: { title: 'Drift' } });
const D = { ...B, id: 'D', claim: C.claim };
const pair = pairKey(A.id, B.id);
const yes = { confirm: 1, share: 1 };
export function runMatchDemo() {
  const links = (entries, verdicts = new Map()) => statusFor(A, entries, verdicts).links;
  const entries = [A, B, C];
  return {
    matching: links(entries).some(l => l.pair === pair && l.kind === 'mutual'),
    lookalike: links([A, C]).length !== 0,
    ambiguous: links([A, B, D]).some(l => l.kind !== 'inbound'),
    oneYes: Boolean(links(entries, new Map([[pair + '|A', yes]]))[0]?.contact),
    twoYeses: Boolean(links(entries, new Map([[pair + '|A', yes], [pair + '|B', yes]]))[0]?.contact),
  };
}
