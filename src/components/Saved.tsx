import { useEffect, useState } from 'react';
import { savedScene } from '../client/scenes.ts';
import { keyLink } from '../client/session.ts';
import { useApp } from './app-context.ts';
import { CountUp } from './CountUp.tsx';
import { useCopy, useTitleFocus } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { Notify } from './Notify.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';

/** Right after saving a new card: the private link back (the only way in), and the public invitation for the twin. */
export function Saved() {
  const { t, locale, stage, layout, pulse, refreshPulse, sessionKey, lastMail } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const titleRef = useTitleFocus();
  // The card that was just sent is in the count now: light streaks past, and the number goes up to it.
  useEffect(() => { stage.story('match'); stage.show(savedScene()); }, [stage, layout]);
  useEffect(refreshPulse, [refreshPulse]);
  const count = pulse?.entries ?? 0;
  // The poster is drawn once the count has had its moment: drawing keeps a slow device busy for an instant.
  const [settled, setSettled] = useState(false);
  useEffect(() => { const id = setTimeout(() => setSettled(true), 2600); return () => clearTimeout(id); }, []);
  const offer = usePosterOffer(settled ? null : undefined);

  const link = keyLink(location.origin, locale, sessionKey ?? '');
  // What became of the address typed into the form. An address left on this page answers in its own panel.
  const [mailAtSave] = useState(lastMail);
  const mailNote = mailAtSave === 'asked' ? ` ${t.mailAsked}` : mailAtSave === 'limit' || mailAtSave === 'failed' ? ` ${t.mailFailed}` : '';
  return (
    <section className="flow solo">
      <h1 className="say" tabIndex={-1} ref={titleRef}>{t.savedTitle}</h1>
      {count > 0 && <div className="saved-count" key={count}><CountUp to={count} locale={locale} cheers={t.cheer} /><p className="say">{t.savedCount}</p></div>}
      <p className="quiet">{t.savedText}{mailNote}</p>
      <div className="keybox sheet">
        <p className="hint">{t.keyWarning}</p>
        <code>{link}</code>
        <div className="row">
          <button type="button" className="btn-line" data-copy onClick={() => void copy(link)}>{t.copyKey}</button>
          <a className="btn" href="#/me">{t.toMine}</a>
        </div>
        <p className="status-live" aria-live="polite">{status}</p>
      </div>
      <p className="quiet">{t.addDetailsHint} <a className="textlink" href="#/edit">{t.addDetails}</a></p>
      <Notify stored={lastMail != null} />
      <section className="panel share" aria-labelledby="inv"><PosterCard offer={offer} /><Invitation poster={offer.poster} /></section>
    </section>
  );
}
