import { useEffect, useMemo, useState } from 'react';
import { saveDraft, loadDraft } from '../client/draft.ts';
import { go } from '../client/hash-route.ts';
import { clueRows } from '../client/poster-text.ts';
import { places } from '../client/places.ts';
import { carriedOf, readRecognition, rememberCarried, verifyPlace, withClues } from '../client/recognition.ts';
import type { FactRow } from '../client/cards.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { useSessionKey, useTitleFocus } from './hooks.ts';

/**
 * The page a recognition link opens: someone is looking for their twin, here is what Wrapped showed them, is it you?
 * The clues come from the link's fragment, so nothing was stored and nobody can see who opened it. "That's me" starts a
 * card with them as the reader's own details; "Not me" says thanks and leaves the normal way in.
 */
export function Recognise({ params }: { params: URLSearchParams }) {
  const { t, locale, setNewCardStep } = useApp();
  const index = places();
  const read = useMemo(() => readRecognition(params), [params]);
  // A place is shown only when it is a city we know, and the cities it could be are fetched first: until then the page
  // would drop the place and bring it back, or say "incomplete" about a link whose only clue is a place.
  const wanted = read?.place ?? '';
  const [loaded, setLoaded] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    // A list that cannot be fetched leaves the place unknown, which drops it: nothing unchecked is shown.
    index.ensure(wanted).then(() => { if (live) setLoaded(wanted); }, () => { if (live) setLoaded(wanted); });
    return () => { live = false; };
  }, [index, wanted]);
  const checked = useMemo(() => (read && loaded === wanted ? verifyPlace(read, index, locale) : null), [read, loaded, wanted, index, locale]);
  const clues = checked && Object.values(checked).some((value) => value !== null) ? checked : null;
  const haveCard = Boolean(useSessionKey());
  const [no, setNo] = useState(false);
  const titleRef = useTitleFocus(no);
  const { rows, hop } = useMemo(() => (clues ? clueRows(clues, t, locale) : { rows: [], hop: null }), [clues, t, locale]);

  // The link says something but the cities are still on their way: no question yet, and no verdict on the link.
  if (read && checked === null) return <section className="flow solo recognise" aria-busy="true" data-recognise="wait" />;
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
    // The form says which details came from the link, once: what the reader typed earlier is not among them.
    rememberCarried(carriedOf(clues));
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
      {haveCard && <p className="hint" data-rec-have>{t.recHaveCard(t.mine)}</p>}
    </section>
  );
}
