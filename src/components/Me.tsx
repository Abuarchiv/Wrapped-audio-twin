import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { nextPiece, whatToAdd } from '../client/pieces.ts';
import { attention, candidatesTitle, initialsOf, clueSummary, coincidence, introOf, linkRows, oddsText, personLink, stageOf, titleOf, yesWithoutChatText } from '../client/cards.ts';
import { hashStore } from '../client/hash-route.ts';
import type { HomeView } from '../client/hash-route.ts';
import { lookingScene, meCellsHeight, meScene, storyOfStage, workScene } from '../client/scenes.ts';
import type { Stage as SearchStage, Story as StoryName } from '../client/scenes.ts';
import { regionName } from '../client/places.ts';
import { session } from '../client/session.ts';
import { markStorySeen, storyDue } from '../client/story.ts';
import { awayDays, enterVisit, returnEvent } from '../client/visit.ts';
import type { ChatSummary, ClaimCard, Entry, Link, MeResponse, NewsResponse, Status } from '../domain/types.ts';
import { FactList } from './FactList.tsx';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';
import { CardAdmin } from './CardAdmin.tsx';
import { HomeTabs } from './HomeTabs.tsx';
import { Messages } from './Messages.tsx';
import { Candidates } from './Candidates.tsx';
import { Elsewhere } from './Elsewhere.tsx';
import { Invitation } from './Invitation.tsx';
import { KeyForm } from './KeyForm.tsx';
import { Notify } from './Notify.tsx';
import { People } from './People.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { ChatHost } from './ChatHost.tsx';
import { MutualMoment } from './MutualMoment.tsx';
import { PulseGlance } from './Pulse.tsx';
import { Story } from './Story.tsx';
import { readAway, Surer } from './Surer.tsx';
import { FarShare } from './FarShare.tsx';
import { FoundShare } from './FoundShare.tsx';
import { TwinPair } from './TwinPair.tsx';

/** How often "my search" looks again by itself while waiting on the twin. */
const LIVE_MS = 20_000;
/** How often an open search without a twin looks again. */
const ALONE_MS = 60_000;
/** Connections furthest along come first. */
const byStage = (links: Link[]): Link[] => [...links].sort((a, b) => stageOf(b) - stageOf(a));

type Loaded =
  | { kind: 'loading' }
  | { kind: 'failed'; message: string }
  | { kind: 'ready'; data: MeResponse };

/** "My search": what has happened to a person's card, and everything they can do with it. */
export function Me({ tab, params }: { tab: HomeView; params: URLSearchParams }) {
  const { t, sessionKey } = useApp();
  const [gone, setGone] = useState<'deleted' | 'rejected' | null>(null);
  if (gone === 'deleted') return <Notice title={t.deleted} />;
  // A well-formed key nobody knows is a card that no longer exists. A "?k=" that is no key at all was cut off or mistyped.
  if (!sessionKey) return <KeyForm gone={gone === 'rejected'} error={params.has('k') ? t.keyBad : ''} />;
  // Keyed by the key: another card on this device starts from nothing, and a late answer for the old one is dropped.
  return (
    <Search
      key={sessionKey}
      tab={tab}
      open={params.get('c')}
      onRejected={() => { setGone('rejected'); const key = session.key(); if (key) session.refuse(key); }} // the key opens nothing: the card was deleted or has expired
      onDeleted={() => setGone('deleted')}
    />
  );
}

