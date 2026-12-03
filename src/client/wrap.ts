// Heat seen through a false-colour camera: rings rising from two edges, soft streaks along a diagonal, or broad
// bands from two corners, each level of heat in a colour of its own. This is the material of the Wrapped 2026 stories.
//
// The shapes, their numbers and the three palettes are those of "Wrap" by Blake Cyze
// (https://ittybitty.dev/shaders/wrap, MIT licence, Copyright (c) 2026 Blake; public/vendor/wrap/LICENSE.txt). The shader function `heat` in
// field-shader.ts is a port of the same source. Here it is one layer of our own picture instead of a picture of its own.

/** Stops a palette is read through in the shader, from cold (the stage) to hot. */
export const WRAP_STOPS = 16;

// From cold to hot, 64 sRGB colours each, packed as hex.
const PALETTES = {
  violet:
    '1c1c1c1e1d1f1f1e23211e28221f2d2420332621382823402b24482e275231295c342b67372d713a2f7b3d3286413592' +
    '44399f493dac4d41ba5148c75552ce595dd15c67d55f70d66177cd627fc46687c9698dd96d99e170a6d76fa6c16b9ead' +
    '699a9b6698886495756190625e8a515a8542588035557b2655781c597b1f5d8128618632668b3a6a90436e964c739b56' +
    '78a1607ca66c81ac7686b2818ab78b8fbd9694c3a298c9ac9dceb6a1d2c0a4d7c8a8dbd1abdfd9afe3e0c5ebebfffeff',
  lime:
    '1c1c1c1e1f1e20221e22271f232b1f25301f2735202a3b212d4322314b22355324395a253d6026406626416c26417026' +
    '407426417926447d28487e294c792a51742a58722b63702d706f2f7e6c328c69349b6539aa6140b85d42cb5841dc5447' +
    'd85655ca5b64bf5e74b86287b0659ba66ab09d6fc29574d38e78e2897dee8885f68b8efa8f97fb92a1fc96acfd9bb5fe' +
    'a0bffea4c8fea9d1feafdcfeb1e6fdaae7fa9ee0f693dcf289daee80d9ea76d7e66bd4e15fd0dc51cad741c4d030bcc9',
  prism:
    '1c1c1c1d1d1d1f1f1f221f1f251f1f291f202d2021312523342a263b2928452828502a2b5a2d2d6432307038337e3d36' +
    '8d41389d4539ae4a39bc5339c05f38ba6a38ad73389e7b3a8f7a3e8173447376496684505a93544ba5553bb4582dba64' +
    '25b77424ae832ba4922f9ca42996b42591c0298ccd2c86d92d81e4317fed3682f13a87f23e8bf3428ef34492f44794f4' +
    '4a97f54d9bf653a1f65ca8f565b0f570b7f879c1fa84c8fc8fc7fd98c7fe9ccffe9bd9fe9be1fe9ee9fea2f2fea7f9ff',
};

function stops(hex: string): Float32Array {
  const out = new Float32Array(WRAP_STOPS * 3);
  for (let i = 0; i < WRAP_STOPS; i++) {
    const at = Math.round((i * 63) / (WRAP_STOPS - 1)) * 6;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = parseInt(hex.slice(at + c * 2, at + c * 2 + 2), 16) / 255;
  }
  return out;
}

// form: 0 rings, 1 streaks. Rings sit at even steps of log distance from a point past the edge (focus, density), bend
// up at their ends (bend), fade by depth between them and by spread and taper overall, over a haze (glow: strength,
// spread, taper). Streaks are stretched blobs along a lane (streak: length, lane, scatter, thickness).
// mirror: strength of the second source, its extra reach, its turn in degrees, its phase in rings.
const LOOKS = {
  arcs: { form: 0, angle: 0, intensity: 0.946, density: 9.26, focus: 0.57, bend: 2.88, depth: 1, spread: 0.181, taper: 1.46, shape: 1.27, offset: 0, glow: [0.62, 0.122, 0.46], warp: 0, mirror: [0.95, 0.01, 0, 0.17], streak: [0.35, 0.2, 0.12, 0.07] },
  ribbons: { form: 1, angle: 28, intensity: 1.1, density: 9.26, focus: 0.57, bend: 2.88, depth: 1, spread: 0.181, taper: 1.46, shape: 1.27, offset: 0, glow: [0.12, 0.3, 0.3], warp: 0.3, mirror: [0.8, 0.1, 0, 0.17], streak: [0.22, 0.22, 0.14, 0.055] },
  rainbow: { form: 0, angle: 192, intensity: 0.97, density: 11.05, focus: 1.137, bend: -0.74, depth: 0.7, spread: 0.136, taper: 0.33, shape: 3, offset: 0.22, glow: [0, 0.122, 0.46], warp: 0, mirror: [0.91, 0.204, 20.3, 0], streak: [0.35, 0.2, 0.12, 0.07] },
} as const;

/** What the shader needs for one look, ready to send. */
export interface Wrap {
  /** strength on screen (filled in per frame), form, intensity, warp */
  a: [number, number, number, number];
  /** density, focus, bend, depth */
  b: readonly number[];
  /** spread, taper, shape, offset */
  c: readonly number[];
  glow: readonly number[];
  /** towards the first source, towards the second */
  dir: readonly number[];
  /** the second source: strength, extra reach, phase in rings */
  mirror: readonly number[];
  streak: readonly number[];
  stops: Float32Array;
}

function wrap(look: keyof typeof LOOKS, palette: keyof typeof PALETTES, turn = 0): Wrap {
  const k = LOOKS[look], a = ((k.angle + turn) * Math.PI) / 180, a2 = ((k.angle + turn + 180 + k.mirror[2]) * Math.PI) / 180;
  return {
    a: [0, k.form, k.intensity, k.warp], b: [k.density, k.focus, k.bend, k.depth], c: [k.spread, k.taper, k.shape, k.offset], glow: k.glow,
    dir: [Math.sin(a), Math.cos(a), Math.sin(a2), Math.cos(a2)], mirror: [k.mirror[0], k.mirror[1], k.mirror[3]], streak: k.streak, stops: stops(PALETTES[palette]),
  };
}

/** The looks a scene can ask for by name. */
export const WRAPS = {
  arcs: wrap('arcs', 'violet'),
  prismArcs: wrap('arcs', 'prism'),
  ribbons: wrap('ribbons', 'lime'),
  // The same streaks along the other diagonal.
  violetRibbons: wrap('ribbons', 'violet', -56),
  rainbow: wrap('rainbow', 'prism'),
};
export type WrapName = keyof typeof WRAPS;
