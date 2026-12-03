import { useEffect } from 'react';
import { readingScene } from '../client/scenes.ts';
import { useOptionalApp } from './app-context.ts';

/**
 * A guide as it came out of the build: ready-made HTML from src/content/guides (our own static texts).
 * It is fully there without JavaScript; once the stage exists, a sliver of the globe sits behind it.
 */
export function GuideArticle({ html, className }: { html: string; className: string }) {
  const app = useOptionalApp();
  const stage = app?.stage, layout = app?.layout;
  useEffect(() => { stage?.show(readingScene(stage.shots(), 20)); }, [stage, layout]);
  return <article className={`legal-page guide ${className}`.trim()} dangerouslySetInnerHTML={{ __html: html }} />;
}
