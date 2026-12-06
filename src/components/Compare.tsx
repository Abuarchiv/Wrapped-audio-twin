import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { api } from '../client/api.ts';
import { factRows } from '../client/cards.ts';
import { cleanCard, compareCards, compareLink, readCompareCode, readTasteCode, theirCard, theirTaste } from '../client/compare.ts';
import type { CompareCard, Direction } from '../client/compare.ts';
import { hasOwnWords, loadDraft, toPayload } from '../client/draft.ts';
import { hashStore } from '../client/hash-route.ts';
import type { ClaimCard } from '../domain/types.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { TasteReply } from './Taste.tsx';
import { useCopy, usePlaces, useTitleFocus } from './hooks.ts';

interface Mine { card: CompareCard; from: 'draft' | 'saved' }

/**
 * The private comparison. A link that carries a friend's top artists ("How alike do we listen?", `?a=`) opens the short
 * answer for them; everything else is the comparison of two cards. Either kind of link leaves the address bar at once and
 * stays in this tab only, and a new link of one kind replaces what the other left behind.
 */
export function Compare({ code, taste }: { code: string | null; taste: string | null }) {
  const [theirs, setTheirs] = useState<string[] | null>(() => theirTaste.get());
  const [badLink, setBadLink] = useState(false);
  const [seen, setSeen] = useState<string | null>(null);
  if (taste && taste !== seen) {
    const list = readTasteCode(taste);
    setSeen(taste);
    setBadLink(!list);
    if (list) setTheirs(list);
  }
  if (code && theirs) { theirTaste.clear(); setTheirs(null); }
  useEffect(() => {
    if (!taste) return;
    const list = readTasteCode(taste);
    if (list) theirTaste.set(list);
    hashStore.replace('#/compare');
  }, [taste]);
  if (theirs) return <TasteReply theirs={theirs} onClear={() => { theirTaste.clear(); setTheirs(null); }} />;
  return <CardCompare code={code} badLink={badLink} onTaste={(list) => { theirTaste.set(list); setTheirs(list); }} />;
}

/**
 * Two cards, compared privately. A person's own card comes from the form (this tab) or from their saved search;
 * the other person's card arrives in a link and stays in this tab.
 */
