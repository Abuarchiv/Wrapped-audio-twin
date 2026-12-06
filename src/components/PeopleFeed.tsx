import Link from 'next/link';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { personLink } from '../client/cards.ts';
import { placeText } from '../client/places.ts';
import { session } from '../client/session.ts';
import { auraOf, textOf } from '../client/scenes.ts';
import { markStorySeen } from '../client/story.ts';
import type { PeopleResponse, Person, PersonProfile } from '../domain/types.ts';
import { signName } from '../i18n/labels.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion } from './hooks.ts';
import { MoreMenu, twinRows } from './Profile.tsx';

/** The first word of a name: how people are greeted. */
export const firstName = (alias: string | null, fallback: string): string => (alias ?? '').trim().split(/\s+/)[0] || fallback;

/**
 * Why this person is on the screen, in one line: how much music you share, else the strongest other thing (that they
 * said hi has its own note). A count, not a name: their screen lists the names right below, and the rows of the top
 * list would all read the same where everybody shares the same first artist.
 */
export function reasonLine(p: Person, t: Messages): string {
  if (p.sharedArtists.length) return t.pplWhy.artists(p.sharedArtists.length);
  if (p.sharedGenres.length) return t.pplWhy.genres(p.sharedGenres.length);
  switch (p.reasons[0]) {
    case 'city': return t.pplRowCity;
    case 'country': return t.pplRowCountry;
    case 'age': return t.pplRowAge;
    case 'sign': return t.pplRowSign;
    case 'listen': return t.pplRowListen;
    // Found by a search but sharing nothing: no claim that they listen like you.
    default: return t.pplRowNew;
  }
}

/**
 * People who said hi to you come first, then by how much you share (the server's order). Whoever you answered (`held`)
 * keeps that place while the feed is open: the list loads again after a hi, and without this their screen, with
 * "You both said hi" on it, would jump far down while another person took its place on the screen.
 */
const sayers = (people: readonly Person[], held: ReadonlySet<string>): Person[] => {
  const first = (p: Person): boolean => (p.hi.them && !p.hi.me) || held.has(p.pair);
  return [...people.filter(first), ...people.filter((p) => !first(p))];
};
/** The ranking: who shares most with you, as the server orders them. A list needs three people to be one. */
const TOP = 5, TOP_FROM = 3;
/** The furthest offset the server answers (`MAX_OFFSET` in domain/people.ts). */
const MAX_PAGED = 200;
/** The gate comes after the second person. */
const GATE_AFTER = 2;
/** How long the ring takes to fill while pressing. */
const HOLD_MS = 650;

