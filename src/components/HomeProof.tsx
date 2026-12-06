import { useApp } from './app-context.ts';
import { Words } from './CountUp.tsx';
import { Moment } from './Moment.tsx';
import { ShareLinks } from './ShareLinks.tsx';
import { liveLine } from '../client/proof.ts';
import { storyScene } from '../client/scenes.ts';
import { pagePath } from '../domain/locales.ts';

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
