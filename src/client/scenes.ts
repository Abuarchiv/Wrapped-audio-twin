// Where the colour bands, the globe and the cells stand in each view. Pure geometry: a viewport in, target values out.
import type { PulseCell } from '../domain/types.ts';
import type { FieldTarget, LonLat } from './field.ts';

export interface Viewport { W: number; H: number }

/** Barcelona and Berlin: the example on the home page. */
export const EX_A: LonLat = [2.17, 41.39];
export const EX_B: LonLat = [13.4, 52.52];
/** The axis the two cells sit on unless a scene says otherwise. */
export const CDIR: readonly [number, number] = [0.62, 0.78];

export const isMobile = (W: number): boolean => W < 860;
export const mid = (a: LonLat, b: LonLat): LonLat => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
export const ease = (x: number): number => { const c = clamp01(x); return c * c * (3 - 2 * c); };

type Opening = Required<Pick<FieldTarget, 'ox' | 'oy' | 'orx' | 'ory' | 'lw'>>;
export interface Shots extends Viewport {
  /** Narrow screens get their own composition. */
  m: boolean;
  /** Radius of the globe when only its horizon is in view. */
  big: number;
  /** The globe as a horizon whose top edge sits at `top` (fraction of the height). */
  horizon(top: number): FieldTarget;
  /** The globe fully out of view, below the picture. */
  below: FieldTarget;
  /** The opening in the colour bands: centre and semi-axes. Colour flows outside it. */
  open(ox: number, oy: number, orx: number, ory: number, lw?: number): Opening;
  /** Working pages: colour only in the corners. */
  frame: Opening;
  /** On a phone the colour comes in from the corners. */
  tight: Opening;
}

export function shots({ W, H }: Viewport): Shots {
  const m = isMobile(W);
  const big = Math.max(W * (m ? 1.3 : 0.74), H * (m ? 0.9 : 1.15));
  const open = (ox: number, oy: number, orx: number, ory: number, lw = m ? 170 : Math.max(300, H * 0.46)): Opening => ({ ox, oy, orx, ory, lw });
  const frame = open(W / 2, H / 2, W * (m ? 0.86 : 0.58), H * (m ? 0.62 : 0.64));
  return {
    W, H, m, big, open, frame,
    horizon: (top) => ({ gx: W / 2, gy: H * top + big, gr: big, pitch: 50, lat: 38, halo: 0.2 }),
    below: { gx: W / 2, gy: H * 1.5 + big, gr: big, pitch: 50, lat: 38 },
    tight: m ? open(W / 2, H / 2, W * 0.7, H * 0.44) : frame,
  };
}

// The home page is a Wrapped story to scroll through: seven pictures on a fixed stage.
// Between two pictures the opening closes, colour floods the picture and releases the next one.
export const REEL = ['intro', 'place', 'card', 'two', 'meet', 'rules', 'now'] as const;
export type ReelShot = (typeof REEL)[number];

const pair = (s: Shots, o: FieldTarget): FieldTarget => ({ cx: s.W / 2, cy: s.H * (s.m ? 0.3 : 0.33), cr: Math.min(s.W * 0.15, s.H * 0.1, 96), cshow: 1, twin: 1, cdir: [1, 0], ...o });

/** "meet": scrolling itself pushes the two cells into each other. `f` is the position within the picture, 0 to 1. */
export function meetAt(f: number): Required<Pick<FieldTarget, 'sep' | 'heat' | 'warm' | 'twin'>> {
  const k = ease((f - 0.22) / 0.5);
  return { sep: 1.75 - 1.25 * k, heat: k, warm: k, twin: 0.12 + 0.88 * ease(k * 1.6) };
}

export const HOME_SHOTS: Record<ReelShot, (s: Shots, f: number) => FieldTarget> = {
  intro: (s) => ({ ...s.below, ...s.open(s.W / 2, s.H / 2, s.W * 1.5, s.H * (s.m ? 0.25 : 0.29)) }),
  place: (s) => {
    const gr = Math.min(s.W * 0.32, s.H * 0.23), gy = s.H * 0.6;
    return { gx: s.W / 2, gy, gr, halo: 1, lon: EX_A[0], lat: EX_A[1] - 8, a: EX_A, aS: 1, ...s.open(s.W / 2, gy - gr * 0.25, gr * (s.m ? 2.6 : 2.25), gr * 2.25) };
  },
  card: (s) => ({
    ...s.horizon(s.m ? 0.9 : 0.86), lon: EX_A[0], lat: EX_A[1], a: EX_A, aS: 1,
    ...pair(s, { cy: s.H * (s.m ? 0.17 : 0.2), cr: Math.min(34, s.H * 0.045), sep: 0.62, heat: 0.3 }),
    ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.36, s.H * 0.72), s.H * (s.m ? 0.44 : 0.66)),
  }),
  two: (s) => ({
    ...s.horizon(s.m ? 0.9 : 0.86), lon: mid(EX_A, EX_B)[0], lat: mid(EX_A, EX_B)[1], a: EX_A, b: EX_B, aS: 1, bS: 1, arc: 1,
    ...pair(s, { sep: 1.75, twin: 0.12 }),
    ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.4, s.H * 0.8), s.H * (s.m ? 0.44 : 0.68)),
  }),
  meet: (s, f) => ({
    ...s.horizon(s.m ? 0.94 : 0.9), lon: mid(EX_A, EX_B)[0], lat: mid(EX_A, EX_B)[1], a: EX_A, b: EX_B, aS: 1, bS: 1, arc: 1,
    ...pair(s, meetAt(f)),
    ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.4, s.H * 0.8), s.H * (s.m ? 0.44 : 0.68)),
  }),
  rules: (s) => ({
    ...s.below, ...pair(s, { cy: s.H * (s.m ? 0.2 : 0.23), cr: Math.min(s.W * 0.11, s.H * 0.075, 70), sep: 0.42, heat: 1 }), warm: 1,
    ...s.open(s.W / 2, s.H * 0.6, s.m ? s.W * 0.7 : Math.min(s.W * 0.36, s.H * 0.74), s.H * (s.m ? 0.44 : 0.6)),
  }),
  now: (s) => ({ ...s.below, ...s.open(s.W / 2, s.H * 0.5, s.m ? s.W * 0.52 : Math.min(s.W * 0.3, s.H * 0.52), s.H * (s.m ? 0.4 : 0.44), Math.max(190, s.H * 0.27)) }),
};

