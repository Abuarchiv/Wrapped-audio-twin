// The stage binds the field to the page: views say which scene to show, and the stage keeps the scene in step with
// scrolling and lets people turn the globe by hand.
import { createField, FIELD_DEFAULTS } from './field.ts';
import type { Field, FieldTarget } from './field.ts';
import { CDIR, shots } from './scenes.ts';
import type { Shots } from './scenes.ts';

export interface Stage {
  readonly field: Field;
  /** The geometry helpers for the current window size. */
  shots(): Shots;
  /**
   * Shows a scene. Everything not mentioned falls back to its default, so scenes never leak into each other.
   * `tied` scenes scroll along with the page; all others stay fixed to the window.
   */
  show(target: FieldTarget, options?: { tied?: boolean; snap?: boolean }): void;
  /** True if the pointer moved while it was down: the click that follows was the end of a drag, not a tap. */
  wasDragged(): boolean;
  destroy(): void;
}

// Only on free space: where text or a control sits, selecting and clicking stay as people know them.
const NO_GRAB = 'a, button, input, select, textarea, label, h1, h2, h3, p, li, dl, code, img, .link-card, .panel, .story-nav';
const onFreeSpace = (target: EventTarget | null): boolean => !(target instanceof Element && target.closest(NO_GRAB));

export function createStage(canvas: HTMLCanvasElement): Stage {
  const field = createField(canvas);
  const root = document.documentElement;
  let tied = false, dragged = false;
  let grab: { x: number; y: number; t: number; touch: boolean; moved: number } | null = null;

  const onScroll = (): void => { if (tied) field.offsetY = scrollY; };
  const onPointerDown = (e: PointerEvent): void => {
    dragged = false;
    if (e.button || !onFreeSpace(e.target) || !field.grab(e.clientX, e.clientY)) return;
    grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, touch: e.pointerType === 'touch', moved: 0 };
    root.classList.add('grabbing');
  };
  const onPointerMove = (e: PointerEvent): void => {
    field.pointer(e.clientX, e.clientY);
    if (!grab) {
      if (e.pointerType === 'mouse') root.classList.toggle('can-grab', onFreeSpace(e.target) && field.hit(e.clientX, e.clientY));
      return;
    }
    const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
    if ((grab.moved += Math.abs(dx) + Math.abs(dy)) > 6) dragged = true;
    field.drag(dx, grab.touch ? 0 : dy, (e.timeStamp - grab.t) / 1000); // on a phone the vertical belongs to scrolling
    Object.assign(grab, { x: e.clientX, y: e.clientY, t: e.timeStamp });
  };
  const onPointerEnd = (e: PointerEvent): void => {
    if (e.pointerType === 'touch') field.pointer(null);
    if (!grab) return;
    grab = null;
    field.release();
    root.classList.remove('grabbing');
  };
  const onPointerLeave = (): void => field.pointer(null);

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointerdown', onPointerDown);
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerup', onPointerEnd);
  addEventListener('pointercancel', onPointerEnd);
  document.addEventListener('pointerleave', onPointerLeave);

  const currentShots = (): Shots => shots({ W: innerWidth, H: innerHeight });
  return {
    field,
    shots: currentShots,
    show(target, { tied: scrollsAlong = false, snap = false } = {}) {
      tied = scrollsAlong;
      field.shift(tied ? scrollY : 0);
      field.set({ ...FIELD_DEFAULTS, cdir: CDIR, pts: [], ...currentShots().frame, ...target, snap });
    },
    wasDragged: () => dragged,
    destroy() {
      removeEventListener('scroll', onScroll);
      removeEventListener('pointerdown', onPointerDown);
      removeEventListener('pointermove', onPointerMove);
      removeEventListener('pointerup', onPointerEnd);
      removeEventListener('pointercancel', onPointerEnd);
      document.removeEventListener('pointerleave', onPointerLeave);
      root.classList.remove('grabbing', 'can-grab');
      field.destroy();
    },
  };
}
