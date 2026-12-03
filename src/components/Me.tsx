import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { introOf, linkRows, outcomeText, stageOf, titleOf } from '../client/cards.ts';
import { go } from '../client/hash-route.ts';
import { lookingScene, meCellsHeight, meScene, storyOfStage, workScene } from '../client/scenes.ts';
import type { Stage as SearchStage } from '../client/scenes.ts';
import { keyLink, session } from '../client/session.ts';
import { markStorySeen, storyDue } from '../client/story.ts';
import type { ClaimCard, Link, MeResponse, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion, useCopy, useTitleFocus } from './hooks.ts';
import { Candidates } from './Candidates.tsx';
import { Invitation } from './Invitation.tsx';
import { KeyForm } from './KeyForm.tsx';
import { Notify } from './Notify.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { Story } from './Story.tsx';

const SEEN_ENTRIES = 'wat.seen';
/** How long looking for matches is shown at least. */
const LOOK = 1500;
/** Connections furthest along come first. */
const byStage = (links: Link[]): Link[] => [...links].sort((a, b) => stageOf(b) - stageOf(a));

type Loaded =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  /** `fresh`: cards added since the last look, or 0 on a first visit. */
  | { kind: 'ready'; data: MeResponse; fresh: number };

/** "My search": what has happened to a person's card, and everything they can do with it. */
export function Me() {
  const { t, sessionKey } = useApp();
  const [gone, setGone] = useState<'deleted' | 'rejected' | null>(null);
  if (gone === 'deleted') return <Notice title={t.deleted} />;
  if (!sessionKey) return <KeyForm error={gone === 'rejected' ? t.keyBad : ''} />;
  // Keyed by the key: another card on this device starts from nothing, and a late answer for the old one is dropped.
  return (
    <Search
      key={sessionKey}
      onRejected={() => { setGone('rejected'); session.clear(); }} // the key is no good any more: the card was deleted or the link mistyped
      onDeleted={() => setGone('deleted')}
    />
  );
}

function Search({ onRejected, onDeleted }: { onRejected(): void; onDeleted(): void }) {
  const { t, setStoryOpen } = useApp();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [story, setStory] = useState<Link | null>(null);
  // Looking again: `attempt` counts the requests, `checking` is true while one is under way.
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(true);
  const [refreshProblem, setRefreshProblem] = useState('');

  // A new match (or a contact that just opened) is told as a story first, once.
  const playIfDue = (status: Status): void => {
    const first = byStage(status.links)[0];
    if (first && storyDue(session.key(), first)) play(first);
  };
  const play = (link: Link): void => { markStorySeen(session.key(), link); setStory(link); setStoryOpen(true); };
  const endStory = (): void => { setStory(null); setStoryOpen(false); };
  useEffect(() => () => setStoryOpen(false), [setStoryOpen]);

  const arrived = useEffectEvent((data: MeResponse): void => {
    const seen = Number(localStorage.getItem(SEEN_ENTRIES)) || 0;
    localStorage.setItem(SEEN_ENTRIES, String(data.status.search.entries));
    setChecking(false);
    setRefreshProblem('');
    setLoaded({ kind: 'ready', data, fresh: seen ? Math.max(0, data.status.search.entries - seen) : 0 });
    playIfDue(data.status);
  });
  const failed = useEffectEvent((err: unknown): void => {
    setChecking(false);
    if (err instanceof ApiError && err.status === 401) { onRejected(); return; }
    // What is already on the page stays: the problem is named next to the button that asked.
    if (loaded.kind === 'ready') setRefreshProblem(errorText(err, t));
    else setLoaded({ kind: 'failed', message: errorText(err, t) });
  });
  useEffect(() => {
    let live = true; // an answer that arrives after leaving the view must not put private data on the page
    api.me().then((data) => { if (live) arrived(data); }, (err: unknown) => { if (live) failed(err); });
    return () => { live = false; };
  }, [attempt]);
  const refresh = (): void => { setChecking(true); setRefreshProblem(''); setAttempt((n) => n + 1); };

  if (loaded.kind === 'loading') return <Pending />;
  if (loaded.kind === 'failed') return <Failed message={loaded.message} checking={checking} onRetry={refresh} />;
  const { data, fresh } = loaded;
  if (story) return <Story link={story} entry={data.entry} onDone={endStory} />;
  return (
    <Overview
      data={data} fresh={fresh} onReplay={play} onDeleted={onDeleted}
      onStatus={(status) => { setLoaded({ kind: 'ready', data: { ...data, status }, fresh }); playIfDue(status); }}
      onEmail={(email) => setLoaded({ kind: 'ready', data: { ...data, mail: 'asked', entry: { ...data.entry, email } }, fresh })}
      onRefresh={refresh} checking={checking} refreshNote={checking ? t.checkingSearch : refreshProblem}
    />
  );
}

