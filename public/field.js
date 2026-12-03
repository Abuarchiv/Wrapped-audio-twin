// Die Szene hinter allem, im Stoff von Spotify Wrapped:
// 1. Flüssige Wärmebänder. Sie füllen das Bild bis auf eine ruhige, schwarze Öffnung, in der der Text steht.
//    Die Farben folgen dem Rand der Öffnung wie Höhenlinien. Schließt sich die Öffnung, flutet die Farbe das Bild:
//    das ist der Übergang zwischen zwei Szenen.
// 2. Eine Erde, deren Land wie auf einer Wärmekamera leuchtet, mit moosgrünem Lichthof.
// 3. Zwei Zellen (du und dein Twin), die über eine flüssige Brücke verschmelzen.
// Die Seite sagt nur, wo alles stehen soll (in CSS-Pixeln); alles gleitet weich dorthin.
// Ohne WebGL2 bleibt die Fläche dunkel und die Seite funktioniert trotzdem.
const FIELD_FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 u_res; uniform float u_t; uniform float u_px;
uniform vec3 u_globe; uniform mat3 u_rot; uniform float u_lod; uniform sampler2D u_land; uniform float u_ready;
uniform float u_halo; uniform float u_warm;
uniform vec4 u_pts[40]; uniform int u_npts;
uniform vec4 u_a; uniform vec4 u_b; uniform float u_arc;
uniform vec4 u_c1; uniform vec4 u_c2; uniform float u_heat;
uniform vec4 u_open; uniform vec2 u_liq;   // Öffnung (Mitte x, y, Halbachsen x, y in CSS-Pixeln); (Stärke, Bandbreite in px)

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
// Die Bänder von Wrapped, im Kreis: Schwarz, Moos, Grün, Türkis, Blau, Lavendel, Koralle, Dunkelrot, Schwarz.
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
  float u = 1.0/u_globe.z;                       // ein CSS-Pixel als Winkel
  float a = acos(clamp(dot(w, m.xyz), -1.0, 1.0));
  float k = fract(u_t*speed);
  float ring = exp(-pow((a - k*54.0*u)/(2.4*u), 2.0)) * (1.0-k);
  return m.w * (smoothstep(9.0*u, 6.5*u, a)*1.6 + exp(-a*a/(420.0*u*u))*0.6 + ring*0.9);
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y) / u_px;   // CSS-Pixel, y nach unten
  vec2 view = u_res / u_px;
  vec2 s = p / view.y;
  vec3 col = vec3(0.027,0.031,0.024);

  // Flüssige Bänder: Abstand zum Rand der Öffnung, vom Rauschen verbogen. Jede Bandbreite läuft die Farben einmal durch.
  if (u_liq.x > 0.003) {
    vec2 e = (p - u_open.xy) / max(u_open.zw, vec2(1.0));
    float r = length(e);
    float px = (r - 1.0) * min(u_open.z, u_open.w) / max(0.35, mix(1.0, r, 0.6));   // ungefährer Abstand zum Rand in Pixeln
    vec2 wp = s*1.25;
    float n1 = fbm(vec3(wp + 0.55*vec2(fbm(vec3(wp*0.8, u_t*0.035)), fbm(vec3(wp*0.8 + 7.3, u_t*0.035))), u_t*0.022));
    float dd = px + (n1 - 0.5) * u_liq.y * 2.6;
    float x = dd / u_liq.y - u_t*0.02;
    vec3 lc = bands(fract(x)) * (0.82 + 0.3*fbm(vec3(s*2.6, u_t*0.05)));
    float m = smoothstep(0.0, u_liq.y*0.22, dd);
    col = mix(col, lc, m * u_liq.x);
    col += vec3(0.06,0.16,0.02) * exp(-max(-dd, 0.0)/(u_liq.y*0.5)) * (1.0-m) * u_liq.x;   // Moos-Schein in die Öffnung hinein
  }

  // Erde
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
    // wartende Karten und die beiden Orte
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
    g = g * pow(z, 0.55) + vec3(0.10,0.17,0.03) * pow(1.0-z, 5.0) * 0.9;   // Rand: ein Hauch Atmosphäre
    col = mix(col, g, smoothstep(1.0, 0.985, d));
  }

  // Zwei Zellen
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

  col += (hash(vec3(gl_FragCoord.xy, fract(u_t)*91.0)) - 0.5) * (0.035 + 0.09*dot(col, vec3(0.33)));   // Korn: auf der Farbe stärker, wie ein Raster
  o = vec4(col, 1.0);
}`;

const FIELD_DEFAULTS = {
  gx: 0, gy: 0, gr: 1, lon: 0, lat: 20, pitch: 0, roll: 0, spin: 0, halo: 0, warm: 0, arc: 0, aS: 0, bS: 0,
  cx: 0, cy: 0, cr: 60, cshow: 0, sep: 1.6, twin: 0, heat: 0,
  free: 0, r2: 1, oa: -1.57,                    // freie zweite Zelle: folgt dem Zeiger, pendelt sonst um die erste
  ox: 0, oy: 0, orx: 4000, ory: 4000,           // Öffnung in den Farbbändern: Mitte und Halbachsen in CSS-Pixeln (riesig = keine Bänder im Bild)
  liq: 1, lw: 420,                              // Stärke der Bänder und Breite eines Farbdurchlaufs in px
};
const geoDir = (lon, lat) => { const a = (lon * Math.PI) / 180, b = (lat * Math.PI) / 180; return [Math.cos(b) * Math.sin(a), Math.sin(b), Math.cos(b) * Math.cos(a)]; };

function createField(canvas, { still = false } = {}) {
  const cur = { ...FIELD_DEFAULTS }, tgt = { ...FIELD_DEFAULTS };
  const extra = { a: [0, 0], b: [0, 0], pts: [], cdir: [0.62, 0.78] };
  let first = true, spinAcc = 0, mat = [1, 0, 0, 0, 1, 0, 0, 0, 1];
  const ptr = { x: 0, y: 0, on: false }, follow = { x: 0, y: 0, set: false };
  const drag = { lon: 0, lat: 0, v: 0, held: false, at: -1e9 }; // was die Hand der Erde mitgibt, zusätzlich zur Szene
  const api = {
    ok: false, cur, c1: [0, 0], c2: [0, 0],
    // Zielwerte setzen; { snap: true } springt ohne Übergang.
    set(o = {}) {
      for (const k in o) { if (k in tgt && typeof o[k] === 'number' && Number.isFinite(o[k])) tgt[k] = o[k]; else if (k in extra && o[k]) extra[k] = o[k]; }
      if (o.snap || first) { Object.assign(cur, tgt); first = false; }
    },
    offsetY: 0, frame() {}, destroy() {}, hit: () => false, grab: () => false, drag() {}, release() {},
    pointer() {}, flood() {}, shift() {}, project: () => null,
  };
  const gl = canvas?.getContext?.('webgl2', { antialias: false, alpha: false, preserveDrawingBuffer: still, powerPreference: 'high-performance' });
  if (!gl) return api;

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, '#version 300 es\nlayout(location=0) in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}'));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FIELD_FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return api;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const U = new Proxy({}, { get: (c, n) => (c[n] ??= gl.getUniformLocation(prog, n)) });
  gl.uniform1i(U.u_land, 0);

  let ready = 0;
  const tex = gl.createTexture();
  api.loaded = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      ready = 1; resolve();
    };
    img.onerror = resolve;
    img.src = '/land.webp'; // 1024 × 512: feiner wird die Maske nie abgetastet (u_lod unten rechnet mit dieser Breite)
  });

  let px = 1;
  const resize = () => {
    px = still ? 1 : Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round((still ? canvas.width : canvas.clientWidth * px)), h = Math.round((still ? canvas.height : canvas.clientHeight * px));
    if (!still && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, canvas.width, canvas.height);
  };

  const reduce = !still && matchMedia('(prefers-reduced-motion: reduce)');
  let last = 0, time = 0;
  api.frame = (now = 0) => {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const calm = still || reduce.matches;
    if (!calm) time += dt;
    const k = calm ? 1 : 1 - Math.exp(-dt * 3.2);
    for (const key in cur) {
      if (key === 'lon') { const dl = ((tgt.lon - cur.lon + 540) % 360) - 180; cur.lon += dl * k; }
      else cur[key] += (tgt[key] - cur[key]) * k;
    }
    // Dreht sie sich nicht mehr von selbst, wandert der aufgelaufene Winkel in lon: so findet sie den kürzesten Weg zum Ziel.
    if (tgt.spin === 0 && spinAcc) { cur.lon = (cur.lon + spinAcc) % 360; spinAcc = 0; }
    spinAcc = calm ? 0 : (spinAcc + cur.spin * dt) % 360;
    if (!drag.held) {
      // Losgelassen: Schwung läuft aus. Dreht sich die Erde von selbst, bleibt sie, wo die Hand sie ließ;
      // zeigt die Szene auf einen Ort, kehrt sie nach einem Moment dorthin zurück.
      const back = calm ? 1 : now - drag.at > 1200 ? 1 - Math.exp(-dt * 2.2) : 0;
      if (!calm) { drag.lon += drag.v * dt; drag.v *= Math.exp(-dt * 3); }
      if (tgt.spin !== 0 && !calm) { spinAcc = (spinAcc + drag.lon) % 360; drag.lon = 0; } else drag.lon -= drag.lon * back;
      drag.lat -= drag.lat * back;
    }
    resize();
    const lon = ((cur.lon + spinAcc + drag.lon) * Math.PI) / 180, ax = ((cur.pitch - cur.lat - drag.lat) * Math.PI) / 180, rz = (cur.roll * Math.PI) / 180;
    const cy = Math.cos(lon), sy = Math.sin(lon), cxr = Math.cos(ax), sxr = Math.sin(ax), cz = Math.cos(rz), sz = Math.sin(rz);
    // world = Ry(lon) · Rx(pitch − lat) · Rz(roll) · view, spaltenweise für uniformMatrix3fv
    mat = [
      cy * cz + sy * sxr * sz, cxr * sz, -sy * cz + cy * sxr * sz,
      -cy * sz + sy * sxr * cz, cxr * cz, sy * sz + cy * sxr * cz,
      sy * cxr, -sxr, cy * cxr,
    ];
    gl.uniform2f(U.u_res, canvas.width, canvas.height);
    gl.uniform1f(U.u_px, px);
    gl.uniform1f(U.u_t, time + 40);
    gl.uniform3f(U.u_globe, cur.gx, cur.gy - api.offsetY, Math.max(1, cur.gr));
    gl.uniformMatrix3fv(U.u_rot, false, mat);
    gl.uniform1f(U.u_lod, Math.max(0, Math.log2(1024 / (2 * Math.PI * Math.max(1, cur.gr) * px))));
    gl.uniform1f(U.u_ready, ready);
    gl.uniform1f(U.u_halo, cur.halo); gl.uniform1f(U.u_warm, cur.warm);
    const pts = new Float32Array(160), n = Math.min(40, extra.pts.length);
    for (let i = 0; i < n; i++) pts.set([...geoDir(extra.pts[i][0], extra.pts[i][1]), extra.pts[i][2] ?? 1], i * 4);
    gl.uniform4fv(U['u_pts[0]'], pts); gl.uniform1i(U.u_npts, n);
    gl.uniform4f(U.u_a, ...geoDir(...extra.a), cur.aS);
    gl.uniform4f(U.u_b, ...geoDir(...extra.b), cur.bS);
    gl.uniform1f(U.u_arc, cur.arc);
    // Zwei Zellen: gebunden stehen sie sich gegenüber (sep = Abstand in Durchmessern). Frei bleibt die erste am Anker,
    // die zweite folgt dem Zeiger; ohne Zeiger pendelt sie um die Richtung `oa`. Bei reduzierter Bewegung steht sie still.
    const R = cur.cr, anx = cur.cx, any = cur.cy - api.offsetY;
    let c1 = [anx - extra.cdir[0] * cur.sep * R, any - extra.cdir[1] * cur.sep * R], c2 = [anx + extra.cdir[0] * cur.sep * R, any + extra.cdir[1] * cur.sep * R];
    if (cur.free > 0.002) {
      const orbit = R * (1.3 + 0.35 * Math.sin(time * 0.43));
      const ang = cur.oa + (calm ? 0 : Math.sin(time * 0.5) * 0.6);
      const tx = ptr.on ? ptr.x : anx + Math.cos(ang) * orbit * 1.1, ty = ptr.on ? ptr.y : any + Math.sin(ang) * orbit * 0.9;
      if (!follow.set) Object.assign(follow, { x: tx, y: ty, set: true });
      const kf = calm ? 1 : 1 - Math.exp(-dt * 5);
      follow.x += (tx - follow.x) * kf; follow.y += (ty - follow.y) * kf;
      const f = cur.free;
      c1 = [c1[0] + (anx - c1[0]) * f, c1[1] + (any - c1[1]) * f];
      c2 = [c2[0] + (follow.x - c2[0]) * f, c2[1] + (follow.y - c2[1]) * f];
    } else follow.set = false;
    api.c1 = c1; api.c2 = c2;
    gl.uniform4f(U.u_c1, c1[0], c1[1], R, cur.cshow);
    gl.uniform4f(U.u_c2, c2[0], c2[1], 1 + (cur.r2 - 1) * Math.min(1, cur.free * 1.2), cur.twin);
    gl.uniform1f(U.u_heat, cur.heat);
    gl.uniform4f(U.u_open, cur.ox, cur.oy, Math.max(1, cur.orx), Math.max(1, cur.ory));
    gl.uniform2f(U.u_liq, cur.liq, Math.max(40, cur.lw));
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // Zeiger: Position in CSS-Pixeln des Fensters, oder nichts, wenn er weg ist.
  api.pointer = (x, y) => { if (x == null) ptr.on = false; else Object.assign(ptr, { x, y, on: true }); };
  // Die Öffnung springt zu: Die Farbe flutet das Bild und gibt es dann zum nächsten Ziel hin wieder frei.
  api.flood = () => { if (!reduce.matches) { cur.orx = Math.min(cur.orx, 30); cur.ory = Math.min(cur.ory, 30); } };
  // Die Seite wechselt zwischen "rollt mit" und "steht": Der Bezug ändert sich, das Bild bleibt, wo es ist.
  api.shift = (off) => { const d = off - api.offsetY; cur.cy += d; cur.gy += d; api.offsetY = off; };
  // Wo ein Ort der Erde gerade im Fenster steht (CSS-Pixel) und ob er auf der Vorderseite liegt.
  api.project = (lon, lat) => {
    const w = geoDir(lon, lat), v = [0, 1, 2].map((c) => mat[c * 3] * w[0] + mat[c * 3 + 1] * w[1] + mat[c * 3 + 2] * w[2]);
    return { x: cur.gx + v[0] * cur.gr, y: cur.gy - api.offsetY - v[1] * cur.gr, front: v[2] > 0.08 };
  };

  // Anfassen: Die Oberfläche folgt dem Finger. Ein Pixel entspricht dem Winkel, den es auf der Kugel überstreicht.
  api.hit = (x, y) => Math.hypot(x - cur.gx, y - (cur.gy - api.offsetY)) < cur.gr;
  api.grab = (x, y) => { if (!api.hit(x, y)) return false; drag.held = true; drag.v = 0; return true; };
  api.drag = (dx, dy, dt = 0.016) => {
    const deg = 57.3 / Math.max(60, cur.gr), d = -dx * deg;
    drag.lon += d; drag.v = d / Math.max(0.008, dt);
    drag.lat = Math.max(-55, Math.min(55, drag.lat + dy * deg));
  };
  api.release = () => { drag.held = false; drag.at = last; drag.v = Math.max(-240, Math.min(240, drag.v)); };

  api.ok = true;
  document.documentElement.classList.add('has-field');
  if (still) { api.destroy = () => gl.getExtension('WEBGL_lose_context')?.loseContext(); return api; }
  let raf = 0;
  const loop = (now) => { api.frame(now); raf = requestAnimationFrame(loop); };
  document.addEventListener('visibilitychange', () => { cancelAnimationFrame(raf); if (!document.hidden) { last = 0; raf = requestAnimationFrame(loop); } });
  raf = requestAnimationFrame(loop);
  return api;
}