function CardCompare({ code, badLink, onTaste }: { code: string | null; badLink: boolean; onTaste(artists: string[]): void }) {
  const { t, locale, stage, sessionKey } = useApp();
  const index = usePlaces();
  const [theirs, setTheirs] = useState<CompareCard | null>(() => theirCard.get());
  const [mine, setMine] = useState<Mine | null | undefined>(undefined);
  const [bad, setBad] = useState(false);
  /** "Compare" was pressed with nothing pasted: that is no broken link, and saying so would send the person to the wrong problem. */
  const [empty, setEmpty] = useState(false);
  const [status, setStatus] = useState('');
  const [pasted, setPasted] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const titleRef = useTitleFocus();

  // A link that carries a card: the card is kept in this tab, and the code leaves the address bar.
  const [seenCode, setSeenCode] = useState<string | null>(null);
  if (code && code !== seenCode) {
    const card = readCompareCode(code);
    setSeenCode(code);
    setBad(!card);
    if (card) setTheirs(card);
  }
  useEffect(() => {
    if (!code) return;
    const card = readCompareCode(code);
    if (card) theirCard.set(card);
    hashStore.replace('#/compare');
  }, [code]);

  // My own card: what is being typed in this tab wins over the saved search.
  useEffect(() => {
    let live = true;
    void (async () => {
      const draft = loadDraft();
      if (hasOwnWords(draft)) {
        await index.ensure(draft.claim.place, draft.self.place); // otherwise a smaller city would come without coordinates
        if (live) setMine({ card: cleanCard(toPayload(draft, locale, index)), from: 'draft' });
        return;
      }
      const saved = sessionKey ? await api.me().then(({ entry }) => entry, () => null) : null;
      if (live) setMine(saved ? { card: cleanCard(saved), from: 'saved' } : null);
    })();
    return () => { live = false; };
  }, [index, locale, sessionKey]);

  const link = mine ? compareLink(location.origin, mine.card) : '';
  const share = async (): Promise<void> => {
    try {
      if (typeof navigator.share === 'function') { await navigator.share({ text: t.cmpMsg, url: link }); return; }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return; // closing the share sheet is not a failure
    }
    await copy(`${t.cmpMsg} ${link}`);
  };
  const open = (e: FormEvent): void => {
    e.preventDefault();
    if (!pasted.trim()) { setEmpty(true); setBad(false); document.getElementById('cmp-in')?.focus(); return; }
    setEmpty(false);
    const taste = readTasteCode(pasted); // a friend's list of artists, pasted here, opens the short answer instead
    if (taste) { onTaste(taste); return; }
    const card = readCompareCode(pasted);
    if (!card) { setBad(true); document.getElementById('cmp-in')?.focus(); return; }
    theirCard.set(card);
    setTheirs(card);
    setBad(false);
  };
  const clear = (): void => { theirCard.clear(); setTheirs(null); setPasted(''); };

  const result = mine && theirs ? compareCards(mine.card, theirs) : null;
  // Two cards that mirror each other become one body, and the colour says so once.
  const mirrored = result?.verdict === 'both';
  useEffect(() => { if (mirrored) { stage.field.flood(1100, 0.8); stage.field.beat(1.2); } }, [stage, mirrored]);
  const fieldNames = t.f as Partial<Record<string, string>>;
  const side = (title: string, claim: ClaimCard, direction: Direction) => (
    <article className="link-card">
      <h2>{title}</h2>
      {direction.empty ? <p className="quiet">{t.cmpEmpty}</p> : (
        <FactList rows={factRows({ ...claim, place: claim.place?.label ?? null }, direction.checks, t, locale)} />
      )}
    </article>
  );

  return (
    <section className="flow solo compare" aria-labelledby="cmp-title">
      <Emblem shape={mirrored ? 'one' : 'pair'} story={mirrored ? 'match' : result ? 'twin' : 'you'} />
      <h1 className="title" id="cmp-title" tabIndex={-1} ref={titleRef}>{t.cmpTitle}</h1>
      <p className="quiet">{t.cmpText}</p>
      {result && mine && theirs && (
        <>
          <div className="callout cmp-verdict">
            <p><b>{result.verdict === 'contra' ? t.cmpContra(result.contradicting.map((field) => fieldNames[field] ?? field).join(', ')) : { both: t.cmpBoth, one: t.cmpOne, thin: t.cmpThin }[result.verdict]}</b></p>
            <p>{t.cmpRare(result.rare)}</p>
          </div>
          {side(t.cmpOut, mine.card.claim, result.outbound)}
          {side(t.cmpIn, theirs.claim, result.inbound)}
          <p className="hint">{t.cmpOpenText}</p>
          <p className="hint">{t.cmpNoScore}</p>
        </>
      )}
      <section className="panel sheet" aria-labelledby="cmp-mine">
        <h2 id="cmp-mine">{t.cmpMine}</h2>
        {mine === undefined ? null /* still being looked up */ : mine ? (
          <>
            <p className="quiet">{mine.from === 'saved' ? t.cmpFromSaved : t.cmpFromDraft}</p>
            <div className="row">
              <button type="button" className="btn" data-cmpshare onClick={() => void share()}>{t.cmpSend}</button>
              <button type="button" className="btn-line" data-copy={link} onClick={() => void copy(link)}>{t.cmpCopy}</button>
              <a className="textlink" href="#/compare/card">{t.cmpEdit}</a>
            </div>
            <p className="hint">{t.cmpWarn}</p>
          </>
        ) : (
          <>
            <p className="quiet">{t.cmpNoMine}</p>
            <div className="row"><a className="btn" href="#/compare/card">{t.cmpFill}</a></div>
          </>
        )}
        <p className="status-live" aria-live="polite">{status}</p>
      </section>
      <section className="panel sheet" aria-labelledby="cmp-theirs">
        <h2 id="cmp-theirs">{t.cmpTheirs}</h2>
        {theirs ? (
          <>
            <p className="quiet">{t.cmpHaveTheirs}</p>
            <div className="row"><button type="button" className="btn-line" data-cmpclear onClick={clear}>{t.cmpClear}</button></div>
          </>
        ) : (
          <form className="form" noValidate data-cmpform onSubmit={open}>
            <div className="field wide"><label htmlFor="cmp-in">{t.cmpPaste}</label><input className="input" id="cmp-in" autoComplete="off" spellCheck={false} value={pasted} aria-invalid={empty || bad || undefined} aria-describedby="cmp-error" onChange={(e) => { setPasted(e.target.value); setEmpty(false); }} /></div>
            <p className="error" role="alert" id="cmp-error">{empty ? t.cmpPasteFirst : badLink ? t.tasteBad : bad ? t.cmpBad : ''}</p>
            <div className="flow-nav"><span /><button className="btn" type="submit">{t.cmpOpen}</button></div>
          </form>
        )}
      </section>
      <p className="quiet way" data-taste-way>{t.tasteWay} <a className="textlink" href="#/compare/taste">{t.tasteNav}</a></p>
    </section>
  );
}
