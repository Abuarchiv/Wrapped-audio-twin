// What the field shows in each view: where the eight cells of the mark go, in which colour, and which of the three
// looks of Wrapped the picture has (sound rings, echo bands in the corners, streaks of light).
// Pure geometry: a viewport in, target values out.
import type { Cell, FieldTarget, Rgb } from './field.ts';

export interface Viewport { W: number; H: number }

/** The four story colours (brand book, chapter 07). A screen speaks in exactly one of them. */
export const STORIES = ['you', 'twin', 'proof', 'match'] as const;
export type Story = (typeof STORIES)[number];
const rgb = (hex: string): Rgb => [0, 2, 4].map((i) => parseInt(hex.slice(i + 1, i + 3), 16) / 255) as unknown as Rgb;
// "You" speaks in lavender blue, as the opening stories of Wrapped do. Lime is left to the rings: as a colour for
// type or for the mark it reads as neon.
export const STORY_HEX: Record<Story, string> = { you: '#a1a2f7', twin: '#f7948b', proof: '#b4ccfc', match: '#ccfcfc' };
export const STORY_INK: Record<Story, Rgb> = { you: rgb(STORY_HEX.you), twin: rgb(STORY_HEX.twin), proof: rgb(STORY_HEX.proof), match: rgb(STORY_HEX.match) };
/** The role colours, in pairs: each person, and each card, gets one pair as their own aura. */
const AURAS: readonly (readonly [string, string])[] = [['#f7948b', '#a1a2f7'], ['#a1a2f7', '#cded74'], ['#ccfcfc', '#f7948b'], ['#b4ccfc', '#f7948b'], ['#cded74', '#a1a2f7']];
/** A number from a text, the same on every device: what a card's own look is picked with. */
export const seedOf = (text: string): number => [...text].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7);
export const auraAt = (n: number): readonly [string, string] => AURAS[n % AURAS.length] ?? AURAS[0] as readonly [string, string];
export const auraOf = (seed: string): readonly [string, string] => auraAt(seedOf(seed));
export const LIME = '#cded74';
/** Lime is never a text colour: text takes the first colour of a pair that is not lime. */
export const textOf = (pair: readonly [string, string]): string => (pair[0].toLowerCase() === LIME ? pair[1] : pair[0]);
export const inkOf = (hex: string): Rgb => rgb(hex);
/** The stage itself, as ink: what the cells are made of while they stand on the aura. */
export const STAGE_INK: Rgb = rgb('#1f1f1f');

export const isMobile = (W: number): boolean => W < 860;

// ---------- The cells ----------
// Units are those of the mark's drawing (416 × 346), measured from its opening.

