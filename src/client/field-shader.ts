// The fragment shader behind every page. See field.ts for what it draws and how it is driven.
// The material is that of Wrapped 2026, studied frame by frame (research/spotify-press): a charcoal stage in a violet
// haze, a few thick, soft sound rings around the middle, liquid echo bands in the corners, streaks of light, and
// objects of iridescent chrome. The shapes are our own: the object is the mark, eight cells that melt into each other.
export const CELL_COUNT = 9;
export const FIELD_FRAGMENT_SHADER = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_t; uniform float u_px;
uniform vec4 u_rings;    // strength, radius of the calm middle (in heights), beat, travel (phase)
uniform vec4 u_more;     // strength of the rings at the bottom, echo bands in the corners, streaks of light, sideways lean of the rings
uniform vec3 u_flood;    // how far the aura has closed over the picture (0 to 1), look (0 Beat, 1 Echo), lift (0 to 1: no dark tones)
uniform float u_top;     // the aura fills the top of the picture down to this fraction of the height
uniform vec3 u_cells[${CELL_COUNT}];   // centre and radius in CSS pixels
uniform vec4 u_hole;     // the opening: centre, radius; blend radius of the cells
uniform vec4 u_ink;      // the story colour, visibility of the cells
uniform vec2 u_chrome;   // 1: the cells are iridescent chrome, 0: flat ink; strength of the glow behind them

float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+vec3(11.3,7.1,3.7); a *= 0.5; } return s/0.9375; }
float smin(float a, float b, float k){ float h = clamp(0.5+0.5*(b-a)/k, 0.0, 1.0); return mix(b, a, h) - k*h*(1.0-h); }

const vec3 STAGE = vec3(0.1216), DEEP = vec3(0.0549);
const vec3 VIOLET = vec3(0.33,0.25,0.92), BLUE = vec3(0.26,0.45,1.0), OLIVE = vec3(0.42,0.56,0.09), CREAM = vec3(0.93,0.91,0.66);
const vec3 A_OLIVE = vec3(0.235,0.329,0.141), A_CORAL = vec3(0.988,0.424,0.424), A_PINK = vec3(0.894,0.518,0.612), A_LAV = vec3(0.612,0.612,0.988),
  A_PALE = vec3(0.706,0.8,0.988), A_ICE = vec3(0.8,0.988,0.988), A_BLUE = vec3(0.329,0.612,0.988), A_MINT = vec3(0.047,0.8,0.518), A_EMBER = vec3(0.235,0.141,0.141);

