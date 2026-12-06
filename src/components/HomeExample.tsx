import { useSite } from './app-context.ts';

/**
 * What to bring and what comes out, drawn on the first screen in the site's own cells: the twin card as coral lines under
 * the labels the form uses, and one line for the result. Only labels and bars, never what a card says: Spotify's card is
 * not rebuilt here, the picture only points at it (see `CardsExample`, which the form shows for both cards).
 */
export function HomeExample() {
  const { t } = useSite();
  const rows = [t.twinPlace, t.age, t.sign, t.listen, t.joined];
  return (
    <div className="bring" data-bring>
      <p className="bring-name">{t.exTwinCard}</p>
      <div className="bring-cell" aria-hidden="true">{rows.map((row) => <p key={row}><span>{row}</span><i /></p>)}</div>
      <p className="bring-out">{t.front.out}</p>
    </div>
  );
}