/** The mark: eight circles, four melted into one body, one opening off centre. */
export const MARK: readonly Cell[] = [
  { x: -7, y: 23, r: 80 }, { x: 138, y: 4, r: 56 }, { x: 67, y: 122, r: 44 }, { x: -65, y: 127, r: 33 },
  { x: -130, y: -70, r: 52 }, { x: -165, y: 64, r: 44 }, { x: 81, y: -105, r: 42 }, { x: -13, y: -143, r: 29 },
];
/** Eight cells on a circle. With a `size` near 0.42 they melt into a ring, with a smaller one they stay beads. */
export const ringCells = (radius = 150, size = 0.42, from = -Math.PI / 2): Cell[] => MARK.map((_, i) => {
  const a = (i / MARK.length) * Math.PI * 2 + from;
  return { x: Math.cos(a) * radius, y: Math.sin(a) * radius, r: radius * size * (i % 2 ? 0.8 : 1) };
});
interface Point { x: number; y: number }
/** Two bodies of four cells each, around `a` and `b`: you and whoever listens like you. */
const bodiesAt = (a: Point, b: Point): Cell[] => [
  { x: a.x - 4, y: a.y + 6, r: 62 }, { x: a.x - 52, y: a.y - 44, r: 40 }, { x: a.x + 34, y: a.y + 58, r: 34 }, { x: a.x - 46, y: a.y + 60, r: 28 },
  { x: b.x + 6, y: b.y - 4, r: 58 }, { x: b.x + 54, y: b.y + 46, r: 38 }, { x: b.x - 30, y: b.y - 58, r: 32 }, { x: b.x + 50, y: b.y - 52, r: 26 },
];
/** The two bodies side by side, their centres `gap` units from the middle. */
export const pairCells = (gap: number): Cell[] => bodiesAt({ x: -gap, y: 0 }, { x: gap, y: 0 });
/** All eight in one place: a single disc. */
export const discCells = (r = 104): Cell[] => MARK.map(() => ({ x: 0, y: 0, r }));
/** Scattered along the edges of the picture: the cards that are waiting. `spots` are fractions of the viewport. */
const SWARM: readonly (readonly [x: number, y: number, r: number])[] = [
  [0.1, 0.3, 26], [0.88, 0.25, 34], [0.17, 0.74, 30], [0.84, 0.71, 22], [0.045, 0.53, 16], [0.955, 0.49, 18], [0.3, 0.17, 14], [0.7, 0.83, 20],
];
// On a narrow screen the middle belongs to the text: there the cells keep to the edges and the corners. The two at the sides
// stand above and below the band of the big number and the first lines, half outside the screen: level with it they covered a digit.
const SWARM_NARROW: typeof SWARM = [
  [0.05, 0.2, 20], [0.95, 0.15, 28], [0, 0.3, 14], [1, 0.68, 16], [0.08, 0.93, 24], [0.93, 0.9, 18], [0.3, 0.09, 12], [0.7, 0.07, 15],
];
// Held sideways the top corners belong to the header, "Pause" and "Skip" (a bead under "Skip" read as a button with a ball on it), and the middle to the text.
const SWARM_SIDEWAYS: typeof SWARM = [
  [0.05, 0.42, 20], [0.95, 0.38, 28], [0.03, 0.6, 14], [0.98, 0.62, 16], [0.08, 0.93, 24], [0.93, 0.9, 18], [0.3, 0.08, 12], [0.45, 0.07, 15],
];
/** The height under which the stylesheet lays the match story out sideways (`max-height: 520px`). */
const SIDEWAYS = 520;
const swarmCells = ({ W, H }: Viewport, cx: number, cy: number, cs: number): Cell[] => (H <= SIDEWAYS ? SWARM_SIDEWAYS : isMobile(W) ? SWARM_NARROW : SWARM).map(([x, y, r]) => ({ x: (x * W - cx) / cs, y: (y * H - cy) / cs, r: r / cs }));

export interface Shots extends Viewport {
  /** Narrow screens get their own composition. */
  m: boolean;
  /** The cells as the picture's main object: centre and scale. */
  hero: Required<Pick<FieldTarget, 'cx' | 'cy' | 'cs'>>;
}

export function shots({ W, H }: Viewport): Shots {
  const m = isMobile(W);
  // The mark is 416 × 346 units: it takes about a third of the height and never more than 60 % of the width.
  const cs = Math.min((H * (m ? 0.26 : 0.31)) / 346, (W * 0.6) / 416);
  return { W, H, m, hero: { cx: W / 2, cy: H * (m ? 0.33 : 0.345), cs } };
}

const shown = (story: Story, o: FieldTarget): FieldTarget => ({ cshow: 1, free: 1, ink: STORY_INK[story], ...o });

// ---------- Home: told by scrolling. The mark first, then the state of the search, then the two as one ----------
/** Below this height the first screen's text (the hook, the drawing of the card, the buttons) reaches up to where the mark stands. */
export const SHORT_HOME = 720;
/**
 * The first screen: the mark in its rings. On a short phone it keeps to the top and shrinks, so that the hook is not printed
 * over it (the drawing of the card under the hook took the room that the mark had at 568 px).
 */
