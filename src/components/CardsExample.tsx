import { useApp } from './app-context.ts';

/**
 * Which screenshots are meant, drawn in the site's own cells: the twin card (coral, it is about the twin) and the
 * connection card (lavender, it is the proof both twins see alike), each with the lines the form asks for under the same
 * words. Only labels and bars, never what a card says: Spotify's card is not rebuilt here, the picture only points at it.
 */
export function CardsExample() {
  const { t } = useApp();
  const cell = (name: string, rows: string[], role: 'twin' | 'proof') => (
    <figure className="cell-ex" data-role={role}>
      <div className="cell-draw" aria-hidden="true">{rows.map((row) => <p key={row}><span>{row}</span><i /></p>)}</div>
      <figcaption>{name}</figcaption>
    </figure>
  );
  return (
    <div className="cells-ex" data-cards-example>
      {cell(t.exTwinCard, [t.twinPlace, t.age, t.sign, t.joined], 'twin')}
      {cell(t.exLinkCard, [t.linkFrom, t.linkTo], 'proof')}
    </div>
  );
}
