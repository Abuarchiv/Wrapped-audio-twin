import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api } from '../client/api.ts';
import type { Field } from '../client/field.ts';
import { FINALE_ONE, dropScene, finaleScene, homeScene, introScene, readingScene } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { Words } from './CountUp.tsx';
import { prefersReducedMotion } from './hooks.ts';
import { HomeShare, ProofMoment } from './HomeProof.tsx';
import { Moment, StageHeld } from './Moment.tsx';
import { PeekMoment } from './Peek.tsx';
import { StandMoments } from './Pulse.tsx';

// Only the very first picture after loading the page opens out of the colour.
let opened = false;

/** Where the label of the first screen starts, in page coordinates. Laid out, not drawn: the entrance moves the plate by a transform, and that is not meant. */
function plateTop(root: HTMLElement | null): number | undefined {
  const plate = root?.querySelector<HTMLElement>('.frame .plate');
  if (!plate?.offsetParent) return undefined;
  let y = 0;
  for (let n: HTMLElement | null = plate; n; n = n.offsetParent as HTMLElement | null) y += n.offsetTop;
  return y;
}

export interface HomeStoryProps {
  /** Files hover over the window. */
  over: boolean;
  /** What went wrong with the last pick, if anything. */
  note: string;
  /** Opens the file picker. */
  pick(): void;
  /** Pairs of invented strangers the stress test tried, for the proof below the first screen. */
  tries: number;
}

/**
 * The home page is told by scrolling. The first screen is the one task: the mark in its rings and the way to hand
 * over the screenshots. Below it comes the state of the search, one screen per fact (see `StandMoments`), the question
 * whether a card already describes the reader, and at the end two bodies that scrolling pulls together until they are one, with the same task again.
 */
export function HomeStory({ over, note, pick, tries }: HomeStoryProps) {
  const { t, stage, layout } = useApp();
  const root = useRef<HTMLDivElement>(null);
  // One "started" per visit, however often the task is clicked: the home page shows it twice.
  const started = useRef(false);
  // While files hover over the window the aura has the picture.
  useEffect(() => {
    if (!over) return;
    stage.story('match');
    stage.show(dropScene(stage.shots()));
  }, [stage, layout, over]);
  // The mark stands in the room above the label, and the label's height depends on the language and on the font that has loaded by now:
  // when it changes, the mark follows.
  useEffect(() => {
    const plate = root.current?.querySelector('.frame .plate');
    if (!plate) return;
    const refit = (): void => { if (opened && !over && scrollY < innerHeight / 2) stage.show(homeScene(stage.shots(), plateTop(root.current))); };
    const watcher = new ResizeObserver(refit);
    watcher.observe(plate);
    void document.fonts?.ready.then(refit);
    return () => watcher.disconnect();
  }, [stage, layout, over]);
  // Cookieless funnel count: only the event name is sent, nothing about the person.
  const countStart = (): void => {
    if (started.current) return;
    started.current = true;
    void api.count('start').catch(() => { /* the way in must work even if the counter does not */ });
  };
  const action = (extra?: ReactNode) => (
    <div className="home-action">
      {/* That the pictures stay on the device is said right beside the button that opens the gallery. */}
      <div className="pick-row">
        <button type="button" className="btn" aria-describedby="drop-promise" onClick={() => { countStart(); pick(); }} onPointerEnter={() => stage.field.beat(0.22)}>{t.dropPick}</button>
        <span className="stays" data-stays>{t.front.stays}</span>
      </div>
      <a className="textlink" href="#/add?type" data-go onClick={countStart}>{t.dropType}</a>
      {extra}
    </div>
  );
  const down = (): void => root.current?.querySelector('.moment ~ .moment')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  return (
    <StageHeld value={over}>
      <div className="scrolly" ref={root}>
        <Moment
          story="you" className="frame" carry
          scene={(s) => {
            if (!opened) { opened = true; stage.show(introScene(s), { snap: true }); }
            return homeScene(s, plateTop(root.current));
          }}
        >
          <div className="plate" hidden={over}>
            <p className="kicker">{t.dropKicker}</p>
            <Words className="say" text={t.dropTitle} pair />
            <p className="sub">{t.r2s}</p>
          </div>
          <div className="frame-foot">
            {/* Which pictures to bring, for screen readers: the button and "stays on your device" say the rest. */}
            <p className="sr" id="drop-promise">{t.dropPromise}</p>
            {/* The note only says something when a pick went wrong. */}
            {action(<p className="drop-note" role="status">{note}</p>)}
            <button type="button" className="nextb" data-next onClick={down}><span aria-hidden="true">↓</span>{t.state.title}</button>
          </div>
        </Moment>
        <StandMoments />
        {/* Why the numbers can be trusted. */}
        <ProofMoment tries={tries} />
        {/* Before the last screen asks for a card: is one already about the reader? */}
        <PeekMoment />
        <Finale>{action()}</Finale>
        {/* A pair forms only if the twin hears of the site too: the invitation does not wait for a card. */}
        <HomeShare />
        {/* On the aura, type is stage ink in the poster voice. */}
        <p className="drop-word poster" hidden={!over}>{t.dropRelease}</p>
      </div>
    </StageHeld>
  );
}

