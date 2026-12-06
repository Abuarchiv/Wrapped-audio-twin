import { useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { go } from '../client/hash-route.ts';
import { keyFromLink, session } from '../client/session.ts';
import { useApp } from './app-context.ts';
import { Emblem } from './Emblem.tsx';
import { useTitleFocus } from './hooks.ts';

/** Coming back with the link: paste it, and this device knows the card again. */
export function KeyForm({ error = '', gone = false }: { error?: string; gone?: boolean }) {
  const { t } = useApp();
  const [problem, setProblem] = useState(error);
  const input = useRef<HTMLInputElement>(null);
  const titleRef = useTitleFocus();

  // The link worked and the card is gone: there is nothing to paste, so the page says so and offers the one way on.
  if (gone) {
    return (
      <section className="flow solo" aria-labelledby="key-title" data-key-gone>
        <Emblem shape="ring" />
        <h1 className="title" id="key-title" tabIndex={-1} ref={titleRef}>{t.keyGone}</h1>
        <div className="flow-nav"><a className="btn-line" href="#/">{t.back}</a><a className="btn" href="#/add" data-new-card>{t.scanBtn}</a></div>
      </section>
    );
  }
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const typed = input.current?.value.trim() ?? '';
    const key = keyFromLink(typed);
    if (!key) { setProblem(typed ? t.keyBad : t.keyEmpty); return; }
    session.set(key);
    go('#/me');
  };
  return (
    <section className="flow solo" aria-labelledby="key-title">
      <Emblem shape="ring" />
      <h1 className="title" id="key-title" tabIndex={-1} ref={titleRef}>{t.keyTitle}</h1>
      <p className="quiet">{t.keyText}</p>
      <form className="form" noValidate data-keyform onSubmit={submit}>
        <div className="field wide"><label className="sr" htmlFor="key-in">{t.keyTitle}</label><input className="input" id="key-in" autoComplete="off" spellCheck={false} placeholder="wrappedaudiotwin.com/#/me?k=…" ref={input} /></div>
        <p className="error" role="alert">{problem}</p>
        <div className="flow-nav"><a className="btn-line" href="#/">{t.back}</a><button className="btn" type="submit">{t.keyOpen}</button></div>
      </form>
      {/* A mail opened in another browser ends here: say why, and what to do, instead of asking for a link nobody sent. Under the
          form, so that on a small phone the field still comes right after the first line. */}
      <p className="hint" data-key-mail>{t.keyMail}</p>
      {/* Whoever lands here without a card (a shared link to People, say) needs the way in, not the way back. */}
      <div className="key-new"><p className="quiet">{t.keyNone}</p><a className="btn-line btn-wide" href="#/add" data-key-new>{t.scanBtn}</a></div>
    </section>
  );
}
