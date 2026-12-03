import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { isEmail } from '../client/draft.ts';
import type { MailState } from '../domain/types.ts';
import { useApp } from './app-context.ts';

interface NotifyProps {
  /** Whether an address is already stored for this card. Then there is nothing to offer. */
  stored: boolean;
  /** Called once the address is stored. */
  onStored?(email: string): void;
  /** What the mail is for: a twin showing up (default), or a twin writing in the chat. */
  forChat?: boolean;
}

/**
 * "Tell me when my twin shows up": leaves only an address for notifications, without sending the card again.
 * Offered while mail can be delivered and no address is stored yet. After leaving one, the answer stays in place.
 */
export function Notify({ stored, onStored, forChat = false }: NotifyProps) {
  const { t, pulse, setLastMail } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<MailState | undefined>(undefined);

  if (pulse?.mail === false || (stored && answer === undefined)) return null;
  const title = forChat ? t.notifyChatTitle : t.notifyTitle;
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const email = input.current?.value.trim() ?? '';
    if (!isEmail(email)) { setStatus(t.errEmail); return; }
    setBusy(true);
    api.setEmail(email).then(({ mail }) => {
      setLastMail(mail);
      setAnswer(mail);
      onStored?.(email.toLowerCase());
    }, (err: unknown) => { setStatus(errorText(err, t)); setBusy(false); });
  };
  return (
    <section className="panel sheet" aria-labelledby="ntf">
      {answer !== undefined ? (
        <div className="notify"><h2 id="ntf">{title}</h2><p className="quiet" role="status">{answer === 'asked' ? (forChat ? t.mailAskedChat : t.mailAsked) : t.mailFailed}</p></div>
      ) : (
        <form className="notify" data-notify noValidate onSubmit={submit}>
          <h2 id="ntf">{title}</h2><p className="quiet">{forChat ? t.notifyChatText : t.notifyText}</p>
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
