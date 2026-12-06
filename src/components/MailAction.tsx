import { useState } from 'react';
import { ApiError, api, errorText } from '../client/api.ts';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { useTitleFocus } from './hooks.ts';

/**
 * Where the links in our emails lead: confirming the address, or unsubscribing. Each needs one deliberate click,
 * so that mail scanners that open every link change nothing.
 */
export function MailAction({ stop, weekly = false, code }: { stop: boolean; /** The unsubscribe of the weekly note only: the address and the other mails stay. */ weekly?: boolean; code: string }) {
  const { t, stage, sessionKey } = useApp();
  const [done, setDone] = useState<'ok' | 'stopped' | 'gone' | null>(null);
  const [status, setStatus] = useState('');
  const titleRef = useTitleFocus(done);

  const act = (): void => {
    api.mail(code, weekly ? 'stopweekly' : stop ? 'stop' : 'ok').then(({ state }) => {
      // The answer is a picture: the colour swells in, and the beads have become the mark (or have flown apart).
      stage.field.flood(1000, 0.7); stage.field.beat(1);
      setDone(state);
    }, (err: unknown) => {
      // An old or used link will not work on a second try either: the page says so and shows the way on, instead of
      // the same button. Anything else (offline, a busy server) may pass, so the button stays.
      if (err instanceof ApiError && err.code === 'mail_link_invalid') setDone('gone');
      else setStatus(errorText(err, t));
    });
  };
  if (done === 'gone') {
    // A button says what it does: the key page is where the private link opens one's search (its title is no action).
    const [href, label] = sessionKey ? ['#/me', t.toMine] : stop ? ['#/', t.back] : ['#/key', t.keyOpen];
    return (
      <section className="flow solo" data-mail-gone>
        <Emblem shape="lost" />
        <h1 className="title" tabIndex={-1} ref={titleRef}>{t.mailGoneTitle}</h1>
        <p className="quiet">{stop ? t.mailGoneStop : t.mailGoneOk}</p>
        <div className="row"><a className="btn" href={href}>{label}</a></div>
      </section>
    );
  }
  if (done) {
    return (
      <section className="flow solo">
        <Emblem shape={done === 'stopped' ? 'lost' : 'mark'} story={done === 'stopped' ? 'you' : 'match'} />
        <h1 className="title" tabIndex={-1} ref={titleRef}>{done === 'stopped' ? (weekly ? t.weeklyStopped : t.mailStopped) : t.mailConfirmed}</h1>
        <div className="row"><a className="btn" href={sessionKey ? '#/me' : '#/'}>{sessionKey ? t.toMine : t.back}</a></div>
      </section>
    );
  }
  return (
    <section className="flow solo">
      <Emblem shape="ring" />
      <h1 className="title" tabIndex={-1} ref={titleRef}>{weekly ? t.weeklyStopTitle : stop ? t.mailStopTitle : t.mailOkTitle}</h1>
      <p className="quiet">{weekly ? t.weeklyStopText : stop ? t.mailStopText : t.mailOkText}</p>
      <div className="row"><button type="button" className="btn" data-mailgo={weekly ? 'stopweekly' : stop ? 'stop' : 'ok'} onClick={act}>{weekly ? t.weeklyStopBtn : stop ? t.mailStopBtn : t.mailOkBtn}</button></div>
      <p className="status-live" aria-live="polite">{status}</p>
    </section>
  );
}