/**
 * The bodies of the last screen belong to it: while it comes up they come up with it (standing where the screen will hold them,
 * they lay on the check's button above it), and once it stops standing still they leave with it (left behind, the one body lay
 * under the buttons below).
 */
function keepWith(field: Field, box: DOMRect): void {
  field.offsetY = box.top > 0 ? -box.top : Math.max(0, innerHeight - box.bottom);
}

/** The last screen stays put while the page scrolls on: the scrolling moves the two bodies instead, until they are one. */
function Finale({ children }: { children: ReactNode }) {
  const { t, stage } = useApp();
  const ref = useRef<HTMLDivElement>(null);
  const progress = useRef(0);
  const [one, setOne] = useState(false);
  // True once the last screen has scrolled up past the line where moments take the stage (see Moment).
  const gone = useRef(false);
  useEffect(() => {
    let raf = 0;
    const follow = (): void => {
      const box = ref.current?.getBoundingClientRect();
      if (!box || box.top > innerHeight * 0.58) return;
      keepWith(stage.field, box);
      // The invitation and the questions below it are text from top to bottom: the rings calm down to those of a reading page.
      // Only the rings change (and the pointer stops being a cell that would lie on the words), so the body keeps leaving with its
      // screen; scrolling back, the moment shows its own scene again.
      const past = box.bottom < innerHeight * 0.58;
      if (past && !gone.current) { const { ink, ...calm } = readingScene(); void ink; stage.field.set({ ...calm, free: 0 }); }
      gone.current = past;
      if (box.bottom < 0) return;
      const p = Math.min(1, Math.max(0, -box.top / Math.max(1, box.height - innerHeight)));
      progress.current = p;
      setOne(p >= FINALE_ONE);
      if (p < FINALE_ONE) stage.field.set({ cells: finaleScene(stage.shots(), p).cells });
    };
    const onScroll = (): void => { cancelAnimationFrame(raf); raf = requestAnimationFrame(follow); };
    addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', onScroll); };
  }, [stage]);
  useEffect(() => {
    // The moment has just shown the scene of its new colour, and showing a scene puts the picture back on the window: when the
    // screen had already begun to leave, the body would stay behind on the line until the next scroll.
    const raf = requestAnimationFrame(() => {
      const box = ref.current?.getBoundingClientRect();
      if (box && box.top <= innerHeight * 0.58) keepWith(stage.field, box); // only once it has the stage, as in follow
    });
    if (one) {
      stage.field.beat(1.3);
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([14, 60, 22]); // browsers refuse to vibrate before the first tap
    }
    return () => cancelAnimationFrame(raf);
  }, [stage, one]);
  return (
    <div className="finale" ref={ref}>
      {/* The line's top within the screen that stands still, which is its place in the window: on a short screen the bodies keep above it. */}
      <Moment
        story={one ? 'match' : 'twin'} className="frame"
        scene={(s) => {
          // The moment takes the stage while its screen is still coming up: the bodies come up with it from the next frame on.
          requestAnimationFrame(() => { const box = ref.current?.getBoundingClientRect(); if (box && box.top <= innerHeight * 0.58) keepWith(stage.field, box); });
          return finaleScene(s, progress.current, ref.current?.querySelector<HTMLElement>('.plate')?.offsetTop);
        }}
      >
        {/* Keyed, so the line arrives again when the two have become one. */}
        <div className="plate" key={String(one)}>
          <Words className="say" text={one ? t.r5 : t.r4} pair />
          {/* Before the two meet: what happens when nobody is one's twin. */}
          <p className="sub">{one ? t.r5s : t.dropNoTwin}</p>
        </div>
        <div className="frame-foot">{children}</div>
      </Moment>
    </div>
  );
}
