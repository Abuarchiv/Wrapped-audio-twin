// Where the lines of the distance picture go. Pure, with the fitting of text injected, so that a test can lay the picture
// out in every language without a canvas: the picture is a column of up to three blocks (the places, the sentence, the
// question) that has to end above the bottom row, whatever the languages make of it.
import type { Fitted } from './poster-fit.ts';

export type FarBlock = 'places' | 'title' | 'call';
export type FarFit = (block: FarBlock, text: string, maxSize: number, minSize: number, maxLines: number) => Fitted;

export interface FarLayout {
  places: { fitted: Fitted; y: number } | null;
  title: { fitted: Fitted; y: number };
  call: { fitted: Fitted; y: number };
  /** The lowest pixel any line reaches (below its baseline by a quarter of its size). */
  bottom: number;
}

// Line heights as the picture draws them (one set of numbers for the layout and the painting).
export const FAR_LINE = { places: 1.2, title: 0.9, call: 1.1 } as const;
const DESCENT = 0.25;
const TITLE_MAX = 164, TITLE_MIN = 96, TITLE_STEP = 8;

/**
 * Lays the blocks out from `top`. The sentence starts as large as it fits and gets smaller, a step at a time, until the
 * question under it ends at or above `limit`: a line with the two places pushes everything down, and a long language
 * makes the sentence run to three lines. At the smallest size three lines and two lines of places always fit between a
 * `top` of about 890 and a `limit` of about 1610.
 */
export function layoutFar(fit: FarFit, texts: { title: string; call: string; places: string | null }, top: number, limit: number): FarLayout {
  let layout: FarLayout | null = null;
  for (let max = TITLE_MAX; max >= TITLE_MIN; max -= TITLE_STEP) {
    let y = top, places: FarLayout['places'] = null;
    if (texts.places) {
      const fitted = fit('places', texts.places, 40, 26, 2), at = y + fitted.size * 0.9;
      places = { fitted, y: at };
      y = at + fitted.lines.length * fitted.size * FAR_LINE.places + 18;
    }
    const title = fit('title', texts.title, max, TITLE_MIN, 3), titleY = y + title.size * 0.8;
    y = titleY + title.lines.length * title.size * FAR_LINE.title + 30;
    const call = fit('call', texts.call, 62, 38, 2), callY = y + 56;
    layout = { places, title: { fitted: title, y: titleY }, call: { fitted: call, y: callY }, bottom: callY + (call.lines.length - 1) * call.size * FAR_LINE.call + call.size * DESCENT };
    if (layout.bottom <= limit) break;
  }
  if (!layout) throw new Error('unreachable: the loop runs at least once');
  return layout;
}
