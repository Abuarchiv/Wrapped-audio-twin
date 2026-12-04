import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { fieldId, getText, setText } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { COMPARE_STEP_COUNT, FINISH_STEP, LAST_TWIN_STEP, STEP_COUNT, clearDraft, draftCity, fromBirthday, fromEntry, blankDraft, hasTwinClue, loadDraft, mergeScan, mergeSummary, quickSaveError, replaceScan, sameCountry, saveDraft, stepError, stepIsEmpty, toPayload } from '../client/draft.ts';
import type { Draft, ScanMark } from '../client/draft.ts';
import { go, hashStore, parseHash } from '../client/hash-route.ts';
import { COUNTRIES, placeLabel, regionName } from '../client/places.ts';
import { takeScreenshots } from '../client/pending-scan.ts';
import { parseSummary, parseWrapped, scanImages, warmScan } from '../client/scan.ts';
import { flowCellsHeight, flowScene, readingCardsScene, workScene } from '../client/scenes.ts';
import { session } from '../client/session.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, CheckField, FieldLabel, SelectField, TextField } from './fields.tsx';
import type { FieldBinding } from './fields.tsx';
import { prefersReducedMotion, usePlaces, useTitleFocus } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { KeyForm } from './KeyForm.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { Reveal } from './Reveal.tsx';
import type { Clue } from './Reveal.tsx';

const YEARS: [string, string][] = Array.from({ length: 2026 - 2008 + 1 }, (_, i) => { const y = String(2026 - i); return [y, y]; });

/** `initial` pre-fills a new card, e.g. after screenshots were read elsewhere. The step to start on is `setNewCardStep` of the app. */
type FlowProps = { mode: 'new' | 'compare'; initial?: Draft } | { mode: 'edit'; initial: Draft };

/**
 * Typing in a card, six steps: three about the twin, two about yourself, one about how to reach you.
 * The private comparison fills in the same card and stops before the last step: it needs no contact and stores nothing.
 */
