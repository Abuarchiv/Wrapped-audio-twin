import type { PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';

/**
 * The honest live line under the stress test's number: how many cards, from how many countries, and how many pairs have
 * found each other so far. A pair that is not there yet is said as 0, not left out: a number that hides until it is
 * good news looks like a broken counter. Null while there is nothing to count.
 */
export function liveLine(t: Messages, locale: string, pulse: PulseResponse | null): { sofar: string; facts: string[] } | null {
  if (!pulse || pulse.entries === 0) return null;
  const number = new Intl.NumberFormat(locale);
  const stand = pulse.stand as PulseResponse['stand'] | undefined; // an answer cached before the totals existed has none
  const facts = [t.state.cards(pulse.entries)];
  if (stand) {
    if (stand.countries >= 2) facts.push(`${number.format(stand.countries)} ${t.state.pill.countries(stand.countries)}`);
    facts.push(`${number.format(stand.twins)} ${t.state.pill.twins(stand.twins)}`);
  }
  return { sofar: t.front.proof.sofar, facts };
}
