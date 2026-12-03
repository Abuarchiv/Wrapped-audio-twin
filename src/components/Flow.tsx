import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { fieldId, getText, setText } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { STEP_COUNT, clearDraft, draftCoords, fromEntry, loadDraft, mergeScan, saveDraft, stepError, stepIsEmpty, toPayload } from '../client/draft.ts';
import type { Draft } from '../client/draft.ts';
import { go } from '../client/hash-route.ts';
import { COUNTRIES, placeLabel, regionName } from '../client/places.ts';
import { scanImages } from '../client/scan.ts';
import { flowScene } from '../client/scenes.ts';
import { session } from '../client/session.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, CheckField, FieldLabel, SelectField, TextField } from './fields.tsx';
import type { FieldBinding } from './fields.tsx';
import { usePlaces, useTitleFocus } from './hooks.ts';
import { KeyForm } from './KeyForm.tsx';

const YEARS: [string, string][] = Array.from({ length: 2026 - 2008 + 1 }, (_, i) => { const y = String(2026 - i); return [y, y]; });

type FlowProps = { mode: 'new' } | { mode: 'edit'; initial: Draft };

/** Typing in a card, six steps: three about the twin, two about yourself, one about how to reach you. */
export function Flow(props: FlowProps) {
  const { mode } = props;
  const { t, locale, stage, layout, mainRef, pulse, setLastMail, newCardStep, setNewCardStep } = useApp();
  const index = usePlaces();
  const [draft, setDraft] = useState<Draft>(() => (props.mode === 'edit' ? props.initial : loadDraft()));
  const [editStep, setEditStep] = useState(0);
  const step = mode === 'new' ? newCardStep : editStep, setStep = mode === 'new' ? setNewCardStep : setEditStep;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** The place text suggestions are shown for. */
  const [typed, setTyped] = useState('');
  /** Whether the twin's place has been checked against the known cities since it was last typed. */
  const [placeChecked, setPlaceChecked] = useState(false);
  const [locateStatus, setLocateStatus] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState('');
  const titleRef = useTitleFocus(step);

  useEffect(() => { if (mode === 'new') saveDraft(draft); }, [draft, mode]);
  // A remembered draft or a person's own card: the coordinates of smaller cities arrive once their file has loaded.
  useEffect(() => { void index.ensure(draft.claim.place, draft.self.place); }, [index, step]); // eslint-disable-line react-hooks/exhaustive-deps -- typing loads its own file below

  // The globe turns to the place that was just entered.
  const twin = draftCoords(index, draft, 'claim'), self = draftCoords(index, draft, 'self');
  const twinAt = twin?.join(), selfAt = self?.join();
  useEffect(() => {
    const main = mainRef.current;
    const { target, tied, port } = flowScene(stage.shots(), step, twin, self);
    main?.style.setProperty('--port', `${port}px`);
    stage.show(target, { tied });
    return () => { main?.style.removeProperty('--port'); };
  }, [stage, layout, mainRef, step, twinAt, selfAt]); // eslint-disable-line react-hooks/exhaustive-deps -- twin and self are compared by value

  const bind = (path: TextPath): FieldBinding => ({
    path,
    value: getText(draft, path),
    onChange(value) {
      setDraft((d) => setText(d, path, value));
      if (path === 'claim.place' || path === 'self.place') {
        setTyped(value);
        void index.ensure(value); // suggestions then include the cities filed under this letter
      }
      if (path === 'claim.place') setPlaceChecked(false);
      if (path === 'self.place') setLocateStatus('');
    },
  });
  /** Once a place is entered: a city that resolves brings its country along. */
  const settlePlace = async (who: 'claim' | 'self', next: Draft, changed: 'place' | 'country'): Promise<void> => {
    const place = next[who].place;
    await index.ensure(place);
    const city = index.resolve(place, next[who].country);
    if (city && changed === 'place') setDraft((d) => (d[who].place === place ? setText(d, `${who}.country`, city.cc) : d));
    if (who === 'claim') setPlaceChecked(true);
  };
  const countryBinding = (who: 'claim' | 'self'): FieldBinding => {
    const binding = bind(`${who}.country`);
    return { ...binding, onChange(value) { binding.onChange(value); void settlePlace(who, setText(draft, `${who}.country`, value), 'country'); } };
  };

  const countries = useMemo(() => COUNTRIES.map((cc) => [cc, regionName(cc, locale)] as const).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1, locale)] as const), [locale]);
  const signs = SIGNS.map((sign, i) => [sign, t.signs[i] ?? sign] as const);
  const listens = LISTEN_TIMES.map((time, i) => [time, t.listens[i] ?? time] as const);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- index.version stands for "more cities have loaded"
  const suggestions = useMemo(() => index.suggest(typed, locale), [index, index.version, typed, locale]);

  const goTo = (next: number): void => { setError(''); setStep(next); scrollTo(0, 0); };
  const back = (): void => { if (step === 0) go(mode === 'edit' ? '#/me' : '#/'); else goTo(step - 1); };
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = stepError(step, draft, t);
    if (problem) { setError(problem); return; }
    if (step < STEP_COUNT - 1) { goTo(step + 1); return; }
    setError('');
    setBusy(true);
    try {
      await index.ensure(draft.claim.place, draft.self.place); // otherwise a smaller city would be sent without coordinates
      const payload = toPayload(draft, locale, index);
      if (mode === 'edit') {
        setLastMail((await api.updateEntry(payload)).mail);
        go('#/me');
      } else {
        const { token, mail } = await api.createEntry(payload);
        setLastMail(mail);
        session.set(token);
        clearDraft();
        setNewCardStep(0); // otherwise the next card would start at the last step
        go('#/saved');
      }
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  };

  // Screenshots instead of typing: the browser reads the cards itself, after that one only checks.
  // Reading takes a while. A result only counts while the first step, where it was asked for, is still open.
  const scanning = useRef(false);
  useEffect(() => { scanning.current = step === 0; return () => { scanning.current = false; }; }, [step]);
  const scan = async (files: File[]): Promise<void> => {
    if (!files.length) return;
    setScanStatus(t.scanLoading);
    try {
      await index.loadAll();
      const found = await scanImages(files.slice(0, 6), index, locale, (i, n) => { if (scanning.current) setScanStatus(t.scanStep(i, n)); });
      if (!scanning.current) return; // the person has moved on: a late result must not change what they see now
      if (!Object.keys(found).length) { setScanStatus(t.scanNone); return; }
      setDraft((d) => ({ ...d, claim: mergeScan(d.claim, found) }));
      const names = [found.place && t.f.place, found.age && t.f.age, found.sign && t.f.sign, found.listen && t.f.listen, found.jy && t.f.joined, (found.a1 || found.shared || found.genre) && t.scanLink, found.giftT && t.f.giftSong];
      setScanStatus(t.scanDone(names.filter(Boolean).join(', ')));
    } catch (err) {
      console.error(err);
      if (scanning.current) setScanStatus(t.scanFail);
    }
  };

  const locate = (): void => {
    if (!navigator.geolocation) { setLocateStatus(t.locateFail); return; }
    setLocateStatus(t.locating);
    navigator.geolocation.getCurrentPosition(async (position) => {
      // Rounded to about 10 km before it goes anywhere: enough for matching, not enough for an address.
      const lat = Math.round(position.coords.latitude * 10) / 10, lon = Math.round(position.coords.longitude * 10) / 10;
      await index.loadAll();
      const city = index.nearest(lat, lon);
      setDraft((d) => ({ ...d, self: { ...d.self, ...(city ? { place: placeLabel(city, locale), country: d.self.country || city.cc } : {}), geo: { lat, lon } } }));
      setLocateStatus(t.located);
    }, () => setLocateStatus(t.locateFail), { enableHighAccuracy: false, timeout: 10_000, maximumAge: 600_000 });
  };

  const joined = (who: 'claim' | 'self') => (
    <fieldset className="field wide fieldset">
      <legend><FieldLabel text={t.joined} optional /></legend>
      <div className="pair">
        <SelectField {...bind(`${who}.jm`)} label={t.month} options={months} optional={false} empty={t.month} />
        <SelectField {...bind(`${who}.jy`)} label={t.year} options={YEARS} optional={false} empty={t.year} />
      </div>
    </fieldset>
  );
  const profile = (who: 'claim' | 'self') => (
    <>
      <SelectField {...bind(`${who}.sign`)} label={t.sign} options={signs} empty={t.unknown} />
      <SelectField {...bind(`${who}.listen`)} label={t.listen} options={listens} empty={t.unknown} />
      {joined(who)}
    </>
  );

  const steps = [
    {
      title: t.s1t, intro: t.s1,
      body: (
        <>
          <div className="scan wide">
            <div><h2>{t.scanTitle}</h2><p>{t.scanText}</p></div>
            <label className="btn-line scan-pick">
              <input className="sr" type="file" accept="image/*" multiple data-scan onChange={(e) => { void scan([...(e.target.files ?? [])]); e.target.value = ''; }} />{t.scanBtn}
            </label>
            <p className="status-live" id="scan-status" aria-live="polite">{scanStatus}</p>
          </div>
          <TextField
            {...bind('claim.place')} label={t.twinPlace} wide
            hint={placeChecked && draft.claim.place && !index.resolve(draft.claim.place, draft.claim.country) ? t.placeUnknown : t.placeHint}
            input={{ list: 'cities', onBlur: () => void settlePlace('claim', draft, 'place') }}
          />
          <SelectField {...countryBinding('claim')} label={t.country} options={countries} empty={t.unknown} />
          <TextField {...bind('claim.age')} label={t.age} numeric />
          {profile('claim')}
        </>
      ),
    },
    {
      title: t.s2t, intro: t.s2,
      body: (
        <>
          <TextField {...bind('claim.a1')} label={t.linkFrom} />
          <TextField {...bind('claim.a2')} label={t.linkTo} />
          <TextField {...bind('claim.shared')} label={t.linkShared} numeric />
          <TextField {...bind('claim.genre')} label={t.linkGenre} />
          <TextField {...bind('claim.songT')} label={`${t.linkSong}: ${t.songTitle}`} />
          <TextField {...bind('claim.songA')} label={`${t.linkSong}: ${t.songArtist}`} />
        </>
      ),
    },
    {
      title: t.s3t, intro: t.s3,
      body: (
        <>
          <TextField {...bind('claim.giftT')} label={t.songTitle} />
          <TextField {...bind('claim.giftA')} label={t.songArtist} />
          <TextField {...bind('claim.plays')} label={t.plays} numeric />
        </>
      ),
    },
    {
      title: t.s4t, intro: t.s4,
      body: (
        <>
          <SelectField {...countryBinding('self')} label={t.country} options={countries} optional={false} empty={t.chooseCountry} />
          <div className="field">
            <label htmlFor={fieldId('self.place')}><FieldLabel text={t.myPlace} optional /></label>
            <input
              className="input" id={fieldId('self.place')} data-k="self.place" list="cities" placeholder={t.myPlaceHint} autoComplete="off"
              value={draft.self.place} onChange={(e) => bind('self.place').onChange(e.target.value)} onBlur={() => void settlePlace('self', draft, 'place')}
            />
            <button type="button" className="textlink" data-locate onClick={locate}>{t.locate}</button>
            <span className="hint" id="locate-status" aria-live="polite">{locateStatus ?? (draft.self.geo ? t.located : '')}</span>
          </div>
          <TextField {...bind('self.age')} label={t.myAge} numeric optional={false} />
          {profile('self')}
        </>
      ),
    },
    {
      title: t.s5t, intro: t.s5,
      body: (
        <>
          <AreaField {...bind('self.artists')} label={t.myArtists} placeholder={'Trueno\nKacey Musgraves'} />
          <AreaField {...bind('self.genres')} label={t.myGenres} placeholder="latin r&b" />
          <AreaField {...bind('self.songs')} label={t.mySongs} placeholder={t.songsHint} />
        </>
      ),
    },
    {
      title: t.s6t, intro: t.s6,
      body: (
        <>
          <TextField {...bind('alias')} label={t.alias} />
          <TextField {...bind('contact')} label={t.contact} optional={false} hint={t.contactHint} input={{ maxLength: 120 }} />
          {/* Without a way to send mail the server offers no notifications, so there is no field. */}
          {pulse?.mail !== false && <TextField {...bind('email')} label={t.email} wide hint={t.emailHint} input={{ type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 254 }} />}
          <CheckField name="adult" checked={draft.adult} onChange={(adult) => setDraft((d) => ({ ...d, adult }))}>{t.adult}</CheckField>
          <CheckField name="store" checked={draft.store} onChange={(store) => setDraft((d) => ({ ...d, store }))}>{t.store}</CheckField>
          <p className="hint wide"><a className="textlink" href="#/privacy">{t.privacyLink}</a></p>
        </>
      ),
    },
  ];
  const current = steps[step] ?? steps[0];
  if (!current) return null;
  const nextLabel = step === STEP_COUNT - 1 ? (mode === 'edit' ? t.saveChanges : t.save) : stepIsEmpty(step, draft) ? t.skipStep : t.next;

  return (
    <section className="flow" aria-labelledby="flow-title" data-who={step < 3 ? 'twin' : 'you'}>
      <p className="count"><b>{t.who[step < 3 ? 0 : step < 5 ? 1 : 2]}</b>{t.stepOf(step + 1, STEP_COUNT)}</p>
      <div className="progress" aria-hidden="true">{steps.map((s, i) => <span key={s.title} className={i <= step ? 'on' : undefined} />)}</div>
      <h1 className="title" id="flow-title" tabIndex={-1} ref={titleRef}>{current.title}</h1>
      <p className="quiet">{current.intro}</p>
      <form className="form" noValidate data-flow onSubmit={(e) => void submit(e)}>
        {current.body}
        <p className="error" role="alert">{error}</p>
        <div className="flow-nav">
          <button type="button" className="btn-line" data-back onClick={back}>{t.back}</button>
          <button className="btn" type="submit" id="next" disabled={busy}>{nextLabel}</button>
        </div>
      </form>
      <datalist id="cities">{suggestions.map((label) => <option key={label} value={label} />)}</datalist>
    </section>
  );
}

/** Editing an existing card: the same form, filled from the stored card. Without a valid key it asks for the link. */
export function EditFlow() {
  const { t, sessionKey } = useApp();
  const [loaded, setLoaded] = useState<{ draft: Draft } | { error: string } | null>(null);
  useEffect(() => {
    if (!sessionKey) return;
    let live = true;
    api.me().then(
      ({ entry }) => { if (live) setLoaded({ draft: fromEntry(entry) }); },
      (err: unknown) => { if (live) setLoaded({ error: errorText(err, t) }); },
    );
    return () => { live = false; };
  }, [sessionKey, t]);
  if (!sessionKey) return <KeyForm />;
  if (!loaded) return null;
  return 'error' in loaded ? <KeyForm error={loaded.error} /> : <Flow mode="edit" initial={loaded.draft} />;
}
