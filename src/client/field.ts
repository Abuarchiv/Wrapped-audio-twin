// The scene behind everything, in the material of Spotify Wrapped:
// 1. Liquid thermal bands. They fill the picture except for a calm, black opening that holds the text.
//    The colours follow the edge of the opening like contour lines. When the opening closes, colour floods the
//    picture: that is the transition between two scenes.
// 2. A globe whose land glows as on a thermal camera, with a moss-green halo.
// 3. Two cells (you and your twin) that merge across a liquid bridge.
// The page only says where everything should be (in CSS pixels); everything glides there softly.
// Without WebGL2 the surface stays dark and the page works all the same.
import { FIELD_FRAGMENT_SHADER } from './field-shader.ts';

/** Longitude and latitude in degrees. */
export type LonLat = readonly [lon: number, lat: number];
/** A waiting card on the globe: longitude, latitude, strength (0 to 1). */
export type GlobePoint = readonly [lon: number, lat: number, strength?: number];

export const FIELD_DEFAULTS = {
  // Globe: centre and radius in CSS pixels, the place it faces, tilt, own rotation in degrees per second.
  gx: 0, gy: 0, gr: 1, lon: 0, lat: 20, pitch: 0, roll: 0, spin: 0, halo: 0, warm: 0,
  // The two marked places (strength of each) and how much of the arc between them is drawn.
  arc: 0, aS: 0, bS: 0,
  // The two cells: anchor, radius, visibility, distance in diameters, fill of the second cell, heat.
  cx: 0, cy: 0, cr: 60, cshow: 0, sep: 1.6, twin: 0, heat: 0,
  // A free second cell follows the pointer, otherwise it swings around the first one.
  free: 0, r2: 1, oa: -1.57,
  // The opening in the colour bands: centre and semi-axes in CSS pixels (huge = no bands in view).
  ox: 0, oy: 0, orx: 4000, ory: 4000,
  // Strength of the bands and the width of one run through the colours, in pixels.
  liq: 1, lw: 420,
};
export type FieldValues = typeof FIELD_DEFAULTS;
type FieldKey = keyof FieldValues;
const FIELD_KEYS = Object.keys(FIELD_DEFAULTS) as FieldKey[];

/** Everything a scene can ask for: target values, the two places, the waiting cards and the axis of the cells. */
export interface FieldTarget extends Partial<FieldValues> {
  a?: LonLat;
  b?: LonLat;
  pts?: readonly GlobePoint[];
  cdir?: readonly [x: number, y: number];
  /** Jump there without a transition. */
  snap?: boolean;
}

export interface Field {
  /** False when WebGL2 is unavailable. Every method is then a harmless no-op. */
  readonly ok: boolean;
  /** The values currently on screen, on their way to the targets. */
  readonly cur: FieldValues;
  /** How far the page is scrolled while the scene scrolls along with it. */
  offsetY: number;
  /** Resolves once the land mask has loaded (or failed to). */
  readonly loaded: Promise<void>;
  set(target?: FieldTarget): void;
  /** Draws one frame. The running field calls this itself; a still field is drawn by its owner. */
  frame(now?: number): void;
  destroy(): void;
  hit(x: number, y: number): boolean;
  grab(x: number, y: number): boolean;
  drag(dx: number, dy: number, dt?: number): void;
  release(): void;
  /** Pointer position in CSS pixels of the window, or null when it is gone. */
  pointer(x: number | null, y?: number): void;
  /** The opening snaps shut: colour floods the picture and then releases it towards the next target. */
  flood(): void;
  /** The page switches between "scrolls along" and "stays put": the reference changes, the picture stays. */
  shift(offset: number): void;
  /** Where a place on the globe currently is in the window, and whether it is on the near side. */
  project(lon: number, lat: number): { x: number; y: number; front: boolean } | null;
}

type Vec3 = [number, number, number];
const geoDir = (lon: number, lat: number): Vec3 => {
  const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180;
  return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)];
};