/** Where the reel stands for a scroll position: which picture, how far into it, and how open the opening is. */
export function reelPosition(reelTop: number, H: number, reducedMotion: boolean): { act: number; f: number; k: number } {
  // Each picture has one window height of scrolling; its calm centre is where scrolling snaps.
  const n = REEL.length, p = Math.max(0.5, Math.min(n - 0.5, -reelTop / H + 0.5));
  const act = Math.min(n - 1, Math.floor(p)), f = p - act;
  return { act, f, k: reducedMotion ? 1 : ease(f / 0.24) * ease((1 - f) / 0.24) };
}

/** Adding or editing a card: the globe turns to the place that was just entered. */
export function flowScene(s: Shots, step: number, twin: LonLat | null, self: LonLat | null): { target: FieldTarget; tied: boolean; port: number } {
  const gr = Math.min(84, s.H * 0.11);
  const port: FieldTarget = s.m ? { gx: s.W / 2, gy: 68 + gr * 1.55, gr, halo: 1 } : { gx: s.W * 0.73, gy: s.H * 0.5, gr: Math.min(s.W * 0.16, s.H * 0.28), halo: 1 };
  const mine = step >= 3, both = step === 5 && twin && self ? mid(twin, self) : null;
  const focus = both ?? (mine ? self ?? twin : twin ?? self) ?? [10, 34];
  return {
    target: {
      ...port, lon: focus[0], lat: focus[1] - 5, a: twin ?? [0, 0], b: self ?? [0, 0], aS: twin ? 1 : 0, bS: self && mine ? 1 : 0, arc: both ? 1 : 0,
      ...(s.m ? {} : s.open(s.W * 0.36, s.H * 0.5, s.W * 0.72, s.H * 0.86)),
    },
    tied: s.m,
    port: Math.round(68 + gr * 3.2),
  };
}

/** Quiet pages: a horizon of the slowly turning globe with the waiting cards on it. */
export const plainScene = (s: Shots, lon: number, pts: readonly PulseCell[]): FieldTarget => ({ ...s.horizon(s.m ? 0.8 : 0.74), lon, spin: 1.2, pts });
/** Reading pages (guides, legal texts): only a sliver of the globe. */
export const readingScene = (s: Shots, lon: number): FieldTarget => ({ ...s.horizon(0.93), lon, spin: 1.2 });

/** How close the two cells are at each stage of a search: 0 alone, 1 found, 2 both confirmed, 3 contact open. */
export const LOOKS = [
  { sep: 1.85, twin: 0, heat: 0, warm: 0 },
  { sep: 1.22, twin: 1, heat: 0.15, warm: 0.2 },
  { sep: 0.95, twin: 1, heat: 0.5, warm: 0.55 },
  { sep: 0.5, twin: 1, heat: 1, warm: 1 },
] as const;
export type Stage = 0 | 1 | 2 | 3;

export interface MeLayout { cr: number; duoHeight: number; ox: number; oy: number }
export function meLayout(s: Shots, stage: Stage): MeLayout {
  const cr = s.m ? 50 : 62, look = LOOKS[stage];
  return { cr, duoHeight: Math.round(cr * 5.5), ox: CDIR[0] * look.sep * cr, oy: CDIR[1] * look.sep * cr };
}
/** "My search": the cells sit in the page (at `cellsY`, document coordinates), the globe at the end of it. */
export function meScene(s: Shots, stage: Stage, twin: LonLat | null, self: LonLat | null, cellsY: number, docHeight: number): FieldTarget {
  const look = LOOKS[stage], { cr } = meLayout(s, stage);
  // As long as nobody is there: look to where the twin is supposed to be.
  const focus = (stage > 0 && twin && self ? mid(twin, self) : twin ?? self) ?? [10, 40];
  return {
    gx: s.W / 2, gy: Math.max(docHeight, s.H) - s.H * 0.24 + s.big, gr: s.big, pitch: 50, lon: focus[0], lat: focus[1], halo: 0.2, warm: look.warm,
    a: twin ?? [0, 0], b: self ?? [0, 0], aS: twin ? 1 : 0, bS: self ? 1 : 0, arc: twin && self && stage > 0 ? 1 : 0,
    cx: s.W / 2, cy: cellsY, cr, cshow: 1, sep: look.sep, twin: look.twin, heat: look.heat,
  };
}
