import { useEffect, useState } from 'react';
import { regionName } from '../client/places.ts';
import { storyScene } from '../client/scenes.ts';
import type { Story } from '../client/scenes.ts';
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { CountUp } from './CountUp.tsx';
import { prefersReducedMotion, useTitleFocus } from './hooks.ts';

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
  if (stand && stand.day > 0 && stand.day < pulse.entries) facts.push([stand.day, t.state.pill.day]); // not the same number twice
  if (stand && stand.twins > 0) facts.push([stand.twins, t.state.pill.twins]);
  if (stand && stand.countries >= 3) facts.push([stand.countries, t.state.pill.countries]);
  const [turn, setTurn] = useState(0);
  const many = facts.length > 1;
  useEffect(() => {
    if (!many || prefersReducedMotion()) return;
    const timer = setInterval(() => setTurn((n) => n + 1), 3600);
    return () => clearInterval(timer);
  }, [many]);
  const [count, label] = facts[turn % facts.length] ?? [pulse.entries, t.nowWaiting];
  return (
    <a className="nowp" href="#/pulse">
      <span className="eq" aria-hidden="true"><i /><i /><i /></span>
      {/* Keyed by turn, so each fact comes in anew. */}
      <span className="nowp-fact" key={turn}><b>{new Intl.NumberFormat(locale).format(count)}</b> {label}</span>
    </a>
  );
}

/** In "My search": the state of the whole search as a receipt, for the wait until someone fits. */
export function PulseGlance() {
  const { t, locale, pulse } = useApp();
  const stand = pulse?.stand as PulseResponse['stand'] | undefined;
  if (!pulse || !stand || pulse.entries < 2) return null;
  const number = new Intl.NumberFormat(locale);
  const top = stand.places[0];
  const rows: [string, string][] = [[t.state.rowCards, number.format(pulse.entries)]];
  if (stand.day > 0) rows.push([t.state.rowNew, number.format(stand.day)]);
  if (stand.twins > 0) rows.push([t.state.rowPairs, number.format(stand.twins)]);
  if (top) rows.push([t.state.rowTop, regionName(top[0], locale)]);
  return (
    <section className="panel sheet" aria-labelledby="pulse-glance" data-pulse-glance>
      <h2 id="pulse-glance">{t.state.title}</h2>
      <ul className="facts">{rows.map(([label, value]) => <li key={label}><span className="k">{label}</span><span className="v">{value}</span></li>)}</ul>
      <div className="row"><a className="btn-line" href="#/pulse">{t.state.all}</a></div>
    </section>
  );
}

/**
 * The state of the whole search, told the way Wrapped tells a year: one number at a time, then the lists.
 * Every moment speaks in a story colour of its own; the rings follow whichever one is in view.
 */
export function Pulse() {
  const { t, locale, stage, layout, pulse, refreshPulse, sessionKey } = useApp();
  const titleRef = useTitleFocus();
  useEffect(refreshPulse, [refreshPulse]);
  useEffect(() => { stage.story('proof'); stage.show(storyScene(stage.shots(), 'proof', 'swarm')); }, [stage, layout]);
  const stand = pulse?.stand as PulseResponse['stand'] | undefined;
  const ready = Boolean(stand);
  useEffect(() => {
    if (!ready) return;
    const watcher = new IntersectionObserver((seen) => {
      const now = seen.filter((entry) => entry.isIntersecting).at(-1)?.target;
      if (now instanceof HTMLElement && now.dataset.story) stage.story(now.dataset.story as Story);
    }, { threshold: 0.55 });
    for (const moment of document.querySelectorAll('.pulse [data-story]')) watcher.observe(moment);
    return () => watcher.disconnect();
  }, [stage, ready]);

  if (!pulse || !stand) return <section className="pulse" aria-busy="true" />;
  const way = <div className="row"><a className="btn-line" href="#/">{t.back}</a><a className="btn" href={sessionKey ? '#/me' : '#/add'}>{sessionKey ? t.mine : t.start}</a></div>;
  if (pulse.entries === 0) return <section className="pulse"><section className="moment" data-story="proof"><h1 className="say" tabIndex={-1} ref={titleRef}>{t.pulse(0)}</h1></section>{way}</section>;
  const number = new Intl.NumberFormat(locale);
  const typical: [string, string][] = [];
  if (stand.sign) typical.push([t.f.sign, t.signs[SIGNS.indexOf(stand.sign)] ?? stand.sign]);
  if (stand.listen) typical.push([t.f.listen, t.listens[LISTEN_TIMES.indexOf(stand.listen)] ?? stand.listen]);
  if (stand.age != null) typical.push([t.state.medianAge, String(stand.age)]);
  const fresh = [stand.day > 0 ? t.state.newDay(stand.day) : '', stand.latest ? t.state.latest(ago(stand.latest, locale)) : ''].filter(Boolean).join(' ');
  const ranks = (rows: [string, number][], name: (value: string) => string = (value) => value) => (
    <ol className="ranks">{rows.map(([value, n]) => <li key={value}><b>{name(value)}</b><span>{t.state.cards(n)}</span></li>)}</ol>
  );
  return (
    <section className="pulse">
      <section className="moment" data-story="proof">
        <CountUp to={pulse.entries} locale={locale} cheers={t.cheer} />
        <h1 className="say" tabIndex={-1} ref={titleRef}>{t.state.waiting(pulse.entries)}</h1>
        {fresh && <p className="lede">{fresh}</p>}
      </section>
      {stand.twins > 0 && (
        <section className="moment" data-story="match">
          <p className="numeral" data-chars={number.format(stand.twins).length}>{number.format(stand.twins)}</p>
          <h2 className="say">{t.state.found(stand.twins)}</h2>
        </section>
      )}
      {stand.places.length >= 2 && (
        <section className="moment sheet" data-story="you" aria-labelledby="pulse-where">
          <h2 className="title" id="pulse-where">{t.state.where(stand.countries)}</h2>
          {ranks(stand.places, (code) => regionName(code, locale))}
        </section>
      )}
      {stand.artists.length >= 3 && (
        <section className="moment sheet" data-story="twin" aria-labelledby="pulse-artists">
          <h2 className="title" id="pulse-artists">{t.state.artists}</h2>
          {/* Cover-like tiles drawn by the site, as in the story of a match: never an artist's picture. */}
          <div className="tiles" aria-hidden="true">{stand.artists.slice(0, 3).map(([name], i) => <span key={name} className={`tile t${i}`}><b>{name}</b></span>)}</div>
          {ranks(stand.artists)}
        </section>
      )}
      {stand.genres.length >= 3 && (
        <section className="moment sheet" data-story="proof" aria-labelledby="pulse-genres">
          <h2 className="title" id="pulse-genres">{t.state.genres}</h2>
          {ranks(stand.genres)}
        </section>
      )}
      {typical.length >= 2 && (
        <section className="moment sheet" data-story="match" aria-labelledby="pulse-typical">
          <h2 className="title" id="pulse-typical">{t.state.typical}</h2>
          <ul className="facts">{typical.map(([label, value]) => <li key={label}><span className="k">{label}</span><span className="v">{value}</span></li>)}</ul>
        </section>
      )}
      {way}
      <p className="hint">{t.state.note}</p>
    </section>
  );
}
