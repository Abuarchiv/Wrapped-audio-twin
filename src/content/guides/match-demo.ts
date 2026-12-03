// The four cases of the match guide, evaluated by the real matcher. Invented cards only: no user data, no API.
import type { StoredEntry } from '../../domain/types.ts';
import { normalizeEntry } from '../../server/entry.ts';
import { pairKey, statusFor } from '../../domain/match.ts';
import type { Verdict } from '../../domain/match.ts';

const paris = { country: 'FR', place: { label: 'Paris', lat: 48.86, lon: 2.35 }, age: 31, sign: 'virgo', listen: 'latenight', joined: { y: 2018, m: 11 } };
const berlin = { country: 'DE', place: { label: 'Berlin', lat: 52.52, lon: 13.41 }, age: 29, sign: 'pisces', listen: 'morning', joined: { y: 2016, m: 4 } };
const make = (id: string, self: object, claim: object): StoredEntry => ({ ...normalizeEntry({ alias: id, contact: `@example-${id}`, consent: { store: true, adult: true }, self, claim }), id });
const A = make('A', { ...berlin, artists: ['Neon Heron', 'Paper Orbit'], songs: ['Blue Signal - Paper Orbit'] }, { ...paris, link: { artists: ['Neon Heron', 'Paper Orbit'] }, gift: { title: 'Afterlight', artist: 'Neon Heron' } });
const B = make('B', { ...paris, artists: ['Paper Orbit', 'Neon Heron'], songs: ['Afterlight - Neon Heron'] }, { ...berlin, link: { artists: ['Paper Orbit', 'Neon Heron'] }, gift: { title: 'Blue Signal', artist: 'Paper Orbit' } });
const C = make('C', { ...paris, joined: { y: 2022, m: 2 }, artists: ['Silver Grid'] }, { country: 'MX', age: 23, sign: 'leo', gift: { title: 'Drift' } });
// B's double: same self, and a connection card that names the same two artists, so nothing tells the two apart.
const D: StoredEntry = { ...B, id: 'D', claim: { ...C.claim, link: B.claim.link } };
const pair = pairKey(A.id, B.id);
const yes: Verdict = { confirm: 1, share: 1 };

export interface MatchDemo {
  /** Both cards fit: a two-way match is shown. */
  matching: boolean;
  /** Same city and age, different music: a substitute twin is shown (must be false). */
  lookalike: boolean;
  /** Two equally plausible people: one of them is picked anyway (must be false). */
  ambiguous: boolean;
  /** The chat opens after a single yes (must be false). */
  oneYes: boolean;
  /** The chat opens after both said yes. */
  twoYeses: boolean;
}

export function runMatchDemo(): MatchDemo {
  const links = (entries: StoredEntry[], verdicts = new Map<string, Verdict>()) => statusFor(A, entries, verdicts).links;
  const entries = [A, B, C];
  return {
    matching: links(entries).some((l) => l.pair === pair && l.kind === 'mutual'),
    lookalike: links([A, C]).length !== 0,
    ambiguous: links([A, B, D]).some((l) => l.kind !== 'inbound'),
    oneYes: Boolean(links(entries, new Map([[`${pair}|A`, yes]]))[0]?.connected),
    twoYeses: Boolean(links(entries, new Map([[`${pair}|A`, yes], [`${pair}|B`, yes]]))[0]?.connected),
  };
}

/** A build must never publish an example whose advertised outcome disagrees with the matcher. */
export function assertMatchDemo(demo: MatchDemo = runMatchDemo()): void {
  if (!demo.matching || demo.lookalike || demo.ambiguous || demo.oneYes || !demo.twoYeses) throw new Error(`Match demo: the matcher no longer produces the advertised results (${JSON.stringify(demo)})`);
}