// The eight cells as one body: distance to its surface in CSS pixels, negative inside.
float body(vec2 p){
  float d = 1e9;
  for (int i = 0; i < ${CELL_COUNT}; i++) { if (u_cells[i].z > 0.3) d = smin(d, length(p - u_cells[i].xy) - u_cells[i].z, u_hole.w); }
  if (u_hole.z > 0.3) d = max(d, u_hole.z - length(p - u_hole.xy));
  return d;
}
// Sound rings as Wrapped draws them: a few thick, soft rings around the middle, seen only above and below it.
// Each has a violet glow, a blue body and an olive core; the widest ones carry a pale highlight.
vec3 rings(vec2 p, vec2 view){
  float wide = mix(1.25, 2.3, smoothstep(0.7, 1.9, view.x/view.y));
  vec2 q = (p - view*vec2(0.5 + u_more.w, 0.5)) / vec2(wide, 1.0);
  float r = length(q) / view.y;
  r += (fbm(vec3(q/view.y*2.2, u_t*0.1)) - 0.5) * 0.03;
  float up = abs(q.y) / max(length(q), 1.0);
  float sector = smoothstep(0.34, 0.9, up) * (q.y > 0.0 ? u_more.x : 1.0);
  float calm = u_rings.y * (1.0 - 0.18*u_rings.z);
  float grow = smoothstep(calm, calm + 0.34, r);                    // rings widen and brighten on their way out
  float f = fract(r/0.118 - u_rings.w);
  float w = 1.0 - abs(f - 0.5)*2.0;                                 // 0 between two rings, 1 on a ring's ridge
  float thick = mix(0.22, 0.7, grow);
  float u = clamp((w - (1.0 - thick)) / thick, 0.0, 1.0);
  vec3 c = VIOLET * smoothstep(0.0, 0.4, u) * 0.62;
  c = mix(c, BLUE, smoothstep(0.3, 0.56, u));
  c = mix(c, OLIVE, smoothstep(0.56, 0.8, u));
  c = mix(c, CREAM, smoothstep(0.9, 1.0, u) * smoothstep(0.7, 1.0, grow) * 0.7);
  return c * sector * smoothstep(0.0, 0.22, grow) * u_rings.x * (0.86 + 0.5*u_rings.z);
}
// Echo: liquid bands in two opposite corners, each band a run through blue, mint, cream and the story colour.
vec3 echo(vec2 s, vec2 view, out float cover){
  float asp = view.x/view.y;
  float n = fbm(vec3(s*1.5, u_t*0.06));
  float reach = clamp(asp/1.5, 0.44, 1.0);                             // on a narrow screen the corners stay corners
  float m = max(1.0 - length((s - vec2(asp*0.04, -0.02)) * vec2(1.0, 1.5)) / (0.62*reach), 1.0 - length((s - vec2(asp*0.97, 1.03)) * vec2(1.0, 1.5)) / (0.66*reach));
  float e = m + (n - 0.5)*0.75;
  cover = smoothstep(0.0, 0.07, e) * u_more.y;
  float f = fract(e*1.9 - u_t*0.03);
  vec3 c = mix(u_ink.rgb, vec3(0.08, 0.2, 0.75), smoothstep(0.0, 0.2, f));
  c = mix(c, A_MINT, smoothstep(0.24, 0.42, f));
  c = mix(c, A_ICE, smoothstep(0.46, 0.58, f));
  c = mix(c, A_BLUE, smoothstep(0.64, 0.8, f));
  return mix(c, u_ink.rgb, smoothstep(0.86, 1.0, f));
}
// Streaks of light from the middle outwards, as when a story jumps through the years.
vec3 streaks(vec2 p, vec2 view){
  vec2 q = p - view*vec2(0.5, 0.48);
  float r = length(q) / view.y, a = atan(q.y, q.x);
  vec3 c = vec3(0.0);
  for (int k = 0; k < 2; k++) {
    float n = k == 0 ? 46.0 : 27.0, cell = floor((a/6.2831853 + 0.5)*n), rnd = hash(vec3(cell, float(k)*7.0, 3.0));
    if (rnd < 0.64) continue;
    float across = abs(fract((a/6.2831853 + 0.5)*n) - 0.5);
    float along = fract(r*(0.9 + rnd) - u_t*(0.22 + rnd*0.3) + rnd*5.0);
    float dash = smoothstep(0.0, 0.5, along) * smoothstep(1.0, 0.72, along);
    float line = smoothstep(0.24*(0.3 + r), 0.0, across*(0.35 + r*2.4)) ;
    c += mix(mix(VIOLET, u_ink.rgb, 0.4), mix(OLIVE, CREAM, rnd), smoothstep(0.6, 1.0, along)) * line * dash * smoothstep(0.16, 0.6, r) * 0.8;
  }
  return c * u_more.z;
}
vec3 aura(vec2 s, float look, float lift){
  vec2 q = s*0.9;
  vec2 w = vec2(fbm(vec3(q*0.8, u_t*0.045)), fbm(vec3(q*0.8 + 5.2, u_t*0.045)));
  float v = fbm(vec3(q + 1.7*w, u_t*0.03));
  v = smoothstep(0.2, 0.8, v);
  v = mix(v, 0.3 + 0.7*v, lift);
  vec3 beat = mix(STAGE, A_OLIVE, smoothstep(0.0,0.14,v));
  beat = mix(beat, A_CORAL, smoothstep(0.16,0.32,v));
  beat = mix(beat, A_PINK, smoothstep(0.34,0.46,v));
  beat = mix(beat, A_LAV, smoothstep(0.48,0.62,v));
  beat = mix(beat, A_PALE, smoothstep(0.64,0.8,v));
  beat = mix(beat, A_ICE, smoothstep(0.82,0.98,v));
  vec3 echoLook = mix(A_EMBER, A_CORAL, smoothstep(0.1,0.34,v));
  echoLook = mix(echoLook, A_MINT, smoothstep(0.42,0.54,v));
  echoLook = mix(echoLook, A_BLUE, smoothstep(0.56,0.7,v));
  echoLook = mix(echoLook, A_PALE, smoothstep(0.74,0.9,v));
  return mix(beat, echoLook, look);
}
// Chrome that has soaked up the colours around it. \`e\` runs from the top of a body (0) over the part that faces
// the viewer (0.5) to its underside (1): a pale highlight, coral, a dark band, the story colour, a dark band, mint, blue.
vec3 chrome(float e){
  vec3 face = mix(A_CORAL, u_ink.rgb, 0.6) * 0.92;
  vec3 c = mix(vec3(1.0, 0.95, 0.92), A_CORAL, smoothstep(0.0, 0.1, e));
  c = mix(c, vec3(0.11, 0.03, 0.07), smoothstep(0.19, 0.27, e));
  c = mix(c, face, smoothstep(0.29, 0.4, e));
  c = mix(c, mix(A_LAV, u_ink.rgb, 0.4), smoothstep(0.54, 0.64, e));
  c = mix(c, vec3(0.05, 0.04, 0.14), smoothstep(0.66, 0.73, e));
  c = mix(c, A_MINT, smoothstep(0.75, 0.84, e));
  return mix(c, A_BLUE, smoothstep(0.88, 1.0, e));
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_px;   // CSS pixels, y pointing down
  vec2 view = u_res / u_px;
  vec2 uv = p / view;
  vec2 s = p / view.y;
  float asp = view.x / view.y;
  vec3 col = mix(DEEP, STAGE, smoothstep(0.0, 0.5, uv.y));

  // The violet haze every Wrapped story stands in: two wide lights that wander slowly, tinted by the story colour.
  vec3 haze = mix(VIOLET, u_ink.rgb, 0.3);
  vec2 h1 = vec2(asp*(0.14 + 0.1*sin(u_t*0.07)), 0.1 + 0.08*cos(u_t*0.05)), h2 = vec2(asp*(0.9 + 0.08*cos(u_t*0.06)), 0.88 + 0.07*sin(u_t*0.045));
  col += haze * (exp(-dot(s-h1, s-h1)/0.16)*0.2 + exp(-dot(s-h2, s-h2)/0.2)*0.17);

  if (u_more.z > 0.003) col += streaks(p, view);
  if (u_rings.x > 0.003) col += rings(p, view);
  float corner = 0.0;
  if (u_more.y > 0.003) { vec3 bands = echo(s, view, corner); col = mix(col, bands, corner); }

  float edge = (fbm(vec3(s*1.6, u_t*0.16)) - 0.5);
  bool needAura = u_top > 0.002 || u_flood.x > 0.002;
  vec3 a = needAura ? aura(s, u_flood.y, u_flood.z) : vec3(0.0);
  if (u_top > 0.002) col = mix(col, a, smoothstep(0.02, -0.02, uv.y - u_top + edge*0.1));

  if (u_ink.w > 0.003) {
    float d = body(p);
    // A glow in the story colour behind the object, as behind the objects of "sound status".
    col += mix(VIOLET, u_ink.rgb, 0.45) * exp(-max(d, 0.0)/(u_hole.w*3.6)) * 0.34 * u_chrome.y * u_ink.w;
    float inside = smoothstep(0.8, -0.8, d);
    if (inside > 0.001) {
      vec3 flat_ = u_ink.rgb, c = flat_;
      if (u_chrome.x > 0.01) {
        // The surface is a soft landscape of domes, one per cell: level on top of each cell, steep at its rim, and
        // smooth where two cells melt. Its slope is the normal a light would see.
        float sum = 0.0, radius = 0.0; vec2 slope = vec2(0.0);
        for (int i = 0; i < ${CELL_COUNT}; i++) {
          float cr = u_cells[i].z;
          if (cr < 0.3) continue;
          vec2 to = p - u_cells[i].xy;
          float wgt = exp(-dot(to, to) / (0.9*cr*cr));
          sum += wgt; radius += wgt*cr; slope += wgt * to / (0.45*cr*cr);
        }
        vec2 n = slope * (radius / max(sum, 1e-4)) * 0.45 / max(sum, 1e-4);
        if (u_hole.z > 0.3) { vec2 to = p - u_hole.xy; n -= to / u_hole.z * exp(-dot(to, to) / (2.6*u_hole.z*u_hole.z)) * 1.3; }   // the opening dips inwards
        n /= max(1.0, length(n));
        float nz = sqrt(max(0.0, 1.0 - dot(n, n)));
        float e = 0.5 + n.y*0.46 + n.x*0.14 + (fbm(vec3(p/view.y*5.0, u_t*0.1)) - 0.5)*0.16 + 0.04*sin(u_t*0.4);
        vec3 metal = chrome(clamp(e, 0.0, 1.0));
        metal = mix(metal, u_ink.rgb, 0.16) + mix(u_ink.rgb, vec3(1.0), 0.4) * pow(1.0 - nz, 3.0) * 0.28;   // tinted by the story, lit at the rim
        metal += vec3(1.0, 0.96, 0.92) * smoothstep(0.82, 1.0, nz) * smoothstep(0.34, 0.1, e) * 0.5;       // a soft sheen on top
        c = mix(flat_, metal, u_chrome.x);
      }
      col = mix(col, c, inside * u_ink.w);
    }
  }

  // The flood: aura closes over the picture from the top and the bottom, with a liquid edge.
  if (u_flood.x > 0.002) {
    float e = min(uv.y, 1.0 - uv.y) + edge*0.2*smoothstep(0.0, 0.25, u_flood.x);
    col = mix(col, a, smoothstep(0.02, -0.02, e - u_flood.x*0.64));
  }

  col += (hash(vec3(gl_FragCoord.xy, fract(u_t)*91.0)) - 0.5) * (0.035 + 0.07*dot(col, vec3(0.33)));   // grain, stronger on colour
  o = vec4(col, 1.0);
}`;
