// The search poster: a 9:16 picture for stories, so that the twin can come across the search. It is a card to collect,
// as the artist cards of Wrapped are: the mark in a disc of heat, a strip of foil down the right edge, what the card
// is about in tall type, the facts as a row of figures, and the mark and the address in the bottom row.
// With the twin's clues (what Wrapped showed about them) the twin can recognise themselves while scrolling. The second
// connection artist is always a blank: only the real twin knows it. Without clues it is the same for everyone.
// Every card with clues has a look of its own (colours, heat, sparkles), picked from what it says.
// Nothing about the poster's owner (their card, contact, email, key) ever ends up in its pixels.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { createField } from './field.ts';
import type { FieldTarget } from './field.ts';
import { LIME, MARK, auraAt, discCells, inkOf, seedOf, textOf } from './scenes.ts';
import { PUBLIC_HOST } from './invite.ts';
import { fitText, wrap } from './poster-fit.ts';
import { FAR_LINE, layoutFar } from './poster-far.ts';
import type { Fitted } from './poster-fit.ts';
import { hasClues, posterClues } from './poster-text.ts';
import type { PosterClaim, PosterClues, PosterTexts } from './poster-text.ts';
import type { WrapName } from './wrap.ts';

const W = 1080, H = 1920;
export const POSTER_SIZE = { width: W, height: H } as const;
export const POSTER_FILE = 'wrapped-audio-twin.jpg';

// The margin, the mark in the bottom row, the foil strip, and the column of text next to the strip.
const M = 68, BADGE = Math.round(W * 0.093), COLUMN = W - 2 * M, GAP = 40;
const STRIP = { wide: 122, narrow: 86, top: 92, step: 470, bottom: 1612 };
const BODY = COLUMN - STRIP.wide - 34;
// The disc with the mark, and where the text below it starts and ends.
const DISC = { x: M + BODY / 2, y: 548, r: 292 };
const BODY_TOP = DISC.y + DISC.r + 52, CLUES_BOTTOM = 1612, ODDS_Y = 1622, CALL_Y = 1700;
const INK = '#ffffff', DIM = '#b3b3b3', STAGE = '#1f1f1f', ICE = '#ccfcfc';
/** The looks of the heat a card can have: the ones that fill a disc. The first is that of a card without clues. */
const HEATS: readonly WrapName[] = ['violetRibbons', 'ribbons', 'rainbow'];

export type PosterMessages = Pick<Messages, 'posterTitle' | 'posterCall' | 'storyTitle' | 'storyCall' | 'storyWanted'> & PosterTexts;
export interface PosterOptions {
  /** The claim to describe the twin with. Without it (or with nothing in it) the poster carries no clues. */
  claim?: PosterClaim | null;
  locale?: Locale;
  /** Which of its looks the card wears: 0 is the one picked from what it says, every step up is the next one. */
  look?: number;
}

interface Style { family: 'Anybody' | 'Figtree'; weight: number; stretch: CanvasFontStretch; slant?: boolean; caps?: boolean }
const DISPLAY: Style = { family: 'Anybody', weight: 800, stretch: 'extra-expanded' };
const PLAIN: Style = { family: 'Anybody', weight: 700, stretch: 'normal' };
const LABEL: Style = { family: 'Figtree', weight: 500, stretch: 'normal' };
/** The poster voice of the brand book: tall, narrow and leaning, in capitals. */
const TALL: Style = { family: 'Anybody', weight: 800, stretch: 'extra-condensed', slant: true, caps: true };
/** Small capitals, set wide: the labels above the figures. */
const CAPS: Style = { family: 'Anybody', weight: 700, stretch: 'expanded', caps: true };

/** The chrome mark as a picture: the same file family as the one in the page's top row (public/brand/). */
async function markImage(): Promise<HTMLImageElement | null> {
  const img = new Image();
  img.src = '/brand/mark-badge.png';
  try { await img.decode(); return img; } catch { return null; }
}

