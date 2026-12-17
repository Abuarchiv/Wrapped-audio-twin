import { FINDERS_PRESS, NOT_MUTUAL_PRESS, PRESS_HEADLINES } from '../content/guides/links.ts';
import { PRESS } from '../content/press.ts';
import { useSite } from './app-context.ts';

/** "TechCrunch mentioned Wrapped Audio Twin": plain text, no logos, both articles linked. */
export function PressMention() {
  const { locale } = useSite();
  const { lead, between, end } = PRESS[locale];
  return (
    <p className="home-press">
      {lead}
      <a className="textlink" href={FINDERS_PRESS} rel="noopener">{PRESS_HEADLINES.finders}</a>
      {between}
      <a className="textlink" href={NOT_MUTUAL_PRESS} rel="noopener">{PRESS_HEADLINES.notMutual}</a>
      {end}
    </p>
  );
}
