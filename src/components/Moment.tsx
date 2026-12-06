import { createContext, use, useEffect, useEffectEvent, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { FieldTarget } from '../client/field.ts';
import type { Shots, Story } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion } from './hooks.ts';

/** True while something else has the stage (files hovering over the window): moments then leave it alone. */
export const StageHeld = createContext(false);

interface MomentProps {
  story: Story;
  /** What the stage shows while this moment has it. */
  scene(s: Shots): FieldTarget;
  className?: string;
  id?: string;
  'aria-labelledby'?: string;
  /** The figures belong to this screen: they scroll with it instead of standing in the window, so its text never runs under them. */
  carry?: boolean;
  /** Content, or a function of "has reached the reader": numbers start counting then. */
  children: ReactNode | ((seen: boolean) => ReactNode);
}

/**
 * One screen of a page that is told by scrolling. When it reaches the reader, the stage changes to its scene and its
 * colour, and its content arrives (the stylesheet holds every animation inside until the class `in` is set).
 */
export function Moment({ story, scene, className = '', carry = false, children, ...rest }: MomentProps) {
  const { stage, layout } = useApp();
  const held = use(StageHeld);
  const ref = useRef<HTMLElement>(null);
  const [here, setHere] = useState(false);
  const [seen, setSeen] = useState(prefersReducedMotion);
  useEffect(() => {
    if (!ref.current) return;
    // A line a little below the middle of the window: whichever moment lies across it has the stage.
    const watcher = new IntersectionObserver(([entry]) => {
      const on = Boolean(entry?.isIntersecting);
      setHere(on);
      if (on) setSeen(true);
    }, { rootMargin: '-58% 0px -42% 0px' });
    watcher.observe(ref.current);
    return () => watcher.disconnect();
  }, []);
  const show = useEffectEvent(() => { stage.story(story); stage.show(scene(stage.shots())); });
  useEffect(() => { if (here && !held) show(); }, [here, held, layout, story]);
  // Showing a scene puts the picture back on the window; a carried one is moved to where the screen is, from the next frame on.
  useEffect(() => {
    if (!carry || !here || held) return;
    let raf = 0;
    // Where the screen stands in the layout, not on screen: the page comes in from below for 0.7 s, and a position read during that
    // put the first screen's mark down on its headline until the first scroll.
    const follow = (): void => {
      let top = 0;
      for (let n: HTMLElement | null = ref.current; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
      if (ref.current) stage.field.offsetY = scrollY - top;
    };
    const onScroll = (): void => { cancelAnimationFrame(raf); raf = requestAnimationFrame(follow); };
    raf = requestAnimationFrame(follow);
    addEventListener('scroll', onScroll, { passive: true });
    return () => { cancelAnimationFrame(raf); removeEventListener('scroll', onScroll); };
  }, [carry, here, held, layout, stage]);
  // The colour swells in at the edges when a moment takes over (not when the window changes its size). It stays at
  // the edges: the moment's content is already arriving in the middle.
  useEffect(() => {
    if (!here) return;
    stage.field.flood(800, 0.24);
    stage.field.beat(0.6);
  }, [here, stage]);
  return (
    <section ref={ref} className={`moment ${className}${seen ? ' in' : ''}`} data-story={story} {...rest}>
      {typeof children === 'function' ? children(seen) : children}
    </section>
  );
}