/** The mark in one flat colour: how it is stamped on the foil strip. */
async function stampImage(color: string): Promise<HTMLImageElement | null> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 416 346" width="416" height="346"><defs>`
    + `<filter id="g" x="-12%" y="-12%" width="124%" height="124%"><feGaussianBlur stdDeviation="19"/><feColorMatrix type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 26 -11"/></filter>`
    + `<mask id="m" maskUnits="userSpaceOnUse" x="0" y="0" width="416" height="346"><g filter="url(#g)" fill="white">`
    + MARK.map((c) => `<circle cx="${c.x + 207}" cy="${c.y + 175}" r="${c.r}"/>`).join('')
    + `</g><circle cx="207" cy="175" r="22" fill="black"/></mask></defs><rect width="416" height="346" fill="${color}" mask="url(#m)"/></svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml,${encodeURIComponent(svg)}`;
  try { await img.decode(); return img; } catch { return null; }
}

/** Renders the poster, or null where the 2D canvas is unavailable. Without WebGL2 a plain glow stands in for the heat. */
export async function makePoster(t: PosterMessages, { claim, locale = 'en', look = 0 }: PosterOptions = {}): Promise<Blob | null> {
  const clues = claim ? posterClues(claim, t, locale) : null;
  const story = clues !== null && hasClues(clues);
  // The look is picked from what the card says, so the same card looks the same on every device.
  const card = await drawCard(story && clues ? [...clues.rows.map((row) => row.value), clues.hop ?? ''].join('|') : '', { cells: MARK }, locale, t.storyWanted, look);
  if (!card) return null;
  const { out, fit, paint, color } = card;

  if (!story || !clues) {
    // No clues: the one sentence takes the lower half, in the poster voice.
    const title = fit(t.posterTitle, TALL, BODY, 196, 110, 3), height = title.lines.length * title.size * 0.9;
    paint(title, TALL, color, M, BODY_TOP + Math.max(0, (CLUES_BOTTOM - BODY_TOP - height) / 2) + title.size * 0.8, 0.9);
    paint(fit(t.posterCall, PLAIN, COLUMN, 42, 28, 1), PLAIN, INK, M, CALL_Y);
  } else {
    paintStory(t, clues, card);
  }
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92)); // JPEG: the grain makes a PNG almost 3 MB
}

/** A small generator of numbers from 0 to 1, the same for the same seed. */
function dice(seed: number): () => number {
  let state = seed + 1;
  return () => { state = (state * 16807) % 2147483647; return state / 2147483647; };
}

/** A sparkle with four points, as on the artist cards of Wrapped. */
function sparkle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  g.save();
  g.globalAlpha = alpha;
  g.fillStyle = color;
  g.shadowColor = color;
  g.shadowBlur = r * 0.5;
  g.beginPath();
  g.moveTo(x, y - r);
  for (const [px, py] of [[0.62, 0], [0, 1], [-0.62, 0], [0, -1]] as const) g.quadraticCurveTo(x, y, x + px * r, y + py * r);
  g.fill();
  g.restore();
}

/** The outline of the foil strip: wide where the mark sits, narrower below, with a soft step between the two. */
function stripPath(g: CanvasRenderingContext2D, dx = 0): void {
  const right = W - M + dx, left = right - STRIP.wide, inner = right - STRIP.narrow, top = STRIP.top + dx, step = STRIP.step + dx, bottom = STRIP.bottom + dx, r = 30;
  g.beginPath();
  g.moveTo(left + r, top);
  g.arcTo(right, top, right, bottom, r);
  g.arcTo(right, bottom, inner, bottom, r);
  g.arcTo(inner, bottom, inner, step, r);
  g.arcTo(inner, step, left, step, 22);
  g.arcTo(left, step, left, top, r);
  g.arcTo(left, top, right, top, r);
  g.closePath();
}

/**
 * The ground of a share card: the stage, the disc with `cells` in their heat (the field as a still, or a plain glow
 * without WebGL2), the foil strip with the mark and the name, sparkles, and the bottom row with the mark and the
 * address. `seed` picks the look; the empty seed is the look every card without clues shares. Returns the canvas with
 * text helpers, or null without a 2D canvas.
 */
