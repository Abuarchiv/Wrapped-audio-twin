// How the scene reacts to a device that cannot keep up: first it draws fewer pixels, at the lowest size it gives up
// and leaves the page dark and still, and after a few smooth seconds it tries a larger size again.
// Pure, so that the thresholds can be tested without a graphics card.

/** Size steps of the picture: three quarters of the pixels, then half. */
export const FINE_FLOOR = 0.5;
const STEP = 0.75;
/** Below 25 pictures a second for this long (net of the smooth frames in between): draw fewer pixels. */
const STEP_DOWN_MS = 800;
/** Below 25 pictures a second for this long at the lowest size: nothing else can help, stop drawing. A scene that
 *  keeps the page at 20 pictures a second also keeps the main thread busy, and scrolling and tapping stutter with it. */
const GIVE_UP_MS = 4000;
/** At 50 pictures a second or more for this long: the smaller size was too cautious. Tried at most twice, so it cannot flicker. */
const STEP_UP_MS = 6000;
const STEP_UPS = 2;
/** A longer gap is a tab that was in the background, not a slow picture. */
const PAUSE_MS = 2000;

export type PaceVerdict = 'fine' | 'smaller' | 'larger' | 'quit';

export interface Pace {
  /** The share of the device's pixels that is drawn, 1 down to FINE_FLOOR. */
  readonly fine: number;
  /** Tell it how many milliseconds the last picture took (from one frame to the next). */
  frame(gap: number): PaceVerdict;
}

export function createPace(): Pace {
  let fine = 1, late = 0, quick = 0, ups = 0;
  // Slow frames add their time, smooth ones take it off again: one hitch is forgotten, a steady struggle is not.
  const leak = (total: number, slow: boolean, gap: number): number => (slow ? total + gap : Math.max(0, total - gap));
  return {
    get fine() { return fine; },
    frame(gap) {
      if (gap >= PAUSE_MS) return 'fine';
      late = leak(late, gap > 40, gap);
      quick = gap <= 20 ? quick + gap : gap > 40 ? 0 : quick;
      if (fine <= FINE_FLOOR) {
        if (late > GIVE_UP_MS) return 'quit';
      } else if (late > STEP_DOWN_MS) {
        fine = Math.max(FINE_FLOOR, fine * STEP);
        late = quick = 0;
        return 'smaller';
      }
      if (fine < 1 && ups < STEP_UPS && quick > STEP_UP_MS) {
        fine = Math.min(1, fine / STEP);
        ups++;
        late = quick = 0;
        return 'larger';
      }
      return 'fine';
    },
  };
}
