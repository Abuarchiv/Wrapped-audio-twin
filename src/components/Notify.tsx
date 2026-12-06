import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { isEmail } from '../client/draft.ts';
import { useApp } from './app-context.ts';

interface NotifyProps {
  /** Whether an address is already stored for this card. Then there is nothing to offer. */
  stored: boolean;
  /** The address that was sent a confirmation and has not answered yet: it can be sent again or changed right here. */
  pending?: string | null;
  /** The weekly note is on for the address stored now: a new address starts from that yes (it can be taken back in the form), not from a silent no. */
  weekly?: boolean;
  /** Called once the address is stored. */
  onStored?(email: string, weekly?: boolean): void;
  /** What the mail is for: a twin showing up (default), the found twin saying yes, or the twin writing in the chat. */
  about?: 'twin' | 'answer' | 'chat';
}

/**
 * "Tell me when my twin shows up": leaves only an address for notifications, without sending the card again.
 * Offered while mail can be delivered and no address is stored yet. After leaving one, the answer stays in place.
 */
export function Notify({ stored, pending = null, weekly: weeklyNow = false, onStored, about = 'twin' }: NotifyProps) {
  const { t, pulse, setLastMail } = useApp();
  const input = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  /** The address the confirmation went to. Until then the form stays, also after a mail that did not go out. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  /** "Wrong address?": the form comes back, with the address in it to correct. */
  const [changing, setChanging] = useState(false);
  /** The address turned out to be confirmed already (a click in the mail, meanwhile): nothing is on its way. */
  const [confirmed, setConfirmed] = useState<string | null>(null);
  const waiting = changing ? null : sentTo ?? pending;
  /** The weekly note is its own yes, next to the address: off until it is ticked, and kept when the address is changed. */
  const [choice, setChoice] = useState<boolean | null>(null);
  const weekly = choice ?? weeklyNow;
  // The button a person just pressed disappears: focus goes to what replaces it, not back to the top of the page.
  const again = useRef<HTMLButtonElement>(null);
  const toggled = useRef(false);
  useEffect(() => {
    if (!toggled.current) return;
    (changing ? input.current : again.current)?.focus();
  }, [changing]);

  if (pulse?.mail === false || (stored && waiting === null && !changing && confirmed === null)) return null;
  if (confirmed !== null) return <section className="panel sheet"><p className="quiet" role="status">{t.mailOn(confirmed)}</p></section>;
  const title = about === 'chat' ? t.notifyChatTitle : about === 'answer' ? t.notifyAnswerTitle : t.notifyTitle;
  /** Stores `email` (again) and sends its confirmation mail. A typo costs one tap, not a new card. */
  const send = (email: string, done: string, again = false, withWeekly?: boolean): void => {
    setBusy(true);
    setStatus('');
    api.setEmail(email, again, withWeekly).then(({ mail }) => {
      setBusy(false);
      // Only a mail that went out counts as "an address is stored": the page above this form hides it on that, and it
      // would take the form and the reason it just showed away together.
      if (mail !== 'asked' && mail !== 'ok') { setStatus(mail === 'limit' ? t.mailLimit : t.mailFailed); return; }
      setLastMail(mail);
      if (mail === 'ok') { setConfirmed(email.toLowerCase()); setChanging(false); onStored?.(email.toLowerCase(), withWeekly); return; }
      setSentTo(email.toLowerCase());
      setChanging(false);
      setStatus(done);
      onStored?.(email.toLowerCase(), withWeekly);
    }, (err: unknown) => { setStatus(errorText(err, t)); setBusy(false); });
  };
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const email = input.current?.value.trim() ?? '';
    if (!isEmail(email)) { setStatus(t.errEmail); return; }
    send(email, '', false, weekly);
  };
  return (
    <section className="panel sheet" aria-labelledby="ntf">
      {waiting !== null ? (
        <div className="notify">
          <h2 id="ntf">{title}</h2><p className="quiet" role="status">{t.mailWait(waiting)}</p>
          <div className="row">
            <button type="button" className="btn-line" data-mail-again ref={again} disabled={busy} onClick={() => send(waiting, t.mailSent, true)}>{t.mailAgain}</button>
            <button type="button" className="textlink" data-mail-change disabled={busy} onClick={() => { setStatus(''); toggled.current = true; setChanging(true); }}>{t.mailChange}</button>
          </div>
          <p className="status-live" aria-live="polite">{status}</p>
        </div>
      ) : (
        <form className="notify" data-notify noValidate onSubmit={submit}>
          <h2 id="ntf">{title}</h2><p className="quiet">{about === 'chat' ? t.notifyChatText : t.notifyText}</p>
          <div className="row">
            <label className="sr" htmlFor="notify-in">{t.email}</label>
            <input className="input" id="notify-in" type="email" inputMode="email" autoComplete="email" maxLength={254} placeholder={t.emailShort} defaultValue={sentTo ?? pending ?? ''} ref={input} />
            <button className="btn" type="submit" disabled={busy}>{t.notifyBtn}</button>
            {changing && <button type="button" className="textlink" data-mail-back disabled={busy} onClick={() => { setStatus(''); setChanging(false); }}>{t.back}</button>}
          </div>
          <label className="check">
            <input type="checkbox" data-weekly checked={weekly} onChange={(e) => setChoice(e.target.checked)} />
            <span>{t.weeklyOn}</span>
          </label>
          <p className="hint" data-weekly-hint>{t.weeklyHint}</p>
          <p className="status-live" aria-live="polite">{status}</p>
        </form>
      )}
    </section>
  );
}