export const homeScene = (s: Shots, plateTop?: number): FieldTarget => {
  const natural = { ...s.hero, low: TEXT_LOW, ...(s.m && s.H < SHORT_HOME ? { cy: s.H * 0.2, cs: s.hero.cs * 0.65 } : {}) };
  if (plateTop === undefined) return shown('you', { ...natural, cells: MARK });
  // The label and the hook are as tall as the language makes them (five lines of German, three of English), and they stand at the bottom: the mark gets
  // the room between the top row and the label, centred in it, and gives way where there is none (320 x 568 in German).
  const room = plateTop - MARK_GAP - TOP_ROW;
  if (room < MARK_MIN) return shown('you', { ...natural, cshow: 0, cells: MARK });
  const cs = Math.min(natural.cs, room / (MARK_UP + MARK_DOWN));
  return shown('you', { ...natural, cs, cy: TOP_ROW + (room - (MARK_UP + MARK_DOWN) * cs) / 2 + MARK_UP * cs, cells: MARK });
};
/**
 * How much of the rings the bottom half keeps where the line and the buttons stand there (the first and the last screen):
 * a breath of them, so the picture stays a ripple, while the small line under the headline no longer runs over a bright ring.
 */
const TEXT_LOW = 0.3;
/**
 * An object that reaches `up` units above its centre and `down` below it, kept clear of the text under it, which starts at `top`
 * (window pixels, with its screen filling the window). Where the object already ends above the text it stays as it is. On a
 * short screen it moves into the room between the top row and the text and shrinks to fit; shrunk to less than half it would
 * be a speck, and is left out.
 */
function clearOf(at: { cy: number; cs: number }, top: number | undefined, up: number, down: number): { cy: number; cs: number; cshow?: number } {
  if (top === undefined || at.cy + down * at.cs <= top - MARK_GAP) return at;
  const room = top - MARK_GAP - TOP_ROW, cs = Math.min(at.cs, room / (up + down));
  if (cs < at.cs / 2) return { ...at, cshow: 0 };
  return { cs, cy: TOP_ROW + (room - (up + down) * cs) / 2 + up * cs };
}
/** The mark's extent above and below its centre, in its own units (see MARK: the top bead and the lowest). */
const MARK_UP = 172, MARK_DOWN = 166;
/** The top row of the page (the way back, the count, the mark) is about this tall; the label sits this far under the mark. */
const TOP_ROW = 58, MARK_GAP = 12;
/** Under this much room the mark would be a speck: it is left out. */
const MARK_MIN = 56;
export type Moment = 'count' | 'pairs' | 'places' | 'artists' | 'genres' | 'typical';
/**
 * How far a moment's text reaches from the middle of the window, from the stylesheet: a headline is at most 17em of `.say` and
 * ends at the gutter, and a line of the genres' wall is at most the wall (62rem less the gutters) and drifts by 7vw as the page moves.
 */
function textReach(W: number, moment: Moment): number {
  const gut = Math.min(40, Math.max(17.6, 0.034 * W));
  if (moment === 'genres') return Math.min(W, 992) / 2 - gut + 0.07 * W;
  return Math.min(8.5 * Math.min(36, Math.max(22, 16 + 0.015 * W)), W / 2 - gut);
}
/**
 * A moment's text stands in a column in the middle and scrolls through the window: a bead keeps beside that column, or at some
 * height it covered a line of it ("Frankreich", 5 cards). Where the column leaves no room for more than a sliver, it leaves the picture.
 */
const besideText = ({ W }: Viewport, reach: number, cx: number, cs: number, cells: Cell[]): Cell[] => cells.map((cell) => {
  const off = cx + cell.x * cs - W / 2, r = cell.r * cs;
  let need = reach + MARK_GAP + r;
  if (Math.abs(off) >= need) return cell;
  if (need - r > W / 2 - 2 * MARK_GAP) need = W / 2 + 2 * r + MARK_GAP; // a cell is drawn a little larger than its radius, with a soft edge
  return { ...cell, x: (W / 2 + (off < 0 ? -need : need) - cx) / cs };
});

