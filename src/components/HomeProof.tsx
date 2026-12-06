import { useApp } from './app-context.ts';
import { Words } from './CountUp.tsx';
import { Moment } from './Moment.tsx';
import { ShareLinks } from './ShareLinks.tsx';
import { storyScene } from '../client/scenes.ts';
import { pagePath } from '../domain/locales.ts';

/**
 * Proof that matching is real, from our own numbers: how many pairs of invented strangers the stress test tried without
 * one false match (the number comes from the test's own population, see `stress-figures.ts`) and what a try is. Lavender
 * is the colour of proof. No live count here: the screens above and the top row have just told those numbers, and it said
 * "0 pairs" where the screen of pairs is left out at nought.
 */
export function ProofMoment({ tries }: { tries: number }) {
  const { t, locale } = useApp();
  return (
    <Moment story="proof" scene={(s) => storyScene(s, 'proof', 'swarm')} className="m-proof" carry aria-labelledby="proof-say">
      <Words as="h2" className="say" id="proof-say" text={t.front.proof.say(new Intl.NumberFormat(locale).format(tries))} />
      <p className="sub">{t.front.proof.sub}</p>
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
