import { Fragment, useEffect, useEffectEvent, useMemo, useState } from 'react';
import type { MouseEvent } from 'react';
import { api, errorText } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { workScene } from '../client/scenes.ts';
import { keyLink, session } from '../client/session.ts';
import { markStorySeen } from '../client/story.ts';
import type { MeResponse, Person, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import { Notify } from './Notify.tsx';
import { Avatar } from './Profile.tsx';
import { Story } from './Story.tsx';

type Panel = { kind: 'twin' } | { kind: 'person'; person: Person } | { kind: 'back' };

/** The first word of a name: how people are greeted, and how they are named on a poster. */
export const firstName = (alias: string | null, fallback: string): string => (alias ?? '').trim().split(/\s+/)[0] || fallback;

/**
 * Right after saving a card: the reward before the housekeeping. Three kinds of picture, as in Wrapped:
 * what became of the twin search, who listens like you (one picture per person), and the way back.
 */
export function SavedStory() {
  const { t, locale, stage, layout, sessionKey, lastMail, setStoryOpen } = useApp();
  const [data, setData] = useState<MeResponse | null>(null);
  const [teaser, setTeaser] = useState<Person[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [position, setPosition] = useState(0);
  const [listed, setListed] = useState(false);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState('');
  const copy = useCopy(setCopied, t.copied);

  const arrived = useEffectEvent((me: MeResponse) => setData(me));
  useEffect(() => {
    let live = true;
    // The first look at people: name and shared artists of a few, for someone who is not listed yet.
    Promise.all([api.me(), api.people({}).catch(() => null)]).then(([me, ppl]) => { if (live) { arrived(me); setTeaser(me.people.visible ? [] : (ppl?.teaser ?? [])); } }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => { setStoryOpen(true); return () => setStoryOpen(false); }, [setStoryOpen]);

  const twin = data?.status.links[0] ?? null;
  const panels = useMemo<Panel[]>(() => {
    return [{ kind: 'twin' }, ...(teaser ?? []).map((person): Panel => ({ kind: 'person', person })), { kind: 'back' }];
  }, [teaser]);
  const index = Math.min(position, panels.length - 1), panel = panels[index];
  const last = panels.length - 1;
  const step = (by: number): void => {
    const next = index + by;
    if (next >= 0 && next <= last) setPosition(next);
  };
  const onStep = useEffectEvent(step);
  const onSkip = useEffectEvent(() => setPosition(last));

  // Each picture comes out of the colour, and the twin's story is not told a second time on the home page.
  useEffect(() => {
    if (panel?.kind === 'twin' && twin) { markStorySeen(session.key(), twin); return; }
    const story = panel?.kind === 'twin' ? 'twin' : panel?.kind === 'person' ? 'match' : 'you';
    stage.story(story);
    stage.field.flood(900, 0.6);
    stage.field.beat(0.6);
    stage.show(workScene(story));
  }, [stage, layout, panel, twin]);
  useEffect(() => {
    scrollTo(0, 0);
    const onKey = (e: KeyboardEvent): void => {
      if (e.target instanceof Element && e.target.closest('input, textarea, select')) return;
      if (e.key === 'ArrowRight') onStep(1);
      else if (e.key === 'ArrowLeft') onStep(-1);
      else if (e.key === 'Escape') onSkip();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  if (!panel) return null;
  if (!failed && (!data || !teaser)) return <section className="flow solo"><p className="quiet" role="status">{t.checkingSearch}</p></section>;
  if (panel.kind === 'twin' && twin && data) {
    const patch = (status: Status): void => setData({ ...data, status });
    return (
      <Story
        link={twin} entry={data.entry} total={data.status.search.entries}
        onDone={() => step(1)} onStatus={patch}
        onChat={(l) => { markStorySeen(session.key(), l); go(`#/messages?c=${encodeURIComponent(l.pair)}`); }}
      />
    );
  }

  const show = (): void => {
    setBusy(true); setProblem('');
    api.setVisible(true).then(() => setListed(true), (err: unknown) => setProblem(errorText(err, t))).finally(() => setBusy(false));
  };
  const tap = (e: MouseEvent<HTMLElement>): void => {
    if ((e.target as Element).closest('button, a, input, code, form')) return;
    if (panel.kind === 'back') return;
    step(e.clientX < innerWidth * 0.3 ? -1 : 1);
  };
  const link = keyLink(location.origin, locale, sessionKey ?? '');
  const body = (): React.ReactNode => {
    if (panel.kind === 'twin') {
      return <><h1 className="say big">{t.revTwinNone}</h1><p className="lede">{t.revTwinNoneText}</p></>;
    }
    if (panel.kind === 'person') {
      const p = panel.person;
      return (
        <>
          <p className="kicker">{t.revPeople}</p>
          <Avatar seed={p.pair} alias={p.alias} artists={p.artists} photo={p.photo} large />
          <h1 className="title">{firstName(p.alias, t.pplSomeone)}</h1>
          <p className="say big shared-names" data-shared>{p.sharedArtists.join(' · ')}</p>
          {listed && <p className="lede" data-listed>{t.revSeenText}</p>}
        </>
      );
    }
    return (
      <>
        <h1 className="say big">{t.revBack}</h1>
        <p className="lede">{t.savedText}</p>
        <div className="keybox">
          <code>{link}</code>
          <div className="row">
            <button type="button" className="btn-line" data-copy onClick={() => void copy(link)}>{t.copyKey}</button>
          </div>
          <p className="hint">{t.keyWarning}</p>
          <p className="status-live" aria-live="polite">{copied}</p>
        </div>
        <Notify stored={lastMail != null} />
      </>
    );
  };
  return (
    <section className={`story saved kind-${panel.kind}`} aria-roledescription={t.yRole} aria-label={t.yOf(index + 1, panels.length)} onClick={tap}>
      <div className="story-bars" aria-hidden="true">
        {panels.map((_, k) => <span key={k} className={k <= index ? 'done' : undefined} />)}
      </div>
      {panel.kind !== 'back' && <button type="button" className="textlink story-skip" data-story="skip" onClick={() => setPosition(last)}>{t.ySkip}</button>}
      <div className="story-text" aria-live="polite">
        <Fragment key={`${index}-${panel.kind}-${listed}`}>{body()}</Fragment>
      </div>
      <div className="story-nav connect">
        {panel.kind === 'person' && !listed && <button type="button" className="btn btn-wide" data-show-me disabled={busy} onClick={show}>{t.revShowMe}</button>}
        {panel.kind === 'person' && <button type="button" className={listed ? 'btn btn-wide' : 'btn-line btn-wide'} data-story="next" onClick={() => step(1)}>{listed ? t.next : t.revNotNow}</button>}
        {panel.kind === 'twin' && <button type="button" className="btn btn-wide" data-story="next" onClick={() => step(1)}>{t.next}</button>}
        {panel.kind === 'back' && <a className="btn btn-wide" href="#/me" data-story="done">{t.toMine}</a>}
        {panel.kind !== 'twin' && index > 0 && panel.kind === 'back' && <button type="button" className="textlink" data-story="prev" onClick={() => step(-1)}>{t.back}</button>}
        <p className="status-live" aria-live="polite">{problem}</p>
      </div>
    </section>
  );
}
