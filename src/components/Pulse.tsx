import { useEffect, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, MouseEvent } from 'react';
import { calmStore } from '../client/calm.ts';
import { regionName } from '../client/places.ts';
import { isGuideSlug, isSearchGuideSlug, pagePath } from '../domain/locales.ts';
import { momentScene, storyScene } from '../client/scenes.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { CountUp, Words } from './CountUp.tsx';
import { prefersReducedMotion, useTitleFocus } from './hooks.ts';
import { Moment } from './Moment.tsx';

const MINUTE = 60_000;
/** "12 minutes ago", in the reader's language. */
function ago(at: number, locale: string): string {
  const minutes = Math.max(1, Math.round((Date.now() - at) / MINUTE));
  const format = new Intl.RelativeTimeFormat(locale, { numeric: 'always' });
  return minutes < 60 ? format.format(-minutes, 'minute') : minutes < 48 * 60 ? format.format(-Math.round(minutes / 60), 'hour') : format.format(-Math.round(minutes / 1440), 'day');
}

/** The live fact in the top row. It tells one thing at a time (cards waiting, new ones, pairs, countries) and opens the whole picture. */
export function NowPill({ pulse, t, locale }: { pulse: PulseResponse; t: Messages; locale: string }) {
  const stand = pulse.stand as PulseResponse['stand'] | undefined; // an answer cached before this existed has none
  const facts: [number, string][] = [[pulse.entries, t.nowWaiting]];
  if (stand && stand.day > 0 && stand.day < pulse.entries) facts.push([stand.day, t.state.pill.day(stand.day)]); // not the same number twice
  if (stand && stand.twins > 0) facts.push([stand.twins, t.state.pill.twins(stand.twins)]);
  if (stand && stand.countries >= 3) facts.push([stand.countries, t.state.pill.countries(stand.countries)]);
  const [turn, setTurn] = useState(0);
  const many = facts.length > 1;
  // "Calm background" holds the pill as reduced motion does: it is the page's own way to stop what moves (WCAG 2.2.2).
  const calm = useSyncExternalStore(calmStore.subscribe, calmStore.get, () => false);
  useEffect(() => {
    if (!many || calm || prefersReducedMotion()) return;
    const timer = setInterval(() => setTurn((n) => n + 1), 3600);
    return () => clearInterval(timer);
  }, [many, calm]);
  const [count, label] = facts[turn % facts.length] ?? [pulse.entries, t.nowWaiting];
  // On the home page the state of the search is further down the same page: the pill scrolls there.
  const down = (e: MouseEvent): void => {
    const stand = document.getElementById('stand');
    if (!stand) return;
    e.preventDefault();
    stand.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  };
  return (
    <a className="nowp" href="#/pulse" onClick={down}>
      <span className="eq" aria-hidden="true"><i /><i /><i /></span>
      {/* Keyed by turn, so each fact comes in anew. */}
      <span className="nowp-fact" key={turn}><b>{new Intl.NumberFormat(locale).format(count)}</b> {label}</span>
    </a>
  );
}

/** The guide that compares the finders. It is linked as soon as the site has it. */
const FINDERS_GUIDE = 'audio-twin-finders-compared';

/**
 * In "My search", while the search is open: how the search stands as a receipt, and what that means. A pair needs both
 * people on the same site, so the honest advice is to be on other finders too. The numbers wait for the first answer;
 * the sentences do not.
 */
