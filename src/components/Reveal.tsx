import { Fragment, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { storyScene } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { CountUp, Words } from './CountUp.tsx';

/** One thing the screenshots said about the twin, shown as a picture of its own. */
export interface Clue {
  /** The small line above, in the words of the card ("Your audio twin is close to"). */
  label: string;
  /** What the card said. */
  value: string;
  /** Set when the value is a number that may count up. */
  count?: number;
  /** A quiet line below the value. */
  sub?: string;
  /** What the cells do behind it. */
  cells: Parameters<typeof storyScene>[2];
}

/**
 * What the screenshots said, told back as a short story before the card: one clue per picture, each arriving out
 * of the colour. This is the moment the site has something to show, so it shows it the way Wrapped would.
 * Tapping goes on; the last clue hands over to the card, where everything can be corrected.
 */
export function Reveal({ clues, onDone, searching = false }: { clues: Clue[]; onDone(): void; /** The count of cards before the answer, not the clues of a card. */ searching?: boolean }) {
  const { t, locale, stage, layout } = useApp();
  const [at, setAt] = useState(0);
  const clue = clues[Math.min(at, clues.length - 1)];
  const nextButton = useRef<HTMLButtonElement>(null);
  // WCAG 2.2.1 and 2.2.2: a clue that gives way to the next one by itself can be held.
  const [paused, setPaused] = useState(false);

  // The last clue hands over at once: the card that follows is the summary, so no picture announces it.
  const step = (): void => { if (at + 1 >= clues.length) onDone(); else setAt(at + 1); };
  const onStep = useEffectEvent(step), onEnd = useEffectEvent(onDone);
  useEffect(() => { nextButton.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    stage.story('twin');
    stage.field.flood(900, 0.6);
    stage.field.beat(0.8);
    stage.show(storyScene(stage.shots(), 'twin', clue?.cells ?? 'near'));
  }, [stage, layout, at, clue]);
  useEffect(() => {
    if (paused) return;
    const timer = setTimeout(() => onStep(), clue?.count != null ? 3300 : 2300);
    return () => clearTimeout(timer);
  }, [at, clue, paused]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onEnd();
      else if (e.key === 'ArrowRight') onStep();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const tap = (e: MouseEvent<HTMLElement>): void => { if (!(e.target as Element).closest('button, a')) step(); };
  return (
    <section className="story reveal" aria-roledescription={t.yRole} data-searching={searching || undefined} onClick={tap}>
      <div className="story-bars" aria-hidden="true">
        {clues.map((c, k) => <span key={k} className={k < at || (k === at && paused) ? 'done' : k === at ? (c.count != null ? 'run mid' : 'run short') : undefined} />)}
      </div>
      <button type="button" className="textlink story-skip story-pause" data-reveal="pause" onClick={() => setPaused(!paused)}>{paused ? t.yPlay : t.yPause}</button>
      <button type="button" className="textlink story-skip" data-reveal="skip" onClick={onDone}>{t.ySkip}</button>
      <div className="story-text" aria-live="polite">
        {/* Keyed by picture, so the text arrives again on every one. */}
        <Fragment key={at}>
          {clue && (
            <>
              <p className="lede">{clue.label}</p>
              {clue.count != null ? <CountUp to={clue.count} locale={locale} cheers={['', '', '', '']} /> : <Words className="say big" text={clue.value} />}
              {clue.sub && <p className="sub">{clue.sub}</p>}
            </>
          )}
        </Fragment>
      </div>
      <div className="story-nav">
        <button type="button" className="btn" data-reveal="next" ref={nextButton} onClick={step}>{t.next}</button>
      </div>
    </section>
  );
}
