import { useEffect, useState } from 'react';
import { plainScene } from '../client/scenes.ts';
import { keyLink } from '../client/session.ts';
import { useApp } from './app-context.ts';
import { useCopy, useTitleFocus } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { Notify } from './Notify.tsx';

/** Right after saving a new card: the private link back (the only way in), and the public invitation for the twin. */
export function Saved() {
  const { t, locale, stage, layout, pulse, sessionKey, lastMail } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const titleRef = useTitleFocus();
  const cells = pulse?.cells;
  useEffect(() => { stage.show(plainScene(stage.shots(), 10, cells ?? [])); }, [stage, layout, cells]);

  const link = keyLink(location.origin, locale, sessionKey ?? '');
  // What became of the address typed into the form. An address left on this page answers in its own panel.
  const [mailAtSave] = useState(lastMail);
  const mailNote = mailAtSave === 'asked' ? ` ${t.mailAsked}` : mailAtSave === 'limit' || mailAtSave === 'failed' ? ` ${t.mailFailed}` : '';
  return (
    <section className="flow solo">
      <h1 className="say" tabIndex={-1} ref={titleRef}>{t.savedTitle}</h1>
      <p className="quiet">{t.savedText}{mailNote}</p>
      <div className="keybox">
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
      <section className="panel share" aria-labelledby="inv"><Invitation /></section>
    </section>
  );
}
