import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
import type { PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { prefersReducedMotion } from './hooks.ts';

// A file of its own: the top row shows it on the home page, and the whole view of the numbers (Pulse.tsx) loads only when opened.

/** The live fact in the top row. It tells one thing at a time (cards waiting, new ones, pairs, countries) and opens the whole picture. */
export function NowPill({ pulse, t, locale }: { pulse: PulseResponse; t: Messages; locale: string }) {
  const stand = pulse.stand as PulseResponse['stand'] | undefined; // an answer cached before this existed has none
  const facts: [number, string][] = [[pulse.entries, t.nowWaiting]];
  if (stand && stand.day > 0 && stand.day < pulse.entries) facts.push([stand.day, t.state.pill.day(stand.day)]); // not the same number twice
  if (stand && stand.twins > 0) facts.push([stand.twins, t.state.pill.twins(stand.twins)]);
  if (stand && stand.countries >= 3) facts.push([stand.countries, t.state.pill.countries(stand.countries)]);
  const [turn, setTurn] = useState(0);
  const many = facts.length > 1;
  useEffect(() => {
    if (!many || prefersReducedMotion()) return;
    // On a small phone the pill stays on its first fact: a longer one broke onto a second line, and the way back beside it
    // reflowed with it, so the whole top row jumped every few seconds.
    const narrow = matchMedia('(max-width: 400px)');
    const timer = setInterval(() => setTurn((n) => (narrow.matches ? 0 : n + 1)), 3600);
    return () => clearInterval(timer);
  }, [many]);
  const [count, label] = facts[turn % facts.length] ?? [pulse.entries, t.nowWaiting];
  // On the home page the state of the search is further down the same page: the pill scrolls there.
  const down = (e: MouseEvent): void => {
    const stand = document.getElementById('stand');
    if (!stand) return;
    e.preventDefault();
    stand.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <a className="nowp" href="#/pulse" onClick={down}>
      <span className="eq" aria-hidden="true"><i /><i /><i /></span>
      {/* Keyed by turn, so each fact comes in anew. */}
      <span className="nowp-fact" key={turn}><b>{new Intl.NumberFormat(locale).format(count)}</b> {label}</span>
    </a>
  );
}
