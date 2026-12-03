import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { fieldId, getText, setText } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { COMPARE_STEP_COUNT, FINISH_STEP, LAST_TWIN_STEP, STEP_COUNT, clearDraft, draftCoords, fromBirthday, fromEntry, loadDraft, mergeScan, mergeSummary, quickSaveError, sameCountry, saveDraft, stepError, stepIsEmpty, toPayload } from '../client/draft.ts';
import type { Draft, ScanMark } from '../client/draft.ts';
import { go } from '../client/hash-route.ts';
import { COUNTRIES, placeLabel, regionName } from '../client/places.ts';
import { takeScreenshots } from '../client/pending-scan.ts';
import { parseSummary, parseWrapped, scanImages } from '../client/scan.ts';
import { flowScene } from '../client/scenes.ts';
import { session } from '../client/session.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, CheckField, FieldLabel, SelectField, TextField } from './fields.tsx';
import { Avatar, PhotoPicker } from './Profile.tsx';
import type { FieldBinding } from './fields.tsx';
import { usePlaces, useTitleFocus } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { KeyForm } from './KeyForm.tsx';
import { PosterPreview, usePosterOffer } from './PosterPreview.tsx';

const YEARS: [string, string][] = Array.from({ length: 2026 - 2008 + 1 }, (_, i) => { const y = String(2026 - i); return [y, y]; });

/** `initial` pre-fills a new card, e.g. after screenshots were read elsewhere. The step to start on is `setNewCardStep` of the app. */
type FlowProps = { mode: 'new' | 'compare'; initial?: Draft } | { mode: 'edit'; initial: Draft };

/**
 * Typing in a card, six steps: three about the twin, two about yourself, one about how to reach you.
 * The private comparison fills in the same card and stops before the last step: it needs no contact and stores nothing.
 */
