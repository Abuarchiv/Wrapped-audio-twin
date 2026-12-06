import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { monthName } from '../client/cards.ts';
import { fieldId, getText, setText } from '../client/draft-fields.ts';
import type { TextPath } from '../client/draft-fields.ts';
import { COMPARE_STEP_COUNT, FINISH_STEP, JOIN_YEARS, LAST_TWIN_STEP, STEP_COUNT, clearDraft, draftCity, draftRequest, fromBirthday, fromEntry, blankDraft, hasTwinClue, loadDraft, mergeScan, mergeSummary, quickSaveProblem, replaceScan, sameCountry, saveDraft, stepError, stepIsEmpty, stepProblem, toPayload, typedProblem } from '../client/draft.ts';
import type { Draft, ScanMark } from '../client/draft.ts';
import { go, hashStore, parseHash } from '../client/hash-route.ts';
import { limitProblem } from '../client/limits.ts';
import { COUNTRIES, fold, placeLabel, regionName } from '../client/places.ts';
import { takeScreenshots } from '../client/pending-scan.ts';
import { forgetCarried, ownFacts, peekCarried } from '../client/recognition.ts';
import { MAX_SCAN_IMAGES, loadProgress, parseSummary, parseWrapped, scanImages, scanMegabytes, slowConnection, stopLoading, warmScan } from '../client/scan.ts';
import { flowCellsHeight, flowScene, readingCardsScene, workScene } from '../client/scenes.ts';
import { session } from '../client/session.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { AreaField, CheckField, FieldLabel, SelectField, TextField } from './fields.tsx';
import type { FieldBinding } from './fields.tsx';
import { prefersReducedMotion, usePlaces, useTitleFocus } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { KeyForm } from './KeyForm.tsx';
import { CardsExample } from './CardsExample.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { Reveal } from './Reveal.tsx';
import type { Clue } from './Reveal.tsx';
import { Typed } from './Typed.tsx';