const VERTEX_SHADER = '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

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
  let placeA: LonLat = [0, 0], placeB: LonLat = [0, 0], points: readonly GlobePoint[] = [], cdir: readonly [number, number] = [0.62, 0.78];
  let first = true;
  const setTargets = (o: FieldTarget = {}): void => {
    for (const key of FIELD_KEYS) { const v = o[key]; if (typeof v === 'number' && Number.isFinite(v)) tgt[key] = v; }
    if (o.a) placeA = o.a;
    if (o.b) placeB = o.b;
    if (o.pts) points = o.pts;
    if (o.cdir) cdir = o.cdir;
    if (o.snap || first) { Object.assign(cur, tgt); first = false; }
  };
  const inert: Field = {
    ok: false, cur, offsetY: 0, loaded: Promise.resolve(), set: setTargets,
    frame() {}, destroy() {}, hit: () => false, grab: () => false, drag() {}, release() {}, pointer() {}, flood() {}, shift() {}, project: () => null,
  };

  const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: still, powerPreference: 'high-performance' });
  if (!gl) return inert;
  const vertex = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER), fragment = compile(gl, gl.FRAGMENT_SHADER, FIELD_FRAGMENT_SHADER);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) return inert;
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return inert;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const locations = new Map<string, WebGLUniformLocation | null>();
  const U = (name: string): WebGLUniformLocation | null => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name) ?? null;
  };
  gl.uniform1i(U('u_land'), 0);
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

  let ready = 0, destroyed = false;
  const texture = gl.createTexture();
  const loaded = new Promise<void>((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (!destroyed) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        ready = 1;
      }
      resolve();
    };
    img.onerror = () => resolve();
    img.src = '/land.webp'; // 1024 × 512: the mask is never sampled finer than this (u_lod below assumes this width)
  });

  let px = 1;
  const resize = (): void => {
    px = still ? 1 : Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(still ? canvas.width : canvas.clientWidth * px), h = Math.round(still ? canvas.height : canvas.clientHeight * px);
    if (!still && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const reducedMotion = still ? null : matchMedia('(prefers-reduced-motion: reduce)');
  const pointer = { x: 0, y: 0, on: false }, follow = { x: 0, y: 0, set: false };
  // What the hand adds to the globe, on top of the scene.
  const hand = { lon: 0, lat: 0, v: 0, held: false, at: -1e9 };
  let last = 0, time = 0, spinAcc = 0, offsetY = 0;
  let mat: number[] = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const pts = new Float32Array(160);

  const frame = (now = 0): void => {
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0);
    last = now;
    const calm = still || Boolean(reducedMotion?.matches);
    if (!calm) time += dt;
    const k = calm ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const key of FIELD_KEYS) {
      if (key === 'lon') cur.lon += (((tgt.lon - cur.lon + 540) % 360) - 180) * k; // the short way round
      else cur[key] += (tgt[key] - cur[key]) * k;
    }
    // Once it no longer turns by itself, the accumulated angle moves into lon: that way it finds the shortest path to the target.
    if (tgt.spin === 0 && spinAcc) { cur.lon = (cur.lon + spinAcc) % 360; spinAcc = 0; }
    spinAcc = calm ? 0 : (spinAcc + cur.spin * dt) % 360;
    if (!hand.held) {
      // Released: the momentum runs out. If the globe turns by itself, it stays where the hand left it;
      // if the scene points at a place, it returns there after a moment.
      const back = calm ? 1 : now - hand.at > 1200 ? 1 - Math.exp(-dt * 2.2) : 0;
      if (!calm) { hand.lon += hand.v * dt; hand.v *= Math.exp(-dt * 3); }
      if (tgt.spin !== 0 && !calm) { spinAcc = (spinAcc + hand.lon) % 360; hand.lon = 0; } else hand.lon -= hand.lon * back;
      hand.lat -= hand.lat * back;
    }
    resize();
    const lon = ((cur.lon + spinAcc + hand.lon) * Math.PI) / 180, ax = ((cur.pitch - cur.lat - hand.lat) * Math.PI) / 180, rz = (cur.roll * Math.PI) / 180;
    const cy = Math.cos(lon), sy = Math.sin(lon), cxr = Math.cos(ax), sxr = Math.sin(ax), cz = Math.cos(rz), sz = Math.sin(rz);
    // world = Ry(lon) · Rx(pitch − lat) · Rz(roll) · view, column by column for uniformMatrix3fv
    mat = [
      cy * cz + sy * sxr * sz, cxr * sz, -sy * cz + cy * sxr * sz,
      -cy * sz + sy * sxr * cz, cxr * cz, sy * sz + cy * sxr * cz,
      sy * cxr, -sxr, cy * cxr,
    ];
    at = 0;
    send('u_res', canvas.width, canvas.height);
    send('u_px', px);
    send('u_t', time + 40);
    send('u_globe', cur.gx, cur.gy - offsetY, Math.max(1, cur.gr));
    note(mat);
    gl.uniformMatrix3fv(U('u_rot'), false, mat);
    send('u_lod', Math.max(0, Math.log2(1024 / (2 * Math.PI * Math.max(1, cur.gr) * px))));
    send('u_ready', ready);
    send('u_halo', cur.halo);
    send('u_warm', cur.warm);
    const n = Math.min(40, points.length);
    for (let i = 0; i < n; i++) { const p = points[i]; if (p) pts.set([...geoDir(p[0], p[1]), p[2] ?? 1], i * 4); }
    note(pts);
    gl.uniform4fv(U('u_pts[0]'), pts);
    note([n]);
    gl.uniform1i(U('u_npts'), n);
    send('u_a', ...geoDir(placeA[0], placeA[1]), cur.aS);
    send('u_b', ...geoDir(placeB[0], placeB[1]), cur.bS);
    send('u_arc', cur.arc);
    // Two cells: bound, they face each other (sep = distance in diameters). Free, the first stays at the anchor and
    // the second follows the pointer; without a pointer it swings around the direction `oa`. With reduced motion it stands still.
    const R = cur.cr, anx = cur.cx, any = cur.cy - offsetY;
    let c1x = anx - cdir[0] * cur.sep * R, c1y = any - cdir[1] * cur.sep * R, c2x = anx + cdir[0] * cur.sep * R, c2y = any + cdir[1] * cur.sep * R;
    if (cur.free > 0.002) {
      const orbit = R * (1.3 + 0.35 * Math.sin(time * 0.43));
      const ang = cur.oa + (calm ? 0 : Math.sin(time * 0.5) * 0.6);
      const tx = pointer.on ? pointer.x : anx + Math.cos(ang) * orbit * 1.1, ty = pointer.on ? pointer.y : any + Math.sin(ang) * orbit * 0.9;
      if (!follow.set) Object.assign(follow, { x: tx, y: ty, set: true });
      const kf = calm ? 1 : 1 - Math.exp(-dt * 5);
      follow.x += (tx - follow.x) * kf;
      follow.y += (ty - follow.y) * kf;
      const f = cur.free;
      c1x += (anx - c1x) * f; c1y += (any - c1y) * f;
      c2x += (follow.x - c2x) * f; c2y += (follow.y - c2y) * f;
    } else follow.set = false;
    send('u_c1', c1x, c1y, R, cur.cshow);
    send('u_c2', c2x, c2y, 1 + (cur.r2 - 1) * Math.min(1, cur.free * 1.2), cur.twin);
    send('u_heat', cur.heat);
    send('u_open', cur.ox, cur.oy, Math.max(1, cur.orx), Math.max(1, cur.ory));
    send('u_liq', cur.liq, Math.max(40, cur.lw));
    if (fresh) gl.drawArrays(gl.TRIANGLES, 0, 3);
    fresh = false;
  };

  let raf = 0;
  const loop = (now: number): void => { frame(now); raf = requestAnimationFrame(loop); };
  const onVisibility = (): void => {
    cancelAnimationFrame(raf);
    // A tab that was hidden may have lost its picture: the next frame is drawn whatever it shows.
    if (!document.hidden) { last = 0; sent.length = 0; raf = requestAnimationFrame(loop); }
  };

  const hit = (x: number, y: number): boolean => Math.hypot(x - cur.gx, y - (cur.gy - offsetY)) < cur.gr;
  const field: Field = {
    ok: true, cur, loaded, set: setTargets, frame, hit,
    get offsetY() { return offsetY; },
    set offsetY(value: number) { offsetY = value; },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', onVisibility);
      // A still field owns its throwaway canvas and frees the GPU memory at once. The page's canvas keeps its
      // context: a canvas hands out the same one again, and a lost context could not draw a second time.
      if (still) gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
    // Grabbing: the surface follows the finger. One pixel equals the angle it covers on the sphere.
    grab(x, y) { if (!hit(x, y)) return false; hand.held = true; hand.v = 0; return true; },
    drag(dx, dy, dt = 0.016) {
      const deg = 57.3 / Math.max(60, cur.gr), d = -dx * deg;
      hand.lon += d;
      hand.v = d / Math.max(0.008, dt);
      hand.lat = Math.max(-55, Math.min(55, hand.lat + dy * deg));
    },
    release() { hand.held = false; hand.at = last; hand.v = Math.max(-240, Math.min(240, hand.v)); },
    pointer(x, y = 0) { if (x == null) pointer.on = false; else Object.assign(pointer, { x, y, on: true }); },
    flood() { if (!reducedMotion?.matches) { cur.orx = Math.min(cur.orx, 30); cur.ory = Math.min(cur.ory, 30); } },
    shift(offset) { const d = offset - offsetY; cur.cy += d; cur.gy += d; offsetY = offset; },
    project(lon, lat) {
      const w = geoDir(lon, lat);
      const v = [0, 1, 2].map((c) => (mat[c * 3] ?? 0) * w[0] + (mat[c * 3 + 1] ?? 0) * w[1] + (mat[c * 3 + 2] ?? 0) * w[2]) as Vec3;
      return { x: cur.gx + v[0] * cur.gr, y: cur.gy - offsetY - v[1] * cur.gr, front: v[2] > 0.08 };
    },
  };
  if (!still) {
    document.documentElement.classList.add('has-field');
    document.addEventListener('visibilitychange', onVisibility);
    raf = requestAnimationFrame(loop);
  }
  return field;
}
