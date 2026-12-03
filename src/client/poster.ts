// The search poster: a 9:16 picture for stories, so that the twin can come across the search.
// With the twin's clues (what Wrapped showed about them) the twin can recognise themselves while scrolling. The second
// connection artist is always a blank: only the real twin knows it. Without clues it is the same for everyone.
// Nothing about the poster's owner (their card, contact, email, key) ever ends up in its pixels.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { createField } from './field.ts';
import type { FieldTarget } from './field.ts';
import { PUBLIC_HOST } from './invite.ts';
import { fitText } from './poster-fit.ts';
import type { Fitted } from './poster-fit.ts';
import { hasClues, posterClues } from './poster-text.ts';
import type { PosterClaim, PosterClues, PosterTexts } from './poster-text.ts';

const W = 1080, H = 1920;
export const POSTER_SIZE = { width: W, height: H } as const;
export const POSTER_FILE = 'wrapped-audio-twin.jpg';

const LIME = '#d2f66a', INK = '#eef2e2', DIM = 'rgb(238 242 226 / 0.72)';

export type PosterMessages = Pick<Messages, 'posterTitle' | 'posterCall' | 'storyTitle' | 'storyCall'> & PosterTexts;
export interface PosterOptions {
  /** The claim to describe the twin with. Without it (or with nothing in it) the poster carries no clues. */
  claim?: PosterClaim | null;
  locale?: Locale;
}

interface Style { family: 'Anybody' | 'Figtree'; weight: number; wide: boolean }
const DISPLAY: Style = { family: 'Anybody', weight: 800, wide: true };
const PLAIN: Style = { family: 'Anybody', weight: 700, wide: false };
const LABEL: Style = { family: 'Figtree', weight: 600, wide: false };

/** Renders the poster, or null where the 2D canvas is unavailable. Without WebGL2 a plain glow stands in for the globe. */
export async function makePoster(t: PosterMessages, { claim, locale = 'en' }: PosterOptions = {}): Promise<Blob | null> {
  const clues = claim ? posterClues(claim, t, locale) : null;
  const story = clues !== null && hasClues(clues);
  // Where the globe sits and how much room the text has: with clues the globe is smaller and the text fills the opening.
  const globe = story ? { x: W / 2, y: 640, r: 142 } : { x: W / 2, y: 930, r: 230 };
  const opening = story ? { x: W / 2, y: 975, rx: 520, ry: 905 } : { x: W / 2, y: 965, rx: 470, ry: 760 };

  const drawn = await drawScene(
    { gx: globe.x, gy: globe.y, gr: globe.r, halo: 1, lon: 10, lat: 30, aS: 0, ox: opening.x, oy: opening.y, orx: opening.rx, ory: opening.ry, lw: 330 },
    globe,
  );
  if (!drawn) return null;
  const { out, g, fit, paint, setFont } = drawn;

  if (!story || !clues) {
    paint(fit(t.posterTitle, DISPLAY, 680, 74, 48, 3), DISPLAY, LIME, 410);
    paint(fit(t.posterCall, PLAIN, 650, 42, 30, 3), PLAIN, INK, 1425);
    paint(fit(PUBLIC_HOST, DISPLAY, 640, 38, 28, 1), DISPLAY, LIME, 1585);
  } else {
    paintStory(t, clues, { g, fit, paint, setFont });
  }
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92)); // JPEG: the grain makes a PNG almost 3 MB
}

/**
 * The picture behind a poster: the field still-rendered with `target` (like a picture from Wrapped), or a plain glow
 * around `glow` without WebGL2. Returns the canvas with text helpers, or null without a 2D canvas.
 */
