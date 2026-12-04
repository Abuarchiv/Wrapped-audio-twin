import { useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { factRows, outcomeText } from '../client/cards.ts';
import { same } from '../domain/match.ts';
import type { Candidate, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';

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
 * Cards that might describe this person but fit too loosely to be shown as a match. Each shows what that card says
 * about its twin and the first connection artist. Only someone who has the real connection card can name the second.
 */
export function Candidates({ candidates, busy, setBusy, onStatus, onGone, own, titled = true }: CandidatesProps) {
  const { t } = useApp();
  if (!candidates.length) return null;
  return (
    <section className="panel" aria-labelledby={titled ? 'cand' : undefined} aria-label={titled ? undefined : t.candTitle}>
      {titled && <h2 id="cand">{t.candTitle}</h2>}
      <p className="quiet">{t.candText}</p>
      {candidates.map((c) => <CandidateCard key={c.pair} candidate={c} busy={busy} setBusy={setBusy} onStatus={onStatus} onGone={onGone} own={own} />)}
    </section>
  );
}

function CandidateCard({ candidate, busy, setBusy, onStatus, onGone, own }: Omit<CandidatesProps, 'candidates'> & { candidate: Candidate }) {
  const { t, locale } = useApp();
  const [answer, setAnswer] = useState(() => ownAnswer(candidate.artist, own));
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
    run(() => api.answerCandidate(candidate.pair, answer.trim()), (correct) => { if (!correct) setStatus(t.candWrong); });
  };
  return (
    <article className="link-card" aria-label={t.candTitle}>
      <ul className="facts">
        {rows.map((row) => <li key={row.label + row.value}><span className="k">{row.label}</span><span className="v">{row.value}</span><span className={`s ${row.outcome}`}>{outcomeText(t, row.outcome)}</span></li>)}
      </ul>
      <form className="notify" noValidate onSubmit={submit}>
        <p className="quiet">{t.candAsk(candidate.artist)}</p>
        <div className="row">
          <label className="sr" htmlFor={inputId}>{t.candLabel}</label>
          <input className="input" id={inputId} type="text" autoComplete="off" maxLength={120} placeholder={t.candLabel} value={answer} disabled={busy} onChange={(e) => setAnswer(e.target.value)} />
          <button type="submit" className="btn" data-cand-yes disabled={busy || !answer.trim()}>{t.candYes}</button>
          {/* Saying no is final, so it takes a second click. */}
          <button type="button" className="btn-line btn-danger" data-cand-no disabled={busy} onClick={() => (noArmed ? run(() => api.rejectCandidate(candidate.pair), () => undefined) : setNoArmed(true))}>{noArmed ? t.noSure : t.no}</button>
        </div>
      </form>
      <p className="status-live" role="status" aria-live="polite">{status}</p>
    </article>
  );
}
