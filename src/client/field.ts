// The scene behind everything, in the material of Wrapped 2026:
// 1. Ripple: a few thick, soft sound rings around the middle, which stays calm for the line. Echo bands in the
//    corners and streaks of light are the other two looks a picture can have.
// 2. The cells: the eight circles of the mark, in iridescent chrome on a glow. They melt into each other, drift, lean
//    towards the pointer and rearrange themselves for every scene (the mark, a ring, two bodies, a swarm, one disc).
// 3. The aura: flowing colour that closes over the picture between two scenes (the flood) or fills a part of it.
// The page only says where everything should be; everything glides or springs there.
// Without WebGL2, or on a device that can only draw it in software, the surface stays dark and the page works all the same.
import { CELL_COUNT, FIELD_FRAGMENT_SHADER } from './field-shader.ts';
import { createPace } from './field-pace.ts';
import { WRAPS } from './wrap.ts';
import type { WrapName } from './wrap.ts';

/** A colour, each channel from 0 to 1. */
export type Rgb = readonly [r: number, g: number, b: number];
/** One circle of the mark: centre and radius in mark units, relative to the mark's opening. */
export interface Cell { x: number; y: number; r: number }

export const FIELD_DEFAULTS = {
  // Ripple: strength, the radius of the calm middle (in heights of the picture), and how much of the rings the
  // bottom half gets. Pages that scroll keep their bottom free: text never runs over the rings.
  rings: 1, calm: 0.17, low: 1,
  // The other two looks: echo bands in two corners, and streaks of light from the middle.
  echo: 0, warp: 0,
  // Heat through a false-colour camera, in the look named by `wrap` (see wrap.ts).
  // `hush` (0 to 1) keeps the heat out of the middle, where the page's content stands.
  heat: 0, hush: 0,
  // Aura: how far it has closed over the picture, its look (0 Beat, 1 Echo), and how much of the top it fills.
  // `lift` (0 to 1) keeps the aura out of its dark tones, so that stage ink stays readable on it.
  flood: 0, look: 0, top: 0, lift: 0,
  // The cells: centre in CSS pixels, pixels per mark unit, visibility, radius of the opening, how readily they melt.
  cx: 0, cy: 0, cs: 1, cshow: 0, hole: 22, blend: 24,
  // How much the cells drift by themselves, and whether the pointer is a ninth cell.
  drift: 1, free: 0,
  // What the cells are made of (1 iridescent chrome, 0 flat ink), and the glow behind them.
  chrome: 1, glow: 1,
  // The story colour: it tints the haze, the glow and the chrome, and is the ink of flat cells.
  ir: 0.631, ig: 0.635, ib: 0.969,
};
export type FieldValues = typeof FIELD_DEFAULTS;
type FieldKey = keyof FieldValues;
const FIELD_KEYS = Object.keys(FIELD_DEFAULTS) as FieldKey[];

/** Everything a scene can ask for: target values, where the eight cells go, and their colour. */
export interface FieldTarget extends Partial<FieldValues> {
  cells?: readonly Cell[];
  ink?: Rgb;
  /** The look of the heat. It only shows while `heat` is above 0. */
  wrap?: WrapName;
  /** Jump there without a transition. */
  snap?: boolean;
}

export interface Field {
  /** False when WebGL2 is unavailable or the device was too slow for it. Every method is then a harmless no-op. */
  readonly ok: boolean;
  /** The values currently on screen, on their way to the targets. */
  readonly cur: FieldValues;
  /** Holds the scene still (as reduced motion does), for people who want a calm page and have not set it in their system. */
  hold(on: boolean): void;
  /** How far the page is scrolled while the scene scrolls along with it. */
  offsetY: number;
  set(target?: FieldTarget): void;
  /** Draws one frame. The running field calls this itself; a still field is drawn by its owner. */
  frame(now?: number): void;
  destroy(): void;
  /** Pointer position in CSS pixels of the window, or null when it is gone. */
  pointer(x: number | null, y?: number): void;
  /** The aura closes over the picture and releases it again, `ms` from start to end. `peak` below 1 leaves the middle open. */
  flood(ms?: number, peak?: number): void;
  /** One beat: the rings swell and the cells are pushed away from (x, y), or from their centre. */
  beat(strength?: number, x?: number, y?: number): void;
  /** The page switches between "scrolls along" and "stays put": the reference changes, the picture stays. */
  shift(offset: number): void;
}

/** A device that was too slow once is not asked again on the next page of the same visit. */
const SLOW_FLAG = 'wat.slow';
const flag = {
  get: (): boolean => { try { return sessionStorage.getItem(SLOW_FLAG) === '1'; } catch { return false; } },
  set: (): void => { try { sessionStorage.setItem(SLOW_FLAG, '1'); } catch { /* private mode: it is asked again */ } },
};