async function drawCard(seed: string, cells: Pick<FieldTarget, 'cells' | 'hole' | 'blend'>, locale: Locale, wanted: string, look = 0): Promise<(Painter & { out: HTMLCanvasElement }) | null> {
  // Six on: the next colour pair and another heat, so every step is a card that looks different. Fifteen looks in all.
  const n = (seed ? seedOf(seed) : 0) + look * 6, pair = seed || look ? auraAt(n) : (['#a1a2f7', '#f7948b'] as const);
  const color = textOf(pair), roll = dice(n);
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  if (!g) return null;
  g.fillStyle = STAGE;
  g.fillRect(0, 0, W, H);
  // Light behind the disc and at the foot of the card. Never lime: as a haze it turns olive.
  const second = pair.find((hex) => hex !== color && hex !== LIME) ?? ICE;
  for (const [hex, x, y, radius] of [[color, DISC.x - 100, DISC.y - 40, 940], [second, W - 60, 1560, 700]] as const) {
    const glow = g.createRadialGradient(x, y, 0, x, y, radius);
    glow.addColorStop(0, `${hex}4d`); glow.addColorStop(1, `${hex}00`);
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);
  }

  // The disc: the cells in a picture of their own, seen through a round window.
  const size = DISC.r * 2, scene = document.createElement('canvas');
  scene.width = size;
  scene.height = size;
  const field = createField(scene, { still: true });
  if (field.ok) {
    field.set({ cx: DISC.r, cy: DISC.r, cs: (size * 0.66) / 416, cshow: 1, ...cells, ink: inkOf(color), rings: 0, heat: 1, wrap: HEATS[Math.floor(n / 5) % HEATS.length] ?? 'ribbons', hush: 0, snap: true });
    field.frame(0);
  }
  g.save();
  g.beginPath();
  g.arc(DISC.x, DISC.y, DISC.r, 0, Math.PI * 2);
  g.clip();
  if (field.ok) {
    g.drawImage(scene, DISC.x - DISC.r, DISC.y - DISC.r);
  } else {
    const glow = g.createRadialGradient(DISC.x, DISC.y, 20, DISC.x, DISC.y, DISC.r);
    glow.addColorStop(0, color); glow.addColorStop(0.5, '#3b3470'); glow.addColorStop(1, STAGE);
    g.fillStyle = glow;
    g.fillRect(DISC.x - DISC.r, DISC.y - DISC.r, size, size);
  }
  g.restore();
  field.destroy();
  const foil = (x0: number, y0: number, x1: number, y1: number): CanvasGradient => {
    const fill = g.createLinearGradient(x0, y0, x1, y1);
    [pair[0], ICE, pair[1], pair[0], '#ffffff', pair[1], ICE, pair[0]].forEach((hex, i, all) => fill.addColorStop(i / (all.length - 1), hex));
    return fill;
  };
  g.lineWidth = 10;
  g.strokeStyle = foil(DISC.x - DISC.r, DISC.y - DISC.r, DISC.x + DISC.r, DISC.y + DISC.r);
  g.beginPath();
  g.arc(DISC.x, DISC.y, DISC.r, 0, Math.PI * 2);
  g.stroke();

  const [badge, stamp] = await Promise.all([markImage(), stampImage(STAGE), document.fonts.load('800 64px Anybody'), document.fonts.load('700 30px Anybody'), document.fonts.load('500 30px Figtree')]);
  const setFont = (style: Style, size: number): void => {
    g.font = `${style.slant ? 'oblique ' : ''}${style.weight} ${size}px ${style.family}, sans-serif`;
    g.fontStretch = style.stretch;
    g.letterSpacing = style === CAPS ? `${Math.round(size * 0.08)}px` : '0px';
  };
  const said = (str: string, style: Style): string => (style.caps ? str.toLocaleUpperCase(locale) : str);
  const measure = (style: Style) => (str: string, size: number): number => { setFont(style, size); return g.measureText(said(str, style)).width; };
  /** Fits, then evens out the lines: no last line with a single word under a full one. */
  const fit = (str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted => {
    const fitted = fitText(str, measure(style), { maxWidth, maxSize, minSize, maxLines });
    if (fitted.lines.length < 2 || fitted.lines.some((line) => line.endsWith('…'))) return fitted;
    let lines = fitted.lines;
    for (let width = maxWidth - 24; width > maxWidth * 0.5; width -= 24) {
      const narrower = wrap(fitted.lines.join(' '), fitted.size, width, measure(style));
      if (narrower.length > fitted.lines.length || narrower.some((line) => measure(style)(line, fitted.size) > maxWidth)) break;
      lines = narrower;
    }
    return { size: fitted.size, lines };
  };
  /** Draws lines from `y` (the first baseline), flush left at `x`, and returns the y below the last one. */
  const paint = ({ size, lines }: Fitted, style: Style, ink: string, x: number, y: number, lineHeight = 1.14): number => {
    setFont(style, size);
    g.fillStyle = ink;
    g.textAlign = 'left';
    lines.forEach((line, i) => g.fillText(said(line, style), x, y + i * size * lineHeight));
    return y + lines.length * size * lineHeight;
  };

  // The foil strip: two more cards peek out behind it, as in a pack.
  g.fillStyle = foil(W - M - STRIP.wide, STRIP.bottom, W - M, STRIP.top);
  for (const [dx, alpha] of [[28, 0.32], [14, 0.62]] as const) {
    g.globalAlpha = alpha;
    stripPath(g, dx);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = foil(W - M - STRIP.wide, STRIP.top, W - M, STRIP.bottom);
  stripPath(g);
  g.fill();
  // The sheen of the foil, and its grain.
  g.save();
  stripPath(g);
  g.clip();
  for (let i = 0; i < 5; i++) {
    const y = STRIP.top + roll() * (STRIP.bottom - STRIP.top), band = g.createLinearGradient(0, y - 90, 0, y + 90);
    band.addColorStop(0, '#ffffff00'); band.addColorStop(0.5, '#ffffff8c'); band.addColorStop(1, '#ffffff00');
    g.fillStyle = band;
    g.save();
    g.translate(W - M - STRIP.wide / 2, y);
    g.rotate(-0.42);
    g.fillRect(-STRIP.wide * 1.5, -90, STRIP.wide * 3, 180);
    g.restore();
  }
  g.fillStyle = '#1f1f1f38';
  for (let i = 0; i < 900; i++) g.fillRect(W - M - STRIP.wide + roll() * STRIP.wide, STRIP.top + roll() * (STRIP.bottom - STRIP.top), 2, 2);
  g.restore();
  // On the strip: the mark, the name down its length, and the year at its foot.
  const stampWidth = 84, stampHeight = Math.round(stampWidth * 346 / 416);
  if (stamp) g.drawImage(stamp, W - M - STRIP.wide / 2 - stampWidth / 2, STRIP.top + 34, stampWidth, stampHeight);
  g.save();
  g.translate(W - M - STRIP.narrow / 2, STRIP.top + 34 + stampHeight + 40);
  g.rotate(Math.PI / 2);
  setFont(TALL, 64);
  g.fillStyle = STAGE;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  g.fillText('AUDIO TWIN', 0, 2);
  g.restore();
  g.save();
  g.translate(W - M - STRIP.narrow / 2, STRIP.bottom - 40);
  g.rotate(Math.PI / 2);
  setFont(CAPS, 26);
  g.fillStyle = STAGE;
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  g.fillText('2026', 0, 2);
  g.restore();
  // Half way down, small: what the card is.
  g.save();
  g.translate(W - M - STRIP.narrow / 2, (STRIP.step + STRIP.bottom) / 2);
  g.rotate(Math.PI / 2);
  setFont(CAPS, 26);
  g.fillStyle = STAGE;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(wanted.toLocaleUpperCase(locale), 0, 2);
  g.restore();
  g.textBaseline = 'alphabetic';

  // Sparkles around the disc and down the card, a different handful on every card.
  const spots: readonly (readonly [number, number])[] = [[DISC.x - DISC.r + 26, DISC.y - DISC.r + 70], [DISC.x + DISC.r - 30, DISC.y + DISC.r - 96], [DISC.x + DISC.r + 6, DISC.y - 150], [M + 24, BODY_TOP - 20], [BODY + M - 40, 1180]];
  spots.forEach(([x, y], i) => sparkle(g, x + (roll() - 0.5) * 70, y + (roll() - 0.5) * 70, 18 + roll() * 34, i % 2 ? color : INK, 0.55 + roll() * 0.45));

  // The bottom row: the mark on the left, the address on the right.
  const badgeHeight = Math.round(BADGE * 346 / 416);
  if (badge) g.drawImage(badge, M, H - M - badgeHeight, BADGE, badgeHeight);
  const host = fit(PUBLIC_HOST.toUpperCase(), DISPLAY, COLUMN - BADGE - GAP, 36, 24, 1);
  setFont(DISPLAY, host.size);
  g.fillStyle = color;
  g.textAlign = 'right';
  g.fillText(host.lines[0] ?? '', W - M, H - M - badgeHeight / 2 + host.size * 0.36);
  return { out, g, fit, paint, setFont, measure, color };
}

export interface Painter {
  g: CanvasRenderingContext2D;
  fit(str: string, style: Style, maxWidth: number, maxSize: number, minSize: number, maxLines: number): Fitted;
  paint(fitted: Fitted, style: Style, color: string, x: number, y: number, lineHeight?: number): number;
  setFont(style: Style, size: number): void;
  measure(style: Style): (str: string, size: number) => number;
  /** The colour of the card: what its values are written in. */
  color: string;
}

/**
 * The card with the twin's clues: what it is at the top, the first fact in tall type as an artist's name stands on a
 * card of Wrapped, the other facts as a row of figures under a line, the hop with its blank, the call.
 */
export function paintStory(t: PosterMessages, clues: PosterClues, { g, fit, paint, setFont, measure, color }: Painter): void {
  paint(fit(t.storyTitle, DISPLAY, BODY, 44, 30, 2), DISPLAY, INK, M, 150, 1.1);

  const [lead, ...rest] = clues.rows;
  const lines: (typeof rest)[] = [];
  for (let i = 0; i < rest.length; i += 2) lines.push(rest.slice(i, i + 2));

  // Everything is laid out first; when it does not fit between the disc and the call, all sizes shrink together.
  interface Slot { label: Fitted; value: Fitted; x: number }
  const layout = (scale: number) => {
    const labelSize = Math.round(26 * scale), half = (BODY - GAP) / 2;
    const head = lead ? fit(lead.value, TALL, BODY, Math.round(184 * scale), Math.round(84 * scale), 2) : null;
    const headHeight = head ? 34 * scale * 1.7 + head.lines.length * head.size * 0.9 + 26 * scale : 0;
    const rows = lines.map((line) => {
      const slots: Slot[] = line.map((row, i) => ({ // a label longer than its half of the row (Turkish "Genelde dinleme zamanı") shrinks to fit, or it ran into the label beside it
        label: fit(row.label, CAPS, half, labelSize, Math.round(labelSize * 0.6), 1), x: M + i * (half + GAP), value: fit(row.value, TALL, half, Math.round(88 * scale), Math.round(44 * scale), 1) }));
      return { slots, height: labelSize * 1.9 + Math.max(...slots.map((slot) => slot.value.size)) * 0.92 + 30 * scale };
    });
    const hop = clues.hop ? fit(clues.hop, PLAIN, BODY, Math.round(42 * scale), Math.round(28 * scale), 2) : null;
    const height = headHeight + (rows.length ? 34 * scale : 0) + rows.reduce((sum, row) => sum + row.height, 0) + (hop ? 14 * scale + hop.lines.length * hop.size * 1.2 + 44 : 0);
    return { head, headHeight, rows, labelSize, hop, height };
  };
  // A card with few facts says them larger.
  let scale = 1.32, laid = layout(scale);
  while (laid.height > CLUES_BOTTOM - BODY_TOP && scale > 0.6) laid = layout((scale -= 0.04));

  let y = BODY_TOP + Math.max(0, (CLUES_BOTTOM - BODY_TOP - laid.height) / 2);
  if (lead && laid.head) {
    setFont(LABEL, Math.round(34 * scale));
    g.fillStyle = DIM;
    g.textAlign = 'left';
    g.fillText(lead.label, M, y + 34 * scale);
    paint(laid.head, TALL, color, M, y + 34 * scale * 1.7 + laid.head.size * 0.78, 0.9);
    y += laid.headHeight;
  }
  if (laid.rows.length) {
    // The line under the name, as on a card to collect.
    g.fillStyle = '#ffffff59';
    g.fillRect(M, y, BODY, 3);
    y += 34 * scale;
  }
  for (const row of laid.rows) {
    for (const slot of row.slots) {
      paint(slot.label, CAPS, DIM, slot.x, y + laid.labelSize);
      paint(slot.value, TALL, INK, slot.x, y + laid.labelSize * 1.9 + slot.value.size * 0.78);
    }
    y += row.height;
  }
  if (laid.hop) {
    const hop = laid.hop, below = paint(hop, PLAIN, INK, M, y + 14 * scale + hop.size * 0.9, 1.2);
    // The blank: the second artist, left for the real twin to fill in. It follows the words where there is room.
    const last = measure(PLAIN)(hop.lines[hop.lines.length - 1] ?? '', hop.size), inline = last + 24 + 220 <= BODY;
    g.fillStyle = color;
    g.beginPath();
    g.roundRect(inline ? M + last + 24 : M, inline ? below - hop.size * 1.2 + 2 : below - hop.size * 0.2 + 12, inline ? BODY - last - 24 : 400, 8, 4);
    g.fill();
  }
  // Without a hop there is no blank to fill in: the card then asks for the other card.
  paint(fit(clues.hop ? t.storyCall : t.posterCall, PLAIN, COLUMN, 42, 28, 1), PLAIN, INK, M, CALL_Y);
}

export const FOUND_FILE = 'wrapped-audio-twin-found.jpg';
export type FoundMessages = Pick<Messages, 'found' | 'storyFound'>;

/**
 * "I found my Audio Twin": a 9:16 picture to share after connecting, built like the search poster. The two of you as
 * one body in the disc, then the music both share as a ranked list and the odds of a coincidence. No name, no place,
 * nothing about either person beyond what they listen to.
 */
export async function makeFoundPoster(t: FoundMessages, music: { artists: string[]; song: { title: string; artist: string | null } | null }, odds: string, locale: Locale = 'en'): Promise<Blob | null> {
  const rows = [...music.artists, ...(music.song ? [music.song.title] : [])].slice(0, 4);
  const card = await drawCard(`found|${rows.join('|')}`, { cells: discCells(), hole: 30, blend: 12 }, locale, t.storyFound);
  if (!card) return null;
  const { out, g, fit, paint, setFont, color } = card;
  const title = fit(t.found.title, TALL, BODY, 150, 90, 2);
  let y = paint(title, TALL, color, M, BODY_TOP + title.size * 0.8, 0.9) + 10;

  // The shared music as the ranked list of a summary: the number in the card's colour, the name in white.
  if (rows.length) {
    setFont(LABEL, 29);
    g.fillStyle = DIM;
    g.textAlign = 'left';
    g.fillText(t.found.music, M, y + 30);
    y += 54;
    // The rows share what is left above the odds, so nothing can run into the lines below.
    const rowHeight = Math.min(84, (ODDS_Y - 50 - y) / rows.length), size = Math.round(rowHeight * 0.7), indent = Math.round(size * 1.5);
    rows.forEach((row, i) => {
      const base = y + i * rowHeight + size;
      paint({ size, lines: [String(i + 1)] }, DISPLAY, color, M, base);
      paint(fit(row, DISPLAY, BODY - indent, size, Math.round(size * 0.6), 1), DISPLAY, INK, M + indent, base);
    });
  }
  paint(fit(odds, PLAIN, BODY, 36, 24, 1), PLAIN, color, M, ODDS_Y);
  paint(fit(t.found.call, PLAIN, COLUMN, 42, 28, 1), PLAIN, INK, M, CALL_Y);
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
}

export const FAR_FILE = 'wrapped-audio-twin-distance.jpg';
export type FarMessages = Pick<Messages, 'farPoster' | 'farCall'>;

/**
 * "My Audio Twin lives 4,300 km away. How far is yours?": a 9:16 picture built like the search poster, for someone whose
 * twin has not been found. The one sentence in tall type, the question under it, and, only if the person chose to,
 * the two places above. The distance is already rounded; nothing else about the card goes into the picture. The question
 * is the call: there is no second line at the foot, which a place line and a long language used to run into.
 */
export async function makeFarPoster(t: FarMessages, far: { km: string; rough: boolean }, places: string | null, locale: Locale = 'en'): Promise<Blob | null> {
  const card = await drawCard(`far|${far.km}|${far.rough}`, { cells: MARK }, locale, 'km', 0);
  if (!card) return null;
  const { out, fit, paint, color } = card;
  const style = { places: PLAIN, title: TALL, call: DISPLAY } as const;
  const laid = layoutFar((block, text, maxSize, minSize, maxLines) => fit(text, style[block], BODY, maxSize, minSize, maxLines), { title: t.farPoster(far.km, far.rough), call: t.farCall, places }, BODY_TOP, CLUES_BOTTOM);
  if (laid.places) paint(laid.places.fitted, PLAIN, DIM, M, laid.places.y, FAR_LINE.places);
  paint(laid.title.fitted, TALL, color, M, laid.title.y, FAR_LINE.title);
  paint(laid.call.fitted, DISPLAY, INK, M, laid.call.y, FAR_LINE.call);
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92));
}
