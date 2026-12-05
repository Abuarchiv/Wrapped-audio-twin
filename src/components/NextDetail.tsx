import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { detailInput, nextDetail, parseArtists } from '../client/next-detail.ts';
import { COUNTRIES, regionName } from '../client/places.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { Entry, SelfCard } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, SelectField, TextField } from './fields.tsx';

const FIRST_YEAR = 2008, LAST_YEAR = new Date().getFullYear();
const YEARS: [string, string][] = Array.from({ length: LAST_YEAR - FIRST_YEAR + 1 }, (_, i) => { const y = String(LAST_YEAR - i); return [y, y]; });

/**
 * The one thing the card still lacks for being found, asked right on "my search": one field, one button, and what it is for.
 * Matching compares what the twin's card says about a person with what the person says about themselves, so each missing
 * own fact is a comparison nobody can make. When it is saved, the page looks again and asks for the next one.
 */
export function NextDetail({ entry, onSaved }: { entry: Entry; onSaved(): void }) {
  const { t, locale } = useApp();
  const detail = nextDetail(entry.self);
  const [text, setText] = useState('');
  const [month, setMonth] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const countries = useMemo(() => COUNTRIES.map((cc) => [cc, regionName(cc, locale)] as const).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1, locale)] as const), [locale]);
  // The country the connection comes from is the likeliest answer: a tap, not a search. It is only a suggestion.
  useEffect(() => {
    if (detail !== 'country') return;
    let live = true;
    api.where().then(({ country }) => { if (live && country && COUNTRIES.includes(country)) setText((v) => v || country); }, () => { /* no suggestion is the quiet default */ });
    return () => { live = false; };
  }, [detail]);
  if (!detail) return null;

  // Never saved empty: an answer that is missing says so, instead of the button doing nothing.
  const patch = (): Partial<SelfCard> | string => {
    const value = text.trim();
    switch (detail) {
      case 'country': return value ? { country: value } : t.nextEmpty;
      case 'age': return /^\d+$/.test(value) && Number(value) >= 18 && Number(value) <= 110 ? { age: Number(value) } : value ? t.errAge : t.nextEmpty;
      case 'sign': return value ? { sign: value as NonNullable<SelfCard['sign']> } : t.nextEmpty;
      case 'listen': return value ? { listen: value as NonNullable<SelfCard['listen']> } : t.nextEmpty;
      case 'joined': return value ? { joined: { y: Number(value), m: month ? Number(month) : null } } : t.nextEmpty; // a month alone is no answer: the year is
      case 'artists': { const artists = parseArtists(value); return artists.length ? { artists } : t.nextEmpty; }
    }
  };
  const save = (e: FormEvent): void => {
    e.preventDefault();
    const next = patch();
    if (typeof next === 'string') { setProblem(next); return; }
    setBusy(true);
    setProblem('');
    // The card as it is now, not as this page loaded it: a tab that stayed open must not undo a change made on another device.
    api.me().then(({ entry: now }) => api.updateEntry(detailInput(now, next))).then(onSaved, (err: unknown) => { setProblem(errorText(err, t)); setBusy(false); });
  };

  const bind = (path: 'self.country' | 'self.age' | 'self.sign' | 'self.listen' | 'self.jy' | 'self.artists') => ({ path, value: text, onChange: setText });
  return (
    <section className="panel sheet next" aria-labelledby="next-h" data-next-detail={detail}>
      <h2 id="next-h">{t.qYou}</h2>
      <p className="quiet">{t.nextWhy[detail]}</p>
      <form className="next-form" noValidate onSubmit={save}>
        {detail === 'country' && <SelectField {...bind('self.country')} label={t.country} options={countries} empty={t.chooseCountry} optional={false} />}
        {detail === 'age' && <TextField {...bind('self.age')} label={t.myAge} numeric optional={false} input={{ placeholder: t.age }} />}
        {detail === 'sign' && <SelectField {...bind('self.sign')} label={t.sign} options={SIGNS.map((s, i) => [s, t.signs[i] ?? s] as const)} empty={t.sign} optional={false} />}
        {detail === 'listen' && <SelectField {...bind('self.listen')} label={t.listen} options={LISTEN_TIMES.map((s, i) => [s, t.listens[i] ?? s] as const)} empty={t.listen} optional={false} />}
        {detail === 'joined' && (
          <fieldset className="field fieldset">
            <legend>{t.joined}</legend>
            <div className="pair">
              <SelectField path="self.jm" value={month} onChange={setMonth} label={t.month} options={months} optional={false} empty={t.month} />
              <SelectField {...bind('self.jy')} label={t.year} options={YEARS} optional={false} empty={t.year} />
            </div>
          </fieldset>
        )}
        {detail === 'artists' && <AreaField {...bind('self.artists')} label={t.nextArtists} placeholder={'Trueno\nKacey Musgraves'} optional={false} />}
        <button className="btn" type="submit" data-next-save disabled={busy}>{t.saveShort}</button>
      </form>
      <p className="error" role="alert">{problem}</p>
    </section>
  );
}