async function drawScene(target: FieldTarget, glow: { x: number; y: number; r: number }): Promise<(Painter & { out: HTMLCanvasElement }) | null> {
  const scene = document.createElement('canvas');
  scene.width = W;
  scene.height = H;
  const field = createField(scene, { still: true });
  if (field.ok) {
    await field.loaded;
    field.set({ ...target, snap: true });
    field.frame(0);
  }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  if (!g) { field.destroy(); return null; }
  if (field.ok) {
    g.drawImage(scene, 0, 0);
  } else {
    g.fillStyle = '#0b0e08';
    g.fillRect(0, 0, W, H);
    const light = g.createRadialGradient(glow.x - glow.r * 0.26, glow.y - 55, 15, glow.x, glow.y, glow.r * 1.6);
    light.addColorStop(0, '#e8fd77'); light.addColorStop(0.39, '#5e9825'); light.addColorStop(0.62, '#263918'); light.addColorStop(1, '#0b0e08');
    g.fillStyle = light;
    g.fillRect(0, glow.y - glow.r * 2, W, glow.r * 4);
  }
  field.destroy();
  await Promise.all([document.fonts.load('800 64px Anybody'), document.fonts.load('700 30px Anybody'), document.fonts.load('600 30px Figtree')]);

  const setFont = (style: Style, size: number): void => {
    g.font = `${style.weight} ${size}px ${style.family}, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = style.wide ? 'extra-expanded' : 'normal';
  };
  const measure = (style: Style) => (str: string, size: number): number => { setFont(style, size); return g.measureText(str).width; };
  const fit = (str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted => fitText(str, measure(style), { maxWidth, maxSize, minSize, maxLines });
  /** Draws centred lines from `y` (the first baseline) and returns the y below the last one. */
  const paint = ({ size, lines }: Fitted, style: Style, color: string, y: number, lineHeight = 1.14): number => {
    setFont(style, size);
    g.fillStyle = color;
    g.textAlign = 'center';
    lines.forEach((line, i) => g.fillText(line, W / 2, y + i * size * lineHeight));
    return y + lines.length * size * lineHeight;
  };
  return { out, g, fit, paint, setFont };
}

interface Painter {
  g: CanvasRenderingContext2D;
  fit(str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted;
  paint(fitted: Fitted, style: Style, color: string, y: number, lineHeight?: number): number;
  setFont(style: Style, size: number): void;
}

const TITLE_TOP = 262, CLUES_TOP = 850, CLUES_BOTTOM = 1575, CALL_Y = 1640, HOST_Y = 1740, COLUMN = 800;

/** The poster with the twin's clues: headline, the globe, the facts as a Wrapped card, the hop with its blank, call and address. */
function paintStory(t: PosterMessages, clues: PosterClues, { g, fit, paint, setFont }: Painter): void {
  paint(fit(t.storyTitle, DISPLAY, 700, 70, 46, 3), DISPLAY, LIME, TITLE_TOP, 1.1);

  // Everything the clues need is laid out first; when it does not fit between globe and call, all sizes shrink together.
  interface Laid { label: string; labelSize: number; value: Fitted }
  const layout = (scale: number): { rows: Laid[]; hop: Fitted | null; height: number } => {
    const labelSize = Math.round(27 * scale);
    const rows = clues.rows.map((row) => ({ label: row.label, labelSize, value: fit(row.value, DISPLAY, COLUMN, Math.round(52 * scale), Math.round(32 * scale), 2) }));
    const hop = clues.hop ? fit(clues.hop, PLAIN, COLUMN, Math.round(46 * scale), Math.round(30 * scale), 3) : null;
    let height = 0;
    for (const row of rows) height += row.labelSize * 1.3 + row.value.lines.length * row.value.size * 1.12 + 26 * scale;
    if (hop) height += 30 * scale + hop.lines.length * hop.size * 1.2 + 46 * scale;
    return { rows, hop, height };
  };
  let scale = 1, laid = layout(scale);
  while (laid.height > CLUES_BOTTOM - CLUES_TOP && scale > 0.6) laid = layout((scale -= 0.04));
  const s = scale;

  let y = CLUES_TOP + Math.max(0, (CLUES_BOTTOM - CLUES_TOP - laid.height) / 2);
  for (const row of laid.rows) {
    y += row.labelSize;
    setFont(LABEL, row.labelSize);
    g.fillStyle = DIM;
    g.textAlign = 'center';
    g.fillText(row.label, W / 2, y);
    y += row.labelSize * 0.3 + row.value.size * 0.92;
    y = paint(row.value, DISPLAY, LIME, y, 1.12) - row.value.size * 0.92 + 26 * s;
  }
  if (laid.hop) {
    y += 30 * s + laid.hop.size * 0.9;
    const below = paint(laid.hop, PLAIN, INK, y, 1.2);
    // The blank: the second artist, left for the real twin to fill in.
    g.fillStyle = LIME;
    g.beginPath();
    g.roundRect(W / 2 - 200, below - laid.hop.size * 0.2 + 6, 400, 7, 3.5);
    g.fill();
  }

  paint(fit(t.storyCall, PLAIN, 760, 38, 28, 2), PLAIN, INK, CALL_Y);
  paint(fit(PUBLIC_HOST, DISPLAY, 640, 38, 28, 1), DISPLAY, LIME, HOST_Y);
}

export const FOUND_FILE = 'wrapped-audio-twin-found.jpg';
export type FoundMessages = Pick<Messages, 'found'>;

/**
 * "I found my Audio Twin": a 9:16 picture to share after connecting. The two cells merged, the music both share and
 * the odds of a coincidence. No name, no place, nothing about either person beyond what they listen to.
 */
export async function makeFoundPoster(t: FoundMessages, music: { artists: string[]; song: { title: string; artist: string | null } | null }, odds: string): Promise<Blob | null> {
  const cells = { x: W / 2, y: 640, r: 150 };
  const drawn = await drawScene(
    // The globe stays below the picture; only the merged cells glow in the opening.
    { gx: W / 2, gy: H * 3, gr: 10, cx: cells.x, cy: cells.y, cr: cells.r, cshow: 1, sep: 0.5, twin: 1, heat: 1, warm: 1, ox: W / 2, oy: 980, orx: 520, ory: 900, lw: 330 },
    cells,
  );
  if (!drawn) return null;
  const { out, g, fit, paint, setFont } = drawn;
  paint(fit(t.found.title, DISPLAY, 760, 74, 46, 3), DISPLAY, LIME, 250, 1.1);

  // Fixed rows between the cells and the call, so nothing can run into the lines below.
  const rows = [...music.artists, ...(music.song ? [music.song.title] : [])].slice(0, 4);
  if (rows.length) {
    setFont(LABEL, 30);
    g.fillStyle = DIM;
    g.textAlign = 'center';
    g.fillText(t.found.music, W / 2, 1010);
    rows.forEach((row, i) => paint(fit(row, DISPLAY, 820, 58, 34, 1), DISPLAY, LIME, 1100 + i * 92, 1));
  }
  paint(fit(odds, PLAIN, 820, 32, 24, 1), PLAIN, INK, 1520);
  paint(fit(t.found.call, PLAIN, 760, 38, 28, 2), PLAIN, INK, 1640);
  paint(fit(PUBLIC_HOST, DISPLAY, 640, 38, 28, 1), DISPLAY, LIME, 1740);
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
}
