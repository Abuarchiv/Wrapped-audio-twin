import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { go } from '../client/hash-route.ts';
import { plainScene } from '../client/scenes.ts';
import { keyFromLink, session } from '../client/session.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';

/** Coming back with the link: paste it, and this device knows the card again. */
export function KeyForm({ error = '' }: { error?: string }) {
  const { t, stage, layout, pulse } = useApp();
  const [problem, setProblem] = useState(error);
  const input = useRef<HTMLInputElement>(null);
  const titleRef = useTitleFocus();
  const cells = pulse?.cells;
  useEffect(() => { stage.show(plainScene(stage.shots(), -60, cells ?? [])); }, [stage, layout, cells]);

  const submit = (e: FormEvent): void => {
    e.preventDefault();
    const key = keyFromLink(input.current?.value ?? '');
    if (!key) { setProblem(t.keyBad); return; }
    session.set(key);
    go('#/me');
  };
  return (
    <section className="flow solo" aria-labelledby="key-title">
      <h1 className="title" id="key-title" tabIndex={-1} ref={titleRef}>{t.keyTitle}</h1>
      <p className="quiet">{t.keyText}</p>
      <form className="form" noValidate data-keyform onSubmit={submit}>
        <div className="field wide"><label htmlFor="key-in">{t.keyTitle}</label><input className="input" id="key-in" autoComplete="off" spellCheck={false} ref={input} /></div>
        <p className="error" role="alert">{problem}</p>
        <div className="flow-nav"><a className="btn-line" href="#/">{t.back}</a><button className="btn" type="submit">{t.keyOpen}</button></div>
      </form>
    </section>
  );
}
