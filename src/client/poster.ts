// The search poster: a 9:16 picture for stories, so that the twin can come across the search. It is built like the
// summary share of Wrapped (brand book, chapter 17): the aura with the mark in the upper half, the clues as slots
// below it, flush left, and the mark and the address in the bottom row.
// With the twin's clues (what Wrapped showed about them) the twin can recognise themselves while scrolling. The second
// connection artist is always a blank: only the real twin knows it. Without clues it is the same for everyone.
// Nothing about the poster's owner (their card, contact, email, key) ever ends up in its pixels.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { createField } from './field.ts';
import type { FieldTarget } from './field.ts';
import { MARK, STORY_HEX, STORY_INK, discCells } from './scenes.ts';
import type { Story } from './scenes.ts';
import { PUBLIC_HOST } from './invite.ts';
import { fitText } from './poster-fit.ts';
import type { Fitted } from './poster-fit.ts';
import { hasClues, posterClues } from './poster-text.ts';
import type { PosterClaim, PosterClues, PosterTexts } from './poster-text.ts';

const W = 1080, H = 1920;
export const POSTER_SIZE = { width: W, height: H } as const;
export const POSTER_FILE = 'wrapped-audio-twin.jpg';

// Measured proportions of the summary share: the aura takes 49 % of the height, the margin is 6.3 % of the width,
// the mark in the bottom row 9.3 %.
const AURA = Math.round(H * 0.49), M = Math.round(W * 0.063), BADGE = Math.round(W * 0.093), COLUMN = W - 2 * M, GAP = 44;
// Values speak in the story colour of the card; lime stays with the rings (see the stylesheet).
const INK = '#ffffff', DIM = '#b3b3b3', STAGE = '#1f1f1f';

export type PosterMessages = Pick<Messages, 'posterTitle' | 'posterCall' | 'storyTitle' | 'storyCall'> & PosterTexts;
export interface PosterOptions {
  /** The claim to describe the twin with. Without it (or with nothing in it) the poster carries no clues. */
  claim?: PosterClaim | null;
  locale?: Locale;
}

interface Style { family: 'Anybody' | 'Figtree'; weight: number; wide: boolean }
const DISPLAY: Style = { family: 'Anybody', weight: 800, wide: true };
const PLAIN: Style = { family: 'Anybody', weight: 700, wide: false };
const LABEL: Style = { family: 'Figtree', weight: 500, wide: false };