/** The calm scene behind the views that have nothing of the search to show. */
function usePlainScene(): void {
  const { stage, layout } = useApp();
  useEffect(() => { stage.story('you'); stage.show(workScene()); }, [stage, layout]);
}

function Pending() {
  const { t } = useApp();
  usePlainScene();
  return <section className="flow solo"><p className="quiet" role="status">{t.checkingSearch}</p></section>;
}

function Failed({ message, checking, onRetry }: { message: string; checking: boolean; onRetry(): void }) {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene();
  return (
    <section className="flow solo">
      <h1 className="title" tabIndex={-1} ref={titleRef}>{t.mine}</h1>
      <p className="quiet" role="alert">{message}</p>
      <button type="button" className="btn" data-refresh disabled={checking} onClick={onRetry}>{t.refreshSearch}</button>
    </section>
  );
}

function Notice({ title }: { title: string }) {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene();
  return (
    <section className="flow solo">
      <h1 className="title" tabIndex={-1} ref={titleRef}>{title}</h1>
      <div className="row"><a className="btn-line" href="#/">{t.back}</a></div>
    </section>
  );
}

interface OverviewProps {
  data: MeResponse;
  fresh: number;
  onStatus(status: Status): void;
  onReplay(link: Link): void;
  onDeleted(): void;
  /** An address for notifications was just stored. */
  onEmail(email: string): void;
  /** Asks the server again. */
  onRefresh(): void;
  checking: boolean;
  /** What to say next to the refresh button: that it is looking, or why it could not. */
  refreshNote: string;
}

