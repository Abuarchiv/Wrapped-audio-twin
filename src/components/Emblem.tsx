import { useEffect, useRef } from 'react';
import { emblemScene, flowCellsHeight } from '../client/scenes.ts';
import type { EmblemShape, Story } from '../client/scenes.ts';
import { useOptionalApp } from './app-context.ts';

/**
 * The small chrome object above the title of a quiet view, as the steps of the form have one. It stands in the page
 * and scrolls away with it; a new shape lets the cells flow from one into the other.
 */
export function Emblem({ shape, story = 'you' }: { shape: EmblemShape; story?: Story }) {
  // Pages render on the server first: the stage arrives after hydration.
  const app = useOptionalApp(), stage = app?.stage, layout = app?.layout;
  const el = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!stage) return;
    const node = el.current, s = stage.shots(), height = flowCellsHeight(s);
    node?.style.setProperty('--duo-h', `${height}px`);
    // Measured in the layout, not on screen: while the view arrives it is still scaled.
    let top = 0;
    for (let n: HTMLElement | null = node; n; n = n.offsetParent as HTMLElement | null) top += n.offsetTop;
    stage.story(story);
    stage.show(emblemScene(s, story, shape, top + height / 2), { tied: true });
  }, [stage, layout, shape, story]);
  return <div className="duo" aria-hidden="true" ref={el} />;
}