const VERTEX_SHADER = '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';
const NO_CELLS: readonly Cell[] = Array.from({ length: CELL_COUNT - 1 }, () => ({ x: 0, y: 0, r: 0 }));
// Each cell drifts on its own slow loop, as the mark does in the brand book.
const DRIFT = [[4, -3, 7], [-7, 5, 9], [6, -6, 8], [-5, -6, 10], [7, 6, 6.5], [-6, 7, 11], [-8, -4, 8.5], [8, -3, 9.5]] as const;

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(shader)); return null; }
  return shader;
}

/**
 * Starts the field on a canvas. `still: true` draws single frames on demand at the canvas's own pixel size
 * (used for the shareable poster); otherwise the field animates and follows the canvas's CSS size.
 */
export function createField(canvas: HTMLCanvasElement, { still = false }: { still?: boolean } = {}): Field {
  const cur: FieldValues = { ...FIELD_DEFAULTS }, tgt: FieldValues = { ...FIELD_DEFAULTS };
  let cells: readonly Cell[] = NO_CELLS;
  let first = true, snapCells = true;
  let wrapNow: WrapName = 'arcs', wrapNext: WrapName = 'arcs', heatOn = 0;
  const setTargets = (o: FieldTarget = {}): void => {
    for (const key of FIELD_KEYS) { const v = o[key]; if (typeof v === 'number' && Number.isFinite(v)) tgt[key] = v; }
    if (o.ink) [tgt.ir, tgt.ig, tgt.ib] = o.ink;
    if (o.cells) cells = o.cells;
    if (o.wrap) wrapNext = o.wrap;
    if (o.snap || first) { Object.assign(cur, tgt); first = false; snapCells = true; wrapNow = wrapNext; heatOn = tgt.heat; }
  };
  const inert: Field = { ok: false, cur, offsetY: 0, set: setTargets, hold() {}, frame() {}, destroy() {}, pointer() {}, flood() {}, beat() {}, shift() {} };

  // The page's scene (not the poster, which is drawn once and must come out on any device) asks the browser to refuse
  // a context that would be drawn in software: there the page stays dark instead of freezing for seconds.
  if (!still && flag.get()) return inert;
  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: still, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !still });
  if (!gl || gl.isContextLost()) return inert;
  let program: WebGLProgram | null = null;
  const locations = new Map<string, WebGLUniformLocation | null>();
  // Everything the context owns: it is built once, and again after the browser took the context away and gave it back.
  const build = (): boolean => {
    const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER), fragment = compile(gl, gl.FRAGMENT_SHADER, FIELD_FRAGMENT_SHADER);
    const made = gl.createProgram();
    if (!vertex || !fragment || !made) return false;
    gl.attachShader(made, vertex);
    gl.attachShader(made, fragment);
    gl.linkProgram(made);
    if (!gl.getProgramParameter(made, gl.LINK_STATUS)) return false;
    program = made;
    locations.clear();
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    return true;
  };
  if (!build()) return inert;
  const U = (name: string): WebGLUniformLocation | null => {
    if (!locations.has(name)) locations.set(name, program ? gl.getUniformLocation(program, name) : null);
    return locations.get(name) ?? null;
  };
  // The picture depends on nothing but the uniforms. A frame that would send the same values again is not drawn:
  // standing still (reduced motion, a finished transition) costs no rendering.
  const sent: number[] = [];
  let at = 0, fresh = true;
  const note = (values: ArrayLike<number>): void => {
    for (let i = 0; i < values.length; i++, at++) {
      const value = values[i] ?? 0;
      if (sent[at] !== value) { sent[at] = value; fresh = true; }
    }
  };
  const send = (name: string, ...v: number[]): void => {
    note(v);
    const to = U(name);
    if (v.length === 1) gl.uniform1f(to, v[0] ?? 0);
    else if (v.length === 2) gl.uniform2fv(to, v);
    else if (v.length === 3) gl.uniform3fv(to, v);
    else gl.uniform4fv(to, v);
  };

  let px = 1, destroyed = false, lost = false, gaveUp = false, held = false;
  // A device that cannot keep up draws fewer pixels instead of fewer pictures: three quarters of them, then half.
  // At half it gives up (see field-pace.ts).
  const pace = createPace();
  const resize = (): void => {
    px = still ? 1 : Math.min(devicePixelRatio || 1, 1.5) * pace.fine;
    const w = Math.round(still ? canvas.width : canvas.clientWidth * px), h = Math.round(still ? canvas.height : canvas.clientHeight * px);
    if (!still && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const reducedMotion = still ? null : matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, on: false };
  // Where each cell is and how fast it moves, in mark units: x, y, radius. The ninth follows the pointer.
  const pos = new Float32Array(CELL_COUNT * 3), vel = new Float32Array(CELL_COUNT * 3), out = new Float32Array(CELL_COUNT * 3);
  let last = 0, time = 0, offsetY = 0, pulse = 0, travel = 0, lean = 0;
  let floodAt = -1, floodMs = 1400, floodPeak = 1;

  const frame = (now = 0): void => {
    if (destroyed || lost || gaveUp) return;
    const gap = last ? now - last : 0, dt = Math.min(0.05, gap / 1000 || 0);
    last = now;
    if (!still && gap && pace.frame(gap) === 'quit') { giveUp(); return; }
    const calm = still || held || Boolean(reducedMotion?.matches);
    if (!calm) time += dt;
    const k = calm ? 1 : 1 - Math.exp(-dt * 4.2);
    for (const key of FIELD_KEYS) cur[key] += (tgt[key] - cur[key]) * k;
    pulse *= Math.exp(-dt * 3.4);
    // One look never morphs into another: the heat cools down, the look changes in the dark, and it warms up again.
    heatOn += ((wrapNow === wrapNext ? cur.heat : 0) - heatOn) * (calm ? 1 : 1 - Math.exp(-dt * 6));
    if (wrapNow !== wrapNext && heatOn < 0.03) wrapNow = wrapNext;
    if (!calm) travel = (travel + (dt / 2.8) * (1 + pulse * 2.2)) % 1;
    // The rings lean a little towards the pointer, as if it were where the sound comes from.
    lean += ((pointer.on && !calm ? (pointer.x / Math.max(1, canvas.clientWidth) - 0.5) * 0.16 : 0) - lean) * (calm ? 1 : 1 - Math.exp(-dt * 2.4));
    // The flood arrives fast and settles long (brand book, chapter 14).
    let flood = cur.flood;
    if (floodAt >= 0) {
      const f = (now - floodAt) / floodMs;
      if (f >= 1 || calm) floodAt = -1;
      else flood = Math.max(flood, floodPeak * (f < 0.24 ? 1 - (1 - f / 0.24) ** 3 : f < 0.46 ? 1 : (1 - (f - 0.46) / 0.54) ** 2.4));
    }
    resize();

    const scale = Math.max(0.0001, cur.cs), cx = cur.cx, cy = cur.cy - offsetY;
    const mx = (pointer.x - cx) / scale, my = (pointer.y - cy) / scale;
    for (let i = 0; i < CELL_COUNT; i++) {
      const j = i * 3, cell = cells[i], loop = DRIFT[i];
      let tx = cell?.x ?? 0, ty = cell?.y ?? 0, tr = cell?.r ?? 0;
      if (i === CELL_COUNT - 1) {
        // The pointer as a cell of its own: it melts into whatever it comes close to.
        tx = mx; ty = my; tr = pointer.on && !calm ? 30 * cur.free : 0;
        if ((pos[j + 2] ?? 0) < 0.5) { pos[j] = tx; pos[j + 1] = ty; }
      } else if (!calm && loop) {
        const swing = Math.sin((time / loop[2]) * Math.PI * 2 + i) * cur.drift;
        tx += loop[0] * swing; ty += loop[1] * swing;
        if (pointer.on && tr > 0) {
          // A cell leans towards the pointer, the more the closer it is.
          const dx = mx - tx, dy = my - ty, dist = Math.hypot(dx, dy) || 1, lean = Math.min(dist, 46) * Math.exp(-dist / 300) * 0.5;
          tx += (dx / dist) * lean; ty += (dy / dist) * lean;
        }
      }
      if (calm || snapCells) {
        pos[j] = tx; pos[j + 1] = ty; pos[j + 2] = tr; vel[j] = vel[j + 1] = vel[j + 2] = 0;
      } else {
        // A spring with a little overshoot, each cell slightly out of step with the others.
        const stiff = i === CELL_COUNT - 1 ? 190 : 46 + i * 5, damp = i === CELL_COUNT - 1 ? 24 : 9.5;
        for (let c = 0; c < 3; c++) {
          const target = c === 0 ? tx : c === 1 ? ty : tr;
          const v = ((vel[j + c] ?? 0) + (target - (pos[j + c] ?? 0)) * stiff * dt) * Math.exp(-damp * dt);
          vel[j + c] = v;
          pos[j + c] = (pos[j + c] ?? 0) + v * dt;
        }
      }
      out[j] = cx + (pos[j] ?? 0) * scale;
      out[j + 1] = cy + (pos[j + 1] ?? 0) * scale;
      out[j + 2] = Math.max(0, (pos[j + 2] ?? 0) * scale);
    }
    snapCells = false;

    at = 0;
    send('u_res', canvas.width, canvas.height);
    send('u_px', px);
    send('u_t', time + 40);
    send('u_rings', cur.rings, cur.calm, pulse, travel);
    send('u_more', cur.low, cur.echo, cur.warp, lean);
    send('u_flood', flood, cur.look, Math.min(1, Math.max(cur.lift, flood * 1.4)));
    send('u_top', cur.top);
    note(out);
    gl.uniform3fv(U('u_cells[0]'), out);
    send('u_hole', cx, cy, cur.hole * scale * (calm ? 1 : 1 + 0.1 * Math.sin(travel * Math.PI * 2) + 0.5 * pulse), Math.max(1, cur.blend * scale));
    send('u_ink', cur.ir, cur.ig, cur.ib, cur.cshow);
    send('u_chrome', cur.chrome, cur.glow);
    const wrap = WRAPS[wrapNow];
    send('u_hA', heatOn, wrap.a[1], wrap.a[2], wrap.a[3]);
    send('u_hB', ...wrap.b);
    send('u_hC', ...wrap.c);
    send('u_hGlow', ...wrap.glow);
    send('u_hDir', ...wrap.dir);
    send('u_hMirror', ...wrap.mirror);
    send('u_hStreak', ...wrap.streak);
    send('u_hush', cur.hush);
    gl.uniform3fv(U('u_hPal[0]'), wrap.stops);
    if (fresh) gl.drawArrays(gl.TRIANGLES, 0, 3);
    fresh = false;
  };

  let raf = 0;
  const loop = (now: number): void => { frame(now); if (!gaveUp && !lost) raf = requestAnimationFrame(loop); };
  const start = (): void => {
    cancelAnimationFrame(raf);
    // A tab that was hidden may have lost its picture: the next frame is drawn whatever it shows.
    if (!document.hidden && !lost && !gaveUp && !destroyed) { last = 0; sent.length = 0; raf = requestAnimationFrame(loop); }
  };
  const onVisibility = (): void => { cancelAnimationFrame(raf); start(); };
  // The browser may take the context away (memory pressure, a driver reset, a tab long in the background). Cancelling
  // the event is what allows it to come back; then everything the context owned is built again.
  const onLost = (event: Event): void => { event.preventDefault(); lost = true; cancelAnimationFrame(raf); };
  const onRestored = (): void => {
    if (destroyed) return;
    if (!build()) { gaveUp = true; return; }
    lost = false;
    start();
  };
  // Too slow even at half the pixels: the scene stops for the rest of the visit, and the page keeps its dark ground.
  function giveUp(): void {
    gaveUp = true;
    cancelAnimationFrame(raf);
    flag.set();
    document.documentElement.classList.add('no-field');
  }

  const field: Field = {
    get ok() { return !gaveUp; }, cur, set: setTargets, frame,
    hold(on) { held = on; },
    get offsetY() { return offsetY; },
    set offsetY(value: number) { offsetY = value; },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      // A still field owns its throwaway canvas and frees the GPU memory at once. The page's canvas keeps its
      // context: a canvas hands out the same one again, and a lost context could not draw a second time.
      if (still) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
    pointer(x, y = 0) { if (x == null) pointer.on = false; else Object.assign(pointer, { x, y, on: true }); },
    flood(ms = 1400, peak = 1) { if (!reducedMotion?.matches) { floodAt = last; floodMs = ms; floodPeak = peak; } },
    beat(strength = 1, x, y) {
      if (reducedMotion?.matches) return;
      pulse = Math.min(1.4, pulse + strength);
      const scale = Math.max(0.0001, cur.cs), ox = x == null ? 0 : (x - cur.cx) / scale, oy = y == null ? 0 : (y - (cur.cy - offsetY)) / scale;
      for (let i = 0; i < CELL_COUNT - 1; i++) {
        const j = i * 3, dx = (pos[j] ?? 0) - ox, dy = (pos[j + 1] ?? 0) - oy, dist = Math.hypot(dx, dy) || 1;
        const push = (strength * 420) / (1 + dist / 120);
        vel[j] = (vel[j] ?? 0) + (dx / dist) * push;
        vel[j + 1] = (vel[j + 1] ?? 0) + (dy / dist) * push;
        vel[j + 2] = (vel[j + 2] ?? 0) + strength * 60;
      }
    },
    shift(offset) { cur.cy += offset - offsetY; offsetY = offset; },
  };
  if (!still) {
    document.documentElement.classList.add('has-field');
    document.documentElement.classList.remove('no-field');
    document.addEventListener('visibilitychange', onVisibility);
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onRestored);
    start();
  }
  return field;
}
