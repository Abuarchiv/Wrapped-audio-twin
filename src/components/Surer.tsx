import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { getText, setText } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { draftCity, fromEntry, toPayload } from '../client/draft.ts';
import type { Draft } from '../client/draft.ts';
import { limitProblem } from '../client/limits.ts';
import { nextPiece } from '../client/pieces.ts';
import type { PieceId } from '../client/pieces.ts';
import { COUNTRIES, regionName } from '../client/places.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { Entry } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, SelectField, TextField } from './fields.tsx';
import { usePlaces } from './hooks.ts';

// "Not now" puts the whole block away for this visit: nothing about it is stored, and the next visit asks again.
const AWAY_KEY = 'wat.surer';
export const readAway = (): boolean => { try { return sessionStorage.getItem(AWAY_KEY) === '1'; } catch { return false; } };
const writeAway = (): void => { try { sessionStorage.setItem(AWAY_KEY, '1'); } catch { /* private mode: it asks again, which is all */ } };

/**
 * After saving, the rest of a card is asked one piece at a time ("make the match surer"): a question, a field that says
 * what it wants, "Add it" or "Not now". A card that was typed needs only the twin's place and two artists; every piece
 * answered adds evidence, and a piece left out adds none and counts against nothing. Nothing shows once all are answered.
 */