function Overview({ data, fresh, onStatus, onReplay, onDeleted, onEmail, onRefresh, checking, refreshNote }: OverviewProps) {
  const { t, locale, stage, layout, pulse, sessionKey, refreshPulse } = useApp();
  const { entry, status } = data;
  const links = byStage(status.links);
  const first = links[0];
  const searchStage: SearchStage = first ? stageOf(first) : 0;
  const duo = useRef<HTMLDivElement>(null);
  const titleRef = useTitleFocus();
  const [manageStatus, setManageStatus] = useState('');
  const [deleteArmed, setDeleteArmed] = useState(false);
  // While a decision is on its way to the server, nothing else may be decided or reloaded.
  const [deciding, setDeciding] = useState(false);
  const copyKey = useCopy(setManageStatus, t.copied);

  const wantsPoster = searchStage < 3;
  const offer = usePosterOffer(wantsPoster ? entry.claim : undefined);

  // Looking again is a moment of its own: the cells fly apart among the waiting cards, light streaks past, and they
  // gather again around whatever the answer is. It lasts long enough to be seen, however fast the server is.
  const [looking, setLooking] = useState(false);
  const look = (): void => {
    if (!prefersReducedMotion()) {
      setLooking(true);
      stage.field.beat(1);
      setTimeout(() => setLooking(false), LOOK);
    }
    onRefresh();
  };
  const searching = looking || checking;

  // The cells sit in the page and scroll away with it.
  useEffect(() => {
    const el = duo.current;
    if (!el) return;
    const s = stage.shots(), height = meCellsHeight(s);
    el.style.setProperty('--duo-h', `${height}px`);
    // Measured in the layout, not on screen: while the view arrives it is still scaled.
    let top = 0;
    for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
    stage.story(storyOfStage(searchStage));
    stage.show(searching ? lookingScene(s, searchStage, top + height / 2) : meScene(s, searchStage, top + height / 2), { tied: true });
    if (!searching) stage.field.beat(0.5);
  }, [stage, layout, searchStage, searching]);

  const remove = (): void => {
    if (!deleteArmed) { setDeleteArmed(true); return; }
    api.deleteEntry().then(() => { session.clear(); refreshPulse(); onDeleted(); }, (err: unknown) => setManageStatus(errorText(err, t)));
  };

  const mailLine = data.mail === 'ok' ? t.mailOn(entry.email ?? '') : data.mail === 'asked' ? t.mailWait(entry.email ?? '') : pulse?.mail === false ? t.mailUnavailable : wantsPoster ? '' : t.mailOff;
  const lede = searchStage === 0 ? `${t.openText} ${t.count(status.search.entries)}${fresh > 0 ? ` ${t.newSince(fresh)}` : ''}` : '';
  const link = keyLink(location.origin, locale, sessionKey ?? '');
  return (
    <section className="me">
      <div className="duo" aria-hidden="true" ref={duo} />
      <header className="me-head">
        <h1 className="say" tabIndex={-1} ref={titleRef}>{first ? titleOf(first, t) : t.openTitle}</h1>
        {lede && <p className="lede">{lede}</p>}
        {/* While nothing has been found, looking again is the one thing to do here. */}
        <button type="button" className={first ? 'btn-line' : 'btn'} data-refresh disabled={searching || deciding} onClick={look}>{t.refreshSearch}</button>
        <p className="status-live" id="refresh-status" role="status">{refreshNote}</p>
      </header>
      {searchStage === 0 && !status.search.hasRareDetail && <div className="callout"><p>{t.thin}</p><a className="textlink" href="#/edit">{t.addDetail}</a></div>}
      {links.map((l, i) => <LinkCard key={l.pair} link={l} showTitle={i > 0} ownClaim={entry.claim} busy={deciding} setBusy={setDeciding} onStatus={onStatus} onGone={onRefresh} onReplay={() => onReplay(l)} />)}
      {searchStage < 3 && <Candidates candidates={status.candidates} busy={deciding} setBusy={setDeciding} onStatus={onStatus} onGone={onRefresh} />}
      {/* While the search is open, the address can be left right here. The line below then needs no pointer to it. */}
      {wantsPoster && <Notify stored={data.mail != null} onStored={onEmail} />}
      {wantsPoster && (
        <section className="panel share" aria-labelledby="inv">
          <PosterCard offer={offer} />
          <Invitation poster={offer.poster} />
        </section>
      )}
      {/* The card's own matters, as rows of a receipt. */}
      <section className="panel sheet" aria-labelledby="mng">
        <h2 id="mng">{t.manage}</h2>
        <ul className="rows">
          <li><a href="#/edit">{t.edit}</a></li>
          <li><button type="button" data-copy onClick={() => void copyKey(link)}>{t.copyKey}</button></li>
          <li><a href="#/compare">{t.cmpNav}</a></li>
          <li><button type="button" data-logout onClick={() => { session.clear(); go('#/'); }}>{t.logout}</button></li>
          <li><button type="button" className="danger" data-delete onClick={remove}>{deleteArmed ? t.delSure : t.del}</button></li>
        </ul>
        <p className="hint">{t.keyWarning}</p>
        <p className="hint mail-line">{mailLine}</p>
        <p className="status-live" aria-live="polite">{manageStatus}</p>
      </section>
    </section>
  );
}