export function PulseGlance() {
  const { t, locale, pulse } = useApp();
  const stand = pulse?.stand as PulseResponse['stand'] | undefined;
  const number = new Intl.NumberFormat(locale);
  const top = stand?.places[0];
  const rows: [string, string][] = [];
  if (pulse && stand && pulse.entries >= 2) {
    rows.push([t.state.rowCards, number.format(pulse.entries)]);
    if (stand.day > 0) rows.push([t.state.rowNew, number.format(stand.day)]);
    // Also at nought: "no pair yet" is the honest answer, and a number that hides until it is good news looks like a broken counter.
    rows.push([t.state.rowPairs, number.format(stand.twins)]);
    if (top) rows.push([t.state.rowTop, regionName(top[0], locale)]);
  }
  const guide = isGuideSlug(FINDERS_GUIDE) || isSearchGuideSlug(FINDERS_GUIDE) ? pagePath(locale, FINDERS_GUIDE) : null;
  return (
    <section className="panel sheet" aria-labelledby="pulse-glance" data-pulse-glance>
      <h2 id="pulse-glance">{t.state.title}</h2>
      {rows.length > 0 && <ul className="facts">{rows.map(([label, value]) => <li key={label}><span className="k">{label}</span><span className="v">{value}</span></li>)}</ul>}
      <p className="quiet" data-odds>{t.standOdds}{guide && <> <a className="textlink" href={guide}>{t.standGuide}</a></>}</p>
      {rows.length > 0 && <div className="row"><a className="btn-line" href="#/pulse">{t.state.all}</a></div>}
    </section>
  );
}

/**
 * The state of the whole search, told the way Wrapped tells a year: one screen per fact, each with a look of its own.
 * A number counts up when it reaches the reader, bars grow, covers fly in, genres cross the screen as a wall of
 * type, and the typical card turns over.
 */
export function StandMoments() {
  const { t, locale, stage, pulse } = useApp();
  const stand = pulse?.stand as PulseResponse['stand'] | undefined; // an answer cached before this existed has none
  if (!pulse || !stand || pulse.entries === 0) return null;
  const typical: [string, string][] = [];
  if (stand.sign) typical.push([t.f.sign, t.signs[SIGNS.indexOf(stand.sign)] ?? stand.sign]);
  if (stand.listen) typical.push([t.f.listen, t.listens[LISTEN_TIMES.indexOf(stand.listen)] ?? stand.listen]);
  if (stand.age != null) typical.push([t.state.medianAge, String(stand.age)]);
  const fresh = [stand.day > 0 ? t.state.newDay(stand.day) : '', stand.latest ? t.state.latest(ago(stand.latest, locale)) : ''].filter(Boolean).join(' ');
  const most = stand.places[0]?.[1] ?? 1;
  const vars = (values: Record<string, number>): CSSProperties => values as CSSProperties;
  return (
    <>
      <Moment story="proof" scene={(s) => momentScene(s, 'count')} className="m-count" id="stand">
        {(seen) => (
          <>
            <CountUp to={pulse.entries} locale={locale} cheers={['', '', '', '']} run={seen} onDone={() => stage.field.beat(1.1)} />
            <Words as="h2" className="say" text={t.state.waiting(pulse.entries)} />
            {fresh && <p className="lede">{fresh}</p>}
          </>
        )}
      </Moment>
      {stand.twins > 0 && (
        <Moment story="match" scene={(s) => momentScene(s, 'pairs')} className="m-pairs">
          {(seen) => (
            <>
              <CountUp to={stand.twins} locale={locale} run={seen} onDone={() => stage.field.beat(1.3)} />
              <Words as="h2" className="say" text={t.state.found(stand.twins)} />
            </>
          )}
        </Moment>
      )}
      {stand.places.length >= 2 && (
        <Moment story="you" scene={(s) => momentScene(s, 'places')} className="m-places" aria-labelledby="pulse-where-n pulse-where">
          {(seen) => (
            <>
              {/* The region is named with its number: "countries are in." alone says nothing. */}
              <CountUp to={stand.countries} locale={locale} run={seen} id="pulse-where-n" />
              <Words as="h2" className="say" id="pulse-where" text={t.state.inPlaces} />
              {/* Each bar is as long as its share of the country with the most cards. */}
              <ol className="bars">
                {stand.places.map(([code, n], i) => (
                  <li key={code} style={vars({ '--share': n / most, '--i': i })}><b>{regionName(code, locale)}</b><span>{t.state.cards(n)}</span><i aria-hidden="true" /></li>
                ))}
              </ol>
            </>
          )}
        </Moment>
      )}
      {stand.artists.length >= 3 && (
        <Moment story="twin" scene={(s) => momentScene(s, 'artists')} className="m-artists" aria-labelledby="pulse-artists">
          <Words as="h2" className="say" id="pulse-artists" text={t.state.artists} />
          {/* Cover-like tiles drawn by the site, as in the story of a match: never an artist's picture. */}
          <div className="tiles" aria-hidden="true">{stand.artists.slice(0, 3).map(([name], i) => <span key={name} className={`tile t${i}`}><b>{name}</b></span>)}</div>
          <ol className="ranks">{stand.artists.map(([name, n], i) => <li key={name} style={vars({ '--i': i })}><b>{name}</b><span>{t.state.cards(n)}</span></li>)}</ol>
        </Moment>
      )}
      {stand.genres.length >= 3 && (
        <Moment story="proof" scene={(s) => momentScene(s, 'genres')} className="m-genres" aria-labelledby="pulse-genres">
          <h2 className="title" id="pulse-genres">{t.state.genres}</h2>
          {/* A wall of type: the genre on the most cards is the largest, and each line is sized to fit the screen. */}
          <ol className="wall">
            {stand.genres.map(([name, n], i) => {
              // A name of up to 14 characters stands on one line; a longer one breaks between its words.
              const long = name.length > 14, chars = long ? Math.min(14, Math.max(7, ...name.split(' ').map((word) => word.length))) : Math.max(7, name.length);
              return <li key={name} data-long={long || undefined} style={vars({ '--chars': chars, '--i': i })}><b>{name}</b><span>{t.state.cards(n)}</span></li>;
            })}
          </ol>
        </Moment>
      )}
      {typical.length >= 2 && (
        <Moment story="match" scene={(s) => momentScene(s, 'typical')} className="m-typical" aria-labelledby="pulse-typical">
          <div className="tcard">
            <h2 id="pulse-typical">{t.state.typical}</h2>
            <dl>{typical.map(([label, value]) => <div key={label}><dt>{label}</dt><dd style={vars({ '--chars': Math.max(...value.split(' ').map((word) => word.length)) })}>{value}</dd></div>)}</dl>
          </div>
        </Moment>
      )}
    </>
  );
}

