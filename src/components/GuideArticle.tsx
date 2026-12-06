import { useEffect, useRef } from 'react';
import { liveLine } from '../client/proof.ts';
import { guideScene } from '../client/scenes.ts';
import { useOptionalApp, useSite } from './app-context.ts';

/**
 * A guide as it came out of the build: ready-made HTML from src/content/guides (our own static texts).
 * It is fully there without JavaScript; once the stage exists, a breath of the rings sits behind it and a small object beside it.
 */
export function GuideArticle({ html, className }: { html: string; className: string }) {
  const app = useOptionalApp();
  const stage = app?.stage, layout = app?.layout;
  const { t, locale, pulse } = useSite();
  const article = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!stage) return;
    stage.story('you');
    // Which object stands next to the text follows from the guide's address, so each guide keeps its own.
    stage.show(guideScene(stage.shots(), location.pathname.length), { tied: true });
  }, [stage, layout]);
  // The match guide leaves a place for the live count (cards, countries, pairs so far): the page is static, the numbers are not.
  // The article's HTML is never re-rendered (it is the same string), so writing into this one element is safe.
  useEffect(() => {
    const place = article.current?.querySelector('[data-live-line]');
    const line = liveLine(t, locale, pulse);
    if (!place || !line) return;
    const label = document.createElement('b');
    label.textContent = line.sofar;
    place.replaceChildren(label, ` ${line.facts.join(' · ')}`);
  }, [t, locale, pulse]);
  return <article ref={article} className={`legal-page guide ${className}`.trim()} dangerouslySetInnerHTML={{ __html: html }} />;
}
