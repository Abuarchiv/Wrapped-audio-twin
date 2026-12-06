import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { api, errorText } from '../client/api.ts';
import { loadDraft, saveDraft, withOwnFacts } from '../client/draft.ts';
import { go } from '../client/hash-route.ts';
import { fieldId } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { COUNTRIES, regionName } from '../client/places.ts';
import { storyScene } from '../client/scenes.ts';
import { SIGNS } from '../domain/types.ts';
import type { PeekResponse, Sign } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { CountUp, Words } from './CountUp.tsx';
import { SelectField, TextField } from './fields.tsx';
import type { FieldBinding } from './fields.tsx';
import { useTitleFocus } from './hooks.ts';
import { Moment } from './Moment.tsx';

/**
 * "Is a card already describing you?" Three facts about oneself go to the server, one number comes back, nothing is kept.
 * Both ends then lead into adding a card with the same three facts already in its "about you" half.
 */
export function PeekMoment({ back }: { back?: ReactNode }) {
  const { t, locale, setNewCardStep } = useApp();
  // The fields are those of the card's own half, so the labels and the look are the ones people meet again in the form.
  const [own, setOwn] = useState({ country: '', age: '', sign: '' });
  // null: not asked. `{ count: null }`: asked, and not even a country has ten cards that fit (the server never says one to nine).
  const [answer, setAnswer] = useState<PeekResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  /** The fields the last "Check" found missing or out of range: they are marked, and the cursor goes to the first. */
  const [missing, setMissing] = useState<TextPath[]>([]);
  const addRef = useRef<HTMLButtonElement>(null);
  const asked = useRef(false);
  // One "started" per visit, however often the button is pressed (as on the home page's own button).
  const started = useRef(false);

  const countries = useMemo(() => COUNTRIES.map((cc) => [cc, regionName(cc, locale)] as const).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  const signs = SIGNS.map((sign, i) => [sign, t.signs[i] ?? sign] as const);
  // Which crowd the number counts. The answer widens until ten cards fit, so it always says what it counted: the country, the
  // band of ages if one was kept, and the star sign only if the crowd is that narrow.
  const crowd = answer?.count == null ? '' : [
    regionName(own.country, locale), answer.ages && t.peek.years(...answer.ages), answer.scope === 'sign' ? t.signs[SIGNS.indexOf(own.sign as Sign)] : '',
  ].filter(Boolean).join(' · ');
  const bind = (path: TextPath): FieldBinding => {
    const key = path.slice(5) as keyof typeof own;
    return {
      path, value: own[key], invalid: missing.includes(path),
      onChange: (value) => { setOwn((o) => ({ ...o, [key]: value })); setError(''); setMissing((m) => m.filter((p) => p !== path)); },
    };
  };

  // The answer replaces the form: keyboard and screen reader users arrive at its button, and "change" returns to the form.
  useEffect(() => {
    if (!asked.current) return;
    if (answer === null) document.getElementById('f-self-country')?.focus({ preventScroll: true });
    else addRef.current?.focus({ preventScroll: true });
  }, [answer]);

  const ask = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const age = /^\d{2,3}$/.test(own.age.trim()) ? Number(own.age) : 0;
    const wrong = ([['self.country', !own.country], ['self.sign', !own.sign], ['self.age', age < 18 || age > 110]] as const).filter(([, bad]) => bad).map(([path]) => path);
    if (wrong.length) { setError(t.peek.need); setMissing(wrong); document.getElementById(fieldId(wrong[0] ?? 'self.country'))?.focus(); return; }
    setMissing([]);
    setBusy(true);
    try {
      const res = await api.peek(own.country, age, own.sign);
      asked.current = true;
      setAnswer(res);
    } catch (problem) {
      setError(errorText(problem, t));
    } finally {
      setBusy(false);
    }
  };
  // Nobody types the three facts twice: they wait in the draft of the card, where the form reads them.
  const add = (): void => {
    if (!started.current) {
      started.current = true;
      void api.count('start').catch(() => { /* the way in must work even if the counter does not */ });
    }
    saveDraft(withOwnFacts(loadDraft(), { ...own, age: own.age.trim() }));
    setNewCardStep(0);
    go('#/add');
  };

  return (
    // The heading's top within the moment, which is its place in the window once the moment fills it: on a short phone the two bodies keep above it,
    // and they scroll with the screen, so its text never runs under them.
    <Moment story="you" scene={(s) => storyScene(s, 'you', 'small', document.getElementById('peek-title')?.offsetTop)} className="m-peek" id="peek" carry aria-labelledby={answer?.count != null ? 'peek-count peek-title peek-crowd' : 'peek-title'}>
      {(seen) => answer === null ? (
        <>
          <Words as="h2" className="say" id="peek-title" text={t.peek.title} />
          <p className="sub">{t.peek.sub}</p>
          <form className="peek-form" noValidate onSubmit={(e) => void ask(e)} data-peek>
            <SelectField {...bind('self.country')} label={t.country} options={countries} empty={t.chooseCountry} optional={false} />
            <SelectField {...bind('self.sign')} label={t.f.sign} options={signs} empty={t.f.sign} optional={false} />
            <TextField {...bind('self.age')} label={t.myAge} numeric optional={false} input={{ placeholder: t.age }} />
            <p className="error" role="alert" data-peek-error>{error}</p>
            <button className="btn" type="submit" disabled={busy} aria-busy={busy}>{busy ? t.peek.checking : t.peek.go}</button>
          </form>
          {back}
        </>
      ) : (
        <>
          {answer.count !== null && <CountUp to={answer.count} locale={locale} run={seen} id="peek-count" />}
          <Words as="h2" className="say" id="peek-title" text={answer.count !== null ? t.peek.some(answer.count) : t.peek.none} />
          {answer.count !== null && <p className="sub" id="peek-crowd" data-peek-crowd>{crowd}</p>}
          <p className="sub">{answer.count === null ? t.peek.noneSub : answer.scope === 'sign' ? t.peek.someSub : `${t.peek.wider} ${t.peek.someSub}`}</p>
          <div className="home-action" data-peek-answer={answer.count ?? 'few'}>
            <button type="button" className="btn" ref={addRef} onClick={add}>{t.peek.add}</button>
            <button type="button" className="textlink" onClick={() => setAnswer(null)}>{t.peek.again}</button>
          </div>
          {back}
        </>
      )}
    </Moment>
  );
}

/** The same screen as a view of its own, for a link to it (`#/peek`). */
export function Peek() {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  return (
    <section className="pulse scrolly">
      <h1 className="sr" tabIndex={-1} ref={titleRef}>{t.peek.title}</h1>
      {/* The way back stands right under the form, not a screen below it. */}
      <PeekMoment back={<a className="btn-line peek-back" href="#/">{t.back}</a>} />
    </section>
  );
}
