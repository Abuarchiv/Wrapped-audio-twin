import { useMemo, useState } from 'react';
import { saveDraft, loadDraft } from '../client/draft.ts';
import { go } from '../client/hash-route.ts';
import { clueRows } from '../client/poster-text.ts';
import { readRecognition, withClues } from '../client/recognition.ts';
import type { FactRow } from '../client/cards.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { useTitleFocus } from './hooks.ts';

/**
 * The page a recognition link opens: someone is looking for their twin, here is what Wrapped showed them, is it you?
 * The clues come from the link's fragment, so nothing was stored and nobody can see who opened it. "That's me" starts a
 * card with them as the reader's own details; "Not me" says thanks and leaves the normal way in.
 */
export function Recognise({ params }: { params: URLSearchParams }) {
  const { t, locale, setNewCardStep } = useApp();
  const clues = useMemo(() => readRecognition(params), [params]);
  const [no, setNo] = useState(false);
  const titleRef = useTitleFocus(no);
  const { rows, hop } = useMemo(() => (clues ? clueRows(clues, t, locale) : { rows: [], hop: null }), [clues, t, locale]);

  if (!clues || no) {
    return (
      <section className="flow solo recognise" aria-labelledby="rec-title" data-recognise={no ? 'no' : 'bad'}>
        <Emblem shape={no ? 'ring' : 'lost'} story={no ? 'you' : 'twin'} />
        <h1 className="title" id="rec-title" tabIndex={-1} ref={titleRef}>{no ? t.recThanks : t.recBad}</h1>
        <p className="quiet">{no ? t.recThanksText : t.recBadText}</p>
        <div className="row"><a className="btn" href="#/add">{t.recAdd}</a></div>
      </section>
    );
  }
  const facts: FactRow[] = rows.map((row) => ({ ...row, outcome: 'unknown' }));
  const yes = (): void => {
    saveDraft(withClues(loadDraft(), clues));
    setNewCardStep(0);
    go('#/add?from=you');
  };
  return (
    <section className="flow solo recognise" aria-labelledby="rec-title" data-recognise="ask">
      <Emblem shape="pair" story="you" />
      <h1 className="title" id="rec-title" tabIndex={-1} ref={titleRef}>{t.recTitle}</h1>
      <article className="link-card rec-card">
        <p className="quiet">{t.recLede}</p>
        {facts.length > 0 && <FactList rows={facts} />}
        {hop && <p className="rec-hop" data-rec-hop>{hop} <span aria-hidden="true">…</span></p>}
      </article>
      <div className="row">
        <button type="button" className="btn" data-rec-yes onClick={yes}>{t.recYes}</button>
        <button type="button" className="btn-line" data-rec-no onClick={() => setNo(true)}>{t.recNo}</button>
      </div>
      <p className="hint">{t.recNote}</p>
    </section>
  );
}