function Search({ tab, open, onRejected, onDeleted }: { tab: HomeView; open: string | null; onRejected(): void; onDeleted(): void }) {
  const { t, setStoryOpen, setOwnMark } = useApp();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [story, setStory] = useState<Link | null>(null);
  // Someone who said hi back: told as the same "It's mutual" story.
  const [mutual, setMutual] = useState<ChatSummary | null>(null);
  // The pair whose chat is open, if any.
  const [chat, setChat] = useState<string | null>(null);
  // "#/messages?c=<pair>" opens that chat straight away (from a mail or from the end of a story).
  const [opened, setOpened] = useState<string | null>(null);
  if (open && open !== opened) { setOpened(open); setChat(open); }
  useEffect(() => { if (open) hashStore.replace('#/messages'); }, [open]);
  // Looking again: `attempt` counts the requests, `checking` is true while one is under way.
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(true);
  const [refreshProblem, setRefreshProblem] = useState('');
  // What is new since the last visit to this page on this device (a time only this device knows), asked once the card is here.
  // The same note tells how long the device was away, which is counted once the card has opened: a bare event name, no card, no key.
  const [{ since, back }] = useState(() => {
    const now = Date.now(), back = returnEvent(awayDays(session.key(), now));
    return { since: enterVisit(session.key(), now), back };
  });
  const [news, setNews] = useState<NewsResponse | null>(null);
  const cardHere = loaded.kind === 'ready';
  useEffect(() => {
    if (back && cardHere) void api.count(back).catch(() => { /* a counter that is down must not touch the page */ });
  }, [back, cardHere]);
  useEffect(() => {
    if (since === null || !cardHere) return;
    let live = true;
    api.news(since).then((answer) => { if (live) setNews(answer); }, () => { /* no news is the quiet default */ });
    return () => { live = false; };
  }, [since, cardHere]);

  // A new match (or a contact that just opened) is told as a story first, once.
  const playIfDue = (data: Pick<MeResponse, 'status' | 'chats'>): void => {
    const first = byStage(data.status.links)[0];
    if (first && storyDue(session.key(), first)) { play(first); return; }
    const person = data.chats.find((c) => c.kind === 'person' && storyDue(session.key(), personLink(c)));
    if (person) { setMutual(person); setStoryOpen(true); }
  };
  const play = (link: Link): void => { markStorySeen(session.key(), link); setStory(link); setStoryOpen(true); };
  const endStory = (): void => { setStory(null); setMutual(null); setStoryOpen(false); };
  useEffect(() => () => setStoryOpen(false), [setStoryOpen]);

  const arrived = useEffectEvent((data: MeResponse): void => {
    setChecking(false);
    setRefreshProblem('');
    setLoaded({ kind: 'ready', data });
    setOwnMark(initialsOf(data.entry.alias, data.entry.self.artists));
    playIfDue(data);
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
  // While a connection is under way, the page keeps looking by itself: a yes or a message from the twin shows up
  // (and is told as a story) without reloading. Only while the page is in view, and never during a story or chat.
  const waitingOnTwin = loaded.kind === 'ready' && loaded.data.status.links.some((l) => l.me.confirm === 1 && l.me.share);
  // With no twin yet it looks too, only less often: nobody has to press anything to learn that their twin arrived.
  const alone = loaded.kind === 'ready' && loaded.data.status.links.length === 0;
  // Bumped by every decision on this page: an answer to a look that started earlier is older than what is shown.
  const generation = useRef(0);
  // In a tab left in the background the page only counts what waits, for the tab's title: the story waits for the person.
  const [behind, setBehind] = useState(0);
  const quiet = useEffectEvent((): void => {
    // A card that was deleted or has expired is no longer shown, whichever look finds out: private data must not stay on the page.
    // An answer for a card that was signed out meanwhile (another card was pasted on this device) says nothing about the card shown now.
    const asked = session.key();
    const gone = (err: unknown): void => { if (err instanceof ApiError && err.status === 401 && session.key() === asked) onRejected(); /* any other problem: the next look will try again */ };
    if (document.visibilityState !== 'visible') { api.me().then((data) => setBehind(attention(data)), gone); return; }
    if (story || mutual || chat) return;
    const started = generation.current;
    api.me().then((data) => { if (started === generation.current) arrived(data); }, gone);
  });
  useEffect(() => {
    if (!waitingOnTwin && !alone) return;
    const timer = setInterval(quiet, waitingOnTwin ? LIVE_MS : ALONE_MS);
    return () => clearInterval(timer);
  }, [waitingOnTwin, alone]);

  // What waits shows in the tab's title too, for a search left open in the background: a twin, a possible twin, a message.
  const unread = Math.max(behind, loaded.kind === 'ready' ? loaded.data.chats.reduce((n, c) => n + c.unread, 0) : 0);
  useEffect(() => {
    const back = (): void => { if (document.visibilityState === 'visible' && behind) { setBehind(0); quiet(); } };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  }, [behind]);
  useEffect(() => {
    if (!unread) return;
    const bare = (): string => document.title.replace(/^\(\d+\) /, '');
    const mark = (): void => { const want = `(${unread}) ${bare()}`; if (document.title !== want) document.title = want; };
    mark();
    // next/head sets the plain title again whenever the shell renders (a tab changes, the header looks for news): the
    // count is put back each time, so the title does not depend on which effect ran last.
    const watch = new MutationObserver(mark);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => { watch.disconnect(); document.title = bare(); };
  }, [unread]);

  if (loaded.kind === 'loading') return <Pending tab={tab} />;
  if (loaded.kind === 'failed') return <Failed tab={tab} message={loaded.message} checking={checking} onRetry={refresh} />;
  const { data } = loaded;
  const setStatus = (status: Status): void => { generation.current++; setLoaded({ kind: 'ready', data: { ...data, status } }); };
  // Connecting inside the story already tells the "It's mutual" part: it does not play again afterwards.
  const connectedInStory = (status: Status): void => {
    for (const l of status.links) if (l.connected) markStorySeen(session.key(), l);
    setStatus(status);
  };
  if (mutual) return <MutualMoment chat={mutual} entry={data.entry} onDone={endStory} onChat={(pair) => { endStory(); setChat(pair); }} />;
  if (story) return <Story link={story} entry={data.entry} total={data.status.search.entries} onDone={endStory} onStatus={connectedInStory} onChat={(l) => { endStory(); setChat(l.pair); }} />;
  return (
    <>
    {chat && (
      <ChatHost
        pair={chat} data={data}
        onClose={() => { setChat(null); refresh(); }}
        onEnded={(status) => { setChat(null); if (status) setStatus(status); refresh(); }}
      />
    )}
    <HomeTabs tab={tab} data={data} />
    {tab === 'me' && (
      <Overview
        data={data} onReplay={play}
        onStatus={(status) => { setStatus(status); playIfDue({ ...data, status }); }}
        onEmail={(email, weekly) => setLoaded({ kind: 'ready', data: { ...data, mail: 'asked', weekly: weekly ?? data.weekly, entry: { ...data.entry, email } } })}
        onWeekly={(weekly) => setLoaded({ kind: 'ready', data: { ...data, weekly } })}
        onRefresh={refresh} checking={checking} refreshNote={checking ? t.checkingSearch : refreshProblem}
        onChat={setChat} news={news}
      />
    )}
    {tab === 'people' && <People onChat={setChat} onMutual={refresh} />}
    {tab === 'messages' && <Messages chats={data.chats} onOpen={setChat} />}
    {tab === 'card' && <CardAdmin data={data} onDeleted={onDeleted} onChanged={refresh} />}
    </>
  );
}

/** The calm scene behind the views that have nothing of the search to show. */
export function usePlainScene(story: StoryName = 'you'): void {
  const { stage, layout } = useApp();
  useEffect(() => { stage.story(story); stage.show(workScene(story)); }, [stage, layout, story]);
}

/** The tabs are there while the search loads, so the way to the other views never waits on the network. */
function Pending({ tab }: { tab: HomeView }) {
  const { t } = useApp();
  usePlainScene();
  return (
    <>
      <HomeTabs tab={tab} data={null} />
      <section className="flow solo">
        <p className="quiet loading" role="status"><span className="eq" aria-hidden="true"><i /><i /><i /></span>{t.checkingSearch}</p>
      </section>
    </>
  );
}

function Failed({ tab, message, checking, onRetry }: { tab: HomeView; message: string; checking: boolean; onRetry(): void }) {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene();
  // Named for the view that was asked for, as the tabs and the window's title name it.
  const title = tab === 'people' ? t.tabPeople : tab === 'messages' ? t.tabMessages : tab === 'card' ? t.manage : t.tabTwin;
  return (
    <>
      <HomeTabs tab={tab} data={null} />
      <section className="flow solo">
        <h1 className="title" tabIndex={-1} ref={titleRef}>{title}</h1>
        <p className="quiet" role="alert">{message}</p>
        <button type="button" className="btn" data-refresh disabled={checking} onClick={onRetry}>{t.tryAgain}</button>
      </section>
    </>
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
  onStatus(status: Status): void;
  onReplay(link: Link): void;
  /** Opens the chat of a connected pair. */
  onChat(pair: string): void;
  /** An address for notifications was just stored. */
  onEmail(email: string, weekly?: boolean): void;
  /** The weekly note was switched; `weekly` is what the server holds now. */
  onWeekly(weekly: boolean): void;
  /** Asks the server again. */
  onRefresh(): void;
  checking: boolean;
  /** What to say next to the refresh button: that it is looking, or why it could not. */
  refreshNote: string;
  /** What is new since this device last looked, if it asked. */
  news: NewsResponse | null;
}

function Overview({ data, onStatus, onReplay, onChat, onEmail, onWeekly, onRefresh, checking, refreshNote, news }: OverviewProps) {
  const { t, stage, layout, locale } = useApp();
  const { entry, status } = data;
  const links = byStage(status.links);
  const first = links[0];
  const searchStage: SearchStage = first ? stageOf(first) : 0;
  // Nobody found yet: only then does the page help to be found (the card to post, other places to look, the odds, the distance).
  // Once a twin is found, the page is about that twin.
  const alone = searchStage === 0;
  const duo = useRef<HTMLDivElement>(null);
  const titleRef = useTitleFocus();
  // While a decision is on its way to the server, nothing else may be decided or reloaded.
  const [deciding, setDeciding] = useState(false);
  // "Not now" in the block that asks for what is missing: it is away for this visit (the block keeps that, so the page does too).
  const [away, setAway] = useState(readAway);

  // An address that has not answered its confirmation mail yet: it can be sent again or changed on this page.
  const pending = data.mail === 'asked' ? entry.email : null;
  const offer = usePosterOffer(alone ? entry.claim : undefined);

  // A look that is under way shows in the cells: they fly apart among the waiting cards and gather again.
  const searching = checking;

  // The cells sit in the page and scroll away with it.
  useEffect(() => {
    const el = duo.current;
    if (!el) return;
    const s = stage.shots(), height = meCellsHeight(s, searchStage);
    el.style.setProperty('--duo-h', `${height}px`);
    // Measured in the layout, not on screen: while the view arrives it is still scaled.
    let top = 0;
    for (let node: HTMLElement | null = el; node; node = node.offsetParent as HTMLElement | null) top += node.offsetTop;
    stage.story(storyOfStage(searchStage));
    stage.show(searching ? lookingScene(s, searchStage, top + height / 2) : meScene(s, searchStage, top + height / 2), { tied: true });
    if (!searching) stage.field.beat(0.5);
  }, [stage, layout, searchStage, searching]);

  // A possible twin is the question of the page: it takes the heading, and "post your card" waits below it.
  const asking = !first && searchStage < 3 && status.candidates.length > 0;
  // Coming back, the news comes before the advice to post the card: it is what the person came to see. Not while a possible twin
  // waits for an answer: the question has the heading then, and two more lines would push its button down under the tab bar.
  const fresh = !first && !asking && news && news.added > 0 ? `${t.newSince(news.added)}${news.inCountry && news.country ? ` ${t.newSinceIn(regionName(news.country, locale))}` : ''}` : '';
  const lede = fresh || (searchStage === 0 && !asking ? t.openText : '');
  // The connection card is the one both twins see alike. A card without it is hard to recognise, and finds no people.
  const needsLink = searchStage === 0 && entry.claim.link.artists.length < 2;
  const share = alone && (
    <section className="panel share first" aria-label={t.postCard}>
      <PosterCard offer={offer} bare />
      <Invitation poster={offer.poster} bare claim={entry.claim} finders />
      <Elsewhere claim={entry.claim} />
    </section>
  );
  // What waits for an answer comes first, before any search content: a twin to decide about, a possible twin, a hello.
  // A twin is decided right under the headline, so the hello and the ask for the next detail follow it.
  const hello = data.people.hi > 0 && (
    <div className="callout" data-hello-waits>
      <p>{t.pplHiCount(data.people.hi)}</p>
      <div className="row"><a className="btn" href="#/people">{t.hiSee}</a></div>
    </div>
  );
  // The rest of the card, one piece at a time, makes the search surer: the one place on this page that asks for a missing own
  // detail (`Surer`, which the screen after saving uses too, so nobody is asked twice or in two wordings). Not while a twin or a
  // possible twin waits: their question is the one thing to answer then.
  const ask = !first && !asking && <Surer entry={entry} onSaved={onRefresh} onAway={() => setAway(true)} />;
  // Nothing found, and nothing left to ask for right now: say once what would let a card find this person. A card that
  // describes them but is not their twin's own (twins are not always mutual) can only find a person who says enough about
  // themselves, and that is lost by design when they say nothing: the line says so instead of "Your search is running" alone.
  const add = !first && !asking && searchStage === 0 && (away || !nextPiece(entry)) ? whatToAdd(entry) : null;
  const candidates = searchStage < 3 && <Candidates candidates={status.candidates} busy={deciding} setBusy={setDeciding} onStatus={onStatus} onGone={onRefresh} own={entry.claim.link.artists} titled={!asking} />;
  const waiting = <>{hello}{ask}</>;
  // What a mail can tell next: a twin showing up, the found twin's answer, or (once the twin said yes, the chat being one yes
  // away, or open) a message. A found twin who already said yes waits for the person: their answer is the next step, not a mail.
  const answerIsMine = first != null && !first.connected && first.them.confirm === 1;
  const mailAbout = !first ? 'twin' : first.connected || answerIsMine ? 'chat' : 'answer';
  // The private comparison is for two people who found each other somewhere else: one sentence, right below what waits.
  const way = alone && (
    <>
      <p className="quiet way" data-compare-way>{t.standCompare} <a className="textlink" href="#/compare">{t.cmpNav}</a></p>
      <p className="quiet way" data-taste-way>{t.tasteWay} <a className="textlink" href="#/compare/taste">{t.tasteNav}</a></p>
    </>
  );
  return (
    <section className="me">
      <div className="duo" aria-hidden="true" ref={duo} />
      <header className="me-head">
        <h1 className="say" tabIndex={-1} ref={titleRef}>{first ? titleOf(first, t) : asking ? candidatesTitle(status.candidates, t) : t.openTitle}</h1>
        {/* The line is always here, so that what arrives later ("43 new since your last visit", asked once the card is on the page)
            is a change of a live region and is read out; an empty one takes no room. */}
        <p className="lede" role="status" data-lede>{lede}</p>
        <p className="status-live" id="refresh-status" role="status">{refreshNote}</p>
      </header>
      {/* Someone who might be the twin comes before everything else: one tap claims it. A found twin's yes and no come first, though. */}
      {!first && candidates}
      {!first && waiting}
      {add && (
        <p className="quiet way" data-add={add}>{t.honest[add]} <a className="textlink" href="#/edit">{t.honest.add}</a></p>
      )}
      {way}
      {/* While nobody is found, the card to post is the one thing to do here. */}
      {share}
      {needsLink && <div className="callout" data-need-link><p>{t.qNeedLink}</p><a className="textlink" href="#/edit">{t.qAddLink}</a></div>}
      {links.map((l, i) => l.connected
        ? <Connected key={l.pair} link={l} entry={entry} showTitle={i > 0} unread={data.unread[l.pair] ?? 0} total={status.search.entries} onChat={() => onChat(l.pair)} onReplay={() => onReplay(l)} />
        : <LinkCard key={l.pair} link={l} showTitle={i > 0} ownClaim={entry.claim} alias={entry.alias} busy={deciding} setBusy={setDeciding} onStatus={onStatus} onGone={onRefresh} onReplay={() => onReplay(l)} />)}
      {first && candidates}
      {first && waiting}
      {/* While nobody is found there is something to read: how the search stands, and what to do about the odds. */}
      {alone && <PulseGlance />}
      {/* The address is left, confirmed, corrected and its weekly note switched here, the one place for it. While a found twin's
          yes waits for the person's own, the next step is theirs: no new address is asked for then, a given one stays manageable. */}
      {(!answerIsMine || data.mail != null) && <Notify stored={data.mail != null} pending={pending} weekly={data.weekly} onStored={onEmail} onWeekly={onWeekly} address={entry.email} about={mailAbout} />}
      {/* A picture to post that needs no twin: how far away the two places on the card are. */}
      {alone && <FarShare entry={entry} />}
      {/* How long the card lives, in one line: people who wait for a twin come back, and a visit is what keeps the card. */}
      <p className="hint" data-keep>{t.keepLine}</p>
      {/* The private link itself is shown where the card is saved and kept on the card's tab; here one line leads there. */}
      <p className="hint" data-key-where>{t.keyWhere} <a className="textlink" href="#/card">{t.otherDevice}</a></p>
    </section>
  );
}

/** A connected pair: the two of you and the way in to the chat. */
function Connected({ link, entry, showTitle, unread, total, onChat, onReplay }: { link: Link; entry: Entry; showTitle: boolean; unread: number; total: number; onChat(): void; onReplay(): void }) {
  const { t, locale } = useApp();
  return (
    <article className="link-card connected" aria-label={t.cn.connected}>
      {showTitle && <h2>{t.cn.connected}</h2>}
      <TwinPair t={t} me={entry.alias} twin={link.alias} meOpen twinOpen small />
      <p className="odds">{t.cn.odds(oddsText(coincidence(link.bits, total), locale))}</p>
      {link.me.early && <p className="quiet" data-advance-found>{t.advanceFound}</p>}
      <div className="row">
        <button type="button" className="btn" data-chat onClick={onChat}>{t.chat.open}{unread > 0 && <span className="badge">{t.chat.unread(unread)}</span>}</button>
      </div>
      <FoundShare link={link} entry={entry} total={total} />
      <button type="button" className="textlink replay" data-replay onClick={onReplay}>{t.yReplay}</button>
    </article>
  );
}

interface LinkCardProps {
  link: Link;
  /** The first connection is named by the page's heading; further ones carry their own. */
  showTitle: boolean;
  ownClaim: ClaimCard;
  /** The viewer's own name, for their avatar. */
  alias: string | null;
  /** A decision is on its way: every control that decides is locked. */
  busy: boolean;
  setBusy(busy: boolean): void;
  onStatus(status: Status): void;
  /** The connection no longer exists on the server: the page has to look again. */
  onGone(): void;
  onReplay(): void;
}

/** One connection: what fits, what differs, and the decision. Contact appears only after two yeses. */
function LinkCard({ link, showTitle, ownClaim, alias, busy, setBusy, onStatus, onGone, onReplay }: LinkCardProps) {
  const { t, locale, stage } = useApp();
  // Sharing one's contact is a choice of its own: never pre-selected.
  const [noArmed, setNoArmed] = useState(false);
  const [status, setStatus] = useState('');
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
  const summary = clueSummary(link, ownClaim, t, locale);
  // What went wrong with a decision is said next to the buttons that made it.
  const live = <p className="status-live" aria-live="polite">{status}</p>;
  return (
    <article className="link-card decide" aria-label={title}>
      {showTitle && <h2>{title}</h2>}
      {/* The question comes first, its two buttons right under it: on a phone they are on the first screen, above the tab bar.
          Who has said yes, what the card says and the evidence follow. Once this person said yes, only the wait is left; the
          story still replays the facts. */}
      {link.me.confirm == null ? (
        <>
          <p className="quiet">{link.them.open ? t.cn.text : t.cn.first}</p>
          <div className="row">
            {/* One tap, as in the story: the button itself says that it opens a chat. */}
            <button type="button" className="btn btn-connect" data-yes disabled={busy} onClick={() => decide(true, true)}>{t.cn.yes}</button>
            {/* Saying no is final, so it takes a second click. */}
            <button type="button" className="btn-line btn-danger" data-no disabled={busy} onClick={() => (noArmed ? decide(false, false) : setNoArmed(true))}>{noArmed ? t.noSure : t.no}</button>
          </div>
          {live}
          <p className="hint">{t.cn.foot}</p>
          {link.contradictions > 0 && <p className="callout">{t.contradiction}</p>}
          <TwinPair t={t} me={alias} twin={null} meOpen={false} twinOpen={link.them.open} small />
          <p className="quiet">{introOf(link, t)}</p>
          {summary && <p className="quiet" data-summary>{summary}</p>}
        </>
      ) : link.me.share ? (
        <>
          <TwinPair t={t} me={alias} twin={null} meOpen twinOpen={false} small />
          <p className="quiet" data-waiting>{link.me.early ? t.advanceEarly : t.cn.sent}</p>
          {/* A yes the person did not tap themselves can be taken back here, as a no always could: it ends the connection for good. */}
          {link.me.early && (
            <div className="row">
              <button type="button" className="btn-line btn-danger" data-take-back disabled={busy} onClick={() => (noArmed ? decide(false, false) : setNoArmed(true))}>{noArmed ? t.noSure : t.advanceBack}</button>
            </div>
          )}
          {live}
        </>
      ) : (
        <>
          <p className="quiet">{yesWithoutChatText(link, t)}</p>
          {!link.me.share && <div className="row"><button type="button" className="btn" data-sharenow disabled={busy} onClick={() => decide(true, true)}>{t.shareNow}</button></div>}
          {live}
        </>
      )}
      {link.me.confirm !== 1 && (
        <>
          <FactList rows={linkRows(link, ownClaim, t, locale)} />
          {link.kind === 'mutual' && <p className="note">{t.myCardFits}</p>}
        </>
      )}
      <button type="button" className="textlink replay" data-replay onClick={onReplay}>{t.yReplay}</button>
    </article>
  );
}
