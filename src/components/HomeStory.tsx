import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, MouseEvent as ReactMouseEvent } from 'react';
import { HOME_PLATES, MELT, bodiesAt, dropScene, homeGap, homeScene, introScene } from '../client/scenes.ts';
import type { Point } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { Words } from './CountUp.tsx';
import { prefersReducedMotion } from './hooks.ts';

/** How long a picture stays before the next one comes. */
const DWELL = 5600;
/** Holding the picture for longer than this pauses it, as in Wrapped; letting go then does not advance. */
const HOLD = 320;
/** A finger that travels this far sideways has swiped. */
const SWIPE = 48;
// Only the very first picture after loading the page opens out of the colour.
let opened = false;

export interface HomeStoryProps {
  /** Files hover over the window. */
  over: boolean;
  /** What went wrong with the last pick, if anything. */
  note: string;
  /** Opens the file picker. */
  pick(): void;
}

/**
 * The home page plays like a Wrapped story, and like Wrapped it lets people do something in it. Four pictures:
 * the mark in its rings; two bodies to pull together; a guess before the count; the two as one.
 * Tapping right goes on, tapping left goes back, a swipe does the same, holding pauses.
 * The action stays where it is through every picture.
 */
export function HomeStory({ over, note, pick }: HomeStoryProps) {
  const { t, stage, layout } = useApp();
  const [plate, setPlate] = useState(0);
  /** Counts up while a picture stands: the cells play a small scene of their own (see `homeScene`). */
  const [beat, setBeat] = useState(0);
  /** Goes up whenever the current picture starts over, after a pause. */
  const [run, setRun] = useState(0);
  const [held, setHeld] = useState(false);
  /** The two bodies were pulled together by hand: the last picture says so. */
  const [won, setWon] = useState(false);
  const down = useRef({ at: 0, x: 0, swiped: false });
  /** While a body is in the hand: which one, and where the other stands. In mark units. */
  const drag = useRef<{ body: 'a' | 'b'; other: Point } | null>(null);
  const still = prefersReducedMotion();
  const plates = [
    { line: t.dropTitle, sub: t.r2s },
    { line: t.r4, sub: still ? t.r4s : t.dragHint },
    { line: t.dropNoTwin, sub: '' },
    { line: t.r6, sub: t.r5s },
  ];
  const current = plates[plate] ?? plates[0];
  const auto = !over && !held && !still;

  useEffect(() => {
    stage.story(over ? 'match' : HOME_PLATES[plate] ?? 'you');
    const s = stage.shots();
    if (!opened) {
      opened = true;
      stage.show(introScene(s), { snap: true });
    }
    stage.show(over ? dropScene(s) : homeScene(s, plate, beat));
  }, [stage, layout, plate, beat, over]);
  // While a picture stands, its scene moves on in small steps. Not while it is held: then the hand moves it.
  useEffect(() => {
    if (over || still || held || (plate !== 1 && plate !== 3)) return;
    const timer = setInterval(() => setBeat((n) => n + 1), plate === 3 ? 750 : 1700);
    return () => clearInterval(timer);
  }, [plate, over, still, held, run]);

  const go = (to: number): void => {
    setPlate(to);
    // Between two pictures the colour swells in from the edges and lets go again.
    stage.field.flood(1000, 0.62);
    stage.field.beat(0.6);
    navigator.vibrate?.(8);
  };
  const step = (by: number): void => { setBeat(0); setWon(false); go((plate + by + plates.length) % plates.length); };
  const onStep = useEffectEvent(step);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => onStep(1), DWELL);
    return () => clearTimeout(timer);
  }, [auto, plate, run]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof Element && e.target.closest('input, select, textarea')) return;
      if (e.key === 'ArrowRight') onStep(1); else if (e.key === 'ArrowLeft') onStep(-1);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  /** Where the pointer is, in the units the cells are placed in. */
  const inCells = (e: ReactPointerEvent<HTMLElement>): Point => {
    const { hero } = stage.shots();
    return { x: (e.clientX - hero.cx) / hero.cs, y: (e.clientY - hero.cy) / hero.cs };
  };
  const free = (target: EventTarget): boolean => !(target as Element).closest('button, a, input');
  const onDown = (e: ReactPointerEvent<HTMLElement>): void => {
    if (!free(e.target)) return;
    down.current = { at: performance.now(), x: e.clientX, swiped: false };
    setHeld(true);
    if (plate !== 1 || over || still) return;
    // A body under the pointer comes along with it.
    const at = inCells(e), gap = homeGap(stage.shots(), beat), a = { x: -gap, y: 0 }, b = { x: gap, y: 0 };
    const near = (c: Point): boolean => Math.hypot(at.x - c.x, at.y - c.y) < 105;
    if (near(a)) drag.current = { body: 'a', other: b }; else if (near(b)) drag.current = { body: 'b', other: a };
    if (drag.current) e.currentTarget.setPointerCapture(e.pointerId);
  };
  const onMove = (e: ReactPointerEvent<HTMLElement>): void => {
    const grabbed = drag.current;
    if (!grabbed) return;
    const at = inCells(e);
    stage.field.set({ cells: grabbed.body === 'a' ? bodiesAt(at, grabbed.other) : bodiesAt(grabbed.other, at) });
  };
  const onUp = (e: ReactPointerEvent<HTMLElement>): void => {
    if (!held) return;
    setHeld(false);
    const grabbed = drag.current;
    if (grabbed) {
      drag.current = null;
      down.current.swiped = true; // moving a body is neither a tap nor a swipe
      const at = inCells(e);
      if (Math.hypot(at.x - grabbed.other.x, at.y - grabbed.other.y) < MELT) {
        // Pulled together: the two stay one, and the story jumps to the picture that says what that takes.
        setWon(true);
        setBeat(1);
        stage.field.beat(1.3);
        go(3);
      } else stage.show(homeScene(stage.shots(), plate, beat)); // let go too early: it swings back
      return;
    }
    const dx = e.clientX - down.current.x;
    if (e.pointerType !== 'mouse' && Math.abs(dx) > SWIPE) { down.current.swiped = true; step(dx < 0 ? 1 : -1); }
    else if (performance.now() - down.current.at > HOLD) setRun((n) => n + 1); // it was a pause: the picture starts over
  };
  const tap = (e: ReactMouseEvent<HTMLElement>): void => {
    if (!free(e.target) || down.current.swiped || performance.now() - down.current.at > HOLD) return;
    step(e.clientX < innerWidth * 0.3 ? -1 : 1);
  };

  return (
    <div
      className={held ? 'frame held' : 'frame'} data-plate={plate} onClick={tap} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp}
      onPointerCancel={() => { drag.current = null; setHeld(false); }} onPointerLeave={() => { if (!drag.current) setHeld(false); }}
    >
      <div className="story-bars" aria-hidden="true">
        {plates.map((p, k) => <span key={k === plate ? `${k}-${run}` : k} className={k < plate || (k === plate && (over || still)) ? 'done' : k === plate ? 'run' : undefined} />)}
      </div>
      <div className="plate" data-plate={plate} aria-live="polite" hidden={over}>
        {/* Keyed by picture (and by the guess), so the text arrives again every time. */}
        <div className="plate-in" key={plate}>
          {plate === 0 && <p className="kicker">{t.dropKicker}</p>}
          {plate === 3 && won && <p className="ramp" aria-hidden="true"><span>{t.cheer[3]}</span></p>}
          <Words className="say" text={current?.line ?? ''} />
          {current?.sub && <p className="sub">{current.sub}</p>}
        </div>
      </div>
      {/* While files hover over the window the aura has the picture: on it, type is stage ink in the poster voice. */}
      <p className="drop-word poster" hidden={!over}>{t.dropRelease}</p>
      <div className="frame-foot">
        <button type="button" className="nextb" data-next onClick={() => step(1)}><span aria-hidden="true">↓</span>{t.next}</button>
        <div className="home-action">
          <button type="button" className="btn" onClick={pick} onPointerEnter={() => stage.field.beat(0.22)}>{t.dropPick}</button>
          <a className="textlink" href="#/add" data-go>{t.dropType}</a>
          {/* Only says something when a pick went wrong. */}
          <p className="drop-note" role="status">{note}</p>
        </div>
      </div>
    </div>
  );
}