/** The same moments as a view of their own, for the link from "My search". */
export function Pulse() {
  const { t, pulse, pulseFailed, refreshPulse, sessionKey } = useApp();
  const titleRef = useTitleFocus();
  useEffect(refreshPulse, [refreshPulse]);
  if (!pulse && pulseFailed) {
    return (
      <section className="flow solo">
        <h1 className="title" tabIndex={-1} ref={titleRef}>{t.state.title}</h1>
        <p className="quiet" role="alert">{t.errors.generic}</p>
        <div className="row"><a className="btn-line" href="#/">{t.back}</a><button type="button" className="btn" data-refresh onClick={refreshPulse}>{t.tryAgain}</button></div>
      </section>
    );
  }
  if (!pulse) return <section className="flow solo" aria-busy="true"><p className="quiet loading" role="status"><span className="eq" aria-hidden="true"><i /><i /><i /></span>{t.loading}</p></section>;
  return (
    <section className="pulse scrolly">
      <h1 className="sr" tabIndex={-1} ref={titleRef}>{t.state.title}</h1>
      {pulse.entries === 0 && <Moment story="proof" scene={(s) => storyScene(s, 'proof', 'swarm')}><p className="say">{t.pulse(0)}</p></Moment>}
      <StandMoments />
      <div className="row"><a className="btn-line" href="#/">{t.back}</a><a className="btn" href={sessionKey ? '#/me' : '#/add'}>{sessionKey ? t.mine : t.start}</a></div>
      <p className="hint">{t.state.note}</p>
    </section>
  );
}