/** The chrome cell of the brand mark, with their photo or first letter in it. */
export function Cell({ letter, photo = null, size, a }: { letter: string; photo?: string | null; size: number; a: string }) {
  return (
    <div className="cell" style={{ '--a': a, '--s': `${size}px` } as CSSProperties} aria-hidden="true" data-avatar>
      {/* A data URL made in the uploader's browser: next/image adds nothing here. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" /> : <b>{letter}</b>}
    </div>
  );
}

interface PeopleFeedProps {
  /** Search text: the feed then shows what was found. */
  q?: string;
  /** Screens before the people (the twin that is not here yet); it may peek at the people below. */
  lead?: (people: readonly Person[]) => ReactNode;
  /** Screens after the calm end (the way back). */
  tail?: ReactNode;
  /** Escape goes to the last screen. */
  escapeToEnd?: boolean;
  /** The tab bar sits at the bottom: leave room. */
  tabs?: boolean;
  /** The artists most of the people share with the viewer, most shared first: what a search can offer without typing. */
  onArtists?(names: string[]): void;
  onChat(pair: string): void;
  /** Saying hi made it mutual: the chat exists now. */
  onMutual(): void;
}

/** What the moment after pressing "hi" tells: mutual, or only said. */
interface Moment { pair: string; mutual: boolean }

/**
 * People like you as a vertical feed, as in Stories: one person per screen, snapping into place, each in their own
 * colours. Someone who said hi comes first. After the second person a gate asks to be shown too (that is what makes both
 * sides see each other); what follows stays blurred until then. The end is calm and has no count. Scrolling, arrow
 * keys and Page Up and Down all work.
 */
export function PeopleFeed({ q = '', lead, tail, escapeToEnd = false, tabs = false, onArtists, onChat, onMutual }: PeopleFeedProps) {
  const { t, locale } = useApp();
  const [data, setData] = useState<PeopleResponse | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [moment, setMoment] = useState<Moment | null>(null);
  const [held, setHeld] = useState<ReadonlySet<string>>(() => new Set());
  const [copied, setCopied] = useState('');
  const feed = useRef<HTMLDivElement>(null);

  const [more, setMore] = useState<Person[]>([]);
  const [moreDone, setMoreDone] = useState(false);
  const arrived = useEffectEvent((next: PeopleResponse): void => {
    setData(next);
    setMore([]);
    setMoreDone(false);
    if (!q && onArtists) {
      const count = new Map<string, number>();
      for (const p of next.people) for (const name of p.sharedArtists) count.set(name, (count.get(name) ?? 0) + 1);
      onArtists([...count].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([name]) => name));
    }
  });
  const failed = (err: unknown): void => { setStatus(err instanceof ApiError && err.code === 'rate_limited' ? t.pplLimit : errorText(err, t)); };
  const problem = useEffectEvent(failed);
  useEffect(() => {
    let live = true; // an answer for an older search must not replace the newer one
    api.people(q ? { q } : {}).then((next) => { if (live) arrived(next); }, (err: unknown) => { if (live) problem(err); });
    return () => { live = false; };
  }, [q, attempt]);
  useEffect(() => { feed.current?.focus({ preventScroll: true }); }, []);

  const listed = data?.visible === true;
  const people = useMemo(() => (data ? (listed ? [...sayers(data.people, held), ...more] : (data.teaser ?? [])) : []), [data, listed, more, held]);
  // The top of the list, in the server's order (most shared first), whatever order the screens come in.
  const top = useMemo(() => (listed && !q && data ? data.people.filter((p) => p.score > 0).slice(0, TOP) : []), [data, listed, q]);
  const ranked = top.length >= TOP_FROM ? top : [];
  // The server sends the people a page at a time: the next page is fetched when the last one comes near.
  const hasMore = listed && !moreDone && data.total > people.length && people.length <= MAX_PAGED;
  const sentinel = useRef<HTMLDivElement>(null);
  const loadMore = useEffectEvent((): void => {
    api.people({ ...(q ? { q } : {}), offset: people.length }).then((next) => {
      const have = new Set(people.map((p) => p.pair)), fresh = next.people.filter((p) => !have.has(p.pair));
      if (fresh.length === 0) setMoreDone(true);
      else setMore((m) => [...m, ...fresh]);
    }, () => setMoreDone(true));
  });
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore) return;
    const io = new IntersectionObserver((hits) => { if (hits.some((h) => h.isIntersecting)) loadMore(); }, { root: feed.current, rootMargin: '0px 0px 100% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, people.length]);
  const gateAt = Math.min(GATE_AFTER, people.length);
  // Once shown, the gate stays as the "now they see you" screen until the feed is left.
  const [gateSeen, setGateSeen] = useState(false);
  if (data !== null && !listed && !gateSeen && people.length > 0) setGateSeen(true);
  const gate = !q && gateSeen && people.length > 0;

  const screenOf = (selector: string): void => {
    const el = feed.current?.querySelector(selector);
    el?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const act = (call: () => Promise<PeopleResponse>): Promise<PeopleResponse | null> => {
    setBusy(true);
    setStatus('');
    return call()
      .then((next) => { setAttempt((n) => n + 1); return next; })
      .catch((err: unknown) => { if (err instanceof ApiError && err.status === 404) setAttempt((n) => n + 1); else failed(err); return null; })
      .finally(() => setBusy(false));
  };
  const hi = (p: Person): void => {
    if (!listed) { screenOf('[data-ask]'); return; }
    if (p.hi.them) setHeld((h) => new Set(h).add(p.pair));
    void act(() => api.sayHi(p.pair)).then((next) => {
      if (!next) return;
      const mutual = next.people.find((x) => x.pair === p.pair)?.hi.them === true;
      if (mutual) { markStorySeen(session.key(), personLink({ pair: p.pair, alias: p.alias, shared: p.sharedArtists })); onMutual(); }
      setMoment({ pair: p.pair, mutual });
    });
  };
  const show = (): void => { void act(() => api.setVisible(true).then(() => api.people(q ? { q } : {}))); };
  const invite = (): void => {
    const url = `${location.origin}${locale === 'en' ? '' : `/${locale}`}/#/add`;
    const done = (): void => setCopied(t.copied);
    if (navigator.share) navigator.share({ url }).catch(() => undefined);
    else navigator.clipboard.writeText(url).then(done, () => undefined);
  };

  const by = (dir: 1 | -1): void => {
    const el = feed.current;
    el?.scrollBy({ top: dir * el.clientHeight, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  const onKey = (e: KeyboardEvent<HTMLDivElement>): void => {
    if (e.target !== e.currentTarget) return; // controls keep their own keys
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) { e.preventDefault(); by(1); }
    else if (e.key === 'ArrowUp' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) { e.preventDefault(); by(-1); }
    else if (e.key === 'Escape' && escapeToEnd) { const el = feed.current; el?.scrollTo({ top: el.scrollHeight, behavior: 'auto' }); }
  };

  // Whoever is on screen plays their reveal, and nobody else's.
  const screenCount = people.length + (data === null ? 0 : 1) + (ranked.length ? 1 : 0);
  useEffect(() => {
    const root = feed.current;
    if (!root) return;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) e.target.classList.toggle('here', e.isIntersecting);
    }, { root, threshold: 0.6 });
    root.querySelectorAll('.screen').forEach((s) => io.observe(s));
    return () => io.disconnect();
  }, [screenCount, listed]);

  const screens: ReactNode[] = [];
  const person = (p: Person, i: number): ReactNode => (
    <PersonScreen
      key={p.pair} person={p} rank={ranked.indexOf(p) + 1} listed={listed} locked={!listed && gate && i >= gateAt} busy={busy} moment={moment?.pair === p.pair ? moment : null}
      onHi={() => hi(p)} onChat={() => { setMoment(null); onChat(p.pair); }}
      onNext={() => { setMoment(null); by(1); }}
      onHide={() => void act(() => api.hidePerson(p.pair))} onReport={(reason) => void act(() => api.report(p.pair, reason))}
    />
  );
  // Whoever said hi to this person waits for an answer: their screens come before the ranking, which is only a look at the rest.
  let pinned = 0;
  people.forEach((p, i) => {
    if (gate && i === gateAt) screens.push(<GateScreen key="gate" listed={listed} busy={busy} people={people} onShow={show} />);
    screens.push(person(p, i));
    if (listed && ((p.hi.them && !p.hi.me) || held.has(p.pair))) pinned = screens.length;
  });
  if (gate && gateAt >= people.length) screens.push(<GateScreen key="gate" listed={listed} busy={busy} people={people} onShow={show} />);
  return (
    <>
    {/* The People tab and the people after saving a card both open here. The feed takes the keyboard (the arrow keys
        move it), so the heading is there to be found, not focused. */}
    <h1 className="sr">{t.tabPeople}</h1>
    <div className={tabs ? 'feed with-tabs' : 'feed'} ref={feed} tabIndex={0} role="region" aria-label={t.tabPeople} data-people data-feed onKeyDown={onKey}>
      {lead?.(people)}
      {data !== null && people.length === 0 && !listed && !q && <GateScreen listed={false} busy={busy} people={people} title={t.gateEmptyTitle} onShow={show} />}
      {data !== null && people.length === 0 && (listed || q !== '') && <section className="screen" style={auraStyle('empty')}><div className="aura" /><div className="plain"><p className="say" data-ppl-empty>{q ? t.pplNoHit : t.pplEmpty}</p></div></section>}
      {screens.slice(0, pinned)}
      {ranked.length > 0 && <TopScreen people={ranked} onPick={(pair) => screenOf(`[data-person="${pair}"]`)} />}
      {screens.slice(pinned)}
      {hasMore && <div ref={sentinel} data-more aria-hidden="true" />}
      {data !== null && people.length > 0 && (
        <section className="screen end" data-feed-end style={auraStyle('end', ['#b4ccfc', '#ccfcfc'])}>
          <div className="aura" />
          <div className="plain">
            <div className="drift" aria-hidden="true"><Cell letter="" size={46} a="#b4ccfc" /><Cell letter="" size={30} a="#f7948b" /><Cell letter="" size={58} a="#a1a2f7" /></div>
            <h2 className="say">{t.feedEnd}</h2>
            <p className="lede">{t.feedEndText}</p>
            <button type="button" className="btn" data-invite onClick={invite}>{t.feedInvite}</button>
            <p className="status-live" aria-live="polite">{copied}</p>
            {/* The feed covers the page, so the footer is not there: its legal links are, at the end of the list. */}
            <p className="feed-legal"><Link href="/imprint/" locale={locale}>{t.imprint}</Link><Link href="/privacy/" locale={locale}>{t.privacy}</Link></p>
          </div>
        </section>
      )}
      {/* Only once the people are there: a feed that starts with its last screen would stay snapped to it. */}
      {(data !== null || status !== '') && tail}
      <p className="status-live feed-status" aria-live="polite">{status}</p>
    </div>
    </>
  );
}

/** `--a` and `--b` are for rings and glow. Lime is never a text colour, so text takes `--t`: the first colour of the pair that is not lime. */
export const auraStyle = (seed: string, pair: readonly [string, string] = auraOf(seed)): CSSProperties => ({ '--a': pair[0], '--b': pair[1], '--t': textOf(pair) } as CSSProperties);

/**
 * "Your top 5": who listens most like you, as a ranked list, the way Wrapped lists top artists. The rows come in from
 * the last place up to the first. A row goes to that person's screen.
 */
function TopScreen({ people, onPick }: { people: readonly Person[]; onPick(pair: string): void }) {
  const { t } = useApp();
  const best = people[0]?.score ?? 1;
  return (
    <section className="screen topscreen" aria-labelledby="top-title" data-top style={auraStyle('top', ['#a1a2f7', '#f7948b'])}>
      <div className="aura" />
      <div className="top">
        <h2 className="top-title" id="top-title">{t.topTitle(people.length)}</h2>
        <p className="lede">{t.topText}</p>
        <ol style={{ '--n': people.length } as CSSProperties}>
          {people.map((p, i) => {
            const name = firstName(p.alias, t.pplSomeone), [a] = auraOf(p.pair);
            return (
              <li key={p.pair} style={{ '--i': i, '--t': textOf(auraOf(p.pair)), '--w': Math.max(0.12, p.score / best) } as CSSProperties}>
                <button type="button" data-top-row={p.pair} onClick={() => onPick(p.pair)}>
                  <span className="no" aria-hidden="true">{i + 1}</span>
                  <Cell letter={[...name][0]?.toLocaleUpperCase() ?? '?'} photo={p.photo} size={i ? 46 : 62} a={a} />
                  <span className="top-who"><b>{name}</b><span>{p.hi.them && !p.hi.me ? t.pplHiThem : reasonLine(p, t)}</span></span>
                  <i className="meter" aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

interface PersonScreenProps {
  person: Person;
  /** Their place among the top of the list, from 1; 0 when they are not in it. */
  rank: number;
  listed: boolean;
  /** After the gate and not shown yet: blurred, and nothing about them is in the page. */
  locked: boolean;
  busy: boolean;
  moment: Moment | null;
  onHi(): void;
  onChat(): void;
  onNext(): void;
  onHide(): void;
  onReport(reason: 'photo' | 'profile'): void;
}

/**
 * The moment after "hi" covers the screen: focus goes into it (to "Write" when it is mutual, else to the way on),
 * and back to the feed when it ends, where the arrow keys go on. Without that the keyboard stays behind it: the
 * button that said hi is disabled while the answer is on its way, so it cannot be the place to return to.
 */
function takeFocus(el: HTMLDivElement | null): (() => void) | void {
  if (!el) return;
  const feed = el.closest<HTMLElement>('[data-feed]');
  el.querySelector('button')?.focus({ preventScroll: true });
  return () => { if (feed?.isConnected) feed.focus({ preventScroll: true }); };
}

function PersonScreen({ person: p, rank, listed, locked, busy, moment, onHi, onChat, onNext, onHide, onReport }: PersonScreenProps) {
  const { t, locale } = useApp();
  const [a] = auraOf(p.pair);
  const name = firstName(p.alias, t.pplSomeone);
  const [flipped, setFlipped] = useState(false);
  const [twin, setTwin] = useState<PersonProfile | null>(null);
  const waved = p.hi.them && !p.hi.me;
  const mutual = p.hi.me && p.hi.them;
  const notYou = p.sharedArtists.length || p.sharedGenres.length ? t.feedNotYou : t.feedNotYouPlain;
  const place = [placeText(p.place, p.country, locale), p.sign ? signName(t, p.sign) : null].filter(Boolean).join(' · ');
  const both = [...p.sharedArtists, ...p.sharedGenres].slice(0, 5);
  if (locked) {
    return (
      <section className="screen locked" aria-label={t.gateTitle} style={auraStyle(p.pair)}>
        <div className="aura" />
        <div className="person blurred" aria-hidden="true"><div className="hero"><Cell letter="?" size={170} a={a} /></div></div>
        <p className="lock">{t.feedLocked(name)}</p>
      </section>
    );
  }
  const flip = (): void => {
    setFlipped((on) => !on);
    if (!twin) api.profile(p.pair).then(setTwin, () => undefined);
  };
  return (
    <section className={waved ? 'screen waved' : 'screen'} data-person={p.pair} style={auraStyle(p.pair)}>
      <div className="aura" />
      <div className="person">
        <div className="hero">
          {rank > 0 && <p className="rank" data-rank aria-label={t.topPlace(rank)}>#{rank}</p>}
          <Cell letter={[...name][0]?.toLocaleUpperCase() ?? '?'} photo={p.photo} size={170} a={a} />
        </div>
        <div className="who">
          {/* With the name, not over the picture: there it ran into the rank and, on a short screen, into the ring. */}
          {waved && <p className="waved-note" data-waved>{t.pplHiThem}</p>}
          {/* The names you share follow below; the line would only say the first of them again. */}
          {both.length === 0 && <p className="reason" data-reason>{reasonLine(p, t)}</p>}
          <h2 className="name">
            {listed ? <a href={`#/p/${p.pair}`} data-open>{name}</a> : <span>{name}</span>}
            {/* A space, so that a long name can leave the age to the next line instead of widening the screen. */}
            {p.age != null && <>{' '}<small>{p.age}</small></>}
          </h2>
          {place && <p className="place">{place}</p>}
          {both.length > 0 && (
            <p className="fshared" data-shared>
              <span className="with">{t.feedBoth}</span>
              {both.map((n) => <span key={n}>{n}</span>)}
            </p>
          )}
        </div>
      </div>
      {listed && (
        <div className="rail">
          {mutual
            ? <button type="button" className="rail-btn" data-chat onClick={onChat}><span className="disc ice"><ChatIcon /></span>{t.chat.open}</button>
            : <HiButton done={p.hi.me} busy={busy} onHi={onHi} />}
          <button type="button" className="rail-btn" data-flip aria-expanded={flipped} onClick={flip}><span className="disc"><FlipIcon /></span>{t.feedFlip}</button>
          <MoreMenu photo={Boolean(p.photo)} busy={busy} onHide={onHide} onReport={onReport} />
        </div>
      )}
      {!listed && (
        <div className="rail">
          <HiButton done={false} busy={busy} onHi={onHi} />
        </div>
      )}
      <div className={flipped ? 'flipcard on' : 'flipcard'} aria-hidden={!flipped} data-back>
        <h3>{t.feedFlipTitle(name)}</h3>
        {twin?.twin ? (
          <>
            <ul className="facts">{twinRows(twin.twin, t).map((row) => <li key={row.label}><span className="k">{row.label}</span><span className="v">{row.value}</span></li>)}</ul>
            {twin.twinFits ? <p className="maybe" data-fits>{t.profCouldBeYou}</p> : <p className="quiet">{notYou}</p>}
          </>
        ) : twin ? <p className="quiet">{notYou}</p> : null}
        <button type="button" className="fpill ghost" tabIndex={flipped ? 0 : -1} onClick={() => setFlipped(false)}>{t.feedFlipBack}</button>
      </div>
      {moment && (
        <div className="melt on" role="dialog" aria-label={moment.mutual ? t.feedMutual : t.feedSaid} data-moment={moment.mutual ? 'mutual' : 'said'} ref={takeFocus} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onNext(); } }}>
          <div>
            <div className="pair" aria-hidden="true">
              <Cell letter="" size={110} a="#a1a2f7" />
              <Cell letter={[...name][0]?.toLocaleUpperCase() ?? '?'} photo={p.photo} size={110} a={a} />
              <i className="burst" /><i className="burst" />
            </div>
            <h2>{moment.mutual ? t.feedMutual : t.feedSaid}</h2>
            <p>{moment.mutual ? t.feedMutualText : t.feedSaidText(name)}</p>
            <div className="row">
              {moment.mutual && <button type="button" className="fpill" data-moment-chat onClick={onChat}>{t.feedWrite}</button>}
              <button type="button" className="fpill ghost" data-moment-next onClick={onNext}>{t.feedOnward}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * "Hi" on the right rail. A plain tap, click or Enter says hi at once: that is the accessible way and the one that
 * always works. The ring that fills while pressing (press-and-hold) is feedback only; holding it through also says hi.
 */
function HiButton({ done, busy, onHi }: { done: boolean; busy: boolean; onHi(): void }) {
  const { t } = useApp();
  const button = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const fired = useRef(false);
  const reset = (): void => { cancelAnimationFrame(frame.current); button.current?.classList.remove('held'); button.current?.style.setProperty('--p', '0'); };
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  const press = (e: PointerEvent<HTMLButtonElement>): void => {
    if (done || busy || e.button !== 0) return;
    fired.current = false;
    if (prefersReducedMotion()) return; // no ring to fill: the click says it
    button.current?.classList.add('held');
    const start = performance.now();
    const step = (now: number): void => {
      const p = Math.min(1, (now - start) / HOLD_MS);
      button.current?.style.setProperty('--p', String(p));
      if (p < 1) frame.current = requestAnimationFrame(step);
      else { fired.current = true; reset(); onHi(); }
    };
    frame.current = requestAnimationFrame(step);
  };
  return (
    <button
      ref={button} type="button" className={done ? 'rail-btn hi done' : 'rail-btn hi'} data-hi aria-label={t.feedHiAria} disabled={done || busy}
      onPointerDown={press} onPointerUp={reset} onPointerCancel={reset} onPointerLeave={reset}
      onClick={() => { if (fired.current) { fired.current = false; return; } onHi(); }}
    >
      <span className="disc"><span className="ring" />{done ? <CheckIcon /> : <HandIcon />}</span>
      {done ? <span data-hi-sent>{t.feedHiDone}</span> : t.feedHiLabel}
    </button>
  );
}

/** "You see them. Should they see you?": being seen is the price of seeing. A slide switch, also by click and keys. */
function GateScreen({ listed, busy, people, title, onShow }: { listed: boolean; busy: boolean; people: readonly Person[]; title?: string; onShow(): void }) {
  const { t } = useApp();
  return (
    <section className={listed ? 'screen gatescreen shown' : 'screen gatescreen'} data-ask style={auraStyle('gate', ['#a1a2f7', '#b4ccfc'])}>
      <div className="aura" />
      <div className="gate">
        <div className="orbit" aria-hidden="true">
          <Cell letter="" size={96} a="#a1a2f7" />
          {people.slice(0, 4).map((x) => <Cell key={x.pair} letter={[...firstName(x.alias, '?')][0]?.toLocaleUpperCase() ?? '?'} size={38} a={auraOf(x.pair)[0]} />)}
        </div>
        <h2 className="say" data-ask-title>{listed ? t.gateOn : title ?? t.gateTitle}</h2>
        <p className="lede">{listed ? t.gateOnText : t.gateText}</p>
        <button type="button" className="switch" role="switch" aria-checked={listed} data-show-me disabled={busy || listed} onClick={onShow}>
          <span className="label">{listed ? t.gateVisible : t.gateSwitch}</span>
          <span className="knob" aria-hidden="true">{listed ? '✓' : '→'}</span>
        </button>
      </div>
    </section>
  );
}

const ChatIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M4 5h16v11H9l-5 4z" /></svg>;
const FlipIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="4" y="3.5" width="16" height="17" rx="3" /><circle cx="12" cy="10" r="2.6" /><path d="M7.5 17c.8-2 2.4-3 4.5-3s3.7 1 4.5 3" /></svg>;
const CheckIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg>;
const HandIcon = () => <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M7 12V6a1.5 1.5 0 0 1 3 0v5M10 11V4.5a1.5 1.5 0 0 1 3 0V11M13 11V5.5a1.5 1.5 0 0 1 3 0V13M16 9a1.5 1.5 0 0 1 3 0v5a7 7 0 0 1-12.5 4.3L4 15a1.6 1.6 0 0 1 2.4-2L7 13.6" /></svg>;
