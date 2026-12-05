import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { factRows } from '../client/cards.ts';
import { same } from '../domain/match.ts';
import type { Candidate, Status } from '../domain/types.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import type { Messages } from '../i18n/index.ts';

interface CandidatesProps {
  candidates: Candidate[];
  /** A decision is on its way: every control that decides is locked. */
  busy: boolean;
  setBusy(busy: boolean): void;
  onStatus(status: Status): void;
  /** The card is no longer offered: the page has to look again. */
  onGone(): void;
  /** The two artists of this person's own connection card, when they put it in (usually from a screenshot). */
  own?: readonly string[];
  /** False when the page around it already asks the question in its own heading. */
  titled?: boolean;
}

/**
 * Wrapped gives both twins the same connection card. When this person's own card names the artist shown, the other
 * one is the answer: it is filled in, so claiming takes one tap instead of typing what the screenshot already said.
 */
export function ownAnswer(shown: string, own: readonly string[] | undefined): string {
  const [a, b] = own ?? [];
  if (!a || !b) return '';
  return same(a, shown) ? b : same(b, shown) ? a : '';
}

/**
 * The heading of a page that asks about possible twins. A card whose connection card is not this person's own is no
 * "twin is here": it describes someone like them, and that is all it says.
 */
export const candidatesTitle = (candidates: readonly Candidate[], t: Messages): string => (candidates.every((c) => c.ask === 'song') ? t.candOneTitle : t.candTitle);

/**
 * Cards that might describe this person but fit too loosely to be shown as a match. Each shows what that card says
 * about its twin and the first connection artist. Only someone who has the real connection card can name the second.
 */
export function Candidates({ candidates, busy, setBusy, onStatus, onGone, own, titled = true }: CandidatesProps) {
  const { t } = useApp();
  if (!candidates.length) return null;
  const oneTap = candidates.some((c) => ownAnswer(c.artist, own));
  const title = candidatesTitle(candidates, t);
  return (
    <section className="panel" aria-labelledby={titled ? 'cand' : undefined} aria-label={titled ? undefined : title}>
      {titled && <h2 id="cand">{title}</h2>}
      <p className="quiet">{title === t.candOneTitle ? t.candOneText : oneTap ? t.candOwnText : t.candText}</p>
      {candidates.map((c) => <CandidateCard key={c.pair} candidate={c} busy={busy} setBusy={setBusy} onStatus={onStatus} onGone={onGone} own={own} />)}
    </section>
  );
}

function CandidateCard({ candidate, busy, setBusy, onStatus, onGone, own }: Omit<CandidatesProps, 'candidates'> & { candidate: Candidate }) {
  const { t, locale } = useApp();
  const song = candidate.ask === 'song';
  const known = ownAnswer(candidate.artist, own);
  const [answer, setAnswer] = useState(known);
  // With the answer known the field stays out of the way; a wrong guess brings it back.
  const [typing, setTyping] = useState(!known);
  const [noArmed, setNoArmed] = useState(false);
  const [status, setStatus] = useState('');
  const inputId = `cand-${candidate.pair}`;
  const rows = factRows(
    { ...candidate.card, link: { artists: [], shared: null, genre: null, song: null }, gift: { title: null, artist: null, plays: null } },
    candidate.checks, t, locale,
  );

  const run = (call: () => Promise<{ correct: boolean; status: Status }>, onDone: (correct: boolean) => void): void => {
    setBusy(true);
    setStatus('');
    call().then((res) => { onDone(res.correct); onStatus(res.status); }, (err: unknown) => {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401)) onGone();
      else setStatus(err instanceof ApiError && err.code === 'rate_limited' ? t.candLimit : errorText(err, t));
    }).finally(() => setBusy(false));
  };
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    if (!answer.trim()) return;
    run(() => api.answerCandidate(candidate.pair, answer.trim()), (correct) => { if (!correct) { setStatus(song ? t.candSongWrong : t.candWrong); setTyping(true); } });
  };
  return (
    <article className="link-card" aria-label={song ? t.candOneTitle : t.candTitle}>
      <FactList rows={rows} />
      <form className="notify" noValidate onSubmit={submit}>
        <p className="quiet">{song ? t.candSongAsk : typing ? t.candAsk(candidate.artist) : t.candOwnAsk(candidate.artist, known)}</p>
        <div className="row">
          {typing && <label className="sr" htmlFor={inputId}>{song ? t.candSongLabel : t.candLabel}</label>}
          {typing && <input className="input" id={inputId} type="text" autoComplete="off" maxLength={120} placeholder={song ? t.candSongLabel : t.candLabel} value={answer} disabled={busy} onChange={(e) => setAnswer(e.target.value)} />}
          <button type="submit" className="btn" data-cand-yes disabled={busy || !answer.trim()}>{t.candYes}</button>
          {/* Saying no is final, so it takes a second click. */}
          <button type="button" className="btn-line btn-danger" data-cand-no disabled={busy} onClick={() => (noArmed ? run(() => api.rejectCandidate(candidate.pair), () => undefined) : setNoArmed(true))}>{noArmed ? t.noSure : t.no}</button>
        </div>
      </form>
      <p className="status-live" role="status" aria-live="polite">{status}</p>
    </article>
  );
}
