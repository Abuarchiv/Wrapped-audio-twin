import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { coincidence, oddsText } from '../client/cards.ts';
import type { Music } from '../client/cards.ts';
import { storySlides } from '../client/story.ts';
import type { Entry, Link, Status } from '../domain/types.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import { prefersReducedMotion } from './hooks.ts';
import { FoundShare } from './FoundShare.tsx';
import { TwinPair } from './TwinPair.tsx';

/**
 * A match as a short story to tap through, as in Wrapped. Tapping right goes on, tapping left goes back;
 * the buttons below do the same for keyboards and screen readers.
 */
interface StoryProps {
  link: Link;
  entry: Entry;
  /** Cards stored in all: the odds of a coincidence depend on it. */
  total: number;
  onDone(): void;
  /** A decision taken in the story (connecting) changed the search. */
  onStatus(status: Status): void;
  /** "Say hi": open the chat with this twin. */
  onChat(link: Link): void;
  /** Someone who said hi back, not a twin: no odds of a coincidence, no picture to share, and this is the music to show. */
  shared?: Music;
}

export function Story({ link: first, entry, total, onDone, onStatus, onChat, shared }: StoryProps) {
  const { t, locale, stage, layout } = useApp();
  // Connecting inside the story changes the connection: the story follows it.
  const [link, setLink] = useState(first);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // eslint-disable-next-line react-hooks/exhaustive-deps -- layout stands for "the window size changed"
  const slides = useMemo(() => storySlides(link, entry, stage.shots(), t, locale, shared), [link, entry, stage, layout, t, locale, shared]);
  const [position, setPosition] = useState(0);
  const index = Math.min(position, slides.length - 1), slide = slides[index];
  // WCAG 2.2.1 and 2.2.2: a slide that moves on by itself can be held. The choice stays for the rest of the story.
  const [paused, setPaused] = useState(false);
  const timed = Boolean(slide) && !slide?.last && !prefersReducedMotion();
  const auto = timed && !paused;
  // Pictures with more to take in stay longer: the facts, and the moment you are both in.
  const long = Boolean(slide?.facts) || slide?.kind === 'mutual';
  const nextButton = useRef<HTMLButtonElement>(null);

  const step = (by: number): void => {
    const next = index + by;
    if (next < 0) return;
    if (next >= slides.length) onDone(); else setPosition(next);
  };
  const onStep = useEffectEvent(step), onEnd = useEffectEvent(onDone);

  useEffect(() => {
    scrollTo(0, 0);
    nextButton.current?.focus({ preventScroll: true });
  }, []);
  // The main button is a different one on the "connect?" slide, and a decision swaps it again: whoever pressed the one
  // that went away would be left on the page, and the next Enter would skip the decision. Focus moves only when it was lost.
  useEffect(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    nextButton.current?.focus({ preventScroll: true });
  }, [index, slide?.kind, link, busy]);
  // Every picture comes out of the colour, as in Wrapped.
  useEffect(() => {
    if (!slide) return;
    stage.field.flood(1000, 0.62);
    stage.story(slide.story);
    stage.show(slide.scene);
    // "It's mutual": the rings swell at the moment the two avatars meet.
    if (slide.kind !== 'mutual' || prefersReducedMotion()) return;
    const meet = setTimeout(() => { stage.field.beat(1.4); if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([14, 60, 22]); }, 1150); // browsers refuse to vibrate before the first tap
    return () => clearTimeout(meet);
  }, [stage, slide]);
  useEffect(() => {
    if (!auto) return;
    const timer = setTimeout(() => onStep(1), long ? 8000 : 4800);
    return () => clearTimeout(timer);
  }, [auto, index, long]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const onControl = e.target instanceof Element && e.target.closest('button, a, input'); // controls react to Enter and Space themselves
      if (e.key === 'ArrowRight' || (!onControl && (e.key === ' ' || e.key === 'Enter'))) { e.preventDefault(); onStep(1); }
      else if (e.key === 'ArrowLeft') onStep(-1);
      else if (e.key === 'Escape') onEnd();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!slide) return null;
  const connect = (): void => {
    setBusy(true); setProblem('');
    api.verdict(link.pair, true, true).then((res) => {
      onStatus(res.status);
      const fresh = res.status.links.find((l) => l.pair === link.pair);
      if (!fresh) { onDone(); return; }
      setLink(fresh);
      if (fresh.connected) setPosition(0); // the story goes on with "It's mutual"
    }, (err: unknown) => {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401)) onDone();
      else setProblem(errorText(err, t));
    }).finally(() => setBusy(false));
  };
  const waiting = slide.kind === 'connect' && link.me.confirm === 1 && link.me.share;
  const odds = t.cn.odds(oddsText(coincidence(link.bits, total), locale));
  const pair = <TwinPair t={t} me={entry.alias} twin={link.alias} meOpen={link.me.confirm === 1 && link.me.share} twinOpen={link.them.open} />;
  const tap = (e: MouseEvent<HTMLElement>): void => {
    if ((e.target as Element).closest('button, a')) return;
    if (slide.kind === 'connect' && e.clientX >= innerWidth * 0.3) return; // deciding takes a button, never a stray tap
    step(e.clientX < innerWidth * 0.3 ? -1 : 1);
  };
  return (
    <section className={`story${slide.facts ? ' has-facts' : ''}${slide.kind ? ` kind-${slide.kind}` : ''}`} aria-roledescription={t.yRole} aria-label={t.yOf(index + 1, slides.length)} onClick={tap}>
      <div className="story-bars" aria-hidden="true">
        {slides.map((s, k) => <span key={k} className={k < index || (k === index && !auto) ? 'done' : k === index ? (s.facts || s.kind === 'mutual' ? 'run long' : 'run') : undefined} />)}
      </div>
      {timed && <button type="button" className="textlink story-skip story-pause" data-story="pause" onClick={() => setPaused(!paused)}>{paused ? t.yPlay : t.yPause}</button>}
      <button type="button" className="textlink story-skip" data-story="skip" onClick={onDone}>{t.ySkip}</button>
      <div className="story-text" aria-live="polite">
        {/* Keyed by slide, so the text animates in again on every picture. */}
        <Fragment key={`${index}-${slide.kind ?? ''}`}>
          {(slide.kind === 'connect' || slide.kind === 'mutual') && pair}
          <h1 className={slide.facts || slide.kind === 'shared' ? 'title' : 'say'}>{slide.title}</h1>
          {slide.text && <p className="lede">{waiting ? t.cn.sent : slide.text}</p>}
          {slide.summary && <p className="hint story-summary" data-summary>{slide.summary}</p>}
          {slide.kind === 'mutual' && !shared && <p className="odds">{odds}</p>}
          {slide.music && <SharedMusic music={slide.music} />}
          {slide.kind === 'shared' && !shared && <FoundShare link={link} entry={entry} total={total} quiet />}
          {slide.facts && (
            <FactList rows={slide.facts} className="story-facts" />
          )}
        </Fragment>
      </div>
      {slide.kind === 'connect' ? (
        <div className="story-nav connect">
          {waiting ? (
            <button type="button" className="btn" data-story="next" ref={nextButton} onClick={onDone}>{t.cn.done}</button>
          ) : (
            <>
              <button type="button" className="btn btn-wide" data-connect disabled={busy} ref={nextButton} onClick={connect}>{t.cn.yes}</button>
              <button type="button" className="btn-line btn-wide" data-story="next" disabled={busy} onClick={onDone}>{t.cn.not}</button>
            </>
          )}
          <p className="hint">{t.cn.foot}</p>
          <p className="status-live" aria-live="polite">{problem}</p>
        </div>
      ) : (
        <div className="story-nav">
          <button type="button" className="btn-line" data-story="prev" hidden={index === 0} onClick={() => step(-1)}>{t.back}</button>
          <button type="button" className="btn" data-story="next" ref={nextButton} onClick={() => (slide.last && link.connected ? onChat(link) : step(1))}>{slide.last ?? t.next}</button>
        </div>
      )}
    </section>
  );
}

/** The music two twins share, as cover-like tiles drawn by the site (never fetched) and a ranked list. */
function SharedMusic({ music }: { music: Music }) {
  const rows = [...music.artists.map((name) => ({ name, sub: '' })), ...(music.song ? [{ name: music.song.title, sub: music.song.artist ?? '' }] : [])];
  return (
    <div className="shared">
      <div className="tiles" aria-hidden="true">
        {rows.slice(0, 3).map((r, i) => <span key={r.name} className={`tile t${i}`}><b>{r.name}</b></span>)}
      </div>
      <ol className="ranks">
        {rows.slice(0, 4).map((r) => <li key={r.name}><b>{r.name}</b>{r.sub && <span>{r.sub}</span>}</li>)}
      </ol>
    </div>
  );
}