/**
 * One moment of the state of the search. Each has a look of its own, as each story of Wrapped has: heat in streaks,
 * in arcs or in rainbow bands (wrap.ts). Where the page shows objects of its own, the cells leave the picture.
 */
export function momentScene(s: Shots, moment: Moment): FieldTarget {
  const mid = { ...s.hero, cy: s.H * 0.5, rings: 0, glow: 0, hole: 0, heat: 1 };
  // On a phone the count's lines fill the width: there its beads keep above and below them instead (SWARM_NARROW), and scroll with them.
  const beside = (cells: Cell[]): Cell[] => (s.m && moment === 'count' ? cells : besideText(s, textReach(s.W, moment), mid.cx, mid.cs, cells));
  const swarm = { cells: beside(swarmCells(s, mid.cx, mid.cy, mid.cs)), drift: 3.2 };
  if (moment === 'count') return shown('proof', { ...mid, ...swarm, wrap: 'ribbons', hush: 1 });
  if (moment === 'pairs') return shown('match', { ...s.hero, rings: 0, heat: 1, wrap: 'prismArcs', cells: discCells(), hole: 30, blend: 12, cy: s.H * 0.2, cs: s.hero.cs * 0.5 });
  // A ring of beads around the list. A narrow screen has no room for a ring: there the beads keep to the edges.
  if (moment === 'places') return shown('you', { ...mid, wrap: 'arcs', ...(s.m ? swarm : { cells: beside(ringCells((s.H * 0.43) / mid.cs, 0.09, Math.PI / 8)), drift: 3.5 }) });
  if (moment === 'artists') return { rings: 0, heat: 1, wrap: 'rainbow', hush: 0.85, ink: STORY_INK.twin };
  if (moment === 'genres') return shown('proof', { ...mid, ...swarm, wrap: 'violetRibbons', hush: 1 });
  return { rings: 0, heat: 1, wrap: 'prismArcs', ink: STORY_INK.match };
}
/** How far apart the two bodies of the last screen stand at the start, in mark units from the middle. */
const FINALE_GAP = 210;
/** From this much of the way on, the two are one. */
export const FINALE_ONE = 0.82;
/**
 * The last screen: two bodies that scrolling pulls together (`p` from 0 to 1) until they are one. `plateTop` is where its line
 * starts (window pixels): on a short screen the bodies keep above it.
 */
export function finaleScene(s: Shots, p: number, plateTop?: number): FieldTarget {
  // The one disc reaches 104 units from its centre; the two bodies a little less, and they are placed as the disc is, so nothing jumps when they meet.
  const at = { ...s.hero, ...clearOf(s.hero, plateTop, 104, 104) };
  if (p >= FINALE_ONE) return shown('match', { ...at, low: TEXT_LOW, cells: discCells(), hole: 30, blend: 12 });
  const gap = (s.m ? 0.6 : 1) * FINALE_GAP * (1 - p / FINALE_ONE) + 52;
  return shown('twin', { ...at, rings: 0, heat: 1, wrap: 'arcs', cells: pairCells(gap), hole: 0, blend: 30 });
}
/** The very first picture: the cells come in from the edges and gather into the mark. */
export const introScene = (s: Shots): FieldTarget => shown('you', { ...s.hero, cells: swarmCells(s, s.hero.cx, s.hero.cy, s.hero.cs), flood: 1, calm: 0.6 });
/** Files hover over the window: the aura takes the picture, and the cells stand around the word as beads of stage ink. */
export function dropScene(s: Shots): FieldTarget {
  // None of the beads sits level with the word: turned by a sixteenth, they leave its line free.
  const cs = s.hero.cs, radius = Math.min(s.H * 0.4, s.W * 0.47) / cs;
  return { cx: s.W / 2, cy: s.H * 0.46, cs, cshow: 1, free: 1, chrome: 0, glow: 0, ink: STAGE_INK, cells: ringCells(radius, 0.1, Math.PI / 8), hole: 0, top: 1.4, lift: 0.85, rings: 0, drift: 3.5 };
}

