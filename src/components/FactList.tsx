import { outcomeText } from '../client/cards.ts';
import type { FactRow } from '../client/cards.ts';
import { useApp } from './app-context.ts';

/**
 * The facts of a card, each with how it compares. When none of them can be compared (the short way in asks nothing
 * about the person), "can't check" on every row says nothing and only takes the width a phone needs for the values.
 */
export function FactList({ rows, className = 'facts' }: { rows: FactRow[]; className?: string }) {
  const { t } = useApp();
  const unchecked = rows.every((row) => row.outcome === 'unknown');
  return (
    <ul className={unchecked ? `${className} bare` : className}>
      {rows.map((row) => <li key={row.label + row.value}><span className="k">{row.label}</span><span className="v">{row.value}</span>{!unchecked && <span className={`s ${row.outcome}`}>{outcomeText(t, row.outcome)}</span>}</li>)}
    </ul>
  );
}
