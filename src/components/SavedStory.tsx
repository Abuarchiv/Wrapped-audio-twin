import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { api, errorText } from '../client/api.ts';
import { candidatesTitle } from '../client/cards.ts';
import { go } from '../client/hash-route.ts';
import { workScene } from '../client/scenes.ts';
import { session } from '../client/session.ts';
import { markStorySeen } from '../client/story.ts';
import type { MeResponse, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { Candidates } from './Candidates.tsx';
import { Elsewhere } from './Elsewhere.tsx';
import { Invitation } from './Invitation.tsx';
import { KeyLink } from './KeyLink.tsx';
import { Notify } from './Notify.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { useTitleFocus } from './hooks.ts';
import { Reveal } from './Reveal.tsx';
import { auraStyle, PeopleFeed } from './PeopleFeed.tsx';
import { Story } from './Story.tsx';
import { Surer } from './Surer.tsx';

/**
 * Right after saving a card: the reward before the housekeeping. First the twin (the match as a story, or "not here
 * yet"), then scrolling down leads straight into the people who listen like you, one per screen, and only after
 * them the way back (the private link and an address). The way back stays reachable from one's own mark.
 */
export function SavedStory() {
  const { t, stage, layout, lastMail, setStoryOpen } = useApp();
  const [data, setData] = useState<MeResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState<'story' | 'feed'>('story');
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    let live = true;
    api.me().then((me) => { if (live) setData(me); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => { setStoryOpen(true); return () => setStoryOpen(false); }, [setStoryOpen]);

  // A mail that was limited or did not go out leaves the form in place, so another address can be tried and the reason shows.
  const mailGoing = lastMail === 'asked' || lastMail === 'ok';
  const twin = data?.status.links[0] ?? null;
  const inFeed = phase === 'feed' || failed;
  // The moment before the answer: every card the search went through, counted up. With next to none there is nothing to count.
  const cards = data?.status.search.entries ?? 0, searching = !searched && !failed && cards > 1;
  const none = !searching && !inFeed && data !== null && !twin;
  useEffect(() => {
    if (!(inFeed || none) || !data) return;
    stage.story(twin ? 'match' : 'twin');
    stage.field.flood(900, 0.6);
    stage.show(workScene(twin ? 'match' : 'twin'));
  }, [stage, layout, inFeed, none, data, twin]);
  useEffect(() => { if (twin && phase === 'story' && !searching) markStorySeen(session.key(), twin); }, [twin, phase, searching]);

  if (!data && !failed) return <section className="flow solo"><p className="quiet" role="status">{t.checkingSearch}</p></section>;
  if (searching) return <Reveal clues={[{ label: t.searchAmong, value: '', count: cards, sub: t.searchCards, cells: 'swarm' }]} searching onDone={() => setSearched(true)} />;
  if (!inFeed && data && twin) {
    const patch = (status: Status): void => setData({ ...data, status });
    return (
      <Story
        link={twin} entry={data.entry} total={data.status.search.entries}
        // Having said yes, what is left is waiting for the twin: "my search" shows that, not an empty list of people.
        onDone={() => (twin.me.confirm === 1 ? go('#/me') : setPhase('feed'))} onStatus={patch}
        onChat={(l) => { markStorySeen(session.key(), l); go(`#/messages?c=${encodeURIComponent(l.pair)}`); }}
      />
    );
  }
  if (none && data) {
    return (
      <NoTwinYet
        claim={data.entry.claim} people={data.people.total} mailStored={mailGoing} mailPending={data.mail === 'asked' ? data.entry.email : null} onPeople={() => { scrollTo(0, 0); setPhase('feed'); }}
        candidates={data.status.candidates} onStatus={(status) => setData({ ...data, status })}
        extra={<Surer entry={data.entry} onSaved={() => { api.me().then(setData, () => { /* the next visit looks again */ }); }} />}
      />
    );
  }
  return (
    <PeopleFeed
      escapeToEnd
      onChat={(pair) => go(`#/messages?c=${encodeURIComponent(pair)}`)}
      onMutual={() => go('#/me')}
      tail={(
        <section className="screen tall" data-way-back style={auraStyle('back', ['#cded74', '#a1a2f7'])}>
          <div className="aura" />
          <div className="plain">
            <h2 className="say big">{t.signedIn}</h2>
            <KeyLink />
            <Notify stored={mailGoing} pending={data?.mail === 'asked' ? data.entry.email : null} />
            <p className="hint">{t.addDetailsHint} <a className="textlink" href="#/edit">{t.addDetails}</a></p>
            <a className="btn btn-wide" href="#/me" data-story="done">{t.toMine}</a>
          </div>
        </section>
      )}
    />
  );
}

interface NoTwinYetProps {
  claim: MeResponse['entry']['claim'];
  /** How many listed people share something with this card. */
  people: number;
  mailStored: boolean;
  /** The address that still waits for its confirmation, if any. */
  mailPending: string | null;
  onPeople(): void;
  /** Cards that might be the twin's: right after saving, they come before anything else. */
  candidates: MeResponse['status']['candidates'];
  onStatus(status: Status): void;
  /** Above the card to post: the rest of the card, asked a piece at a time. */
  extra?: ReactNode;
}

/**
 * No twin yet: the card itself, ready to post where the twin might see it. When people who listen alike are here, one
 * question follows: saying yes lists the person for them too, which is what the feed after it needs. When nobody is,
 * the page offers to write once the twin shows up.
 */
function NoTwinYet({ claim, people, mailStored, mailPending, onPeople, candidates, onStatus, extra }: NoTwinYetProps) {
  const { t } = useApp();
  const offer = usePosterOffer(claim);
  // The count before the answer ends by itself, with the button that was pressed gone: the screen that follows takes the cursor.
  const titleRef = useTitleFocus();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const yes = (): void => {
    setBusy(true);
    api.setVisible(true).then(onPeople, (err: unknown) => { setError(errorText(err, t)); setBusy(false); });
  };
  return (
    <section className="flow solo notwin" data-twin-none>
      <h1 className="say big" tabIndex={-1} ref={titleRef}>{candidates.length ? candidatesTitle(candidates, t) : t.revTwinNone}</h1>
      {/* "Not here yet" would be wrong while a card here might be the twin's: claiming it is the one thing to do. */}
      <Candidates candidates={candidates} busy={busy} setBusy={setBusy} onStatus={onStatus} onGone={() => go('#/me')} own={claim.link.artists} titled={false} />
      {!candidates.length && <p className="quiet need-both" data-need-both>{t.revTwinNoneText}</p>}
      {/* The only way back from another browser, so it comes right after what the page is about and not after the card to post:
          a person who reads one screen and closes the tab would never have seen that nobody can restore it. */}
      <KeyLink />
      {/* Before the card to post: a card that was typed names nothing about the person, and for popular artists the twin's card can
          only find it with their country and age. A question that takes one tap comes first. */}
      {!candidates.length && extra}
      <PosterCard offer={offer} bare />
      <Invitation poster={offer.poster} bare claim={claim} />
      {/* Twins who never opened this site may have posted their card elsewhere: searches for it, opened by a tap. */}
      <Elsewhere claim={claim} />
      {people > 0 ? (
        <div className="ask" data-ask-people>
          <h2 className="say part-title">{t.askPeople}</h2>
          <p className="hint">{t.askPeopleHint}</p>
          <div className="row">
            <button type="button" className="btn" data-people-yes disabled={busy} onClick={yes}>{t.askYes}</button>
            <a className="btn-line" href="#/me" data-people-no>{t.askNo}</a>
          </div>
          <p className="error" role="alert">{error}</p>
        </div>
      ) : (
        <div className="ask">
          <Notify stored={mailStored} pending={mailPending} />
          <a className="btn-line" href="#/me" data-story="done">{t.toMine}</a>
        </div>
      )}
    </section>
  );
}
