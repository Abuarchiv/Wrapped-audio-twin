import { useEffect } from 'react';
import { guideScene } from '../client/scenes.ts';
import { useOptionalApp } from './app-context.ts';

/**
 * A guide as it came out of the build: ready-made HTML from src/content/guides (our own static texts).
 * It is fully there without JavaScript; once the stage exists, a breath of the rings sits behind it and a small object beside it.
 */
export function GuideArticle({ html, className }: { html: string; className: string }) {
  const app = useOptionalApp();
  const stage = app?.stage, layout = app?.layout;
  useEffect(() => {
    if (!stage) return;
    stage.story('you');
    // Which object stands next to the text follows from the guide's address, so each guide keeps its own.
    stage.show(guideScene(stage.shots(), location.pathname.length), { tied: true });
  }, [stage, layout]);
  return <article className={`legal-page guide ${className}`.trim()} dangerouslySetInnerHTML={{ __html: html }} />;
}
