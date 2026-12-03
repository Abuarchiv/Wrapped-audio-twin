// The fragment shader behind every page. See field.ts for what it draws and how it is driven.
export const FIELD_FRAGMENT_SHADER = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_t; uniform float u_px;
uniform vec3 u_globe; uniform mat3 u_rot; uniform float u_lod; uniform sampler2D u_land; uniform float u_ready;
uniform float u_halo; uniform float u_warm;
uniform vec4 u_pts[40]; uniform int u_npts;
uniform vec4 u_a; uniform vec4 u_b; uniform float u_arc;
uniform vec4 u_c1; uniform vec4 u_c2; uniform float u_heat;
uniform vec4 u_open; uniform vec2 u_liq;   // opening (centre x, y, semi-axes x, y in CSS pixels); (strength, band width in px)

float hash(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float vnoise(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x), f.y), f.z); }
float fbm(vec3 p){ float a = 0.5, s = 0.0; for(int i=0;i<4;i++){ s += a*vnoise(p); p = p*2.03+vec3(11.3,7.1,3.7); a *= 0.5; } return s/0.9375; }

const vec3 OLIVE = vec3(0.33,0.38,0.07), CORAL = vec3(1.0,0.37,0.39), LAV = vec3(0.62,0.55,1.0), ICE = vec3(0.90,0.97,1.0), TURQ = vec3(0.26,0.83,0.80), TEAL = vec3(0.09,0.60,0.62), LIME = vec3(0.80,0.96,0.42);
vec3 thermal(float t){
  vec3 c = mix(vec3(0.0), OLIVE, smoothstep(0.0,0.06,t));
  c = mix(c, CORAL, smoothstep(0.06,0.16,t));
  c = mix(c, LAV, smoothstep(0.19,0.34,t));
  c = mix(c, ICE, smoothstep(0.38,0.52,t));
  c = mix(c, TURQ, smoothstep(0.56,0.72,t));
  return mix(c, TEAL, smoothstep(0.82,1.0,t));
}
// The bands of Wrapped, in a loop: black, moss, green, turquoise, blue, lavender, coral, dark red, black.
vec3 bands(float x){
  vec3 c = mix(vec3(0.0), vec3(0.10,0.30,0.03), smoothstep(0.0,0.10,x));
  c = mix(c, vec3(0.36,0.86,0.25), smoothstep(0.10,0.20,x));
  c = mix(c, TURQ, smoothstep(0.20,0.31,x));
  c = mix(c, vec3(0.22,0.36,0.98), smoothstep(0.31,0.44,x));
  c = mix(c, LAV, smoothstep(0.44,0.55,x));
  c = mix(c, CORAL, smoothstep(0.57,0.70,x));
  c = mix(c, vec3(0.30,0.04,0.06), smoothstep(0.72,0.84,x));
  return mix(c, vec3(0.0), smoothstep(0.86,1.0,x));
}
float pulse(vec3 w, vec4 m, float speed){
  if (m.w <= 0.0) return 0.0;
  float u = 1.0/u_globe.z;                       // one CSS pixel as an angle
  float a = acos(clamp(dot(w, m.xyz), -1.0, 1.0));
  float k = fract(u_t*speed);
  float ring = exp(-pow((a - k*54.0*u)/(2.4*u), 2.0)) * (1.0-k);
  return m.w * (smoothstep(9.0*u, 6.5*u, a)*1.6 + exp(-a*a/(420.0*u*u))*0.6 + ring*0.9);
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_px;   // CSS pixels, y pointing down
  vec2 view = u_res / u_px;
  vec2 s = p / view.y;
  vec3 col = vec3(0.027,0.031,0.024);

  // Liquid bands: distance to the edge of the opening, bent by noise. Each band width runs through the colours once.
  if (u_liq.x > 0.003) {
    vec2 e = (p - u_open.xy) / max(u_open.zw, vec2(1.0));
    float r = length(e);
    float px = (r - 1.0) * min(u_open.z, u_open.w) / max(0.35, mix(1.0, r, 0.6));   // approximate distance to the edge in pixels
    vec2 wp = s*1.25;
    float n1 = fbm(vec3(wp + 0.55*vec2(fbm(vec3(wp*0.8, u_t*0.035)), fbm(vec3(wp*0.8 + 7.3, u_t*0.035))), u_t*0.022));
    float dd = px + (n1 - 0.5) * u_liq.y * 2.6;
    float x = dd / u_liq.y - u_t*0.02;
    vec3 lc = bands(fract(x)) * (0.82 + 0.3*fbm(vec3(s*2.6, u_t*0.05)));
    float m = smoothstep(0.0, u_liq.y*0.22, dd);
    col = mix(col, lc, m * u_liq.x);
    col += vec3(0.06,0.16,0.02) * exp(-max(-dd, 0.0)/(u_liq.y*0.5)) * (1.0-m) * u_liq.x;   // a moss glow reaching into the opening
  }

  // Globe
  vec2 q = (p - u_globe.xy) / u_globe.z; q.y = -q.y;
  float d = length(q);
  if (u_globe.z > 6.0) {
    float ang = atan(q.y, q.x);
    float wob = fbm(vec3(cos(ang)*1.3, sin(ang)*1.3, u_t*0.05)) - 0.5;
    float ringPos = 1.0 + 0.24*min(1.0, 300.0/u_globe.z) + 0.16*wob;
    float ringW = (0.2 + 0.12*wob) * min(1.0, 420.0/u_globe.z) + 0.02;
    float ring = exp(-pow((d - ringPos)/ringW, 2.0)) * smoothstep(0.2, 0.75, fbm(vec3(q*1.1 + 3.0, u_t*0.04)) + 0.25);
    vec3 haloCol = mix(mix(vec3(0.06,0.15,0.01), vec3(0.22,0.38,0.04), ring), mix(vec3(0.30,0.08,0.05), vec3(0.95,0.40,0.26), ring), u_warm);
    col += haloCol * ring * u_halo * smoothstep(0.93,1.05,d);
  }
  if (d < 1.0 && u_globe.z > 6.0) {
    float z = sqrt(1.0 - d*d);
    vec3 w = u_rot * vec3(q, z);
    vec2 uv = vec2(atan(w.x, w.z)/6.2831853 + 0.5, 0.5 - asin(clamp(w.y,-1.0,1.0))/3.14159265);
    float m1 = textureLod(u_land, uv, max(u_lod + 0.6, 0.1)).r;
    float m2 = textureLod(u_land, uv, 2.2).r;
    float aa = fwidth(m1)*1.1 + 0.015;
    float land = smoothstep(0.5-aa, 0.5+aa, m1) * u_ready;
    float inland = smoothstep(0.5, 0.84, m2);
    vec3 np = w*3.9 + vec3(0.0, u_t*0.02, u_t*0.012);
    float v = 0.62*fbm(np + 0.75*fbm(np*1.5 + 4.0)) + 0.38*fbm(np*2.4 + 9.0);
    float t = mix(0.12, clamp(0.58 + (v-0.5)*2.9, 0.135, 1.0), inland);
    t = mix(t, floor(t*10.0+0.5)/10.0, 0.25);
    vec3 g = thermal(t) * land;
    // waiting cards and the two places
    float sig = 0.0;
    for (int i=0;i<40;i++){ if (i >= u_npts) break; float a = acos(clamp(dot(w, u_pts[i].xyz), -1.0, 1.0)); sig += u_pts[i].w * (smoothstep(5.0/u_globe.z, 3.2/u_globe.z, a) + 0.45*exp(-a*a/(150.0/(u_globe.z*u_globe.z)))) * (0.72+0.28*sin(u_t*1.7+float(i)*2.4)); }
    g = mix(g, LIME, clamp(sig,0.0,1.0));
    float pa = pulse(w, u_a, 0.33), pb = pulse(w, u_b, 0.33);
    g = mix(g, mix(CORAL, vec3(1.0), clamp(pa-0.6,0.0,1.0)), clamp(pa,0.0,1.0));
    g = mix(g, mix(LIME, vec3(1.0), clamp(pb-0.6,0.0,1.0)), clamp(pb,0.0,1.0));
    if (u_arc > 0.0) {
      vec3 n = normalize(cross(u_a.xyz, u_b.xyz) + vec3(1e-5));
      vec3 mid = normalize(u_a.xyz + u_b.xyz);
      float half_ = acos(clamp(dot(u_a.xyz, mid), -1.0, 1.0));
      float along = acos(clamp(dot(w, mid), -1.0, 1.0));
      float line = exp(-pow(dot(w,n)*u_globe.z/2.0, 2.0)) * step(along, half_*u_arc);
      float dash = 0.55 + 0.45*sin(atan(dot(w, cross(n, mid)), dot(w, mid))*90.0 - u_t*2.2);
      g = mix(g, vec3(1.0), line*dash);
    }
    g = g * pow(z, 0.55) + vec3(0.10,0.17,0.03) * pow(1.0-z, 5.0) * 0.9;   // rim: a hint of atmosphere
    col = mix(col, g, smoothstep(1.0, 0.985, d));
  }

  // Two cells
  if (u_c1.w > 0.003) {
    float R = u_c1.z, R2 = u_c1.z * u_c2.z;
    vec2 c1 = u_c1.xy, c2 = u_c2.xy;
    float sep = length(c2 - c1) / (2.0*R);
    float breathe = 1.0 + 0.018*sin(u_t*1.3);
    float d1 = length(p-c1) - R*breathe, d2 = length(p-c2) - R2*(2.0-breathe);
    float k = R*0.6;
    float h = clamp(0.5 + 0.5*(d2-d1)/k, 0.0, 1.0);
    float du = (mix(d2, d1, h) - k*h*(1.0-h)) / R;
    float neck = h*(1.0-h)*4.0;
    float fill = mix(u_c2.w, 1.0, smoothstep(0.35,0.65,h));
    float n = fbm(vec3((p-(c1+c2)*0.5)/R*1.6, u_t*0.12));
    vec3 core = mix(mix(TURQ, ICE, smoothstep(0.5,0.95,n)), mix(ICE, CORAL, 0.35), u_heat*smoothstep(0.3,0.7,n));
    core = mix(core, ICE, smoothstep(-0.2,-0.07,du)*0.8);
    core = mix(core, CORAL, neck*smoothstep(-0.5,0.0,du)*0.85*smoothstep(0.02,0.4,sep));
    vec3 cc = core * fill * smoothstep(0.0,-0.03,du);
    cc += CORAL * exp(-pow((du+0.02)/0.05, 2.0));
    cc += LAV * exp(-pow((du-0.075)/0.05, 2.0)) * 0.85;
    cc += TURQ * exp(-pow((du-0.165)/0.045, 2.0)) * 0.5;
    cc += mix(vec3(0.20,0.36,0.04), vec3(0.9,0.35,0.2), u_heat) * exp(-max(du-0.16,0.0)*2.6) * smoothstep(0.12,0.26,du) * (0.5+0.5*u_heat+0.15*sin(u_t*1.3));
    float cover = max(smoothstep(0.02,-0.02,du)*fill, 0.0);
    col = mix(col, vec3(0.0), cover*u_c1.w) + cc*u_c1.w;
  }

  col += (hash(vec3(gl_FragCoord.xy, fract(u_t)*91.0)) - 0.5) * (0.035 + 0.09*dot(col, vec3(0.33)));   // grain: stronger on colour, like a halftone
  o = vec4(col, 1.0);
}`;