export function Flow(props: FlowProps) {
  const { mode } = props;
  const { t, locale, stage, layout, pulse, setLastMail, newCardStep, setNewCardStep } = useApp();
  const index = usePlaces();
  const [draft, setDraft] = useState<Draft>(() => props.initial ?? loadDraft());
  const [ownStep, setOwnStep] = useState(0);
  const step = mode === 'new' ? newCardStep : ownStep, setStep = mode === 'new' ? setNewCardStep : setOwnStep;
  /** A new card starts as one screen: the screenshots read, the card shown, one button. The full form is one link away. */
  /** "#/add?type": someone chose to type. They get the form at once, and Back leads to where they came from. */
  const [typing] = useState(() => parseHash(hashStore.get()).params.has('type'));
  // Changing a card starts the same way: more screenshots are the usual reason to come back.
  const [full, setFull] = useState(mode === 'compare' || (mode === 'new' && (newCardStep > 0 || typing)));
  const stepCount = mode === 'compare' ? COMPARE_STEP_COUNT : STEP_COUNT;
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  /** The place text suggestions are shown for. */
  const [typed, setTyped] = useState('');
  /** Whether the twin's place has been checked against the known cities since it was last typed. */
  const [placeChecked, setPlaceChecked] = useState(false);
  const [locateStatus, setLocateStatus] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState('');
  /** On the one-screen way a failed read is told at the top, where the card is: a line under the buttons goes unseen. */
  const [scanProblem, setScanProblem] = useState('');
  /** The step a person jumped from to "Save and start searching": the last step is then only consent, and Back returns there. */
  const [quickFrom, setQuickFrom] = useState<number | null>(null);
  const [birthdayStatus, setBirthdayStatus] = useState('');
  /** Fields filled from a screenshot stay marked until they are edited. */
  const [marks, setMarks] = useState<Partial<Record<TextPath, ScanMark>>>({});
  /** What the screenshots said, while it is told back as a story; 'reading' while text recognition is at work. */
  const [telling, setTelling] = useState<Clue[] | 'reading' | null>(null);
  const titleRef = useTitleFocus(`${step}-${telling === null}`);
  const object = useRef<HTMLDivElement>(null);
  /** The short way before any card is read: an object stands above its title. */
  const picking = !full && !hasTwinClue(draft.claim);

  useEffect(() => { if (mode !== 'edit') saveDraft(draft); }, [draft, mode]);
  // A remembered draft or a person's own card: the coordinates of smaller cities arrive once their file has loaded.
  useEffect(() => { void index.ensure(draft.claim.place, draft.self.place); }, [index, step]); // eslint-disable-line react-hooks/exhaustive-deps -- typing loads its own file below

  // The screen speaks in the colour of whoever the step is about: coral for the twin, lime for you, ice for both.
  const who = step < 3 ? 'twin' : step < 5 ? 'you' : 'match';
  const whoName = t.who[step < 3 ? 0 : step < 5 ? 1 : 2] ?? '';
  // A small object stands above every step and scrolls away with it: the twin far off, the two of you closer,
  // a record for the gifted song, you, your music, both as one.
  useEffect(() => {
    if (telling !== null) { if (telling === 'reading') { stage.story('twin'); stage.show(readingCardsScene(stage.shots())); } return; }
    const el = object.current, s = stage.shots(), height = flowCellsHeight(s);
    // The short way with the card already read shows the card itself: no object above it, only the rings.
    if (!el) { stage.story(who); stage.show(workScene(who)); return; }
    el.style.setProperty('--duo-h', `${height}px`);
    // Measured in the layout, not on screen: while the view arrives it is still scaled.
    let top = 0;
    for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
    stage.story(who);
    stage.show(flowScene(s, step, top + height / 2), { tied: true });
  }, [stage, layout, who, step, telling, full, picking]);
  // Moving on to another part of the card (the twin, you, both of you) is a scene change: the aura floods the picture
  // and the name of the part crosses it. Within a part, the rings only swell.
  const seen = useRef({ step, who });
  useEffect(() => {
    const before = seen.current;
    seen.current = { step, who };
    if (telling !== null) return;
    if (before.who !== who) stage.flood(whoName);
    else if (before.step !== step) { stage.field.flood(900, 0.5); stage.field.beat(0.5); }
  }, [stage, step, who, whoName, telling]);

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
    const city = draftCity(index, next, who);
    // The country that a city brings along is a result, not a choice: typing another city afterwards must not be held to it.
    if (city && changed === 'place') {
      setDraft((d) => (d[who].place !== place || d[who].country === city.cc ? d : { ...setText(d, `${who}.country`, city.cc), guessed: { ...d.guessed, [who]: true } }));
    }
    if (who === 'claim') setPlaceChecked(true);
  };
  const countryBinding = (who: 'claim' | 'self'): FieldBinding => {
    const binding = bind(`${who}.country`);
    // Whatever the person picks is theirs, even when it is the guess again.
    const chosen = (d: Draft): Draft => ({ ...d, guessed: { ...d.guessed, [who]: false } });
    return { ...binding, onChange(value) { binding.onChange(value); setDraft(chosen); void settlePlace(who, chosen(setText(draft, `${who}.country`, value)), 'country'); } };
  };

  // One's own country, suggested from where the connection comes from, so the quick screen asks for a tap, not a search.
  // Only on a new card and only when it has none; the person sees it and can change it.
  useEffect(() => {
    if (mode !== 'new') return;
    let live = true;
    api.where().then(({ country }) => {
      if (live && country && (COUNTRIES as readonly string[]).includes(country)) setDraft((d) => (d.self.country ? d : { ...setText(d, 'self.country', country), guessed: { ...d.guessed, self: true } }));
    }, () => { /* no suggestion is the quiet default */ });
    return () => { live = false; };
  }, [mode]);
  const countries = useMemo(() => COUNTRIES.map((cc) => [cc, regionName(cc, locale)] as const).sort((a, b) => a[1].localeCompare(b[1], locale)), [locale]);
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => [String(i + 1), monthName(i + 1, locale)] as const), [locale]);
  const signs = SIGNS.map((sign, i) => [sign, t.signs[i] ?? sign] as const);
  const listens = LISTEN_TIMES.map((time, i) => [time, t.listens[i] ?? time] as const);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- index.version stands for "more cities have loaded"
  const suggestions = useMemo(() => index.suggest(typed, locale), [index, index.version, typed, locale]);

  const goTo = (next: number): void => { setError(''); setScanStatus(''); setStep(next); scrollTo(0, 0); };
  const back = (): void => {
    if (step === 0 && mode !== 'compare' && !(mode === 'new' && typing)) { setError(''); setFull(false); scrollTo(0, 0); }
    else if (step === 0) go(mode === 'edit' ? '#/me' : mode === 'compare' ? '#/compare' : '#/');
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
    await store(draft);
  };
  /** The one-screen way: the twin's cards are enough, and the button itself is the consent it names right above it. */
  const quickSave = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = quickSaveError(draft, t);
    if (problem) { setError(problem); return; }
    await store(mode === 'edit' ? draft : { ...draft, adult: true, store: true });
  };
  const store = async (card: Draft): Promise<void> => {
    setError('');
    setBusy(true);
    try {
      await index.ensure(card.claim.place, card.self.place); // otherwise a smaller city would be sent without coordinates
      const payload = toPayload(card, locale, index);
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
      // Funnel: a card was saved. Only the event name leaves the page.
      void api.count('saved').catch(() => {});
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  };

  // Screenshots instead of typing: the browser reads the cards itself, after that one only checks.
  // 'claim': the twin's three cards. 'self': the person's own Wrapped summary (top artists, top songs, top genre).
  const live = useRef({ draft, step, open: true });
  useEffect(() => { live.current = { draft, step, open: true }; return () => { live.current.open = false; }; });
  /** `fresh`: screenshots brought from the home page start a new card, whatever an earlier visit left in this tab. */
  const scan = async (who: 'claim' | 'self', files: File[], fresh = false): Promise<void> => {
    if (!files.length) return;
    setScanProblem('');
    const fail = (text: string): void => { if (full) setScanStatus(text); else { setScanStatus(''); setScanProblem(text); } };
    if (fresh) { live.current.draft = { ...live.current.draft, claim: blankDraft().claim }; setDraft(live.current.draft); }
    const startedAt = step;
    // Reading takes a while. A slow scan must not write into a step the person has moved on from.
    const active = (): boolean => live.current.open && live.current.step === startedAt;
    const onStep = (i: number, n: number): void => { if (active()) { setScanStatus(t.scanStep(i, n)); stage.field.beat(0.7); } };
    setScanStatus(t.scanLoading);
    // A new twin card is told back as a story, the way Wrapped would. Everything else goes straight into the form.
    const tell = mode === 'new' && who === 'claim' && stage.field.ok && !prefersReducedMotion();
    if (tell) setTelling('reading');
    try {
      if (who === 'claim') await index.loadAll();
      const { fields, unclear }: { fields: Partial<Record<string, string>>; unclear: string[] } = who === 'claim'
        ? await scanImages(files.slice(0, 6), locale, (text, guessed) => parseWrapped(text, index, locale, guessed), onStep)
        : await scanImages(files.slice(0, 1), locale, parseSummary, onStep);
      if (!active()) return;
      if (!Object.keys(fields).length) { fail(who === 'self' ? t.sumNone : t.scanNone); setTelling(null); return; }
      // Typed details win over the screenshot; in the music lists the screenshot adds what is new.
      const before = live.current.draft;
      const read: Draft = who === 'claim' ? { ...before, claim: (full ? mergeScan : replaceScan)(before.claim, fields) } : { ...before, self: mergeSummary(before.self, fields) };
      const changed = (field: string): boolean => (read[who] as unknown as Record<string, unknown>)[field] !== (before[who] as unknown as Record<string, unknown>)[field];
      // A country read off a screenshot is what the picture said, not a choice: a place typed over it is not held to it.
      const next: Draft = who === 'claim' && changed('country') ? { ...read, guessed: { ...read.guessed, claim: true } } : read;
      const filled = Object.keys(fields).filter(changed);
      const fresh: Partial<Record<TextPath, ScanMark>> = {};
      for (const field of filled) fresh[`${who}.${field}` as TextPath] = unclear.includes(field) ? 'check' : 'ok';
      // A place we cannot put on the map is worth a second look too.
      if (who === 'claim' && filled.includes('place') && !draftCity(index, next, 'claim')) fresh['claim.place'] = 'check';
      setDraft(next);
      setMarks((m) => ({ ...m, ...fresh }));
      const labels: Partial<Record<string, string>> = {
        place: t.f.place, country: t.f.country, age: t.f.age, sign: t.f.sign, listen: t.f.listen, jm: t.f.joined, jy: t.f.joined,
        a1: t.scanLink, a2: t.scanLink, shared: t.scanLink, genre: t.f.linkGenre, giftT: t.f.giftSong, giftA: t.f.giftSong, plays: t.f.giftSong,
        artists: t.myArtists, songs: t.mySongs, genres: t.myGenres,
      };
      const names = (fieldNames: string[]): string => [...new Set(fieldNames.map((field) => labels[field]).filter(Boolean))].join(', ');
      const check = filled.filter((field) => fresh[`${who}.${field}` as TextPath] === 'check');
      // On the one-screen way the card itself shows what was read.
      setScanStatus(!full ? '' : `${t.scanDone(names(filled.length ? filled : Object.keys(fields)))}${check.length ? ` ${t.scanUnclear(names(check))}` : ''}`);
      const clues = tell ? cluesOf(next.claim) : [];
      setTelling(clues.length ? clues : null);
    } catch (err) {
      console.error(err);
      if (active()) fail(t.scanFail);
      setTelling(null);
    }
  };
  /** The clues of a twin card, each as a picture of the story that tells them back. Only what the card carries. */
  const cluesOf = (c: Draft['claim']): Clue[] => {
    const clues: Clue[] = [];
    const sign = t.signs[(SIGNS as readonly string[]).indexOf(c.sign)], listen = t.listens[(LISTEN_TIMES as readonly string[]).indexOf(c.listen)];
    if (c.place) clues.push({ label: t.exNear, value: c.place, cells: 'far' });
    if (/^\d{2,3}$/.test(c.age)) clues.push({ label: t.age, value: c.age, count: Number(c.age), sub: [sign, listen].filter(Boolean).join(' · '), cells: 'swarm' });
    if (c.a1 && c.a2) clues.push({ label: t.storyHop(c.a1), value: c.a2, cells: 'near' });
    if (c.giftT) clues.push({ label: t.f.giftSong, value: c.giftA ? `${c.giftT} – ${c.giftA}` : c.giftT, cells: 'one' });
    return clues;
  };
  // On the one screen a screenshot from the clipboard is read like a picked one.
  const pasted = useEffectEvent((e: ClipboardEvent): void => {
    const files = [...(e.clipboardData?.files ?? [])];
    if (full || !files.length) return;
    e.preventDefault();
    void scan('claim', files);
  });
  useEffect(() => { addEventListener('paste', pasted); return () => removeEventListener('paste', pasted); }, []);
  // Screenshots dropped on the home page: read them as soon as the form is open.
  useEffect(() => {
    const files = mode === 'new' ? takeScreenshots() : null;
    // Started after this effect, so the scan's first status update is not a state change inside the effect itself.
    if (files) queueMicrotask(() => { void scan('claim', files, true); });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on arrival
  const scanBox = (who: 'claim' | 'self') => (
    <div className="scan wide">
      <div><h2>{who === 'self' ? t.sumTitle : t.scanTitle}</h2><p>{who === 'self' ? t.sumText : t.scanText}</p></div>
      <label className="btn-line scan-pick">
        <input className="sr" type="file" accept="image/*" multiple={who === 'claim'} data-scan={who} onClick={() => warmScan(locale)} onChange={(e) => { void scan(who, [...(e.target.files ?? [])]); e.target.value = ''; }} />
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

  if (telling === 'reading') return <section className="story reading"><div className="story-text"><p className="say" role="status">{scanStatus}</p></div></section>;
  if (telling) return <Reveal clues={telling} onDone={() => setTelling(null)} />;

  if (!full) {
    const ready = !picking;
    // The connection card is the one both twins see alike: the surest clue, and what finds people who listen alike.
    const linked = Boolean(draft.claim.a1.trim() && draft.claim.a2.trim());
    return (
      <section className="flow quick" aria-labelledby="flow-title" data-who="twin">
        {!ready && <div className="duo" aria-hidden="true" ref={object} />}
        <div className="step">
          <h1 className="title" id="flow-title" tabIndex={-1} ref={titleRef}>{ready ? t.qTitle : t.qPick}</h1>
          {!ready && <p className="quiet">{t.qPickText}</p>}
        </div>
        {scanProblem && <p className="error wide" role="alert" data-scan-problem>{scanProblem}</p>}
        {ready && <DraftCard draft={draft} />}
        <form className="form quick-form" noValidate data-quick onSubmit={(e) => void quickSave(e)}>
          {/* Two facts about oneself: the twin's card names them, so they are what lets the two cards find each other.
              Without them, a card whose connection names popular artists can not be told apart from hundreds. */}
          {ready && (
            <fieldset className="quick-you wide" data-quick-you>
              <legend className="hint">{t.qYou}</legend>
              <SelectField {...countryBinding('self')} label={t.country} options={countries} empty={t.chooseCountry} optional={false} />
              <TextField {...bind('self.age')} label={t.myAge} numeric optional={false} input={{ placeholder: t.age }} />
              {clash}
            </fieldset>
          )}
          {ready && mode === 'new' && <p className="hint wide">{t.qConsent} <a className="textlink" href="#/privacy">{t.privacyLink}</a></p>}
          {ready && <button className="btn btn-wide" type="submit" data-quick-save disabled={busy}>{mode === 'edit' ? t.saveChanges : t.qGo}</button>}
          {ready && !linked && <p className="hint wide need-link" data-need-link>{t.qNeedLink}</p>}
          <label className={ready ? 'btn-line btn-wide scan-pick' : 'btn btn-wide scan-pick'}>
            <input className="sr" type="file" accept="image/*" multiple data-scan="claim" onClick={() => warmScan(locale)} onChange={(e) => { void scan('claim', [...(e.target.files ?? [])], !ready && mode === 'new'); e.target.value = ''; }} />
            {!ready ? t.scanBtn : linked ? t.qMore : t.qAddLink}
          </label>
          <p className="status-live" id="scan-status" aria-live="polite">{scanStatus}</p>
          <p className="error" role="alert">{error}</p>
          <button type="button" className="textlink" data-full onClick={() => { setError(''); setFull(true); scrollTo(0, 0); }}>{ready ? t.qEdit : t.qType}</button>
          {!ready && <a className="textlink" href="https://www.spotify.com/wrapped/" target="_blank" rel="noopener noreferrer" data-open-wrapped>{t.qOpenWrapped}</a>}
        </form>
      </section>
    );
  }

  const steps = [
    {
      title: t.s1t, intro: t.s1,
      body: (
        <>
          {scanBox('claim')}
          <TextField
            {...bind('claim.place')} label={t.twinPlace} wide
            hint={placeChecked && draft.claim.place && !draftCity(index, draft, 'claim') ? t.placeUnknown : t.placeHint}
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
              {/* Without a way to send mail the server offers no notifications, so there is no field. */}
              {pulse?.mail !== false && <TextField {...bind('email')} label={t.email} wide hint={t.emailHint} input={{ type: 'email', inputMode: 'email', autoComplete: 'email', maxLength: 254 }} />}
            </div>
          </details>
          {/* One box for both: being 18 or older and storing the card. The details of what is shown stay next to it. */}
          <CheckField name="consent" checked={draft.adult && draft.store} onChange={(on) => setDraft((d) => ({ ...d, adult: on, store: on }))}>{t.consent}</CheckField>
          <p className="hint wide">{t.consentMore} <a className="textlink" href="#/privacy">{t.privacyLink}</a></p>
        </>
      ),
    },
  ];
  const quickOffered = mode === 'new' && (step === 1 || step === LAST_TWIN_STEP);
  // The last twin card needs a clue to go on, so "Skip" and "Save and start searching" wait for one instead of failing on click.
  const blocked = step === LAST_TWIN_STEP && stepError(step, draft, t) !== null;
  const current = steps[step] ?? steps[0];
  if (!current) return null;
  const nextLabel = step === stepCount - 1 ? (mode === 'compare' ? t.cmpUse : mode === 'edit' ? t.saveChanges : t.save) : stepIsEmpty(step, draft) ? t.skipStep : t.next;

  return (
    <section className="flow" aria-labelledby="flow-title" data-who={step < 3 ? 'twin' : 'you'}>
      <div className="duo" aria-hidden="true" ref={object} />
      {/* The frame's live fact (brand book, chapter 10): whose part this is, and which step. */}
      <p className="count"><span className="eq" aria-hidden="true"><i /><i /><i /></span><b>{whoName}</b>{t.stepOf(step + 1, stepCount)}</p>
      <div className="progress" aria-hidden="true">{steps.slice(0, stepCount).map((s, i) => <span key={s.title} className={i <= step ? 'on' : undefined} />)}</div>
      {/* Keyed by step, so every step arrives like a new picture. */}
      <div className="step" key={step}>
        <h1 className="title" id="flow-title" tabIndex={-1} ref={titleRef}>{current.title}</h1>
        {current.intro && <p className="quiet">{current.intro}</p>}
      </div>
      <form className="form" noValidate data-flow key={`form-${step}`} onSubmit={(e) => void submit(e)}>
        {current.body}
        <p className="error" role="alert">{error}</p>
        {blocked && !error && <p className="hint wide" data-need-clue>{t.errWhere}</p>}
        <div className="flow-nav">
          <button type="button" className="btn-line" data-back onClick={back}>{t.back}</button>
          <div className="go">
            {/* After the twin's cards, saving is the main way on; the steps about the person stay one click away. */}
            {quickOffered && <button type="button" className="btn" data-save-now disabled={busy || blocked} onClick={saveNow}>{t.saveAndSearch}</button>}
            <button className={quickOffered ? 'btn-line' : 'btn'} type="submit" id="next" disabled={busy || blocked}>{nextLabel}</button>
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

/** The twin card as it will be posted: drawn from what the screenshots said, clues side up. */
function DraftCard({ draft }: { draft: Draft }) {
  const { locale } = useApp();
  const index = usePlaces();
  const claim = useMemo(() => toPayload(draft, locale, index).claim, [draft, locale, index]);
  return <PosterCard offer={usePosterOffer(claim)} bare />;
}

function DraftPosterPanel({ draft }: { draft: Draft }) {
  const { t, locale } = useApp();
  const index = usePlaces();
  const claim = useMemo(() => toPayload(draft, locale, index).claim, [draft, locale, index]);
  const offer = usePosterOffer(claim);
  return (
    <>
      <p className="quiet">{t.draftPosterHint}</p>
      <PosterCard offer={offer} />
      <Invitation poster={offer.poster} />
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

