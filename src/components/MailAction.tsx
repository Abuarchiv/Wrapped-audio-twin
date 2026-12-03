import { useEffect, useState } from 'react';
import { api, errorText } from '../client/api.ts';
import { plainScene } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';

/**
 * Where the links in our emails lead: confirming the address, or unsubscribing. Each needs one deliberate click,
 * so that mail scanners that open every link change nothing.
 */
export function MailAction({ stop, code }: { stop: boolean; code: string }) {
  const { t, stage, layout, pulse, sessionKey } = useApp();
  const [done, setDone] = useState<'ok' | 'stopped' | null>(null);
  const [status, setStatus] = useState('');
  const titleRef = useTitleFocus(done);
  const cells = pulse?.cells;
  useEffect(() => { stage.show(plainScene(stage.shots(), 60, cells ?? [])); }, [stage, layout, cells]);

  const act = (): void => {
    api.mail(code, stop ? 'stop' : 'ok').then(({ state }) => setDone(state), (err: unknown) => setStatus(errorText(err, t)));
  };
  if (done) {
    return (
      <section className="flow solo">
        <h1 className="title" tabIndex={-1} ref={titleRef}>{done === 'stopped' ? t.mailStopped : t.mailConfirmed}</h1>
        <div className="row"><a className="btn" href={sessionKey ? '#/me' : '#/'}>{sessionKey ? t.toMine : t.back}</a></div>
      </section>
    );
  }
  return (
    <section className="flow solo">
      <h1 className="title" tabIndex={-1} ref={titleRef}>{stop ? t.mailStopTitle : t.mailOkTitle}</h1>
      <p className="quiet">{stop ? t.mailStopText : t.mailOkText}</p>
      <div className="row"><button type="button" className="btn" data-mailgo={stop ? 'stop' : 'ok'} onClick={act}>{stop ? t.mailStopBtn : t.mailOkBtn}</button></div>
      <p className="status-live" aria-live="polite">{status}</p>
    </section>
  );
}