// ---------- Working pages: the middle belongs to the content, the cells step aside ----------
/** Forms and "my search": the outermost ring above, no cells. The middle is all calm. */
export const workScene = (story: Story = 'you'): FieldTarget => ({ rings: 1, calm: 0.36, low: 0, ink: STORY_INK[story] });
/** Reading pages (guides, legal texts): only a breath of the rings. */
export const readingScene = (): FieldTarget => ({ rings: 0.7, calm: 0.42, low: 0, ink: STORY_INK.you });
/**
 * A guide on a wide screen: next to the text stands a small object, a different one from guide to guide (`pick`),
 * and it scrolls away with the page. On narrow screens the text has the picture to itself.
 */
export function guideScene(s: Shots, pick: number): FieldTarget {
  const margin = (s.W - 640) / 2;
  if (margin < 250) return readingScene();
  const cells = [{ cells: MARK }, { cells: pairCells(96), hole: 0, blend: 30 }, { cells: ringCells(132, 0.26), hole: 0 }, { cells: discCells(), hole: 30, blend: 12 }][pick % 4] ?? { cells: MARK };
  return shown('you', { ...readingScene(), cx: s.W - margin / 2, cy: Math.min(s.H * 0.42, 380), cs: Math.min(s.hero.cs * 0.62, margin / 520), ...cells });
}

/** How close the two bodies are at each stage of a search: 0 alone, 1 found, 2 both confirmed, 3 contact open. */
export type Stage = 0 | 1 | 2 | 3;
const STAGE_STORY: Record<Stage, Story> = { 0: 'you', 1: 'twin', 2: 'proof', 3: 'match' };
export const storyOfStage = (stage: Stage): Story => STAGE_STORY[stage];
const stageCells = (stage: Stage): Pick<FieldTarget, 'cells' | 'hole' | 'blend'> =>
  stage === 0 ? { cells: MARK } : stage === 3 ? { cells: discCells(), hole: 30, blend: 12 } : { cells: pairCells(stage === 1 ? 150 : 96), hole: 0, blend: 30 };

/** "My search": the cells stand at the top of the page (at `cellsY`, document coordinates) and scroll away with it. */
export function meScene(s: Shots, stage: Stage, cellsY: number): FieldTarget {
  return shown(storyOfStage(stage), { cx: s.W / 2, cy: cellsY, cs: meCellsSize(s, stage), calm: 0.36, low: 0, ...stageCells(stage) });
}
/** While nobody is found the cells are small: the card to post below them is what the page is about. */
const meCellsSize = (s: Shots, stage: Stage): number => s.hero.cs * (s.m ? 0.62 : 0.56) * (stage === 0 ? 0.5 : 1);
/** Looking for matches: the cells fly apart among the waiting cards, and light streaks past. */
export function lookingScene(s: Shots, stage: Stage, cellsY: number): FieldTarget {
  const cs = meCellsSize(s, stage);
  return shown(storyOfStage(stage), { cx: s.W / 2, cy: cellsY, cs, rings: 0, warp: 1, glow: 0, low: 0, cells: swarmCells(s, s.W / 2, cellsY, cs), hole: 0, drift: 3.2 });
}
/** The height the cells need in the page for `meScene`. */
export const meCellsHeight = (s: Shots, stage: Stage): number => Math.round(346 * meCellsSize(s, stage) + (stage === 0 ? 28 : 56));

