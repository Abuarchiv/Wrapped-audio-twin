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
 * What the screenshots said, told back as a short story before the form: one clue per picture, each arriving out
 * of the colour. This is the moment the site has something to show, so it shows it the way Wrapped would.
 * Tapping goes on; the last picture hands over to the form, where everything can be corrected.
 */
export function Reveal({ clues, onDone }: { clues: Clue[]; onDone(): void }) {
  const { t, locale, stage, layout } = useApp();
  const [at, setAt] = useState(0);
  const done = at >= clues.length, clue = clues[Math.min(at, clues.length - 1)];
  const nextButton = useRef<HTMLButtonElement>(null);

  const step = (): void => { if (done) onDone(); else setAt(at + 1); };
  const onStep = useEffectEvent(step), onEnd = useEffectEvent(onDone);
  useEffect(() => { nextButton.current?.focus({ preventScroll: true }); }, []);
  useEffect(() => {
    stage.story('twin');
    stage.field.flood(900, 0.6);
    stage.field.beat(0.8);
    stage.show(storyScene(stage.shots(), 'twin', done ? 'one' : clue?.cells ?? 'near'));
  }, [stage, layout, at, done, clue]);
  useEffect(() => {
    const timer = setTimeout(() => onStep(), done ? 1500 : clue?.count != null ? 3300 : 2300);
    return () => clearTimeout(timer);
  }, [at, done, clue]);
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
    <section className="story reveal" aria-roledescription={t.yRole} onClick={tap}>
      <div className="story-bars" aria-hidden="true">
        {clues.map((c, k) => <span key={k} className={k < at ? 'done' : k === at ? (c.count != null ? 'run mid' : 'run short') : undefined} />)}
      </div>
      <button type="button" className="textlink story-skip" data-reveal="skip" onClick={onDone}>{t.ySkip}</button>
      <div className="story-text" aria-live="polite">
        {/* Keyed by picture, so the text arrives again on every one. */}
        <Fragment key={at}>
          {done || !clue ? <Words className="say" text={t.revDone} /> : (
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
