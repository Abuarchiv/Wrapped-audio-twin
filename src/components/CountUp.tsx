import { Fragment, useEffect, useEffectEvent, useState } from 'react';
import type { CSSProperties } from 'react';
import { prefersReducedMotion } from './hooks.ts';

/**
 * A sentence whose words arrive one after the other. The space stands between the words, not inside them: inside, each word
 * was a box that ended in a space, and the balancing of the lines could not see where a line may break ("Wrapped" stood alone).
 * `pair` keeps the first two words of a longer sentence together: balanced lines are as short as the longest word allows, and
 * on a phone that left "Wrapped" or "Somewhere," alone on the first line. Only for a headline whose size follows the screen's
 * width, so that two words always fit one line.
 */
export function Words({ text, className, as: Tag = 'p', id, pair = false }: { text: string; className: string; as?: 'p' | 'h2'; id?: string; pair?: boolean }) {
  const [first = '', second = '', ...rest] = text.split(' ');
  const words = pair && rest.length >= 2 ? [`${first}\u00a0${second}`, ...rest] : text.split(' ');
  return (
    <Tag className={className} id={id}>
      {words.map((word, i) => <Fragment key={i}>{i > 0 && ' '}<span className="w" style={{ '--i': i } as CSSProperties}>{word}</span></Fragment>)}
    </Tag>
  );
}

interface CountUpProps {
  to: number;
  locale: string;
  /** The praise Wrapped hands out on the way up, from mild to loud. Without it the number counts alone. */
  cheers?: readonly string[];
  /** False holds the count at zero, until the number has reached the reader. */
  run?: boolean;
  /** Lets a heading name itself with the number (`aria-labelledby`). */
  id?: string;
  /** The count has arrived. */
  onDone?(): void;
}

/** A number that counts up once, with praise on the way (brand book, chapter 13). */
export function CountUp({ to, locale, cheers, run = true, id, onDone }: CountUpProps) {
  const [at, setAt] = useState(() => (prefersReducedMotion() ? 1 : 0));
  const done = useEffectEvent(() => onDone?.());
  useEffect(() => {
    if (!run || prefersReducedMotion()) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number): void => {
      const f = Math.min(1, (now - start) / 2400);
      setAt(f);
      if (f < 1) raf = requestAnimationFrame(tick); else done();
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [to, run]);
  // Fast at first, slow at the end: the last numbers are the ones people read.
  const shown = Math.round(to * (1 - (1 - at) ** 3));
  const cheer = at < 0.28 ? '' : cheers?.[at < 0.42 ? 0 : at < 0.56 ? 1 : at < 0.84 ? 2 : 3] ?? '';
  return (
    <>
      {/* Keyed by word, so each new praise pops in. */}
      {cheers && <p className="ramp" aria-hidden="true"><span key={cheer}>{cheer || ' '}</span></p>}
      {/* Sized for the final number, so three digits and more still fit a phone and nothing jumps while counting. */}
      {/* The real number stays in the text, so readers, screen readers and search engines never get the counting zero. */}
      <p className="numeral" id={id} data-chars={new Intl.NumberFormat(locale).format(to).length}>
        <span aria-hidden="true">{new Intl.NumberFormat(locale).format(shown)}</span>
        <span className="sr">{new Intl.NumberFormat(locale).format(to)}</span>
      </p>
    </>
  );
}
