import { useEffect, useState } from 'react';
import { api, errorText } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { workScene } from '../client/scenes.ts';
import { keyLink, session } from '../client/session.ts';
import { markStorySeen } from '../client/story.ts';
import type { MeResponse, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import { Candidates } from './Candidates.tsx';
import { Invitation } from './Invitation.tsx';
import { Notify } from './Notify.tsx';
import { PosterCard, usePosterOffer } from './PosterPreview.tsx';
import { Reveal } from './Reveal.tsx';
import { auraStyle, PeopleFeed } from './PeopleFeed.tsx';
import { Story } from './Story.tsx';

/**
 * Right after saving a card: the reward before the housekeeping. First the twin (the match as a story, or "not here
 * yet"), then scrolling down leads straight into the people who listen like you, one per screen, and only after
 * them the way back (the private link and an address). The way back stays reachable from one's own mark.
 */
export function SavedStory() {
  const { t, locale, stage, layout, sessionKey, lastMail, setStoryOpen } = useApp();
  const [data, setData] = useState<MeResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [phase, setPhase] = useState<'story' | 'feed'>('story');
  const [searched, setSearched] = useState(false);
  const [copied, setCopied] = useState('');
  const copy = useCopy(setCopied, t.copied);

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
        claim={data.entry.claim} people={data.people.total} mailStored={mailGoing} onPeople={() => { scrollTo(0, 0); setPhase('feed'); }}
        candidates={data.status.candidates} onStatus={(status) => setData({ ...data, status })}
      />
    );
  }
  const link = keyLink(location.origin, locale, sessionKey ?? '');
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
            <details className="more keybox" data-other-device>
              <summary>{t.otherDevice}</summary>
              <code>{link}</code>
              <div className="row">
                <button type="button" className="btn-line" data-copy onClick={() => void copy(link)}>{t.copyKey}</button>
              </div>
              <p className="hint">{t.keyWarning}</p>
              <p className="status-live" aria-live="polite">{copied}</p>
            </details>
            <Notify stored={mailGoing} />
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
  onPeople(): void;
  /** Cards that might be the twin's: right after saving, they come before anything else. */
  candidates: MeResponse['status']['candidates'];
  onStatus(status: Status): void;
}

/**
 * No twin yet: the card itself, ready to post where the twin might see it. When people who listen alike are here, one
 * question follows: saying yes lists the person for them too, which is what the feed after it needs. When nobody is,
 * the page offers to write once the twin shows up.
 */
function NoTwinYet({ claim, people, mailStored, onPeople, candidates, onStatus }: NoTwinYetProps) {
  const { t } = useApp();
  const offer = usePosterOffer(claim);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const yes = (): void => {
    setBusy(true);
    api.setVisible(true).then(onPeople, (err: unknown) => { setError(errorText(err, t)); setBusy(false); });
  };
  return (
    <section className="flow solo notwin" data-twin-none>
      <h1 className="say big">{candidates.length ? t.candTitle : t.revTwinNone}</h1>
      {/* "Not here yet" would be wrong while a card here might be the twin's: claiming it is the one thing to do. */}
      <Candidates candidates={candidates} busy={busy} setBusy={setBusy} onStatus={onStatus} onGone={() => go('#/me')} own={claim.link.artists} titled={false} />
      {!candidates.length && <p className="quiet need-both" data-need-both>{t.revTwinNoneText}</p>}
      <PosterCard offer={offer} bare />
      <Invitation poster={offer.poster} bare claim={claim} />
      {people > 0 ? (
        <div className="ask" data-ask-people>
          <h2 className="say">{t.askPeople}</h2>
          <p className="hint">{t.askPeopleHint}</p>
          <div className="row">
            <button type="button" className="btn" data-people-yes disabled={busy} onClick={yes}>{t.askYes}</button>
            <a className="btn-line" href="#/me" data-people-no>{t.askNo}</a>
          </div>
          <p className="error" role="alert">{error}</p>
        </div>
      ) : (
        <div className="ask">
          <Notify stored={mailStored} />
          <a className="btn-line" href="#/me" data-story="done">{t.toMine}</a>
        </div>
      )}
    </section>
  );
}
