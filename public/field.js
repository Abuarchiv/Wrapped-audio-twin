// Das Interferenzfeld: zwei Stimmen, deren Wellen sich als Wärmebild überlagern.
// sep: Abstand der Stimmen (1 = weit, 0 = übereinander), uni: Einklang (gleiche Frequenz, gleiche Phase),
// calm: dämpft das Feld hinter Formularen, cx/cy: Mitte des Paares.

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}';
const FRAG = `
precision highp float;
uniform vec2 uRes;uniform float uT;uniform vec2 uA;uniform vec2 uB;uniform float uUni;uniform float uCalm;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
  return mix(mix(h(i),h(i+vec2(1.,0.)),u.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*n(p);p=p*2.03+vec2(1.7,9.2);a*=.5;}return s;}
vec3 ramp(float x){
  x=clamp(x,0.,1.);
  vec3 c0=vec3(.071,.039,.122),c1=vec3(.20,.24,.92),c2=vec3(.33,.90,.80),c3=vec3(.95,.93,.84),c4=vec3(1.,.58,.40),c5=vec3(.93,.20,.50);
  if(x<.22)return mix(c0,c1,smoothstep(0.,.22,x));
  if(x<.42)return mix(c1,c2,smoothstep(.22,.42,x));
  if(x<.56)return mix(c2,c3,smoothstep(.42,.56,x));
  if(x<.76)return mix(c3,c4,smoothstep(.56,.76,x));
  return mix(c4,c5,smoothstep(.76,1.,x));
}
float field(vec2 uv,float t){
  vec2 q=vec2(fbm(uv*1.3+vec2(0.,t*.035)),fbm(uv*1.3+vec2(5.2,-t*.03)));
  vec2 w=uv+.55*(q-.5);
  float da=length(w-uA),db=length(w-uB);
  float k=7.5;
  float fa=sin(da*k-t*.8);
  float fb=sin(db*k*mix(1.18,1.,uUni)-t*.8+mix(2.2,0.,uUni));
  float ea=exp(-da*2.),eb=exp(-db*2.);
  float v=fa*ea+fb*eb;
  return .55*(ea+eb)+.32*v+.28*(fbm(w*2.1-t*.04)-.45);
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/min(uRes.x,uRes.y);
  float t=uT;
  // leichte Farbspreizung: drei Abtastungen, wie Licht durch dickes Glas
  vec2 o=vec2(.006,0.);
  float hr=field(uv+o,t),hg=field(uv,t),hb=field(uv-o,t);
  float damp=mix(1.,.6,uCalm);
  vec3 col=vec3(ramp(hr*damp).r,ramp(hg*damp).g,ramp(hb*damp).b);
  float band=1.-smoothstep(0.,.06,abs(fract(hg*damp*4.5)-.5)-.44);
  col+=.06*band*ramp(hg*damp+.2);
  col*=mix(1.,.55,uCalm*smoothstep(.0,.9,1.-abs(uv.x)));
  col*=1.-smoothstep(.25,1.55,length(uv*vec2(.78,1.)));
  col+=(h(gl_FragCoord.xy+fract(t*7.)*91.)-.5)*.075;
  gl_FragColor=vec4(col,1.);
}`;

function createField(canvas) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const gl = canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' });
  const target = { sep: 1, uni: 0, calm: 0, cx: 0.25, cy: 0 };
  const cur = { ...target };
  if (!gl) {
    document.documentElement.classList.add('no-gl');
    return { set: (s) => Object.assign(target, s) };
  }

  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = Object.fromEntries(['uRes', 'uT', 'uA', 'uB', 'uUni', 'uCalm'].map((k) => [k, gl.getUniformLocation(prog, k)]));

  // Weiches Bild: in halber Auflösung rendern, der Browser skaliert. Spart viel GPU-Zeit.
  const SCALE = 0.5;
  const resize = () => {
    const w = Math.round(innerWidth * SCALE), h = Math.round(innerHeight * SCALE);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; gl.viewport(0, 0, w, h); }
  };
  addEventListener('resize', resize);
  resize();

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  addEventListener('pointermove', (e) => {
    const m = Math.min(innerWidth, innerHeight);
    pointer.tx = (e.clientX - innerWidth / 2) / m;
    pointer.ty = -(e.clientY - innerHeight / 2) / m;
  }, { passive: true });

  let t0 = performance.now(), last = 0, raf = 0;
  const frame = (now) => {
    const still = reduce.matches;
    const t = still ? 12 : (now - t0) / 1000;
    const k = still ? 1 : Math.min(1, (now - last) / 1000 * 1.6);
    last = now;
    for (const key in cur) cur[key] += (target[key] - cur[key]) * k;
    pointer.x += (pointer.tx - pointer.x) * 0.03;
    pointer.y += (pointer.ty - pointer.y) * 0.03;

    const d = 0.04 + 0.5 * cur.sep;
    const a = t * 0.06 + 0.6;
    const wob = 0.03 * (1 - cur.uni);
    const ax = cur.cx + Math.cos(a) * d + pointer.x * 0.08 + Math.sin(t * 0.31) * wob;
    const ay = cur.cy + Math.sin(a) * d * 0.55 + pointer.y * 0.08;
    const bx = cur.cx - Math.cos(a) * d + Math.cos(t * 0.27) * wob;
    const by = cur.cy - Math.sin(a) * d * 0.55;

    gl.uniform2f(u.uRes, canvas.width, canvas.height);
    gl.uniform1f(u.uT, t);
    gl.uniform2f(u.uA, ax, ay);
    gl.uniform2f(u.uB, bx, by);
    gl.uniform1f(u.uUni, cur.uni);
    gl.uniform1f(u.uCalm, cur.calm);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = still || document.hidden ? 0 : requestAnimationFrame(frame);
  };
  const wake = () => { if (!raf) { last = performance.now(); raf = requestAnimationFrame(frame); } };
  document.addEventListener('visibilitychange', wake);
  reduce.addEventListener?.('change', wake);
  wake();

  return {
    set(s) { Object.assign(target, s); if (reduce.matches) requestAnimationFrame(frame); else wake(); },
    get: () => ({ ...target }),
  };
}
