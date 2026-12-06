import type { CSSProperties } from 'react';
import { useApp } from './app-context.ts';
import { Words } from './CountUp.tsx';
import { Moment } from './Moment.tsx';
import { ShareLinks } from './ShareLinks.tsx';
import { liveLine } from '../client/proof.ts';
import { regionName } from '../client/places.ts';
import { storyScene } from '../client/scenes.ts';
import { pagePath } from '../domain/locales.ts';
import type { PulseResponse } from '../domain/types.ts';

/** The honest line under the stress test's number and the guide's link; the same words as the match guide's own live line. */
export function LiveLine() {
  const { t, locale, pulse } = useApp();
  const line = liveLine(t, locale, pulse);
  if (!line) return null;
  return <p className="live" data-live-line><b>{line.sofar}</b> {line.facts.join(' · ')}</p>;
}

/**
 * Proof that matching is real, from our own numbers: how many pairs of invented strangers the stress test tried without
 * one false match (the number comes from the test's own population, see `stress-figures.ts`), what a try is, and the
 * live count so far. Lavender is the colour of proof.
 */
export function ProofMoment({ tries }: { tries: number }) {
  const { t, locale } = useApp();
  return (
    <Moment story="proof" scene={(s) => storyScene(s, 'proof', 'swarm')} className="m-proof" aria-labelledby="proof-say">
      <Words as="h2" className="say" id="proof-say" text={t.front.proof.say(new Intl.NumberFormat(locale).format(tries))} />
      <p className="sub">{t.front.proof.sub}</p>
      <LiveLine />
      <a className="textlink" href={pagePath(locale, 'audio-twin-match')}>{t.front.proof.link}</a>
    </Moment>
  );
}

/**
 * Where twins are wanted: the countries that the twin cards of the last days name most, from totals only (a country
 * from ten cards on, see `standOf`). No ages, no card. Coral is the colour of the twin. Not shown while no country has a crowd.
 */
export function WantedMoment() {
  const { t, locale, pulse } = useApp();
  const wanted = (pulse?.stand as PulseResponse['stand'] | undefined)?.wanted ?? []; // an answer cached before this existed has none
  if (wanted.length === 0) return null;
  const most = wanted[0]?.[1] ?? 1;
  return (
    <Moment story="twin" scene={(s) => storyScene(s, 'twin', 'small')} className="m-wanted" aria-labelledby="wanted-say">
      <Words as="h2" className="say" id="wanted-say" text={t.front.wanted.say} />
      <ol className="bars" data-wanted>
        {wanted.map(([code, n], i) => (
          <li key={code} style={{ '--share': n / most, '--i': i } as CSSProperties}><b>{regionName(code, locale)}</b><span>{t.state.cards(n)}</span><i aria-hidden="true" /></li>
        ))}
      </ol>
      <p className="sub">{t.front.wanted.sub}</p>
    </Moment>
  );
}

/** The invitation on the home page, before there is a card: the twin has to hear of the site too. */
export function HomeShare() {
  const { t } = useApp();
  return (
    <section className="home-share" data-story="twin" aria-labelledby="share-say" data-home-share>
      <h2 className="say" id="share-say">{t.front.share.say}</h2>
      <p className="sub">{t.front.share.sub}</p>
      <ShareLinks copy />
    </section>
  );
}