export function Flow(props: FlowProps) {
  const { mode } = props;
  const { t, locale, stage, layout, mainRef, pulse, setLastMail, newCardStep, setNewCardStep } = useApp();
  const index = usePlaces();
  const [draft, setDraft] = useState<Draft>(() => props.initial ?? loadDraft());
  const [ownStep, setOwnStep] = useState(0);
  const step = mode === 'new' ? newCardStep : ownStep, setStep = mode === 'new' ? setNewCardStep : setOwnStep;
  const stepCount = mode === 'compare' ? COMPARE_STEP_COUNT : STEP_COUNT;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** The place text suggestions are shown for. */
  const [typed, setTyped] = useState('');
  /** Whether the twin's place has been checked against the known cities since it was last typed. */
  const [placeChecked, setPlaceChecked] = useState(false);
  const [locateStatus, setLocateStatus] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState('');
  /** The step a person jumped from to "Save and start searching": the last step is then only consent, and Back returns there. */
  const [quickFrom, setQuickFrom] = useState<number | null>(null);
  const [birthdayStatus, setBirthdayStatus] = useState('');
  /** Fields filled from a screenshot stay marked until they are edited. */
  const [marks, setMarks] = useState<Partial<Record<TextPath, ScanMark>>>({});
  const titleRef = useTitleFocus(step);

  useEffect(() => { if (mode !== 'edit') saveDraft(draft); }, [draft, mode]);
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
    mark: marks[path],
    onChange(value) {
      setDraft((d) => setText(d, path, value));
      if (marks[path]) setMarks((m) => { const rest = { ...m }; delete rest[path]; return rest; });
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

  const goTo = (next: number): void => { setError(''); setScanStatus(''); setStep(next); scrollTo(0, 0); };
  const back = (): void => {
    if (step === 0) go(mode === 'edit' ? '#/me' : mode === 'compare' ? '#/compare' : '#/');
    else if (step === FINISH_STEP && quickFrom !== null) { const from = quickFrom; setQuickFrom(null); goTo(from); }
    else goTo(step - 1);
  };
  /** The default way in: twin card and connection card are enough, everything about the person can follow. */
  const saveNow = (): void => {
    const problem = quickSaveError(draft, t);
    if (problem) { setError(problem); return; }
    setQuickFrom(step);
    goTo(FINISH_STEP);
  };
  /** A birthday gives a star sign and an age. The date is read here and dropped: it is never part of the draft. */
  const applyBirthday = (text: string): void => {
    const found = fromBirthday(text);
    if (!found) return;
    setDraft((d) => ({ ...d, self: { ...d.self, sign: found.sign, age: d.self.age || (found.age === null ? '' : String(found.age)) } }));
    setBirthdayStatus(t.birthdayDone);
  };
  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = stepError(step, draft, t);
    if (problem) { setError(problem); return; }
    if (step < stepCount - 1) { goTo(step + 1); return; }
    if (mode === 'compare') { go('#/compare'); return; }
    setError('');
    setBusy(true);
    try {
      await index.ensure(draft.claim.place, draft.self.place); // otherwise a smaller city would be sent without coordinates
      const payload = toPayload(draft, locale, index);
      // The photo travels on its own once the card is stored; a failed upload does not undo the card.
      const sendPhoto = async (): Promise<void> => { if (draft.photo && draft.visible) await api.setPhoto(draft.photo).catch(() => undefined); };
      if (mode === 'edit') {
        setLastMail((await api.updateEntry(payload)).mail);
        await sendPhoto();
        go('#/me');
      } else {
        const { token, mail } = await api.createEntry(payload);
        setLastMail(mail);
        session.set(token);
        await sendPhoto();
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
  // 'claim': the twin's three cards. 'self': the person's own Wrapped summary (top artists, top songs, top genre).
  const live = useRef({ draft, step, open: true });
  useEffect(() => { live.current = { draft, step, open: true }; return () => { live.current.open = false; }; });
  const scan = async (who: 'claim' | 'self', files: File[]): Promise<void> => {
    if (!files.length) return;
    const startedAt = step;
    // Reading takes a while. A slow scan must not write into a step the person has moved on from.
    const active = (): boolean => live.current.open && live.current.step === startedAt;
    const onStep = (i: number, n: number): void => { if (active()) setScanStatus(t.scanStep(i, n)); };
    setScanStatus(t.scanLoading);
    try {
      if (who === 'claim') await index.loadAll();
      const { fields, unclear }: { fields: Partial<Record<string, string>>; unclear: string[] } = who === 'claim'
        ? await scanImages(files.slice(0, 6), locale, (text, guessed) => parseWrapped(text, index, locale, guessed), onStep)
        : await scanImages(files.slice(0, 1), locale, parseSummary, onStep);
      if (!active()) return;
      if (!Object.keys(fields).length) { setScanStatus(who === 'self' ? t.sumNone : t.scanNone); return; }
      // Typed details win over the screenshot; in the music lists the screenshot adds what is new.
      const before = live.current.draft;
      const next: Draft = who === 'claim' ? { ...before, claim: mergeScan(before.claim, fields) } : { ...before, self: mergeSummary(before.self, fields) };
      const changed = (field: string): boolean => (next[who] as unknown as Record<string, unknown>)[field] !== (before[who] as unknown as Record<string, unknown>)[field];
      const filled = Object.keys(fields).filter(changed);
      const fresh: Partial<Record<TextPath, ScanMark>> = {};
      for (const field of filled) fresh[`${who}.${field}` as TextPath] = unclear.includes(field) ? 'check' : 'ok';
      // A place we cannot put on the map is worth a second look too.
      if (who === 'claim' && filled.includes('place') && !index.resolve(next.claim.place, next.claim.country)) fresh['claim.place'] = 'check';
      setDraft(next);
      setMarks((m) => ({ ...m, ...fresh }));
      const labels: Partial<Record<string, string>> = {
        place: t.f.place, country: t.f.country, age: t.f.age, sign: t.f.sign, listen: t.f.listen, jm: t.f.joined, jy: t.f.joined,
        a1: t.scanLink, a2: t.scanLink, shared: t.scanLink, genre: t.f.linkGenre, giftT: t.f.giftSong, giftA: t.f.giftSong, plays: t.f.giftSong,
        artists: t.myArtists, songs: t.mySongs, genres: t.myGenres,
      };
      const names = (fieldNames: string[]): string => [...new Set(fieldNames.map((field) => labels[field]).filter(Boolean))].join(', ');
      const check = filled.filter((field) => fresh[`${who}.${field}` as TextPath] === 'check');
      setScanStatus(`${t.scanDone(names(filled.length ? filled : Object.keys(fields)))}${check.length ? ` ${t.scanUnclear(names(check))}` : ''}`);
    } catch (err) {
      console.error(err);
      if (active()) setScanStatus(t.scanFail);
    }
  };
  // Screenshots dropped on the home page: read them as soon as the form is open.
  useEffect(() => {
    const files = mode === 'new' ? takeScreenshots() : null;
    // Started after this effect, so the scan's first status update is not a state change inside the effect itself.
    if (files) queueMicrotask(() => { void scan('claim', files); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
  const scanBox = (who: 'claim' | 'self') => (
    <div className="scan wide">
      <div><h2>{who === 'self' ? t.sumTitle : t.scanTitle}</h2><p>{who === 'self' ? t.sumText : t.scanText}</p></div>
      <label className="btn-line scan-pick">
        <input className="sr" type="file" accept="image/*" multiple={who === 'claim'} data-scan={who} onChange={(e) => { void scan(who, [...(e.target.files ?? [])]); e.target.value = ''; }} />
        {who === 'self' ? t.sumBtn : t.scanBtn}
      </label>
      <p className="status-live" id="scan-status" aria-live="polite">{scanStatus}</p>
    </div>
  );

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
      {who === 'self' && <details className="help"><summary>{t.joinedHelp}</summary><p className="hint">{t.joinedHelpText}</p></details>}
    </fieldset>
  );
  const clash = sameCountry(draft) && <p className="warn wide" role="status">{t.sameCountry}</p>;
  const profile = (who: 'claim' | 'self') => (
    <>
      {who === 'self' && (
        <div className="field">
          <label htmlFor="f-birthday"><FieldLabel text={t.birthday} optional /></label>
          {/* Not bound to the draft: nothing here is stored, remembered or sent. */}
          <input className="input" id="f-birthday" type="date" autoComplete="off" max={new Date().toISOString().slice(0, 10)} value="" aria-describedby="f-birthday-h" onChange={(e) => applyBirthday(e.target.value)} />
          <span className="hint" id="f-birthday-h" aria-live="polite">{birthdayStatus || t.birthdayHint}</span>
        </div>
      )}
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
          {scanBox('claim')}
          <TextField
            {...bind('claim.place')} label={t.twinPlace} wide
            hint={placeChecked && draft.claim.place && !index.resolve(draft.claim.place, draft.claim.country) ? t.placeUnknown : t.placeHint}
            input={{ list: 'cities', onBlur: () => void settlePlace('claim', draft, 'place') }}
          />
          <SelectField {...countryBinding('claim')} label={t.country} options={countries} empty={t.unknown} />
          {clash}
          <TextField {...bind('claim.age')} label={t.age} numeric hint={t.claimAgeHint} />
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
      title: t.s4t, intro: t.s4b,
      body: (
        <>
          <SelectField {...countryBinding('self')} label={t.country} options={countries} empty={t.chooseCountry} />
          {clash}
          <div className="field">
            <label htmlFor={fieldId('self.place')}><FieldLabel text={t.myPlace} optional /></label>
            <input
              className="input" id={fieldId('self.place')} data-k="self.place" list="cities" placeholder={t.myPlaceHint} autoComplete="off"
              value={draft.self.place} onChange={(e) => bind('self.place').onChange(e.target.value)} onBlur={() => void settlePlace('self', draft, 'place')}
            />
            <button type="button" className="textlink" data-locate onClick={locate}>{t.locate}</button>
            <span className="hint" id="locate-status" aria-live="polite">{locateStatus ?? (draft.self.geo ? t.located : '')}</span>
          </div>
          <TextField {...bind('self.age')} label={t.myAge} numeric hint={t.myAgeHint} />
          {profile('self')}
        </>
      ),
    },
    {
      title: t.s5t, intro: t.s5,
      body: (
        <>
          {scanBox('self')}
          <AreaField {...bind('self.artists')} label={t.myArtists} placeholder={'Trueno\nKacey Musgraves'} />
          <AreaField {...bind('self.genres')} label={t.myGenres} placeholder="latin r&b" />
          <AreaField {...bind('self.songs')} label={t.mySongs} placeholder={t.songsHint} />
        </>
      ),
    },
    {
      title: quickFrom === null ? t.s6t : t.s6qt, intro: quickFrom === null ? t.s6b : '',
      body: (
        <>
          {/* Nothing here is needed to start searching. After a quick save the fields stay folded away. */}
          <details className="more wide" open={quickFrom === null} key={String(quickFrom === null)}>
            <summary>{t.optionalFields}</summary>
            <div className="more-grid">
              <TextField {...bind('alias')} label={t.alias} />
              <TextField {...bind('contact')} label={t.contact} hint={t.contactHintLater} input={{ maxLength: 120 }} />
              {/* Without a way to send mail the server offers no notifications, so there is no field. */}
              {pulse?.mail !== false && <TextField {...bind('email')} label={t.email} wide hint={t.emailHint} input={{ type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 254 }} />}
            </div>
          </details>
          {/* One box for both: being 18 or older and storing the card. The details of what is shown stay next to it. */}
          <CheckField name="consent" checked={draft.adult && draft.store} onChange={(on) => setDraft((d) => ({ ...d, adult: on, store: on }))}>{t.consent}</CheckField>
          <p className="hint wide">{t.consentMore} <a className="textlink" href="#/privacy">{t.privacyLink}</a></p>
          {/* Being listed for people like you is a choice of its own: never pre-selected, never required. */}
          <CheckField name="visible" checked={draft.visible} onChange={(on) => setDraft((d) => ({ ...d, visible: on }))}>{t.pplSwitch}</CheckField>
          <p className="hint wide">{t.pplSwitchHint}</p>
          {draft.visible && <TextField {...bind('bio')} label={t.profBio} wide hint={t.profBioHint} input={{ maxLength: 160 }} />}
          {draft.visible && (
            <div className="field wide">
              <div className="person-head">
                <Avatar seed="you" alias={draft.alias || null} artists={draft.self.artists.split('\n')} photo={draft.photo?.full ?? null} />
                <PhotoPicker onPhoto={(photo) => setDraft((d) => ({ ...d, photo }))} onProblem={setError} />
              </div>
              <span className="hint">{t.profPhotoHint}</span>
            </div>
          )}
        </>
      ),
    },
  ];
  const quickOffered = mode === 'new' && (step === 1 || step === LAST_TWIN_STEP);
  const current = steps[step] ?? steps[0];
  if (!current) return null;
  const nextLabel = step === stepCount - 1 ? (mode === 'compare' ? t.cmpUse : mode === 'edit' ? t.saveChanges : t.save) : stepIsEmpty(step, draft) ? t.skipStep : t.next;

  return (
    <section className="flow" aria-labelledby="flow-title" data-who={step < 3 ? 'twin' : 'you'}>
      <p className="count"><b>{t.who[step < 3 ? 0 : step < 5 ? 1 : 2]}</b>{t.stepOf(step + 1, stepCount)}</p>
      <div className="progress" aria-hidden="true">{steps.slice(0, stepCount).map((s, i) => <span key={s.title} className={i <= step ? 'on' : undefined} />)}</div>
      <h1 className="title" id="flow-title" tabIndex={-1} ref={titleRef}>{current.title}</h1>
      {current.intro && <p className="quiet">{current.intro}</p>}
      <form className="form" noValidate data-flow onSubmit={(e) => void submit(e)}>
        {current.body}
        <p className="error" role="alert">{error}</p>
        <div className="flow-nav">
          <button type="button" className="btn-line" data-back onClick={back}>{t.back}</button>
          <div className="go">
            {/* After the twin's cards, saving is the main way on; the steps about the person stay one click away. */}
            {quickOffered && <button type="button" className="btn" data-save-now disabled={busy} onClick={saveNow}>{t.saveAndSearch}</button>}
            <button className={quickOffered ? 'btn-line' : 'btn'} type="submit" id="next" disabled={busy}>{nextLabel}</button>
          </div>
        </div>
      </form>
      {quickOffered && <DraftPoster draft={draft} />}
      <datalist id="cities">{suggestions.map((label) => <option key={label} value={label} />)}</datalist>
    </section>
  );
}

function DraftPoster({ draft }: { draft: Draft }) {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  return (
    <details className="more draft-poster" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{t.draftPoster}</summary>
      {open && <DraftPosterPanel draft={draft} />}
    </details>
  );
}

function DraftPosterPanel({ draft }: { draft: Draft }) {
  const { t, locale } = useApp();
  const index = usePlaces();
  const claim = useMemo(() => toPayload(draft, locale, index).claim, [draft, locale, index]);
  const { poster, clues, setClues } = usePosterOffer(claim);
  return (
    <>
      <p className="quiet">{t.draftPosterHint}</p>
      <PosterPreview poster={poster} clues={clues} onClues={setClues} />
      <Invitation poster={poster} />
    </>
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
