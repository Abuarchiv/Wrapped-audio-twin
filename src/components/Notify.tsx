import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { isEmail } from '../client/draft.ts';
import { useApp } from './app-context.ts';

interface NotifyProps {
  /** Whether an address is already stored for this card. Then there is nothing to offer. */
  stored: boolean;
  /** Called once the address is stored. */
  onStored?(email: string): void;
  /** What the mail is for: a twin showing up (default), the found twin saying yes, or the twin writing in the chat. */
  about?: 'twin' | 'answer' | 'chat';
}

/**
 * "Tell me when my twin shows up": leaves only an address for notifications, without sending the card again.
 * Offered while mail can be delivered and no address is stored yet. After leaving one, the answer stays in place.
 */
export function Notify({ stored, onStored, about = 'twin' }: NotifyProps) {
  const { t, pulse, setLastMail } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  /** The address the confirmation went to. Until then the form stays, also after a mail that did not go out. */
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (pulse?.mail === false || (stored && sentTo === null)) return null;
  const title = about === 'chat' ? t.notifyChatTitle : about === 'answer' ? t.notifyAnswerTitle : t.notifyTitle;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const email = input.current?.value.trim() ?? '';
    if (!isEmail(email)) { setStatus(t.errEmail); return; }
    setBusy(true);
    api.setEmail(email).then(({ mail }) => {
      // Only a mail that went out counts as "an address is stored": the page above this form hides it on that, and it
      // would take the form and the reason it just showed away together.
      if (mail !== 'asked' && mail !== 'ok') { setStatus(mail === 'limit' ? t.mailLimit : t.mailFailed); setBusy(false); return; }
      setLastMail(mail);
      setSentTo(email.toLowerCase());
      onStored?.(email.toLowerCase());
    }, (err: unknown) => { setStatus(errorText(err, t)); setBusy(false); });
  };
  return (
    <section className="panel sheet" aria-labelledby="ntf">
      {sentTo !== null ? (
        <div className="notify"><h2 id="ntf">{title}</h2><p className="quiet" role="status">{t.mailWait(sentTo)}</p></div>
      ) : (
        <form className="notify" data-notify noValidate onSubmit={submit}>
          <h2 id="ntf">{title}</h2><p className="quiet">{about === 'chat' ? t.notifyChatText : t.notifyText}</p>
          <div className="row">
            <label className="sr" htmlFor="notify-in">{t.email}</label>
            <input className="input" id="notify-in" type="email" inputMode="email" autoComplete="email" maxLength={254} placeholder={t.email} ref={input} />
            <button className="btn" type="submit" disabled={busy}>{t.notifyBtn}</button>
          </div>
          <p className="status-live" aria-live="polite">{status}</p>
        </form>
      )}
    </section>
  );
}
