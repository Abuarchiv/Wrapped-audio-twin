// The scene behind the page, driven without a browser: a stand-in canvas and graphics context, and a clock the test turns.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createField } from '../src/client/field.ts';

interface Rig {
  canvas: HTMLCanvasElement & EventTarget;
  attributes: Record<string, unknown>[];
  counts: { draws: number; programs: number };
  /** Runs animation frames, `gap` ms apart, until `frames` have passed or nothing is waiting. Returns how many ran. */
  run(frames: number, gap?: number): number;
  waiting(): number;
  lose(): Event;
  restore(): void;
  hide(hidden: boolean): void;
  root: Set<string>;
}

function rig(options: { slowFlag?: boolean } = {}): Rig {
  const counts = { draws: 0, programs: 0 }, attributes: Record<string, unknown>[] = [], root = new Set<string>();
  let lost = false, now = 1000, next = 1;
  const queue = new Map<number, (time: number) => void>();
  const documentEvents = new EventTarget();
  const store = new Map<string, string>(options.slowFlag ? [['wat.slow', '1']] : []);
  const gl = new Proxy({}, {
    get: (_target, name: string) => {
      if (name === 'isContextLost') return () => lost;
      if (name === 'createProgram') return () => { counts.programs++; return {}; };
      if (name === 'getExtension') return () => ({ loseContext: () => {} });
      if (name === 'drawArrays') return () => { counts.draws++; };
      if (name === 'getShaderParameter' || name === 'getProgramParameter') return () => true;
      if (/^[A-Z_0-9]+$/.test(name)) return 1;
      return () => ({});
    },
  });
  const canvas = Object.assign(new EventTarget(), {
    width: 300, height: 600, clientWidth: 300, clientHeight: 600,
    getContext: (_kind: string, attrs: Record<string, unknown>) => { attributes.push(attrs); return gl; },
  }) as unknown as HTMLCanvasElement & EventTarget;
  const define = (name: string, value: unknown): void => { Object.defineProperty(globalThis, name, { value, configurable: true, writable: true }); };
  const doc = Object.assign(documentEvents, {
    hidden: false,
    documentElement: { classList: { add: (c: string) => root.add(c), remove: (c: string) => root.delete(c) } },
  });
  define('document', doc);
  define('devicePixelRatio', 1);
  define('matchMedia', () => ({ matches: false }));
  define('sessionStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
  define('requestAnimationFrame', (callback: (time: number) => void) => { queue.set(next, callback); return next++; });
  define('cancelAnimationFrame', (id: number) => { queue.delete(id); });
  return {
    canvas, attributes, counts, root,
    run(frames, gap = 16.7) {
      let ran = 0;
      for (; ran < frames && queue.size; ran++) {
        now += gap;
        const [[id, callback]] = [...queue] as [[number, (time: number) => void]];
        queue.delete(id);
        callback(now);
      }
      return ran;
    },
    waiting: () => queue.size,
    lose() { lost = true; const event = new Event('webglcontextlost', { cancelable: true }); canvas.dispatchEvent(event); return event; },
    restore() { lost = false; canvas.dispatchEvent(new Event('webglcontextrestored')); },
    hide(hidden) { (doc as { hidden: boolean }).hidden = hidden; documentEvents.dispatchEvent(new Event('visibilitychange')); },
  };
}

test('scene: the page asks for a context that is not drawn in software, the poster does not', () => {
  const page = rig();
  createField(page.canvas).destroy();
  assert.equal(page.attributes[0]?.failIfMajorPerformanceCaveat, true);
  const poster = rig();
  createField(poster.canvas, { still: true }).destroy();
  assert.equal(poster.attributes[0]?.failIfMajorPerformanceCaveat, false, 'the poster must come out on every device');
});

test('scene: a lost graphics context is allowed to come back, and the scene draws again when it does', () => {
  const r = rig();
  const field = createField(r.canvas);
  r.run(5);
  assert.ok(r.counts.draws > 0);
  const event = r.lose();
  assert.equal(event.defaultPrevented, true, 'without this the browser never restores the context');
  const drawn = r.counts.draws;
  assert.equal(r.run(10), 0, 'no frame is asked for while the context is gone');
  const programs = r.counts.programs;
  r.restore();
  assert.equal(r.counts.programs, programs + 1, 'the program is built again');
  r.run(5);
  assert.ok(r.counts.draws > drawn, 'and it draws');
  field.destroy();
  assert.equal(r.waiting(), 0);
});

test('scene: a hidden tab asks for no frames, a visible one resumes', () => {
  const r = rig();
  createField(r.canvas);
  r.run(2);
  r.hide(true);
  assert.equal(r.waiting(), 0);
  r.hide(false);
  assert.equal(r.waiting(), 1);
});

test('scene: on a device that cannot draw it, the scene stops, the page keeps its dark ground, and the next page does not try again', () => {
  const r = rig();
  const field = createField(r.canvas);
  assert.equal(field.ok, true);
  const ran = r.run(1000, 120);
  assert.equal(field.ok, false, 'gave up');
  assert.ok(ran < 120, `after ${ran} pictures`);
  assert.equal(r.waiting(), 0, 'no more frames are asked for');
  assert.ok(r.root.has('no-field'), 'the stylesheet hides the canvas');
  const again = rig({ slowFlag: true });
  assert.equal(createField(again.canvas).ok, false, 'the next page of the same visit starts without it');
  assert.equal(again.waiting(), 0);
});

test('scene: a device at 60 pictures a second keeps the scene', () => {
  const r = rig();
  const field = createField(r.canvas);
  r.run(3000);
  assert.equal(field.ok, true);
  assert.equal(r.waiting(), 1);
});

test('scene: held still, it settles and draws nothing more until something changes', () => {
  const r = rig();
  const field = createField(r.canvas);
  r.run(20);
  field.hold(true);
  r.run(60);
  const drawn = r.counts.draws;
  r.run(60);
  assert.equal(r.counts.draws, drawn, 'calm costs no rendering');
  field.hold(false);
  r.run(10);
  assert.ok(r.counts.draws > drawn, 'released, it moves again');
});