const YEARS: [string, string][] = Array.from({ length: JOIN_YEARS.last - JOIN_YEARS.first + 1 }, (_, i) => { const y = String(JOIN_YEARS.last - i); return [y, y]; });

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
  /** Typing a new card is one screen of its own: the twin's place and the two artists. The six steps stay for changing a card. */
  const [oneScreen, setOneScreen] = useState(mode === 'new' && typing && newCardStep === 0);
  /** "#/add?from=you": "That's me" on a recognition link brought details of the person; they are told which, and only those. */
  const [carried] = useState(() => (mode === 'new' && parseHash(hashStore.get()).params.get('from') === 'you' ? peekCarried() : null));
  useEffect(() => { forgetCarried(); }, []);
  // Changing a card starts the same way: more screenshots are the usual reason to come back.
  const [full, setFull] = useState(mode === 'compare' || (mode === 'new' && newCardStep > 0));
  const stepCount = mode === 'compare' ? COMPARE_STEP_COUNT : STEP_COUNT;
  const [error, setError] = useState('');
  /** The field a refused save names: the screen of typing marks it and moves the cursor there. */
  const [errorPath, setErrorPath] = useState<TextPath | null>(null);
  const [busy, setBusy] = useState(false);
  /** The place text suggestions are shown for. */
  const [typed, setTyped] = useState('');
  /** Whether the twin's place has been checked against the known cities since it was last typed. */
  const [placeChecked, setPlaceChecked] = useState(false);
  /** The place a save was already held back for, so that asking is once: a second save of the same words goes through. */
  const [askedPlace, setAskedPlace] = useState('');
  /** Counts the holds that move the cursor to the "did you mean" tap; the typed screen focuses it when this changes. */
  const [meanFocus, setMeanFocus] = useState(0);
  const [locateStatus, setLocateStatus] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState('');
  /** On the one-screen way a failed read is told at the top, where the card is: a line under the buttons goes unseen. */
  const [scanProblem, setScanProblem] = useState('');
  /** Pictures that could not be opened or were left out: told above the card, next to what was read. */
  const [scanNote, setScanNote] = useState('');
  /** A reading is under way: it can be cancelled until it is done. */
  const [scanning, setScanning] = useState(false);
  /** The step a person jumped from to "Save and start searching": the last step is then only consent, and Back returns there. */
  const [quickFrom, setQuickFrom] = useState<number | null>(null);
  const [birthdayStatus, setBirthdayStatus] = useState('');
  /** Fields filled from a screenshot stay marked until they are edited. */
  const [marks, setMarks] = useState<Partial<Record<TextPath, ScanMark>>>({});
  /** What the screenshots said, while it is told back as a story; 'reading' while text recognition is at work. */
  const [telling, setTelling] = useState<Clue[] | 'reading' | null>(null);
  const titleRef = useTitleFocus(`${step}-${telling === null}-${oneScreen}`);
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
  }, [stage, layout, who, step, telling, full, picking, oneScreen]);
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
    invalid: errorPath === path,
    // The steps say why under the field itself. The two short screens keep one line of their own for it.
    error: full && errorPath === path ? error : undefined,
    onChange(value) {
      setDraft((d) => setText(d, path, value));
      if (marks[path]) setMarks((m) => { const rest = { ...m }; delete rest[path]; return rest; });
      if (errorPath === path) { setErrorPath(null); setError(''); }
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

  /**
   * A refused save names its field: the field is marked and the cursor goes there, as on the typed screen. A field that is
   * not on this screen (a step skipped past) cannot be marked, so the reason is then said under the step.
   */
  const refuse = (problem: { path: TextPath | null; text: string }): void => {
    const field = problem.path ? document.getElementById(fieldId(problem.path)) : null;
    setError(problem.text);
    setErrorPath(field ? problem.path : null);
    setBusy(false);
    field?.focus();
  };
  const goTo = (next: number): void => { setError(''); setErrorPath(null); setScanStatus(''); setStep(next); scrollTo(0, 0); };
  const back = (): void => {
    if (oneScreen) { setError(''); setErrorPath(null); if (typing) go('#/'); else { setOneScreen(false); scrollTo(0, 0); } }
    else if (!full) go(mode === 'edit' ? '#/me' : '#/');
    else if (step === 0 && mode !== 'compare' && !(mode === 'new' && typing)) { setError(''); setFull(false); scrollTo(0, 0); }
    else if (step === 0) go(mode === 'edit' ? '#/me' : mode === 'compare' ? '#/compare' : '#/');
    else if (step === FINISH_STEP && quickFrom !== null) { const from = quickFrom; setQuickFrom(null); goTo(from); }
    else goTo(step - 1);
  };
  /** The default way in: twin card and connection card are enough, everything about the person can follow. */
  const saveNow = (): void => {
    const problem = quickSaveProblem(draft, t);
    if (problem) { refuse(problem); return; }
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
    const problem = stepProblem(step, draft, t);
    if (problem) { refuse(problem); return; }
    if (step < stepCount - 1) { goTo(step + 1); return; }
    if (mode === 'compare') { go('#/compare'); return; }
    await store(draft);
  };
  /** The one-screen way: the twin's cards are enough, and the button itself is the consent it names right above it. */
  const quickSave = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    const problem = quickSaveProblem(draft, t);
    if (problem) { refuse(problem); return; }
    await store(mode === 'edit' ? draft : { ...draft, adult: true, store: true });
  };
  /**
   * "Barcelona" alone is Barcelona in Spain and in Venezuela: with no country field on the typed screen the city has to come
   * with its country, and the biggest city of that name is offered as a tap, never taken silently.
   */
  const placeMeanFor = (card: Draft): string | null => {
    const typedName = fold(card.claim.place.split(',')[0] ?? '');
    if (!typedName || draftCity(index, card, 'claim')) return null;
    return index.suggest(card.claim.place, locale).find((label) => fold(label.split(',')[0] ?? '') === typedName) ?? null;
  };
  /** The typed way: the twin's place and artists. Whoever typed this was never shown the guess of their own country, so it is not stored. */
  const typedSave = async (e: FormEvent): Promise<void> => {
    e.preventDefault();
    if (busy) return;
    const problem = typedProblem(draft, t);
    if (problem) { refuse(problem); return; }
    // A city that is not placed is saved with its name and no spot on the map, so it is not compared: that is said before it
    // happens, once. Someone who never left the field (Enter in an artist field) has seen neither the hint nor the tap.
    const place = draft.claim.place;
    // Busy from here on, not from the request: the check can wait for a city file, and a second tap or Enter in that time
    // would start a second save, and so a second card.
    setBusy(true);
    if (askedPlace !== place) {
      // A file that did not come says nothing about the city: offline, a known place is not told it is unknown.
      const loaded = await index.ensure(place);
      const mean = placeMeanFor(draft);
      if (loaded && (mean || !draftCity(index, draft, 'claim'))) {
        setAskedPlace(place);
        setPlaceChecked(true);
        setErrorPath('claim.place');
        setError(t.placeHeld);
        setBusy(false);
        if (mean) setMeanFocus((n) => n + 1); else document.getElementById(fieldId('claim.place'))?.focus();
        return;
      }
    }
    await store({ ...draft, adult: true, store: true, self: { ...draft.self, country: draft.guessed.self ? '' : draft.self.country } });
  };
  const store = async (card: Draft): Promise<void> => {
    // Whatever the server would refuse for its length or range is named here, with the field, in the reader's language.
    // This includes a name with a link, handle or number. The profile text is not edited in this form, so it is not judged here.
    const long = limitProblem(card, t);
    if (long) { refuse(long); return; }
    setError('');
    setErrorPath(null);
    setBusy(true);
    try {
      await index.ensure(card.claim.place, card.self.place); // otherwise a smaller city would be sent without coordinates
      const payload = toPayload(card, locale, index);
      if (mode === 'edit') {
        setLastMail((await api.updateEntry(payload)).mail);
        go('#/me');
      } else {
        // A draft that changed since a try the server stored is another card: it is named anew and saved as such.
        const { token, mail } = await api.createEntry(payload, draftRequest()).catch((err: unknown) => {
          if (err instanceof ApiError && err.code === 'conflict') return api.createEntry(payload, draftRequest(true));
          // The card the first try stored was deleted meanwhile: the person is told so, and saving again makes a new card.
          if (err instanceof ApiError && err.status === 410) draftRequest(true);
          throw err;
        });
        setLastMail(mail);
        session.set(token);
        clearDraft();
        setNewCardStep(0); // otherwise the next card would start at the last step
        // Replaced, not pushed: Back from the saved screen would otherwise open the empty form of a card that now exists, and
        // typing it again makes a second card that the first one is offered back to its own owner against.
        hashStore.replace('#/saved');
      }
      // Funnel: a card was saved. Only the event name leaves the page.
      void api.count('saved').catch(() => {});
    } catch (err) {
      setError(errorText(err, t));
      setBusy(false);
    }
  };

  const scanLabels: Partial<Record<string, string>> = {
    place: t.f.place, country: t.f.country, age: t.f.age, sign: t.f.sign, listen: t.f.listen, jm: t.f.joined, jy: t.f.joined,
    a1: t.scanLink, a2: t.scanLink, shared: t.scanLink, genre: t.f.linkGenre, songT: t.f.linkSong, songA: t.f.linkSong, giftT: t.f.giftSong, giftA: t.f.giftSong, plays: t.f.giftSong,
    artists: t.myArtists, songs: t.mySongs, genres: t.myGenres,
  };
  const scanNames = (fieldNames: string[]): string => [...new Set(fieldNames.map((field) => scanLabels[field]).filter(Boolean))].join(', ');
  /** The fields of the twin's card the reading was not sure of, until they are edited or replaced. */
  const checkNames = scanNames((Object.keys(marks) as TextPath[]).filter((path) => path.startsWith('claim.') && marks[path] === 'check').map((path) => path.slice('claim.'.length)));
  // Screenshots instead of typing: the browser reads the cards itself, after that one only checks.
  // 'claim': the twin's three cards. 'self': the person's own Wrapped summary (top artists, top songs, top genre).
  const live = useRef<{ draft: Draft; step: number; open: boolean; scans: number; stop: AbortController | null }>({ draft, step, open: true, scans: 0, stop: null });
  useEffect(() => { live.current = { ...live.current, draft, step, open: true }; return () => { live.current.open = false; }; });
  /** `fresh`: screenshots brought from the home page start a new card, whatever an earlier visit left in this tab. */
  const scan = async (who: 'claim' | 'self', files: File[], fresh = false): Promise<void> => {
    if (!files.length) return;
    setScanProblem('');
    setScanNote('');
    const fail = (text: string): void => { if (full) setScanStatus(text); else { setScanStatus(''); setScanProblem(text); } };
    if (fresh) { live.current.draft = { ...live.current.draft, claim: blankDraft().claim }; setDraft(live.current.draft); }
    const startedAt = step, mine = ++live.current.scans, stop = new AbortController();
    live.current.stop?.abort(); // an earlier reading that is still going no longer needs its remaining pictures read
    live.current.stop = stop;
    setScanning(true);
    // Reading takes a while. A slow scan must not write into a step the person has moved on from, or after they cancelled.
    const active = (): boolean => live.current.open && live.current.step === startedAt && live.current.scans === mine;
    const onStep = (i: number, n: number): void => { if (active()) { setScanStatus(t.scanStep(i, n)); stage.field.beat(0.7); } };
    setScanStatus(t.scanLoading);
    // The first reading loads a few MB: say how far it is.
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const offProgress = loadProgress(({ loaded, total }) => { if (active()) setScanStatus(t.scanLoadingBytes(number.format(loaded / 1e6), number.format(total / 1e6))); });
    // A new twin card is told back as a story, the way Wrapped would. Everything else goes straight into the form.
    const tell = mode === 'new' && who === 'claim' && stage.field.ok && !prefersReducedMotion();
    if (tell) setTelling('reading');
    /** Everything that was filled in, and what of it to check, over all the pictures. */
    const touched = new Set<string>(), flagged = new Set<string>();
    /** Puts what was read into the card. */
    const apply = (fields: Partial<Record<string, string>>, unclear: string[]): Draft => {
      // Typed details win over the screenshot; in the music lists the screenshot adds what is new.
      const before = live.current.draft;
      const read: Draft = who === 'claim' ? { ...before, claim: (full ? mergeScan : replaceScan)(before.claim, fields) } : { ...before, self: mergeSummary(before.self, fields) };
      const changed = (field: string): boolean => (read[who] as unknown as Record<string, unknown>)[field] !== (before[who] as unknown as Record<string, unknown>)[field];
      // A country read off a screenshot is what the picture said, not a choice: a place typed over it is not held to it.
      const next: Draft = who === 'claim' && changed('country') ? { ...read, guessed: { ...read.guessed, claim: true } } : read;
      const filled = Object.keys(fields).filter(changed);
      const marked: Partial<Record<TextPath, ScanMark>> = {};
      for (const field of filled) marked[`${who}.${field}` as TextPath] = unclear.includes(field) ? 'check' : 'ok';
      // A place we cannot put on the map is worth a second look too.
      if (who === 'claim' && filled.includes('place') && !draftCity(index, next, 'claim')) marked['claim.place'] = 'check';
      live.current.draft = next;
      setDraft(next);
      // A marked field that the new card no longer holds (another twin replaced it) loses its mark.
      setMarks((m) => {
        const kept = { ...m };
        for (const path of Object.keys(kept) as TextPath[]) if (path.startsWith(`${who}.`) && !getText(next, path).trim()) delete kept[path];
        return { ...kept, ...marked };
      });
      for (const field of filled) { touched.add(field); if (marked[`${who}.${field}` as TextPath] === 'check') flagged.add(field); }
      return next;
    };
    try {
      const picked = files.slice(0, who === 'claim' ? MAX_SCAN_IMAGES : 1);
      // The cards show as soon as the first picture is read, not after the last (the story, if there is one, waits for all).
      const onRead = (read: { fields: Partial<Record<string, string>>; unclear: string[] }): void => {
        // Not in the full form: `mergeScan` only fills what is empty, so a later picture that says something else would be dropped
        // there without a mark. The full form takes everything once, at the end, where a field the pictures disagree on is marked.
        if (active() && !tell && !full && Object.keys(read.fields).length) apply(read.fields, read.unclear);
      };
      const { fields, unclear, failed }: { fields: Partial<Record<string, string>>; unclear: string[]; failed: string[] } = who === 'claim'
        ? await scanImages(picked, locale, (text, guessed) => parseWrapped(text, index, locale, guessed), { onStep, onRead, ready: () => index.loadAll(), signal: stop.signal })
        : await scanImages(picked, locale, parseSummary, { onStep, onRead, signal: stop.signal });
      offProgress();
      if (!active()) return;
      const notes = [files.length > picked.length ? t.scanLimit(picked.length) : '', failed.length ? t.scanSkipped(failed.length, picked.length) : ''].filter(Boolean).join(' ');
      if (!Object.keys(fields).length) { fail(failed.length === picked.length ? notes : who === 'self' ? t.sumNone : [t.scanNone, notes].filter(Boolean).join(' ')); setTelling(null); return; }
      const next = apply(fields, unclear), read = scanNames(touched.size ? [...touched] : Object.keys(fields));
      // Some fields, but nothing that says who the twin is: the person must know what is still needed.
      if (who === 'claim' && !hasTwinClue(next.claim)) fail(t.scanPartial(read));
      // On the one-screen way the card itself shows what was read, and says above it what to check.
      else if (!full) setScanStatus('');
      else setScanStatus(`${t.scanDone(read)}${flagged.size ? ` ${t.scanUnclear(scanNames([...flagged]))}` : ''}`);
      if (full) setScanStatus((status) => [status, notes].filter(Boolean).join(' '));
      else setScanNote(notes);
      const clues = tell ? cluesOf(next.claim) : [];
      setTelling(clues.length ? clues : null);
    } catch (err) {
      offProgress();
      // Cancelled: nothing to tell. A newer reading may be under way by now: it keeps its story.
      if (!stop.signal.aborted) console.error(err);
      if (active()) fail(t.scanFail);
      if (live.current.scans === mine) setTelling(null);
    } finally {
      if (live.current.scans === mine) setScanning(false);
    }
  };
  useEffect(() => () => live.current.stop?.abort(), []); // leaving the form ends a reading that is still going
  /** Stops the reading: no further picture is read and the download stops, so a slow connection does not pay for the rest. What was read so far stays. */
  const cancelScan = (): void => {
    live.current.scans++;
    live.current.stop?.abort();
    stopLoading();
    setScanning(false);
    setScanStatus('');
    setTelling(null);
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
    if (full || oneScreen || !files.length) return;
    e.preventDefault();
    void scan('claim', files);
  });
  useEffect(() => { addEventListener('paste', pasted); return () => removeEventListener('paste', pasted); }, []);
  // Someone who opens the page to pick screenshots will pick them: load the reading tool while they look for the pictures,
  // unless the connection is one where 6 MB should wait for a tap. Someone who chose to type picks none.
  useEffect(() => {
    if (mode !== 'new' || typing || slowConnection()) return;
    // At the latest after 3 s: a weak phone drawing the background may never be idle, and then the tool never came early.
    const idle = (globalThis as { requestIdleCallback?: (run: () => void, options: { timeout: number }) => number }).requestIdleCallback;
    const timer = idle ? undefined : setTimeout(() => warmScan(locale), 1500);
    const handle = idle?.(() => warmScan(locale), { timeout: 3000 });
    return () => { if (timer) clearTimeout(timer); if (handle !== undefined) (globalThis as { cancelIdleCallback?: (h: number) => void }).cancelIdleCallback?.(handle); };
  }, [mode, typing, locale]);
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
      {scanning && <button type="button" className="textlink" data-scan-cancel onClick={cancelScan}>{t.scanCancel}</button>}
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
      {/* The oldest mail from Spotify has the date; a wrong year counts against a match, an empty field does not. Said at the field, not behind a fold. */}
      {who === 'self' && <p className="hint">{t.joinedHelpText}</p>}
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

  if (telling === 'reading') return <section className="story reading"><div className="story-text"><p className="say" role="status">{scanStatus}</p><button type="button" className="textlink" data-scan-cancel onClick={cancelScan}>{t.scanCancel}</button></div></section>;
  if (telling) return <Reveal clues={telling} onDone={() => setTelling(null)} />;

  if (oneScreen) {
    const placeMean = placeChecked ? placeMeanFor(draft) : null;
    const placeUnknown = placeChecked && draft.claim.place !== '' && !placeMean && !draftCity(index, draft, 'claim');
    return (
      <Typed
        bind={bind} cities={suggestions} onPlaceBlur={() => void settlePlace('claim', draft, 'place')}
        placeHint={placeUnknown ? t.placeUnknownTyped : t.claimCountryHint} placeMean={placeMean} placeNote={placeMean ? t.didMean(placeMean) : placeUnknown ? t.placeUnknownTyped : ''} meanFocus={meanFocus}
        onPlaceMean={(label) => { bind('claim.place').onChange(label); void settlePlace('claim', setText(draft, 'claim.place', label), 'place'); }}
        error={error} errorPath={errorPath} busy={busy} onSave={(e) => void typedSave(e)} onBack={back} object={object} titleRef={titleRef}
      />
    );
  }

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
          {carried && <p className="hint" data-carried>{t.recCarried(ownFacts(carried, t, locale))}</p>}
        </div>
        {!ready && <CardsExample />}
        {scanProblem && <p className="error wide" role="alert" data-scan-problem>{scanProblem}</p>}
        {scanNote && <p className="warn wide" role="status" data-scan-note>{scanNote}</p>}
        {/* What the reading was not sure of is said right where the card is: a wrong city or song looks as certain as a right one. */}
        {ready && checkNames && (
          <p className="warn wide" role="status" data-scan-check>
            {t.scanUnclear(checkNames)} <button type="button" className="textlink" data-scan-check-open onClick={() => { setError(''); setErrorPath(null); setFull(true); scrollTo(0, 0); }}>{t.qEdit}</button>
          </p>
        )}
        {ready && <DraftCard draft={draft} />}
        <form className="form quick-form" noValidate data-quick onSubmit={(e) => void quickSave(e)}>
          {/* Two facts about oneself: the twin's card names them, so they are what lets the two cards find each other.
              Without them, a card whose connection names popular artists can not be told apart from hundreds. */}
          {ready && (
            <fieldset className="quick-you wide" data-quick-you>
              {/* Nothing about oneself is needed to save (quickSaveProblem), so both fields say they are optional, as every other optional field does. */}
              <legend className="hint">{t.qYou} <span className="opt">({t.optional})</span></legend>
              <SelectField {...countryBinding('self')} label={t.country} options={countries} empty={t.chooseCountry} />
              <TextField {...bind('self.age')} label={t.myAge} numeric input={{ placeholder: t.age }} />
              {/* The two fields people mix up: the country is where the person lives, the age a real one. Said where they are
                  typed, as one line under both: the age column is too narrow for words. A warning about them comes after it. */}
              <p className="hint" data-quick-you-hint>{t.qYouHint}</p>
              {clash}
            </fieldset>
          )}
          {/* Why the save was refused, right under the two fields it is most often about, not under the buttons. */}
          <p className="error" role="alert">{error}</p>
          {ready && mode === 'new' && <p className="hint wide">{t.qConsent} <a className="textlink" href="#/privacy">{t.privacyLink}</a></p>}
          {ready && <button className="btn btn-wide" type="submit" data-quick-save disabled={busy}>{busy ? t.saving : mode === 'edit' ? t.saveChanges : t.qGo}</button>}
          {ready && !linked && <p className="hint wide need-link" data-need-link>{t.qNeedLink}</p>}
          <label className={ready ? 'btn-line btn-wide scan-pick' : 'btn btn-wide scan-pick'}>
            <input className="sr" type="file" accept="image/*" multiple data-scan="claim" onClick={() => warmScan(locale)} onChange={(e) => { void scan('claim', [...(e.target.files ?? [])], !ready && mode === 'new'); e.target.value = ''; }} />
            {!ready ? t.scanBtn : linked ? t.qMore : t.qAddLink}
          </label>
          <p className="status-live" id="scan-status" aria-live="polite">{scanStatus}</p>
          {scanning && <button type="button" className="textlink" data-scan-cancel onClick={cancelScan}>{t.scanCancel}</button>}
          {!ready && !scanStatus && slowConnection() && <p className="hint wide" data-scan-size>{t.scanSize(String(Math.round(scanMegabytes(locale))))}</p>}
          {/* Once the line above the card offers to edit it, a second offer here would only repeat it. */}
          {!(ready && checkNames) && <button type="button" className="textlink" data-full onClick={() => { setError(''); setErrorPath(null); if (ready) setFull(true); else setOneScreen(true); scrollTo(0, 0); }}>{ready ? t.qEdit : t.qType}</button>}
          {!ready && <a className="textlink" href="https://www.spotify.com/wrapped/" target="_blank" rel="noopener noreferrer" data-open-wrapped>{t.qOpenWrapped}</a>}
          {/* Changing a card is a step away from one's search, and every step of the form has its way back. */}
          {mode === 'edit' && <button type="button" className="btn-line" data-back onClick={back}>{t.back}</button>}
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
          <SelectField {...countryBinding('claim')} label={t.country} options={countries} empty={t.unknown} hint={t.claimCountryHint} />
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
          <TextField {...bind('claim.a1')} label={t.linkFrom} srLabel={t.linkFromWho} />
          <TextField {...bind('claim.a2')} label={t.linkTo} srLabel={t.linkToWho} />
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
          <SelectField {...countryBinding('self')} label={t.country} options={countries} empty={t.chooseCountry} hint={t.myCountryHint} />
          {clash}
          <div className="field">
            <label htmlFor={fieldId('self.place')}><FieldLabel text={t.myPlace} optional /></label>
            <input
              className="input" id={fieldId('self.place')} data-k="self.place" list="cities" placeholder={t.myPlaceHint} autoComplete="off"
              value={draft.self.place} onChange={(e) => bind('self.place').onChange(e.target.value)} onBlur={() => void settlePlace('self', draft, 'place')}
              aria-invalid={errorPath === 'self.place' || undefined} aria-describedby={errorPath === 'self.place' ? `${fieldId('self.place')}-e` : undefined}
            />
            {errorPath === 'self.place' && <span className="error field-error" id={`${fieldId('self.place')}-e`}>{error}</span>}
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
          {/* A choice of its own, never pre-selected and never part of the consent above. Changing it later is in the card's settings. */}
          {mode === 'new' && (
            <>
              <CheckField name="advance" checked={draft.advance} onChange={(on) => setDraft((d) => ({ ...d, advance: on }))}>{t.advanceSwitch}</CheckField>
              <p className="hint wide">{t.advanceHint}</p>
            </>
          )}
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
        {/* A reason that names a field stands under that field; this line keeps the ones that name none. */}
        <p className="error" role="alert">{errorPath ? '' : error}</p>
        {blocked && !error && <p className="hint wide" data-need-clue>{stepError(step, draft, t)}</p>}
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
      <Invitation poster={offer.poster} claim={claim} />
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