/** The mark as a picture, in one colour: the same drawing as the one in the page's top row. */
async function markImage(color: string): Promise<HTMLImageElement | null> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 416 346" width="416" height="346"><defs>`
    + `<filter id="g" x="-12%" y="-12%" width="124%" height="124%"><feGaussianBlur stdDeviation="19"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 26 -11"/></filter>`
    + `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="416" height="346"><g filter="url(#g)" fill="white">`
    + MARK.map((c) => `<circle cx="${c.x + 207}" cy="${c.y + 175}" r="${c.r}"/>`).join('')
    + `</g><circle cx="207" cy="175" r="22" fill="black"/></mask></defs><rect width="416" height="346" fill="${color}" mask="url(#m)"/></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  try { await img.decode(); return img; } catch { return null; }
}

/** Renders the poster, or null where the 2D canvas is unavailable. Without WebGL2 a plain glow stands in for the aura. */
export async function makePoster(t: PosterMessages, { claim, locale = 'en' }: PosterOptions = {}): Promise<Blob | null> {
  const clues = claim ? posterClues(claim, t, locale) : null;
  const story = clues !== null && hasClues(clues);
  const card = await drawCard('you', { cells: MARK });
  if (!card) return null;
  const { out, fit, paint, color } = card;

  if (!story || !clues) {
    // No clues: the one sentence takes the lower half.
    const title = fit(t.posterTitle, DISPLAY, COLUMN, 112, 60, 3), call = fit(t.posterCall, PLAIN, COLUMN, 48, 32, 2);
    const height = title.lines.length * title.size * 1.06 + 22 + call.lines.length * call.size * 1.14;
    const top = AURA + 40 + Math.max(0, (CALL_Y - AURA - 40 - height) / 2);
    paint(call, PLAIN, INK, M, paint(title, DISPLAY, color, M, top + title.size * 0.8, 1.06) + 22);
  } else {
    paintStory(t, clues, card);
  }
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92)); // JPEG: the grain makes a PNG almost 3 MB
}

/**
 * The ground of a share card: the aura with `cells` in the upper half (the field as a still, or a plain glow without
 * WebGL2), the stage below it, and the bottom row with the mark and the address. Returns the canvas with text
 * helpers, or null without a 2D canvas.
 */
async function drawCard(story: Story, cells: Pick<FieldTarget, 'cells' | 'hole' | 'blend'>): Promise<(Painter & { out: HTMLCanvasElement }) | null> {
  const color = STORY_HEX[story];
  // The aura is a picture of its own, so that its echo bands sit in the corners of the upper half.
  const scene = document.createElement('canvas');
  scene.width = W;
  scene.height = AURA;
  const field = createField(scene, { still: true });
  const mark = { x: W / 2, y: AURA * 0.5, scale: (AURA * 0.5) / 346 };
  if (field.ok) {
    field.set({ cx: mark.x, cy: mark.y, cs: mark.scale, cshow: 1, ...cells, ink: STORY_INK[story], rings: 0, echo: 1, snap: true });
    field.frame(0);
  }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  if (!g) { field.destroy(); return null; }
  g.fillStyle = STAGE;
  g.fillRect(0, 0, W, H);
  if (field.ok) {
    g.drawImage(scene, 0, 0);
  } else {
    const glow = g.createRadialGradient(mark.x, mark.y, 20, mark.x, mark.y, AURA * 0.62);
    glow.addColorStop(0, color); glow.addColorStop(0.42, '#3b3470'); glow.addColorStop(1, STAGE);
    g.fillStyle = glow;
    g.fillRect(0, 0, W, AURA);
  }
  field.destroy();
  // The aura ends softly in the stage.
  const fade = g.createLinearGradient(0, AURA - 200, 0, AURA);
  fade.addColorStop(0, 'rgb(31 31 31 / 0)'); fade.addColorStop(1, STAGE);
  g.fillStyle = fade;
  g.fillRect(0, AURA - 200, W, 200);
  const [badge] = await Promise.all([markImage(color), document.fonts.load('800 64px Anybody'), document.fonts.load('700 30px Anybody'), document.fonts.load('500 30px Figtree')]);

  const setFont = (style: Style, size: number): void => {
    g.font = `${style.weight} ${size}px ${style.family}, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = style.wide ? 'extra-expanded' : 'normal';
  };
  const measure = (style: Style) => (str: string, size: number): number => { setFont(style, size); return g.measureText(str).width; };
  const fit = (str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted => fitText(str, measure(style), { maxWidth, maxSize, minSize, maxLines });
  /** Draws lines from `y` (the first baseline), flush left at `x`, and returns the y below the last one. */
  const paint = ({ size, lines }: Fitted, style: Style, ink: string, x: number, y: number, lineHeight = 1.14): number => {
    setFont(style, size);
    g.fillStyle = ink;
    g.textAlign = 'left';
    lines.forEach((line, i) => g.fillText(line, x, y + i * size * lineHeight));
    return y + lines.length * size * lineHeight;
  };

  // The bottom row of the summary share: the mark on the left, the address on the right.
  const badgeHeight = Math.round(BADGE * 346 / 416);
  if (badge) g.drawImage(badge, M, H - M - badgeHeight, BADGE, badgeHeight);
  const host = fit(PUBLIC_HOST.toUpperCase(), DISPLAY, COLUMN - BADGE - GAP, 36, 24, 1);
  setFont(DISPLAY, host.size);
  g.fillStyle = color;
  g.textAlign = 'right';
  g.fillText(host.lines[0] ?? '', W - M, H - M - badgeHeight / 2 + host.size * 0.36);
  return { out, g, fit, paint, setFont, measure, color };
}