interface LinkCardProps {
  link: Link;
  /** The first connection is named by the page's heading; further ones carry their own. */
  showTitle: boolean;
  ownClaim: ClaimCard;
  /** A decision is on its way: every control that decides is locked. */
  busy: boolean;
  setBusy(busy: boolean): void;
  onStatus(status: Status): void;
  /** The connection no longer exists on the server: the page has to look again. */
  onGone(): void;
  onReplay(): void;
}

/** One connection: what fits, what differs, and the decision. Contact appears only after two yeses. */
function LinkCard({ link, showTitle, ownClaim, busy, setBusy, onStatus, onGone, onReplay }: LinkCardProps) {
  const { t, locale, stage } = useApp();
  // Sharing one's contact is a choice of its own: never pre-selected.
  const [shareOnConfirm, setShareOnConfirm] = useState(false);
  const [noArmed, setNoArmed] = useState(false);
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const decide = (confirm: boolean, share: boolean): void => {
    setBusy(true);
    api.verdict(link.pair, confirm, share).then((res) => {
      // A yes is answered by the picture: the colour swells in and lets go on the two standing closer.
      if (confirm) { stage.field.flood(1100, 0.8); stage.field.beat(1.3); navigator.vibrate?.(14); }
      onStatus(res.status);
    }, (err: unknown) => {
      if (err instanceof ApiError && (err.status === 404 || err.status === 401)) onGone();
      else setStatus(errorText(err, t));
    }).finally(() => setBusy(false));
  };
  const title = titleOf(link, t);
  return (
    <article className="link-card" aria-label={title}>
      {showTitle && <h2>{title}</h2>}
      <p className="quiet">{introOf(link, t)}</p>
      {!link.contact && (
        <ul className="facts">
          {linkRows(link, ownClaim, t, locale).map((row) => <li key={row.label + row.value}><span className="k">{row.label}</span><span className="v">{row.value}</span><span className={`s ${row.outcome}`}>{outcomeText(t, row.outcome)}</span></li>)}
        </ul>
      )}
      {link.kind === 'mutual' && !link.contact && <p className="note">{t.myCardFits}</p>}
      {link.contact ? (
        <div className="contact">
          <span className="who">{link.contact.alias || t.twin}</span><span className="how">{link.contact.contact}</span>
          <div className="row"><button type="button" className="btn-line" data-copy onClick={() => void copy(link.contact?.contact ?? '')}>{t.copy}</button></div>
        </div>
      ) : link.me.confirm == null ? (
        <>
          {link.contradictions > 0 && <p className="callout">{t.contradiction}</p>}
          <label className="check"><input type="checkbox" data-share disabled={busy} checked={shareOnConfirm} onChange={(e) => setShareOnConfirm(e.target.checked)} /><span>{t.shareOnConfirm}</span></label>
          <div className="row">
            <button type="button" className="btn" data-yes disabled={busy} onClick={() => decide(true, shareOnConfirm)}>{t.yes}</button>
            {/* Saying no is final, so it takes a second click. */}
            <button type="button" className="btn-line btn-danger" data-no disabled={busy} onClick={() => (noArmed ? decide(false, false) : setNoArmed(true))}>{noArmed ? t.noSure : t.no}</button>
          </div>
        </>
      ) : link.them.confirm !== 1 ? (
        <p className="quiet">{t.waiting}</p>
      ) : (
        <>
          <p className="quiet">{t.waitShare}</p>
          {!link.me.share && <div className="row"><button type="button" className="btn" data-sharenow disabled={busy} onClick={() => decide(true, true)}>{t.shareNow}</button></div>}
        </>
      )}
      <p className="status-live" aria-live="polite">{status}</p>
      <button type="button" className="textlink replay" data-replay onClick={onReplay}>{t.yReplay}</button>
    </article>
  );
}
