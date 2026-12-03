// The stage binds the field to the page: views say which scene to show and which story colour they speak in.
// It also turns what people do into movement: the pointer is a cell, a tap is a beat, typing makes the rings tremble.
import { createField, FIELD_DEFAULTS } from './field.ts';
import type { Field, FieldTarget } from './field.ts';
import { shots } from './scenes.ts';
import type { Shots, Story } from './scenes.ts';

export interface Stage {
  readonly field: Field;
  /** The geometry helpers for the current window size. */
  shots(): Shots;
  /**
   * Shows a scene. Everything not mentioned falls back to its default, so scenes never leak into each other.
   * `tied` scenes scroll along with the page; all others stay fixed to the window.
   */
  show(target: FieldTarget, options?: { tied?: boolean; snap?: boolean }): void;
  /** The colour this screen speaks in: text, focus rings and the mark follow it. */
  story(story: Story): void;
  /**
   * The aura closes over the picture and opens again on the next one. With a `word`, that word crosses the
   * aura in the poster voice.
   */
  flood(word?: string): void;
  destroy(): void;
}

// Only on free space: where text or a control sits, a click is a click and nothing else.
const NO_BEAT = 'a, button, input, select, textarea, label, summary, .sheet, .receipt';
const onFreeSpace = (target: EventTarget | null): boolean => !(target instanceof Element && target.closest(NO_BEAT));

export function createStage(canvas: HTMLCanvasElement, word: HTMLElement | null): Stage {
  const field = createField(canvas);
  const root = document.documentElement;
  let tied = false, flooding = 0;

  const onScroll = (): void => { if (tied) field.offsetY = scrollY; };
  const onPointerMove = (e: PointerEvent): void => field.pointer(e.clientX, e.clientY);
  const onPointerDown = (e: PointerEvent): void => {
    field.pointer(e.clientX, e.clientY);
    if (!e.button && onFreeSpace(e.target)) field.beat(0.7, e.clientX, e.clientY);
  };
  const onPointerEnd = (e: PointerEvent): void => { if (e.pointerType === 'touch') field.pointer(null); };
  const onPointerLeave = (): void => field.pointer(null);
  const onInput = (): void => field.beat(0.16);

  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pointermove', onPointerMove);
  addEventListener('pointerdown', onPointerDown);
  addEventListener('pointerup', onPointerEnd);
  addEventListener('pointercancel', onPointerEnd);
  document.addEventListener('pointerleave', onPointerLeave);
  document.addEventListener('input', onInput);

  const currentShots = (): Shots => shots({ W: innerWidth, H: innerHeight });
  return {
    field,
    shots: currentShots,
    show(target, { tied: scrollsAlong = false, snap = false } = {}) {
      tied = scrollsAlong;
      field.shift(tied ? scrollY : 0);
      const { ir, ig, ib, ...rest } = FIELD_DEFAULTS; // the colour belongs to the story, not to the scene
      void ir; void ig; void ib;
      field.set({ ...rest, cells: [], ...target, snap });
    },
    story(story) { root.dataset.story = story; },
    flood(text = '') {
      field.flood(text ? 1500 : 1100);
      field.beat(0.5);
      if (!word || !field.ok) return;
      // While the aura has the picture, the next view waits behind it (see the stylesheet).
      root.classList.add('flooding');
      clearTimeout(flooding);
      flooding = window.setTimeout(() => root.classList.remove('flooding'), text ? 1500 : 1100);
      word.textContent = text;
      // Restarts the crossing, even when the same word comes twice in a row.
      word.classList.remove('run');
      void word.offsetWidth;
      if (text) word.classList.add('run');
    },
    destroy() {
      removeEventListener('scroll', onScroll);
      removeEventListener('pointermove', onPointerMove);
      removeEventListener('pointerdown', onPointerDown);
      removeEventListener('pointerup', onPointerEnd);
      removeEventListener('pointercancel', onPointerEnd);
      document.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('input', onInput);
      delete root.dataset.story;
      clearTimeout(flooding);
      root.classList.remove('flooding');
      field.destroy();
    },
  };
}
