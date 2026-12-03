import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { prefersReducedMotion } from './hooks.ts';

/** A sentence whose words arrive one after the other. */
export function Words({ text, className }: { text: string; className: string }) {
  return (
    <p className={className}>
      {text.split(' ').map((word, i) => <span className="w" key={i} style={{ '--i': i } as CSSProperties}>{word}{' '}</span>)}
    </p>
  );
}

interface CountUpProps {
  to: number;
  locale: string;
  /** The praise Wrapped hands out on the way up, from mild to loud. */
  cheers: readonly string[];
  /** What stands above the number before the first praise, e.g. the answer to a guess. */
  lead?: string;
}

/** A number that counts up once, with praise on the way (brand book, chapter 13). */
export function CountUp({ to, locale, cheers, lead = '' }: CountUpProps) {
  const [at, setAt] = useState(() => (prefersReducedMotion() ? 1 : 0));
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const f = Math.min(1, (now - start) / 2400);
      setAt(f);
      if (f < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to]);
  // Fast at first, slow at the end: the last numbers are the ones people read.
  const shown = Math.round(to * (1 - (1 - at) ** 3));
  const cheer = at < 0.28 ? lead : cheers[at < 0.42 ? 0 : at < 0.56 ? 1 : at < 0.84 ? 2 : 3] ?? '';
  return (
    <>
      {/* Keyed by word, so each new praise pops in. */}
      <p className="ramp" aria-hidden="true"><span key={cheer}>{cheer || ' '}</span></p>
      {/* Sized for the final number, so three digits and more still fit a phone and nothing jumps while counting. */}
      <p className="numeral" data-chars={new Intl.NumberFormat(locale).format(to).length}>{new Intl.NumberFormat(locale).format(shown)}</p>
    </>
  );
}