/** One picture of the match story. `top` is where the screen's heading starts (window pixels): the small bodies keep above it. */
export function storyScene(s: Shots, story: Story, cells: 'far' | 'near' | 'one' | 'swarm' | 'small' | 'none', top?: number): FieldTarget {
  const { hero } = s;
  // The avatars or the covers of the page stand where the bodies would: only the rings and their light.
  if (cells === 'none') return shown(story, { ...hero, cshow: 0 });
  if (cells === 'swarm') return shown(story, { ...hero, rings: 0, warp: 1, glow: 0, cy: s.H * 0.5, cells: swarmCells(s, hero.cx, s.H * 0.5, hero.cs), hole: 0, drift: 3.2 });
  if (cells === 'one') return shown(story, { ...hero, cells: discCells(), hole: 30, blend: 12 });
  // Next to a list of facts the bodies move up and shrink. They reach about 92 units above and below their centre.
  if (cells === 'small') return shown(story, { ...hero, low: 0, calm: 0.3, ...clearOf({ cy: s.H * (s.m ? 0.17 : 0.2), cs: hero.cs * 0.42 }, top, 92, 92), cells: pairCells(118), hole: 0, blend: 30 });
  if (cells === 'far') return shown(story, { ...hero, rings: 0, echo: 1, cells: pairCells(s.m ? 118 : 190), hole: 0, blend: 30 });
  return shown(story, { ...hero, cells: pairCells(92), hole: 0, blend: 30 });
}


/** Adding a card: a small object above each step. `cellsY` is where it stands in the page (document coordinates). */
export function flowScene(s: Shots, step: number, cellsY: number): FieldTarget {
  const story: Story = step < 3 ? 'twin' : step < 5 ? 'you' : 'match';
  // The twin far away, the two of you closer, a record for the gifted song, you, your music as beads, both as one.
  const cells = [
    { cells: pairCells(150), hole: 0, blend: 30 }, { cells: pairCells(96), hole: 0, blend: 30 }, { cells: discCells(), hole: 30, blend: 12 },
    { cells: MARK }, { cells: ringCells(132, 0.26), hole: 0 }, { cells: discCells(), hole: 30, blend: 12 },
  ][step] ?? { cells: MARK };
  return shown(story, { cx: s.W / 2, cy: cellsY, cs: s.hero.cs * FLOW_SCALE, calm: 0.38, low: 0, free: 0, ...cells });
}
const FLOW_SCALE = 0.4;
/** The height that object needs in the page. */
export const flowCellsHeight = (s: Shots): number => Math.round(346 * s.hero.cs * FLOW_SCALE + 28);
export type EmblemShape = 'mark' | 'ring' | 'pair' | 'one' | 'lost';
/** A quiet view with one object above its title: a ring of beads, two bodies, both as one, or the cells flown apart. */
export function emblemScene(s: Shots, story: Story, shape: EmblemShape, cellsY: number): FieldTarget {
  const cs = s.hero.cs * FLOW_SCALE;
  if (shape === 'lost') return shown(story, { cx: s.W / 2, cy: cellsY, cs, rings: 0, warp: 1, glow: 0, low: 0, cells: swarmCells(s, s.W / 2, cellsY, cs), hole: 0, drift: 3.2 });
  const cells = shape === 'ring' ? { cells: ringCells(132, 0.26), hole: 0 } : shape === 'pair' ? { cells: pairCells(96), hole: 0, blend: 30 } : shape === 'one' ? { cells: discCells(), hole: 30, blend: 12 } : { cells: MARK };
  return shown(story, { cx: s.W / 2, cy: cellsY, cs, calm: 0.38, low: 0, free: 0, ...cells });
}
/** A card was just saved: light streaks past, as when a story jumps ahead. */
export const savedScene = (): FieldTarget => ({ rings: 0, warp: 0.6, ink: STORY_INK.match });
/** Text recognition is at work: the mark waits in the middle of the rings. */
export const readingCardsScene = (s: Shots): FieldTarget => shown('twin', { ...s.hero, cells: MARK, free: 0 });