export function Surer({ entry, onSaved, onAway }: { entry: Entry; onSaved(): void; onAway?(): void }) {
  const { t, locale } = useApp();
  const index = usePlaces();
  const [draft, setDraft] = useState<Draft>(() => fromEntry(entry));
  const [done, setDone] = useState<PieceId[]>([]);
  const [away, setAway] = useState(readAway);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** The text the city suggestions are for. */
  const [typed, setTyped] = useState('');
  const piece = away ? undefined : nextPiece(entry, done), pieceId = piece?.id;
  // The button that was pressed goes away with its question: focus is carried on only after something here was answered or put
  // away, never when the block first appears (the page's own heading holds it then).
  const moved = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const said = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    if (pieceId) heading.current?.focus({ preventScroll: true });
    else if (said.current) said.current.focus({ preventScroll: true });
    else document.querySelector<HTMLElement>('main h1')?.focus({ preventScroll: true });
  }, [pieceId, away]);

  // One's own country is suggested from where the connection comes from: a tap confirms it, nothing is stored before.
  useEffect(() => {
    if (piece?.id !== 'country') return;
    let live = true;
    api.where().then(({ country }) => {
      if (live && country && (COUNTRIES as readonly string[]).includes(country)) setDraft((d) => (d.self.country ? d : setText(d, 'self.country', country)));
    }, () => { /* no suggestion is the quiet default */ });
    return () => { live = false; };
  }, [piece?.id]);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- index.version stands for "more cities have loaded"
  const cities = useMemo(() => index.suggest(typed, locale), [index, index.version, typed, locale]);
  const countries = useMemo(() => COUNTRIES.map((cc) => [cc, regionName(cc, locale)] as const).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1, locale)] as const), [locale]);
  const years = useMemo(() => Array.from({ length: 2026 - 2008 + 1 }, (_, i) => { const y = String(2026 - i); return [y, y] as const; }), []);
  // The last piece was just added: say so once, then the page goes on without this block.
  // The line stays the same element between the question and this end, so that its text arrives as a change of a live region.
  if (!piece) return done.length && !away ? <section className="surer">{null}<p className="hint surer-done" role="status" tabIndex={-1} ref={said}>{t.sr.done}</p></section> : null;

  const bind = (path: TextPath) => ({
    path, value: getText(draft, path),
    onChange: (value: string) => {
      setError(''); setDraft((d) => setText(d, path, value));
      if (path === 'self.place') { setTyped(value); void index.ensure(value); } // suggestions then include the cities filed under this letter
    },
  });
  const signs = SIGNS.map((sign, i) => [sign, t.signs[i] ?? sign] as const);
  const listens = LISTEN_TIMES.map((time, i) => [time, t.listens[i] ?? time] as const);
  const text = t.sr;
  const year = piece.id === 'joined' ? draft.self.jy : draft.claim.jy;
  const question = { country: text.country, place: text.place, age: text.age, twinAge: text.twinAge, twinJoined: text.twinJoined, twinSign: text.twinSign, joined: text.joined, sign: text.sign, listen: text.listen, artists: text.artists }[piece.id];
  const path = ({ country: 'self.country', place: 'self.place', age: 'self.age', twinAge: 'claim.age', twinSign: 'claim.sign', sign: 'self.sign', listen: 'self.listen', artists: 'self.artists' } as const)[piece.id as 'country' | 'place' | 'age' | 'twinAge' | 'twinSign' | 'sign' | 'listen' | 'artists'];
  // The answer is what the button needs: an empty field adds nothing to save.
  const filled = path ? getText(draft, path).trim() !== '' : year !== '';

  const skip = (): void => { moved.current = true; writeAway(); setAway(true); onAway?.(); };
  // The piece goes onto the card as the server holds it right now, never onto a copy from when this block appeared:
  // the notification address and the other switches are saved by routes of their own, and a copy would send their old
  // value back and undo them (the address answered a moment ago would silently be gone).
  const save = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = limitProblem(draft, t, path ? [path] : []);
    if (problem) { setError(problem.text); return; }
    setBusy(true);
    try {
      const { entry: current } = await api.me();
      let next = fromEntry(current);
      for (const p of [...(path ? [path] : []), ...(piece.id === 'twinJoined' ? (['claim.jm', 'claim.jy'] as const) : []), ...(piece.id === 'joined' ? (['self.jm', 'self.jy'] as const) : [])]) next = setText(next, p, getText(draft, p));
      await index.ensure(next.claim.place, next.self.place); // otherwise a smaller city would be sent without coordinates
      if (piece.id === 'place') {
        // Only a city the site knows can be compared, so an unknown name adds nothing: say so, and bring the country along when there is none.
        const city = draftCity(index, next, 'self');
        if (!city) { setError(text.placeUnknown); return; }
        if (!next.self.country) next = setText(next, 'self.country', city.cc);
      }
      // The card keeps the language of the page it was saved on: its mails are written in that one.
      await api.updateEntry(toPayload(next, current.lang, index));
      moved.current = true;
      setDone([...done, piece.id]);
      onSaved();
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  const joined = (who: 'claim' | 'self', hint: string) => (
    <fieldset className="field wide fieldset">
      <legend>{question}</legend>
      <div className="pair">
        <SelectField {...bind(`${who}.jm`)} label={t.month} options={months} optional={false} empty={t.month} />
        <SelectField {...bind(`${who}.jy`)} label={t.year} options={years} optional={false} empty={t.year} />
      </div>
      <p className="hint">{hint}</p>
    </fieldset>
  );
  return (
    <section className="surer" aria-labelledby="surer-q" data-surer={piece.id} data-who={piece.who}>
      <p className="surer-kicker">{text.head}</p>
      {/* Always here, so that the line is a change of a live region and not a new element: that is what gets read out. */}
      <p className="hint surer-done" role="status">{done.length > 0 ? text.done : ''}</p>
      <h2 className="say part-title" id="surer-q" tabIndex={-1} ref={heading}>{question}</h2>
      <form className="surer-form" noValidate onSubmit={(e) => void save(e)}>
        {piece.id === 'country' && <SelectField {...bind('self.country')} label={question} options={countries} empty={t.chooseCountry} optional={false} hint={t.myCountryHint} />}
        {piece.id === 'place' && (
          <>
            <TextField {...bind('self.place')} label={question} optional={false} input={{ list: 'surer-cities', placeholder: t.myPlaceHint }} />
            <datalist id="surer-cities">{cities.map((label) => <option key={label} value={label} />)}</datalist>
          </>
        )}
        {piece.id === 'age' && <TextField {...bind('self.age')} label={question} numeric optional={false} hint={t.myAgeHint} input={{ placeholder: t.age }} />}
        {piece.id === 'twinAge' && <TextField {...bind('claim.age')} label={question} numeric optional={false} hint={t.claimAgeHint} input={{ placeholder: t.age }} />}
        {piece.id === 'twinSign' && <SelectField {...bind('claim.sign')} label={question} options={signs} empty={t.unknown} optional={false} />}
        {piece.id === 'twinJoined' && joined('claim', text.twinJoinedHint)}
        {piece.id === 'joined' && joined('self', t.joinedHelpText)}
        {piece.id === 'sign' && <SelectField {...bind('self.sign')} label={question} options={signs} empty={t.sign} optional={false} hint={t.nextWhy.sign} />}
        {piece.id === 'listen' && <SelectField {...bind('self.listen')} label={question} options={listens} empty={t.listen} optional={false} hint={t.nextWhy.listen} />}
        {piece.id === 'artists' && <><AreaField {...bind('self.artists')} label={t.nextArtists} placeholder={'Trueno\nKacey Musgraves'} optional={false} /><p className="hint">{t.nextWhy.artists}</p></>}
        {(piece.id === 'twinAge' || piece.id === 'twinSign') && <p className="hint" data-surer-why>{text.recognise}</p>}
        <p className="error" role="alert">{error}</p>
        <div className="row">
          <button className="btn" type="submit" disabled={busy || !filled}>{text.add}</button>
          <button className="btn-line" type="button" data-surer-skip disabled={busy} onClick={skip}>{text.skip}</button>
        </div>
      </form>
    </section>
  );
}
