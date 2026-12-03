import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { outcomeText } from '../client/cards.ts';
import { storySlides } from '../client/story.ts';
import type { Entry, Link, PulseCell } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion } from './hooks.ts';

const NO_CELLS: readonly PulseCell[] = [];

/**
 * A match as a short story to tap through, as in Wrapped. Tapping right goes on, tapping left goes back;
 * the buttons below do the same for keyboards and screen readers.
 */
export function Story({ link, entry, onDone }: { link: Link; entry: Entry; onDone(): void }) {
  const { t, locale, stage, layout, pulse } = useApp();
  const cells = pulse?.cells ?? NO_CELLS;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- layout stands for "the window size changed"
  const slides = useMemo(() => storySlides(link, entry, stage.shots(), cells, t, locale), [link, entry, stage, layout, cells, t, locale]);
  const [position, setPosition] = useState(0);
  const index = Math.min(position, slides.length - 1), slide = slides[index];
  const auto = Boolean(slide) && !slide?.last && !prefersReducedMotion();
  const nextButton = useRef<HTMLButtonElement>(null);

  const step = (by: number): void => {
    const next = index + by;
    if (next < 0) return;
    if (next >= slides.length) onDone(); else setPosition(next);
  };
  const onStep = useEffectEvent(step), onEnd = useEffectEvent(onDone);

  useEffect(() => {
    scrollTo(0, 0);
    nextButton.current?.focus({ preventScroll: true });
  }, []);
  // Every picture comes out of the colour, as in Wrapped.
  useEffect(() => {
    if (!slide) return;
    stage.field.flood();
    stage.show(slide.scene);
  }, [stage, slide]);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => onStep(1), slide?.facts ? 8000 : 4800);
    return () => clearTimeout(timer);
  }, [auto, index, slide?.facts]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const onControl = e.target instanceof Element && e.target.closest('button, a, input'); // controls react to Enter and Space themselves
      if (e.key === 'ArrowRight' || (!onControl && (e.key === ' ' || e.key === 'Enter'))) { e.preventDefault(); onStep(1); }
      else if (e.key === 'ArrowLeft') onStep(-1);
      else if (e.key === 'Escape') onEnd();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!slide) return null;
  const tap = (e: MouseEvent<HTMLElement>): void => {
    if (stage.wasDragged() || (e.target as Element).closest('button, a')) return; // turning the globe is not a tap
    step(e.clientX < innerWidth * 0.3 ? -1 : 1);
  };
  return (
    <section className={slide.facts ? 'story has-facts' : 'story'} aria-roledescription={t.yRole} aria-label={t.yOf(index + 1, slides.length)} onClick={tap}>
      <div className="story-bars" aria-hidden="true">
        {slides.map((s, k) => <span key={k} className={k < index || (k === index && !auto) ? 'done' : k === index ? (s.facts ? 'run long' : 'run') : undefined} />)}
      </div>
      <button type="button" className="textlink story-skip" data-story="skip" onClick={onDone}>{t.ySkip}</button>
      <div className="story-text" aria-live="polite">
        {/* Keyed by slide, so the text animates in again on every picture. */}
        <Fragment key={index}>
          <h1 className={slide.facts ? 'title' : 'say'}>{slide.title}</h1>
          {slide.text && <p className="lede">{slide.text}</p>}
          {slide.facts && (
            <ul className="story-facts">
              {slide.facts.map((row) => <li key={row.label + row.value}><span className="k">{row.label}</span><span className="v">{row.value}</span><span className={`s ${row.outcome}`}>{outcomeText(t, row.outcome)}</span></li>)}
            </ul>
          )}
        </Fragment>
      </div>
      <div className="story-nav">
        <button type="button" className="btn-line" data-story="prev" hidden={index === 0} onClick={() => step(-1)}>{t.back}</button>
        <button type="button" className="btn" data-story="next" ref={nextButton} onClick={() => step(1)}>{slide.last ?? t.next}</button>
      </div>
    </section>
  );
}