interface Painter {
  g: CanvasRenderingContext2D;
  fit(str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted;
  paint(fitted: Fitted, style: Style, color: string, x: number, y: number, lineHeight?: number): number;
  setFont(style: Style, size: number): void;
  measure(style: Style): (str: string, size: number) => number;
  /** The story colour of the card: what its values are written in. */
  color: string;
}

const CLUES_BOTTOM = 1610, ODDS_Y = 1622, CALL_Y = 1690;

/** The poster with the twin's clues: what it is, the facts as slots (the place wide, the rest two to a row), the hop with its blank, the call. */
function paintStory(t: PosterMessages, clues: PosterClues, { g, fit, paint, setFont, measure, color }: Painter): void {
  const top = paint(fit(t.storyTitle, DISPLAY, COLUMN, 50, 36, 2), DISPLAY, INK, M, AURA + 84, 1.1) + 8;

  // The place gets the full width, as "listening place" does in Wrapped; the short facts stand two to a row.
  const wide = clues.rows.filter((row) => row.label === t.twinPlace), short = clues.rows.filter((row) => row.label !== t.twinPlace);
  const lines = wide.map((row) => [row]);
  for (let i = 0; i < short.length; i += 2) lines.push(short.slice(i, i + 2));

  // Everything is laid out first; when it does not fit between the headline and the call, all sizes shrink together.
  interface Slot { label: string; value: Fitted; x: number }
  const layout = (scale: number): { rows: { slots: Slot[]; height: number }[]; labelSize: number; hop: Fitted | null; height: number } => {
    const labelSize = Math.round(29 * scale), half = (COLUMN - GAP) / 2;
    const rows = lines.map((line) => {
      const full = line.length === 1;
      const slots = line.map((row, i) => ({ label: row.label, x: M + i * (half + GAP), value: fit(row.value, DISPLAY, full ? COLUMN : half, Math.round((full ? 68 : 56) * scale), Math.round(30 * scale), 2) }));
      return { slots, height: labelSize * 1.5 + Math.max(...slots.map((slot) => slot.value.lines.length * slot.value.size * 1.1)) + 30 * scale };
    });
    const hop = clues.hop ? fit(clues.hop, PLAIN, COLUMN, Math.round(44 * scale), Math.round(28 * scale), 2) : null;
    const height = rows.reduce((sum, row) => sum + row.height, 0) + (hop ? 12 * scale + hop.lines.length * hop.size * 1.2 + 44 : 0);
    return { rows, labelSize, hop, height };
  };
  let scale = 1, laid = layout(scale);
  while (laid.height > CLUES_BOTTOM - top && scale > 0.6) laid = layout((scale -= 0.04));

  let y = top + Math.max(0, (CLUES_BOTTOM - top - laid.height) / 2);
  for (const row of laid.rows) {
    for (const slot of row.slots) {
      setFont(LABEL, laid.labelSize);
      g.fillStyle = DIM;
      g.textAlign = 'left';
      g.fillText(slot.label, slot.x, y + laid.labelSize);
      paint(slot.value, DISPLAY, color, slot.x, y + laid.labelSize * 1.5 + slot.value.size * 0.86, 1.1);
    }
    y += row.height;
  }
  if (laid.hop) {
    const hop = laid.hop, below = paint(hop, PLAIN, INK, M, y + 12 * scale + hop.size * 0.9, 1.2);
    // The blank: the second artist, left for the real twin to fill in. It follows the words where there is room.
    const last = measure(PLAIN)(hop.lines[hop.lines.length - 1] ?? '', hop.size), inline = last + 24 + 280 <= COLUMN;
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(inline ? M + last + 24 : M, inline ? below - hop.size * 1.2 + 2 : below - hop.size * 0.2 + 12, inline ? COLUMN - last - 24 : 400, 8, 4);
    g.fill();
  }
  paint(fit(t.storyCall, PLAIN, COLUMN, 42, 28, 2), PLAIN, INK, M, CALL_Y);
}

export const FOUND_FILE = 'wrapped-audio-twin-found.jpg';
export type FoundMessages = Pick<Messages, 'found'>;

/**
 * "I found my Audio Twin": a 9:16 picture to share after connecting, built like the search poster. The two of you as
 * one body in the aura, then the music both share as a ranked list and the odds of a coincidence. No name, no place,
 * nothing about either person beyond what they listen to.
 */
export async function makeFoundPoster(t: FoundMessages, music: { artists: string[]; song: { title: string; artist: string | null } | null }, odds: string): Promise<Blob | null> {
  const card = await drawCard('match', { cells: discCells(), hole: 30, blend: 12 });
  if (!card) return null;
  const { out, g, fit, paint, setFont, color } = card;
  const title = fit(t.found.title, DISPLAY, COLUMN, 72, 44, 3);
  let y = paint(title, DISPLAY, color, M, AURA + 60 + title.size * 0.8, 1.06);

  // The shared music as the ranked list of a summary: the number in the story colour, the name in white.
  const rows = [...music.artists, ...(music.song ? [music.song.title] : [])].slice(0, 4);
  if (rows.length) {
    setFont(LABEL, 29);
    g.fillStyle = DIM;
    g.textAlign = 'left';
    g.fillText(t.found.music, M, y + 40);
    y += 62;
    // The rows share what is left above the odds, so nothing can run into the lines below.
    const rowHeight = Math.min(84, (ODDS_Y - 50 - y) / rows.length), size = Math.round(rowHeight * 0.7), indent = Math.round(size * 1.5);
    rows.forEach((row, i) => {
      const base = y + i * rowHeight + size;
      paint({ size, lines: [String(i + 1)] }, DISPLAY, color, M, base);
      paint(fit(row, DISPLAY, COLUMN - indent, size, Math.round(size * 0.6), 1), DISPLAY, INK, M + indent, base);
    });
  }
  paint(fit(odds, PLAIN, COLUMN, 36, 24, 1), PLAIN, color, M, ODDS_Y);
  paint(fit(t.found.call, PLAIN, COLUMN, 42, 28, 1), PLAIN, INK, M, CALL_Y);
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
}
