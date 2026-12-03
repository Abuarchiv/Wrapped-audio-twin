import { useEffect, useRef } from 'react';
import { readingScene } from '../client/scenes.ts';
import { LEGAL, legalOperator } from '../content/legal.ts';
import type { LegalPage as LegalPageName } from '../content/legal.ts';
import { useApp } from './app-context.ts';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/** Legal notice or privacy policy. The texts are our own static HTML (src/content/legal.ts), never user input. */
export function LegalPage({ page }: { page: LegalPageName }) {
  const { t, locale, stage, layout } = useApp();
  const article = useRef<HTMLElement>(null);
  const [title, body] = LEGAL[locale][page];
  useEffect(() => { stage.story('you'); stage.show(readingScene()); }, [stage, layout]); // only a breath of the rings: this is for reading
  useEffect(() => { article.current?.querySelector('h1')?.focus({ preventScroll: true }); }, [page]);
  const html = `<h1 class="title" tabindex="-1">${esc(title)}</h1>${body(legalOperator(locale))}<div class="row"><a class="btn-line" href="#/">${esc(t.back)}</a></div>`;
  return <article className="legal-page" ref={article} dangerouslySetInnerHTML={{ __html: html }} />;
}
