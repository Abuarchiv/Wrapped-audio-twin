import { useEffect, useState } from 'react';
import { api } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { workScene } from '../client/scenes.ts';
import { keyLink, session } from '../client/session.ts';
import { markStorySeen } from '../client/story.ts';
import type { MeResponse, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import { Notify } from './Notify.tsx';
import { auraOf, auraStyle, Cell, firstName, PeopleFeed } from './PeopleFeed.tsx';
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
  const [copied, setCopied] = useState('');
  const copy = useCopy(setCopied, t.copied);

  useEffect(() => {
    let live = true;
    api.me().then((me) => { if (live) setData(me); }, () => { if (live) setFailed(true); });
    return () => { live = false; };
  }, []);
  useEffect(() => { setStoryOpen(true); return () => setStoryOpen(false); }, [setStoryOpen]);

  const twin = data?.status.links[0] ?? null;
  const inFeed = phase === 'feed' || (data !== null && !twin) || failed;
  useEffect(() => {
    if (!inFeed || !data) return;
    stage.story(twin ? 'match' : 'twin');
    stage.field.flood(900, 0.6);
    stage.show(workScene(twin ? 'match' : 'twin'));
  }, [stage, layout, inFeed, data, twin]);
  useEffect(() => { if (twin && phase === 'story') markStorySeen(session.key(), twin); }, [twin, phase]);

  if (!data && !failed) return <section className="flow solo"><p className="quiet" role="status">{t.checkingSearch}</p></section>;
  if (!inFeed && data && twin) {
    const patch = (status: Status): void => setData({ ...data, status });
    return (
      <Story
        link={twin} entry={data.entry} total={data.status.search.entries}
        onDone={() => setPhase('feed')} onStatus={patch}
        onChat={(l) => { markStorySeen(session.key(), l); go(`#/messages?c=${encodeURIComponent(l.pair)}`); }}
      />
    );
  }
  const link = keyLink(location.origin, locale, sessionKey ?? '');
  return (
    <PeopleFeed
      escapeToEnd
      onChat={(pair) => go(`#/messages?c=${encodeURIComponent(pair)}`)}
      onMutual={() => go('#/me')}
      lead={(people) => !twin && (
        <section className="screen" data-twin-none style={auraStyle('twin', ['#f7948b', '#a1a2f7'])}>
          <div className="aura" />
          <div className="twinscreen">
            <Cell letter="?" size={120} a="#f7948b" />
            <h1 className="say big">{t.revTwinNone}</h1>
            <p className="lede">{t.revTwinNoneText}</p>
          </div>
          {people.length > 0 && (
            <div className="cue">
              <strong>{t.feedTwinCue}</strong>
              <div className="peek" aria-hidden="true">{people.slice(0, 4).map((x) => <Cell key={x.pair} letter={[...firstName(x.alias, '?')][0]?.toLocaleUpperCase() ?? '?'} size={34} a={auraOf(x.pair)[0]} />)}</div>
            </div>
          )}
        </section>
      )}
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
            <Notify stored={lastMail != null} />
            <p className="hint">{t.addDetailsHint} <a className="textlink" href="#/edit">{t.addDetails}</a></p>
            <a className="btn btn-wide" href="#/me" data-story="done">{t.toMine}</a>
          </div>
        </section>
      )}
    />
  );
}
