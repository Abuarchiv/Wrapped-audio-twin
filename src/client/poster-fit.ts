// Fitting text into a box: the largest size at which a text wraps into few enough lines that all of them fit.
// Pure, with the width measurement injected, so the poster layout can be tested without a canvas.

/** The width of a text at a font size, in pixels. */
export type Measure = (text: string, size: number) => number;
export interface FitOptions { maxWidth: number; maxSize: number; minSize: number; maxLines: number }
export interface Fitted { size: number; lines: string[] }

/** Greedy word wrap. A single word wider than the box stays on a line of its own. */
export function wrap(text: string, size: number, maxWidth: number, measure: Measure): string[] {
  const rows: string[] = [];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const current = rows[rows.length - 1];
    if (current !== undefined && measure(`${current} ${word}`, size) <= maxWidth) rows[rows.length - 1] = `${current} ${word}`;
    else rows.push(word);
  }
  return rows;
}

/** Cuts a line to the box width with an ellipsis. */
function ellipsize(line: string, size: number, maxWidth: number, measure: Measure): string {
  if (measure(line, size) <= maxWidth) return line;
  const chars = Array.from(line.replace(/…$/, ''));
  while (chars.length > 1 && measure(`${chars.join('').trimEnd()}…`, size) > maxWidth) chars.pop();
  return `${chars.join('').trimEnd()}…`;
}

/** The largest size from `maxSize` down to `minSize` at which the text fits. At `minSize` what still does not fit is cut off with an ellipsis. */
export function fitText(text: string, measure: Measure, { maxWidth, maxSize, minSize, maxLines }: FitOptions): Fitted {
  const clean = text.replace(/\s+/g, ' ').trim();
  for (let size = maxSize; size > minSize; size -= 2) {
    const lines = wrap(clean, size, maxWidth, measure);
    if (lines.length <= maxLines && lines.every((line) => measure(line, size) <= maxWidth)) return { size, lines };
  }
  const lines = wrap(clean, minSize, maxWidth, measure);
  const kept = lines.slice(0, maxLines);
  if (lines.length > maxLines && kept.length) kept[kept.length - 1] = `${kept[kept.length - 1] ?? ''}…`;
  return { size: minSize, lines: kept.map((line) => ellipsize(line, minSize, maxWidth, measure)) };
}
