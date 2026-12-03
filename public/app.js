// Klassische Skripte statt ES-Module: i18n.js, places.js und field.js werden vorher geladen
// und teilen sich den globalen Gültigkeitsbereich. So läuft die Oberfläche auch ohne Build-Schritt.
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const main = $('#main');
// Der Ratgeber hat eine eigene Adresse (/audio-twin/, /de/audio-twin/ …). Sein Text steht fertig im HTML,
// seine Sprache ist die der Adresse. Die App legt nur Kulisse, Kopf- und Fußzeile dazu.
const GUIDE_SLUG = /(?:^|\/)(audio-twin(?:-not-showing|-match)?|contact-audio-twin|audio-twin-card-checklist|spotify-wrapped-2026)\/?$/.exec(location.pathname)?.[1];
const GUIDE_PAGE = Boolean(GUIDE_SLUG);
const guideHtml = GUIDE_PAGE ? main.innerHTML : '';
const field = createField($('#field'));
const mobile = () => innerWidth < 860;

// Jeder indexierbare Pfad hat eine feste Sprache, auch nach dem Laden des Skripts.
const known = (l) => (l && Object.hasOwn(T, l) ? l : null);
let lang = known(document.documentElement.lang) || 'en';
let t = T[lang];
const homePath = (l) => (l === 'en' ? '/' : `/${l}/`);
const KEY = 'wat.key';
const getKey = () => localStorage.getItem(KEY);

/* ---------- Orte ---------- */
const DN = {};
const region = (cc, l = lang) => { try { return (DN[l] ??= new Intl.DisplayNames([l], { type: 'region' })).of(cc); } catch { return cc; } };
const monthName = (m) => new Intl.DateTimeFormat(lang, { month: 'long' }).format(new Date(2020, m - 1, 1));
const cityName = (p) => (lang !== 'de' && p.names[1] ? p.names[1] : p.names[0]); // names[0] deutsch/örtlich, names[1] international
const placeLabel = (p) => `${cityName(p)}, ${region(p.cc)}`;

const byName = new Map(); // gefalteter Stadtname -> Orte
const byRegion = new Map(); // Ländername (deutsch, englisch) oder Code -> Code
for (const cc of COUNTRIES) for (const k of [cc, region(cc, 'de'), region(cc, 'en')]) byRegion.set(fold(k), cc);
// Die übrigen Sprachen füllen nur Lücken, damit kein fremder Name einen deutschen oder englischen umbiegt.
for (const l of Object.keys(T)) for (const cc of COUNTRIES) { const k = fold(region(cc, l)); if (!byRegion.has(k)) byRegion.set(k, cc); }
function indexPlaces(list) {
  // Je Stadt jeder gefaltete Name nur einmal: "Zürich" und "Zurich" sind derselbe Schlüssel, nicht zwei Treffer.
  for (const p of list) for (const k of new Set(p.names.map(fold))) { if (!byName.has(k)) byName.set(k, []); byName.get(k).push(p); }
}
indexPlaces(PLACES);
// places.js bringt die großen Städte mit deutschen und englischen Namen sofort mit. Der Rest der Welt
// (GeoNames, gut 30.000 Städte) liegt nach Anfangsbuchstaben geteilt in /cities/<buchstabe>.txt und lädt nach,
// sobald jemand einen Ort tippt: ein Buchstabe sind rund 20 KB, die ganze Liste über 400.
const cityLoads = new Map(), cityKeys = new Set();
function addCities(txt) {
  const more = [];
  for (const line of txt.split('\n')) {
    if (!line) continue;
    const [names, cc, lat, lon] = line.split('|'), key = `${names}|${cc}`;
    if (cityKeys.has(key)) continue; // dieselbe Stadt steht unter jedem Anfangsbuchstaben ihrer Namen und in der ganzen Liste
    cityKeys.add(key);
    more.push({ names: names.split(';'), cc, lat: +lat, lon: +lon });
  }
  PLACES.push(...more);
  indexPlaces(more);
  if (more.length && (route.current === 'flow' || route.current === 'edit') && $('[data-flow]', main)) sceneFlow();
}
function loadCityFile(file) {
  if (!cityLoads.has(file)) cityLoads.set(file, fetch(file).then((r) => (r.ok ? r.text() : '')).then(addCities).catch(() => { cityLoads.delete(file); }));
  return cityLoads.get(file);
}
// Alles, was zu diesen Texten passen kann, ist danach geladen: Vorschläge und Koordinaten sind dann vollständig.
const ensurePlaces = (...texts) => Promise.all([...new Set(texts.map((x) => cityShard(x || '')).filter(Boolean))].map((k) => loadCityFile(`/cities/${k}.txt`)));
// Die ganze Liste: für die Texterkennung (liest beliebige Orte) und den Standort (sucht die nächste Stadt).
const loadCities = () => loadCityFile('/cities.txt');
// Eindeutig oder gar nicht: "Valencia" ohne Land bleibt offen, bis das Land gewählt ist. "Valencia, Spanien" trägt das Land schon in sich.
function resolvePlace(text, cc) {
  if (!text) return null;
  let city = text, hits = byName.get(fold(text)) || [];
  const i = text.lastIndexOf(',');
  if (!hits.length && i > 0) { city = text.slice(0, i); hits = byName.get(fold(city)) || []; cc = byRegion.get(fold(text.slice(i + 1))) || cc; }
  if (hits.length > 1 && cc) hits = hits.filter((p) => p.cc === cc);
  // "Löhne" und "Lohne" sind ohne Umlaut gleich: dann zählt die genaue Schreibweise.
  if (hits.length > 1) { const exact = hits.filter((p) => p.names.some((n) => n.toLowerCase() === city.trim().toLowerCase())); if (exact.length === 1) hits = exact; }
  return hits.length === 1 ? hits[0] : null;
}
function nearestPlace(lat, lon) {
  let best = null, bd = Infinity;
  for (const p of PLACES) {
    const d = Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180));
    if (d < bd) { bd = d; best = p; }
  }
  return bd * 111 < 150 ? best : null;
}
// Vorschläge: höchstens zwölf, passend zum Getippten. Die Liste ist nach Größe sortiert, also kommen große Städte zuerst.
function suggest(text = '') {
  let dl = $('#cities');
  if (!dl) { dl = document.createElement('datalist'); dl.id = 'cities'; document.body.append(dl); }
  const q = fold(text.split(',')[0]), exact = [], out = [];
  if (q) for (const p of PLACES) {
    const n = p.names.find((x) => fold(x).startsWith(q));
    if (!n) continue;
    const label = `${fold(cityName(p)).startsWith(q) ? cityName(p) : n}, ${region(p.cc)}`;
    if (p.names.some((x) => fold(x) === q)) exact.push(label); else if (out.length < 12) out.push(label); // "Lahr" vor "Lahraouyine"
  }
  dl.innerHTML = [...exact, ...out].slice(0, 12).map((l) => `<option value="${esc(l)}"></option>`).join('');
}

/* ---------- Entwurf ---------- */
const blank = () => ({
  claim: { place: '', country: '', age: '', sign: '', listen: '', jm: '', jy: '', a1: '', a2: '', shared: '', genre: '', songT: '', songA: '', giftT: '', giftA: '', plays: '' },
  self: { place: '', country: '', geo: null, age: '', sign: '', listen: '', jm: '', jy: '', artists: '', genres: '', songs: '' },
  alias: '', contact: '', email: '', adult: false, store: false,
});
let draft = JSON.parse(sessionStorage.getItem('wat.draft') || 'null') || blank();
let mode = 'new';
let flowStep = 0;
const saveDraft = () => { if (mode === 'new' || mode === 'compare') sessionStorage.setItem('wat.draft', JSON.stringify(draft)); };
const getPath = (k) => k.split('.').reduce((o, p) => o?.[p], draft);
const setPath = (k, v) => { const ps = k.split('.'); const last = ps.pop(); ps.reduce((o, p) => o[p], draft)[last] = v; };

const num = (v) => (v === '' || v == null ? null : Number(v));
const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean);
function placeFor(text, cc, geo) {
  if (geo) return { label: text || null, lat: geo.lat, lon: geo.lon };
  const p = resolvePlace(text, cc);
  if (p) return { label: text, lat: p.lat, lon: p.lon };
  return text ? { label: text } : null;
}
function toPayload(d) {
  const c = d.claim, s = d.self;
  return {
    alias: d.alias, contact: d.contact, email: (d.email || '').trim() || null, lang,
    consent: { adult: d.adult, store: d.store },
    self: {
      country: s.country || null, place: placeFor(s.place, s.country, s.geo), age: num(s.age), sign: s.sign || null, listen: s.listen || null,
      joined: s.jy ? { y: num(s.jy), m: num(s.jm) } : null,
      artists: lines(s.artists).slice(0, 10), genres: lines(s.genres).slice(0, 10), songs: lines(s.songs).slice(0, 10),
    },
    claim: {
      country: c.country || null, place: placeFor(c.place, c.country), age: num(c.age), sign: c.sign || null, listen: c.listen || null,
      joined: c.jy ? { y: num(c.jy), m: num(c.jm) } : null,
      link: { artists: [c.a1, c.a2].map((x) => x.trim()).filter(Boolean), shared: num(c.shared), genre: c.genre || null, song: c.songT ? { title: c.songT, artist: c.songA || null } : null },
      gift: { title: c.giftT || null, artist: c.giftA || null, plays: num(c.plays) },
    },
  };
}
function fromEntry(e) {
  const c = e.claim, s = e.self;
  const v = (x) => (x == null ? '' : String(x));
  return {
    claim: { place: v(c.place?.label), country: v(c.country), age: v(c.age), sign: v(c.sign), listen: v(c.listen), jm: v(c.joined?.m), jy: v(c.joined?.y), a1: v(c.link.artists[0]), a2: v(c.link.artists[1]), shared: v(c.link.shared), genre: v(c.link.genre), songT: v(c.link.song?.title), songA: v(c.link.song?.artist), giftT: v(c.gift.title), giftA: v(c.gift.artist), plays: v(c.gift.plays) },
    self: { place: v(s.place?.label), country: v(s.country), geo: s.place?.lat != null ? { lat: s.place.lat, lon: s.place.lon } : null, age: v(s.age), sign: v(s.sign), listen: v(s.listen), jm: v(s.joined?.m), jy: v(s.joined?.y), artists: s.artists.join('\n'), genres: s.genres.join('\n'), songs: s.songs.map((x) => (x.artist ? `${x.title} – ${x.artist}` : x.title)).join('\n') },
    alias: v(e.alias), contact: v(e.contact), email: v(e.email), adult: true, store: true,
  };
}

/* ---------- Szene: wo Farbbänder, Erde und Zellen stehen ---------- */
const EX_A = [2.17, 41.39], EX_B = [13.4, 52.52]; // Barcelona, Berlin: das Beispiel auf der Startseite
const CDIR = [0.62, 0.78];
let pulseData = { entries: 0, cells: [], mail: false }, pulseNew = 0;
const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const ease = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
function scene(o, { tied = false, snap = false } = {}) {
  scene.tied = tied;
  field.shift(tied ? scrollY : 0);
  field.set({ ...FIELD_DEFAULTS, cdir: CDIR, pts: [], ...shots().frame, ...o, snap });
}
function shots() {
  const W = innerWidth, H = innerHeight, m = mobile();
  const big = Math.max(W * (m ? 1.3 : 0.74), H * (m ? 0.9 : 1.15));
  const horizon = (top) => ({ gx: W / 2, gy: H * top + big, gr: big, pitch: 50, lat: 38, halo: 0.2 });
  const port = m ? { gx: W / 2, gy: H * 0.19, gr: Math.min(W * 0.27, H * 0.125), halo: 1 } : { gx: W * 0.7, gy: H * 0.52, gr: Math.min(W * 0.18, H * 0.3), halo: 1 };
  const below = { gx: W / 2, gy: H * 1.5 + big, gr: big, pitch: 50, lat: 38 };
  // Die Öffnung in den Farbbändern: Mitte und Halbachsen. Außerhalb fließt die Farbe.
  const open = (ox, oy, orx, ory, lw = m ? 170 : Math.max(300, H * 0.46)) => ({ ox, oy, orx, ory, lw });
  const frame = open(W / 2, H / 2, W * (m ? 0.86 : 0.58), H * (m ? 0.62 : 0.64)); // Arbeitsseiten: Farbe nur in den Ecken
  const tight = m ? open(W / 2, H / 2, W * 0.7, H * 0.44) : frame; // am Handy kommt die Farbe aus den Ecken
  return { W, H, m, big, horizon, port, below, open, frame, tight };
}

// Die Startseite ist eine Wrapped-Story zum Scrollen: sieben Bilder auf einer stehenden Bühne.
// Zwischen zwei Bildern schließt sich die Öffnung, die Farbe flutet das Bild und gibt das nächste frei.
const REEL = ['intro', 'place', 'card', 'two', 'meet', 'rules', 'now'];
const pair = (s, o) => ({ cx: s.W / 2, cy: s.H * (s.m ? 0.3 : 0.33), cr: Math.min(s.W * 0.15, s.H * 0.1, 96), cshow: 1, twin: 1, cdir: [1, 0], ...o });
const HOME_SHOTS = {
  intro: (s) => ({ ...s.below, ...s.open(s.W / 2, s.H / 2, s.W * 1.5, s.H * (s.m ? 0.25 : 0.29)) }),
  place: (s) => { const gr = Math.min(s.W * 0.32, s.H * 0.23), gy = s.H * (s.m ? 0.6 : 0.6); return { gx: s.W / 2, gy, gr, halo: 1, lon: EX_A[0], lat: EX_A[1] - 8, a: EX_A, aS: 1, ...s.open(s.W / 2, gy - gr * 0.25, gr * (s.m ? 2.6 : 2.25), gr * 2.25) }; },
  card: (s) => ({ ...s.horizon(s.m ? 0.9 : 0.86), lon: EX_A[0], lat: EX_A[1], a: EX_A, aS: 1, ...pair(s, { cy: s.H * (s.m ? 0.17 : 0.2), cr: Math.min(34, s.H * 0.045), sep: 0.62, heat: 0.3 }), ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.36, s.H * 0.72), s.H * (s.m ? 0.44 : 0.66)) }),
  two: (s) => ({ ...s.horizon(s.m ? 0.9 : 0.86), lon: mid(EX_A, EX_B)[0], lat: mid(EX_A, EX_B)[1], a: EX_A, b: EX_B, aS: 1, bS: 1, arc: 1, ...pair(s, { sep: 1.75, twin: 0.12 }), ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.4, s.H * 0.8), s.H * (s.m ? 0.44 : 0.68)) }),
  meet: (s) => ({ ...s.horizon(s.m ? 0.94 : 0.9), lon: mid(EX_A, EX_B)[0], lat: mid(EX_A, EX_B)[1], a: EX_A, b: EX_B, aS: 1, bS: 1, arc: 1, ...pair(s, meetAt()), ...s.open(s.W / 2, s.H * 0.46, s.m ? s.W * 0.7 : Math.min(s.W * 0.4, s.H * 0.8), s.H * (s.m ? 0.44 : 0.68)) }),
  rules: (s) => ({ ...s.below, ...pair(s, { cy: s.H * (s.m ? 0.2 : 0.23), cr: Math.min(s.W * 0.11, s.H * 0.075, 70), sep: 0.42, heat: 1 }), warm: 1, ...s.open(s.W / 2, s.H * 0.6, s.m ? s.W * 0.7 : Math.min(s.W * 0.36, s.H * 0.74), s.H * (s.m ? 0.44 : 0.6)) }),
  now: (s) => ({ ...s.below, ...s.open(s.W / 2, s.H * 0.5, s.m ? s.W * 0.52 : Math.min(s.W * 0.3, s.H * 0.52), s.H * (s.m ? 0.4 : 0.44), Math.max(190, s.H * 0.27)) }),
};
// "meet": Das Scrollen selbst schiebt die beiden Zellen ineinander.
let homeShot = '', homeF = 0.5, homeOpen = null;
const meetAt = () => { const k = ease((homeF - 0.22) / 0.5); return { sep: 1.75 - 1.25 * k, heat: k, warm: k, twin: 0.12 + 0.88 * ease(k * 1.6) }; };
function sceneHome(force) {
  const reel = $('[data-how]', main), stage = reel && $('.reel-stage', reel);
  if (!reel?.getBoundingClientRect || !stage?.style) return;
  const H = innerHeight, N = REEL.length;
  // Jedes Bild hat eine Fensterhöhe Scrollweg; seine ruhige Mitte liegt dort, wo das Scrollen einrastet.
  const p = Math.max(0.5, Math.min(N - 0.5, -reel.getBoundingClientRect().top / H + 0.5));
  const act = Math.min(N - 1, Math.floor(p)), f = (homeF = p - act), name = REEL[act];
  const k = matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : ease(f / 0.24) * ease((1 - f) / 0.24);
  if (name !== homeShot || force) {
    homeShot = name;
    stage.dataset.act = act;
    const o = HOME_SHOTS[name](shots());
    homeOpen = [o.orx, o.ory];
    scene({ ...o, spin: name === 'intro' || name === 'now' ? 2.4 : 0, pts: name === 'now' ? pulseData.cells : [] });
  }
  stage.style.setProperty('--k', k.toFixed(3));
  field.set({ orx: homeOpen[0] * (0.08 + 0.92 * k), ory: homeOpen[1] * (0.08 + 0.92 * k), ...(name === 'meet' ? meetAt() : {}) });
}
const coordsOf = (who) => {
  const d = draft[who];
  if (who === 'self' && d.geo) return [d.geo.lon, d.geo.lat];
  const p = resolvePlace(d.place, d.country);
  return p ? [p.lon, p.lat] : null;
};
function sceneFlow() {
  const s = shots(), a = coordsOf('claim'), b = coordsOf('self');
  const gr = Math.min(84, s.H * 0.11);
  const port = s.m ? { gx: s.W / 2, gy: 68 + gr * 1.55, gr, halo: 1 } : { gx: s.W * 0.73, gy: s.H * 0.5, gr: Math.min(s.W * 0.16, s.H * 0.28), halo: 1 };
  main.style.setProperty('--port', `${Math.round(68 + gr * 3.2)}px`);
  const mine = flowStep >= 3, both = flowStep === 5 && a && b;
  const focus = both ? mid(a, b) : (mine ? b || a : a || b) || [10, 34];
  scene({ ...port, lon: focus[0], lat: focus[1] - 5, a: a || [0, 0], b: b || [0, 0], aS: a ? 1 : 0, bS: b && mine ? 1 : 0, arc: both ? 1 : 0, ...(s.m ? {} : s.open(s.W * 0.36, s.H * 0.5, s.W * 0.72, s.H * 0.86)) }, { tied: s.m });
}
function scenePlain(lon = 10) {
  const s = shots();
  scene({ ...s.horizon(s.m ? 0.8 : 0.74), lon, spin: 1.2, pts: pulseData.cells });
}

/* ---------- Formularbausteine ---------- */
const idOf = (k) => `f-${k.replace(/\./g, '-')}`;
const labelHtml = (label, optional) => `${esc(label)}${optional ? ` <span class="opt">(${esc(t.optional)})</span>` : ''}`;
function inputF(k, label, { optional = true, wide: w = false, hint = '', attrs = '' } = {}) {
  return `<div class="field${w ? ' wide' : ''}"><label for="${idOf(k)}">${labelHtml(label, optional)}</label>
    <input class="input" id="${idOf(k)}" data-k="${k}" value="${esc(getPath(k))}" ${attrs.includes('autocomplete') ? '' : 'autocomplete="off"'} ${hint ? `aria-describedby="${idOf(k)}-h"` : ''} ${attrs}>
    ${hint ? `<span class="hint" id="${idOf(k)}-h">${esc(hint)}</span>` : ''}</div>`;
}
const numF = (k, label, o = {}) => inputF(k, label, { ...o, attrs: `inputmode="numeric" pattern="[0-9]*" maxlength="6" ${o.attrs || ''}` });
function selectF(k, label, options, { optional = true, wide: w = false, empty = optional ? t.unknown : t.chooseCountry } = {}) {
  const cur = String(getPath(k) ?? '');
  return `<div class="field${w ? ' wide' : ''}"><label for="${idOf(k)}">${labelHtml(label, optional)}</label>
    <select class="input" id="${idOf(k)}" data-k="${k}">
      <option value="">${esc(empty)}</option>
      ${options.map(([v, l]) => `<option value="${esc(v)}"${String(v) === cur ? ' selected' : ''}>${esc(l)}</option>`).join('')}
    </select></div>`;
}
const countryOptions = () => COUNTRIES.map((c) => [c, region(c)]).sort((a, b) => a[1].localeCompare(b[1], lang));
const signF = (k) => selectF(k, t.sign, SIGN_KEYS.map((s, i) => [s, t.signs[i]]));
const listenF = (k) => selectF(k, t.listen, LISTEN_KEYS.map((s, i) => [s, t.listens[i]]));
function joinedF(prefix) {
  const years = []; for (let y = 2026; y >= 2008; y--) years.push([y, y]);
  const months = Array.from({ length: 12 }, (_, i) => [i + 1, monthName(i + 1)]);
  return `<fieldset class="field wide fieldset"><legend>${labelHtml(t.joined, true)}</legend>
    <div class="pair">${selectF(`${prefix}.jm`, t.month, months, { optional: false, empty: t.month })}${selectF(`${prefix}.jy`, t.year, years, { optional: false, empty: t.year })}</div></fieldset>`;
}
function areaF(k, label, hint) {
  return `<div class="field wide"><label for="${idOf(k)}">${labelHtml(label, true)}</label>
    <textarea class="input" id="${idOf(k)}" data-k="${k}" rows="4" placeholder="${esc(hint || '')}">${esc(getPath(k))}</textarea></div>`;
}
function checkF(k, label) {
  return `<label class="check wide"><input type="checkbox" data-k="${k}"${getPath(k) ? ' checked' : ''}><span>${esc(label)}</span></label>`;
}

const inRange = (v) => v === '' || (/^\d+$/.test(v) && +v >= 18 && +v <= 110);
// An incomplete Wrapped card can be saved without a location, but not without a usable clue.
const hasTwinClue = (c) => Boolean(
  c.place.trim() || c.country ||
  (c.a1.trim() && c.a2.trim() && c.a1.trim().toLowerCase() !== c.a2.trim().toLowerCase()) ||
  (c.songT.trim() && c.songA.trim()) || (c.giftT.trim() && c.giftA.trim())
);
const STEPS = [
  {
    title: () => t.s1t, intro: () => t.s1, free: ['claim.place', 'claim.country', 'claim.age', 'claim.sign', 'claim.listen', 'claim.jm', 'claim.jy'],
    body: () => scanBox('claim') + inputF('claim.place', t.twinPlace, { wide: true, hint: t.placeHint, attrs: 'list="cities"' })
      + selectF('claim.country', t.country, countryOptions())
      + numF('claim.age', t.age, { hint: t.claimAgeHint }) + signF('claim.sign') + listenF('claim.listen') + joinedF('claim'),
    check: () => (!inRange(draft.claim.age) ? t.errAge : null),
  },
  {
    title: () => t.s2t, intro: () => t.s2, free: ['claim.a1', 'claim.a2', 'claim.shared', 'claim.genre', 'claim.songT', 'claim.songA'],
    body: () => inputF('claim.a1', t.linkFrom) + inputF('claim.a2', t.linkTo)
      + numF('claim.shared', t.linkShared) + inputF('claim.genre', t.linkGenre)
      + inputF('claim.songT', `${t.linkSong}: ${t.songTitle}`) + inputF('claim.songA', `${t.linkSong}: ${t.songArtist}`),
    check: () => null,
  },
  {
    title: () => t.s3t, intro: () => t.s3, free: ['claim.giftT', 'claim.giftA', 'claim.plays'],
    body: () => inputF('claim.giftT', t.songTitle) + inputF('claim.giftA', t.songArtist) + numF('claim.plays', t.plays),
    check: () => hasTwinClue(draft.claim) ? null : t.errWhere,
  },
  {
    title: () => t.s4t, intro: () => t.s4,
    body: () => selectF('self.country', t.country, countryOptions(), { optional: false })
      + `<div class="field"><label for="${idOf('self.place')}">${labelHtml(t.myPlace, true)}</label>
          <input class="input" id="${idOf('self.place')}" data-k="self.place" list="cities" value="${esc(draft.self.place)}" placeholder="${esc(t.myPlaceHint)}" autocomplete="off">
          <button type="button" class="textlink" data-locate>${esc(t.locate)}</button>
          <span class="hint" id="locate-status" aria-live="polite">${draft.self.geo ? esc(t.located) : ''}</span></div>`
      + numF('self.age', t.myAge, { optional: false, hint: t.myAgeHint }) + signF('self.sign') + listenF('self.listen') + joinedF('self'),
    check: () => (!draft.self.country ? t.errCountry : draft.self.age === '' || !inRange(draft.self.age) ? t.errAge : null),
  },
  {
    title: () => t.s5t, intro: () => t.s5, free: ['self.artists', 'self.genres', 'self.songs'],
    body: () => scanBox('self') + areaF('self.artists', t.myArtists, 'Trueno\nKacey Musgraves') + areaF('self.genres', t.myGenres, 'latin r&b') + areaF('self.songs', t.mySongs, t.songsHint),
    check: () => null,
  },
  {
    title: () => t.s6t, intro: () => t.s6,
    body: () => inputF('alias', t.alias) + inputF('contact', t.contact, { optional: false, hint: t.contactHint, attrs: 'maxlength="120"' })
      + (pulseData.mail === false ? '' : inputF('email', t.email, { wide: true, hint: t.emailHint, attrs: 'type="email" inputmode="email" autocomplete="email" maxlength="254"' })) // ohne Versandweg kein Feld
      + checkF('adult', t.adult) + checkF('store', t.store)
      + `<p class="hint wide"><a class="textlink" href="#/datenschutz">${esc(t.privacyLink)}</a></p>`,
    check: () => (!draft.contact.trim() ? t.errContact : (draft.email || '').trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim()) ? t.errEmail : !draft.adult || !draft.store ? t.errConsent : null),
  },
];
// Screenshots instead of typing: the browser reads the cards itself (scan.js); afterwards you only check the fields.
// 'claim': your twin's three cards. 'self': your own Wrapped summary (top artists, top songs, top genre).
const scanBox = (who) => `<div class="scan wide"><div><h2>${esc(who === 'self' ? t.sumTitle : t.scanTitle)}</h2><p>${esc(who === 'self' ? t.sumText : t.scanText)}</p></div>
  <label class="btn-line scan-pick"><input class="sr" type="file" accept="image/*" ${who === 'self' ? '' : 'multiple '}data-scan="${who}">${esc(who === 'self' ? t.sumBtn : t.scanBtn)}</label>
  <p class="status-live" id="scan-status" aria-live="polite"></p></div>`;
// Fields filled from a screenshot stay marked until edited; unclear ones ask for a closer look.
let scanMarks = {};
function markScanned() {
  for (const [k, how] of Object.entries(scanMarks)) {
    const el = $(`[data-k="${k}"]`, main);
    if (!el?.isConnected) continue;
    el.classList.add(how === 'check' ? 'scan-check' : 'scan-ok');
    if (how === 'check') {
      el.setAttribute('aria-invalid', 'true');
      const box = el.closest('.field, fieldset');
      if (box && !box.querySelector('.scan-note')) box.insertAdjacentHTML('beforeend', `<span class="hint scan-note">${esc(t.scanCheck)}</span>`);
    }
  }
}
const SCAN_NAMES = () => ({ place: t.f.place, country: t.f.country, age: t.f.age, sign: t.f.sign, listen: t.f.listen, jm: t.f.joined, jy: t.f.joined, a1: t.scanLink, a2: t.scanLink, shared: t.scanLink, genre: t.f.linkGenre, giftT: t.f.giftSong, giftA: t.f.giftSong, plays: t.f.giftSong, artists: t.myArtists, songs: t.mySongs, genres: t.myGenres });
async function runScan(input) {
  const who = input.dataset.scan === 'self' ? 'self' : 'claim';
  const files = [...input.files].slice(0, 6), original = draft, step = flowStep;
  if (!files.length) return;
  // A slow scan must not write into a different card or step the person has moved on to.
  const active = () => draft === original && flowStep === step && $('[data-scan]') === input;
  const say = (msg) => { const el = $('#scan-status'); if (el) el.textContent = msg; };
  say(t.scanLoading);
  try {
    if (who === 'claim') await loadCities();
    const { fields, unclear } = await scanImages(files, (i, n) => { if (active()) say(t.scanStep(i, n)); }, who === 'self' ? parseSummary : parseWrapped);
    if (!active()) return;
    if (!Object.keys(fields).length) return say(who === 'self' ? t.sumNone : t.scanNone);
    const filled = [];
    const keepLocation = who === 'claim' && Boolean(draft.claim.place.trim() || draft.claim.country);
    for (const [k, v] of Object.entries(fields)) {
      if (who === 'self') {
        // Your own music lists: keep what you already typed and add what is new.
        const had = lines(draft.self[k]), add = lines(v).filter((x) => !had.some((y) => fold(y) === fold(x)));
        if (!add.length) continue;
        draft.self[k] = [...had, ...add].join('\n');
      } else {
        // Typed details win over the screenshot; a location you already chose stays.
        if (keepLocation && (k === 'place' || k === 'country')) continue;
        if (String(draft.claim[k] ?? '').trim()) continue;
        draft.claim[k] = v;
      }
      filled.push(k);
      scanMarks[`${who}.${k}`] = unclear.includes(k) ? 'check' : 'ok';
    }
    if (who === 'claim' && filled.includes('place') && !resolvePlace(draft.claim.place, draft.claim.country)) scanMarks['claim.place'] = 'check';
    saveDraft();
    renderFlow();
    const names = (keys) => [...new Set(keys.map((k) => SCAN_NAMES()[k]).filter(Boolean))].join(', ');
    const check = filled.filter((k) => scanMarks[`${who}.${k}`] === 'check');
    say(`${t.scanDone(names(filled.length ? filled : Object.keys(fields)))}${check.length ? ` ${t.scanUnclear(names(check))}` : ''}`);
  } catch (e) { console.error(e); if (active()) say(t.scanFail); }
}

// Freiwillige Schritte: Solange nichts drinsteht, heißt der Knopf "Überspringen".
// The private comparison uses the same form up to your music; contact and consent are only for the search.
const stepCount = () => (mode === 'compare' ? 5 : STEPS.length);
const nextLabel = () => {
  const s = STEPS[flowStep];
  if (flowStep === stepCount() - 1) return mode === 'compare' ? t.cmpUse : mode === 'edit' ? t.saveChanges : t.save;
  return s.free && s.free.every((k) => !String(getPath(k)).trim()) ? t.skipStep : t.next;
};

/* ---------- Ansichten ---------- */
function focusTitle() { const h = $('h1', main); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } }
function renderHome() {
  const bcn = PLACES.find((p) => p.names[0] === 'Barcelona');
  const card = (rows) => `<dl class="wcard">${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`;
  const go = `<a class="btn" href="#/eintragen" data-go>${esc(t.start)}</a>`;
  const n = pulseData.entries;
  main.innerHTML = `
    <section class="reel" data-how>
      <div class="reel-stage" data-act="0">
        <div class="scene"><h1 class="say">${esc(t.r1)}</h1><p class="sub">${esc(t.r1s)}</p>
          <div class="go">${go}<a class="textlink" href="${homePath(lang)}audio-twin-card-checklist/">${esc(t.cardHelp)}</a><a class="textlink" href="${homePath(lang)}audio-twin-not-showing/">${esc(t.missingTwinHelp)}</a><a class="textlink" href="#/schluessel">${esc(t.haveKey)}</a><a class="textlink" href="#/vergleichen">${esc(t.cmpNav)}</a></div></div>
        <div class="scene top"><h2 class="say">${esc(t.r2)}</h2><p class="sub">${esc(t.r2s)}</p></div>
        <div class="scene"><p class="sub">${esc(t.exNear)}</p><h2 class="say">${esc(placeLabel(bcn))}</h2>
          ${card([[t.age, 33], [t.sign, t.signs[5]], [t.listen, t.listens[3]], [t.joined, `${monthName(6)} 2020`]])}<p class="sub">${esc(t.r3s)}</p></div>
        <div class="scene low"><h2 class="say">${esc(t.r4)}</h2><p class="sub">${esc(t.r4s)}</p></div>
        <div class="scene low"><h2 class="say">${esc(t.r5)}</h2><p class="sub">${esc(t.r5s)}</p></div>
        <div class="scene low"><h2 class="say">${esc(t.r6)}</h2>${card([1, 2, 3, 4].map((i) => [t[`v${i}k`], t[`v${i}`]]))}</div>
        <div class="scene"><p class="num" id="pulse-n">${n}</p><h2 class="say" id="pulse">${esc(t.pulse(n))}</h2>
          <p class="sub fresh" id="pulse-new">${pulseNew > 0 ? esc(t.newSince(pulseNew)) : ''}</p>
          <div class="go">${go}</div><p class="foot"><a class="textlink" href="${homePath(lang)}spotify-wrapped-2026/">Spotify Wrapped 2026</a> · <a class="textlink" href="${homePath(lang)}contact-audio-twin/">${esc(t.contactGuide)}</a> · <a class="textlink" href="${homePath(lang)}audio-twin-match/">${esc(t.matchGuide)}</a><br><span class="byline">${esc(t.builtBy)} <a class="textlink" href="https://github.com/Abuarchiv" aria-label="Abuarchiv on GitHub">Abuarchiv</a>.</span></p></div>
        <p class="next" aria-hidden="true">${esc(t.next)} <span>↓</span></p>
      </div>
      ${REEL.map(() => '<i class="snap"></i>').join('')}
    </section>`;
  homeShot = '';
  if (renderHome.first !== false) { renderHome.first = false; const o = HOME_SHOTS.intro(shots()); scene({ ...o, orx: 20, ory: 20 }, { snap: true }); } // beim ersten Bild gibt die Farbe den Text frei
  sceneHome(true);
}

function renderFlow() {
  const s = STEPS[flowStep];
  ensurePlaces(draft.claim.place, draft.self.place); // ein gemerkter Entwurf oder die eigene Karte: Koordinaten kommen nach
  main.innerHTML = `
    <section class="flow" aria-labelledby="flow-title" data-who="${flowStep < 3 ? 'twin' : 'you'}">
      <p class="count"><b>${esc(t.who[flowStep < 3 ? 0 : flowStep < 5 ? 1 : 2])}</b>${esc(t.stepOf(flowStep + 1, stepCount()))}</p>
      <div class="progress" aria-hidden="true">${STEPS.slice(0, stepCount()).map((_, i) => `<span${i <= flowStep ? ' class="on"' : ''}></span>`).join('')}</div>
      <h1 class="title" id="flow-title">${esc(s.title())}</h1>
      <p class="quiet">${esc(s.intro())}</p>
      <form class="form" novalidate data-flow>
        ${s.body()}
        <p class="error" role="alert"></p>
        <div class="flow-nav">
          <button type="button" class="btn-line" data-back>${esc(t.back)}</button>
          <button class="btn" type="submit" id="next">${esc(nextLabel())}</button>
        </div>
      </form>
    </section>`;
  sceneFlow();
  markScanned();
  focusTitle();
}

// The public URL is deliberately built without a key, query string, or any card details.
const publicInviteUrl = () => `https://wrappedaudiotwin.com${homePath(lang)}#/eintragen`;
function invitationActions(withPoster = false) {
  return `<div class="row"><button type="button" class="btn-line" data-invite>${esc(t.shareBtn)}</button><button type="button" class="btn-line" data-copy="${esc(publicInviteUrl())}">${esc(t.copyInvite)}</button>${withPoster ? `<button type="button" class="btn-line" data-poster disabled>${esc(t.savePoster)}</button>` : ''}</div>
    <p class="status-live" aria-live="polite"></p>`;
}

const keyLink = () => `${location.origin}${homePath(lang)}#/ich?k=${getKey()}`;
// "Tell me when my twin shows up": only offered while a delivery route exists and no address is stored yet.
const canNotify = (mail) => pulseData.mail !== false && mail == null;
const notifyPanel = () => `<section class="panel" aria-labelledby="ntf"><form class="notify" data-notify novalidate>
    <h2 id="ntf">${esc(t.notifyTitle)}</h2><p class="quiet">${esc(t.notifyText)}</p>
    <div class="row"><label class="sr" for="notify-in">${esc(t.email)}</label><input class="input" id="notify-in" type="email" inputmode="email" autocomplete="email" maxlength="254" placeholder="${esc(t.email)}"><button class="btn" type="submit">${esc(t.notifyBtn)}</button></div>
    <p class="status-live" aria-live="polite"></p></form></section>`;
async function notify(form) {
  const v = form.querySelector('input').value.trim(), live = form.querySelector('.status-live'), btn = form.querySelector('button');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { live.textContent = t.errEmail; return; }
  btn.disabled = true;
  try {
    const { mail } = await api('PUT', '/api/me/email', { email: v });
    lastMail = mail;
    if (meData) { meData.mail = 'asked'; meData.entry.email = v.toLowerCase(); }
    form.innerHTML = `<h2>${esc(t.notifyTitle)}</h2><p class="quiet">${esc(mail === 'asked' ? t.mailAsked : t.mailFailed)}</p>`;
  } catch (e) { live.textContent = e.message; btn.disabled = false; }
}
function renderSaved() {
  main.innerHTML = `
    <section class="flow solo">
      <h1 class="say">${esc(t.savedTitle)}</h1>
      <p class="quiet">${esc(t.savedText)}${lastMail === 'asked' ? ` ${esc(t.mailAsked)}` : lastMail === 'limit' || lastMail === 'failed' ? ` ${esc(t.mailFailed)}` : ''}</p>
      <div class="keybox">
        <p class="hint">${esc(t.keyWarning)}</p>
        <code>${esc(keyLink())}</code>
        <div class="row"><button type="button" class="btn-line" data-copy="${esc(keyLink())}">${esc(t.copyKey)}</button><a class="btn" href="#/ich">${esc(t.toMine)}</a></div>
        <p class="status-live" aria-live="polite"></p>
      </div>
      ${canNotify(lastMail) ? notifyPanel() : ''}
      <section class="panel share" aria-labelledby="inv"><div><h2 id="inv">${esc(t.invite)}</h2><p class="quiet">${esc(t.inviteText)}</p>${invitationActions()}</div></section>
    </section>`;
  scenePlain();
  focusTitle();
}

function renderKey(error = '') {
  main.innerHTML = `
    <section class="flow solo" aria-labelledby="key-title">
      <h1 class="title" id="key-title">${esc(t.keyTitle)}</h1>
      <p class="quiet">${esc(t.keyText)}</p>
      <form class="form" novalidate data-keyform>
        <div class="field wide"><label for="key-in">${esc(t.keyTitle)}</label><input class="input" id="key-in" autocomplete="off" spellcheck="false"></div>
        <p class="error" role="alert">${esc(error)}</p>
        <div class="flow-nav"><a class="btn-line" href="#/">${esc(t.back)}</a><button class="btn" type="submit">${esc(t.keyOpen)}</button></div>
      </form>
    </section>`;
  scenePlain(-60);
  focusTitle();
}

let meData = null, meStage = 0, lastMail = null, meRequest = 0;
async function renderMe(refreshButton = null) {
  const key = getKey(), request = ++meRequest;
  if (!key) return renderKey();
  const current = () => request === meRequest && route.current === 'me' && getKey() === key;
  if (refreshButton) {
    refreshButton.disabled = true;
    const note = $('#refresh-status');
    if (note) note.textContent = t.checkingSearch;
  } else {
    meData = null;
    main.innerHTML = `<section class="flow solo"><p class="quiet" role="status">${esc(t.checkingSearch)}</p></section>`;
    scenePlain();
  }
  try {
    const data = await api('GET', '/api/me');
    if (!current()) return;
    meData = data;
    drawMe();
  } catch (e) {
    if (!current()) return;
    if (e.status === 401) { localStorage.removeItem(KEY); updateChrome(); return renderKey(t.keyBad); }
    if (refreshButton && meData) {
      const note = $('#refresh-status');
      if (note) note.textContent = e.message;
      refreshButton.disabled = false;
      return;
    }
    main.innerHTML = `<section class="flow solo">
      <h1 class="title">${esc(t.mine)}</h1><p class="quiet" role="alert">${esc(e.message)}</p>
      <button type="button" class="btn" data-refresh>${esc(t.refreshSearch)}</button>
    </section>`;
    focusTitle();
  }
}

const songText = (s) => (s.artist ? `${s.title} – ${s.artist}` : s.title);
function factRows(card, checks) {
  const st = (k) => checks?.[k] || 'unknown';
  const rows = [];
  const place = card.place ? (card.place.includes(',') || !card.country ? card.place : `${card.place}, ${region(card.country)}`) : card.country ? region(card.country) : null;
  if (place) rows.push([t.f.place, place, checks.place || checks.country || 'unknown']);
  if (card.age != null) rows.push([t.f.age, card.age, st('age')]);
  if (card.sign) rows.push([t.f.sign, t.signs[SIGN_KEYS.indexOf(card.sign)], st('sign')]);
  if (card.listen) rows.push([t.f.listen, t.listens[LISTEN_KEYS.indexOf(card.listen)], st('listen')]);
  if (card.joined) rows.push([t.f.joined, `${card.joined.m ? `${monthName(card.joined.m)} ` : ''}${card.joined.y}`, st('joined')]);
  card.link.artists.forEach((a, i) => rows.push([t.f[`linkArtist${i}`], a, st(`linkArtist${i}`)]));
  if (card.link.genre) rows.push([t.f.linkGenre, card.link.genre, st('linkGenre')]);
  if (card.link.song) rows.push([t.f.linkSong, songText(card.link.song), st('linkSong')]);
  if (card.gift.title) rows.push([t.f.giftSong, songText(card.gift), st('giftSong')]);
  return rows;
}
const OUT = () => ({ agree: t.agree, near: t.near, disagree: t.disagree, unknown: t.unknownCheck });
const factsHtml = (rows) => `<ul class="facts">${rows.map(([k, v, o]) => `<li><span class="k">${esc(k)}</span><span class="v">${esc(v)}</span><span class="s ${o}">${esc(OUT()[o])}</span></li>`).join('')}</ul>`;

const stageOf = (l) => (l.contact ? 3 : l.me.confirm === 1 && l.them.confirm === 1 ? 2 : 1);
const titleOf = (l) => (l.contact ? t.foundTitle : { mutual: t.mutualTitle, inbound: t.inboundTitle, outbound: t.outboundTitle }[l.kind]);

function linkCard(l, i, ownClaim) {
  const rows = l.aboutMe ? factRows(l.aboutMe.card, l.aboutMe.checks) : factRows({ ...ownClaim, place: ownClaim.place?.label }, l.myCard);
  const intro = l.contact ? t.foundText : { mutual: t.mutualText, inbound: t.inboundText, outbound: t.outboundText }[l.kind];
  let actions = '';
  if (l.contact) {
    actions = `<div class="contact"><span class="who">${esc(l.contact.alias || t.twin)}</span><span class="how">${esc(l.contact.contact)}</span>
      <div class="row"><button type="button" class="btn-line" data-copy="${esc(l.contact.contact)}">${esc(t.copy)}</button></div></div>`;
  } else if (l.me.confirm == null) {
    actions = `${l.contradictions ? `<p class="callout">${esc(t.contradiction)}</p>` : ''}
      <label class="check"><input type="checkbox" data-share><span>${esc(t.shareOnConfirm)}</span></label>
      <div class="row"><button type="button" class="btn" data-yes="${esc(l.pair)}">${esc(t.yes)}</button><button type="button" class="btn-line btn-danger" data-no="${esc(l.pair)}">${esc(t.no)}</button></div>`;
  } else if (l.them.confirm !== 1) {
    actions = `<p class="quiet">${esc(t.waiting)}</p>`;
  } else {
    actions = `<p class="quiet">${esc(t.waitShare)}</p>${l.me.share ? '' : `<div class="row"><button type="button" class="btn" data-sharenow="${esc(l.pair)}">${esc(t.shareNow)}</button></div>`}`;
  }
  return `<article class="link-card" aria-label="${esc(titleOf(l))}">
    ${i > 0 ? `<h2>${esc(titleOf(l))}</h2>` : ''}
    <p class="quiet">${esc(intro)}</p>
    ${l.contact ? '' : factsHtml(rows)}
    ${l.kind === 'mutual' && !l.contact ? `<p class="note">${esc(t.myCardFits)}</p>` : ''}
    ${actions}
    <p class="status-live" aria-live="polite"></p>
    <button type="button" class="textlink replay" data-replay="${esc(l.pair)}">${esc(t.yReplay)}</button>
  </article>`;
}

const LOOKS = [{ sep: 1.85, twin: 0, heat: 0, warm: 0 }, { sep: 1.22, twin: 1, heat: 0.15, warm: 0.2 }, { sep: 0.95, twin: 1, heat: 0.5, warm: 0.55 }, { sep: 0.5, twin: 1, heat: 1, warm: 1 }];
function sceneMe(stage, entry) {
  const s = shots(), look = LOOKS[stage], duo = $('.duo', main);
  const cr = s.m ? 50 : 62;
  duo.style.setProperty('--duo-h', `${Math.round(cr * 5.5)}px`);
  duo.style.setProperty('--ox', `${(CDIR[0] * look.sep * cr).toFixed(1)}px`);
  duo.style.setProperty('--oy', `${(CDIR[1] * look.sep * cr).toFixed(1)}px`);
  const r = duo.getBoundingClientRect();
  const a = entry.claim.place?.lat != null ? [entry.claim.place.lon, entry.claim.place.lat] : null;
  const b = entry.self.place?.lat != null ? [entry.self.place.lon, entry.self.place.lat] : null;
  const focus = (stage > 0 && a && b ? mid(a, b) : a || b) || [10, 40]; // solange niemand da ist: dorthin schauen, wo der Twin sein soll
  const docH = Math.max(document.documentElement.scrollHeight || 0, s.H);
  scene({
    gx: s.W / 2, gy: docH - s.H * 0.24 + s.big, gr: s.big, pitch: 50, lon: focus[0], lat: focus[1], halo: 0.2, warm: look.warm,
    a: a || [0, 0], b: b || [0, 0], aS: a ? 1 : 0, bS: b ? 1 : 0, arc: a && b && stage > 0 ? 1 : 0,
    cx: s.W / 2, cy: (r.top + r.height / 2 || cr * 3.4) + scrollY, cr, cshow: 1, sep: look.sep, twin: look.twin, heat: look.heat,
  }, { tied: true });
}

function drawMe() {
  const { entry, status } = meData;
  const links = [...status.links].sort((a, b) => stageOf(b) - stageOf(a));
  const stage = (meStage = links.length ? stageOf(links[0]) : 0);
  if (links.length && storyDue(links[0])) return playStory(links[0], entry, drawMe); // erst die Geschichte, dann die Übersicht
  const offer = stage < 3 && canNotify(meData.mail);
  const mailLine = meData.mail === 'ok' ? t.mailOn(entry.email) : meData.mail === 'asked' ? t.mailWait(entry.email) : pulseData.mail === false ? t.mailUnavailable : offer ? '' : t.mailOff;
  const head = stage === 0 ? t.openTitle : titleOf(links[0]);
  const seen = Number(localStorage.getItem('wat.seen')) || 0, fresh = status.search.entries - seen;
  localStorage.setItem('wat.seen', status.search.entries);
  const sub = stage === 0 ? `${t.openText} ${t.count(status.search.entries)}${seen && fresh > 0 ? ` ${t.newSince(fresh)}` : ''}` : '';
  main.innerHTML = `
    <section class="me">
      <div class="duo" aria-hidden="true">${stage === 3 ? '' : `<span class="a">${esc(t.you)}</span><span class="b${stage === 0 ? ' ghost' : ''}">${stage === 0 ? '?' : esc(t.twin)}</span>`}</div>
      <header class="me-head"><h1 class="say">${esc(head)}</h1>${sub ? `<p class="lede">${esc(sub)}</p>` : ''}
        <button type="button" class="btn-line" data-refresh>${esc(t.refreshSearch)}</button>
        <p class="status-live" id="refresh-status" role="status"></p></header>
      ${stage === 0 && !status.search.hasRareDetail ? `<div class="callout"><p>${esc(t.thin)}</p><a class="textlink" href="#/bearbeiten">${esc(t.addDetail)}</a></div>` : ''}
      ${links.map((l, i) => linkCard(l, i, entry.claim)).join('')}
      ${offer ? notifyPanel() : ''}
      ${stage < 3 ? `<section class="panel share" aria-labelledby="inv"><div><h2 id="inv">${esc(t.invite)}</h2><p class="quiet">${esc(t.inviteText)}</p>
        ${invitationActions(true)}</div>
        <img class="poster" id="poster" alt="${esc(t.posterAlt)}" width="1080" height="1350" hidden></section>` : ''}
      <section class="panel" aria-labelledby="mng"><h2 id="mng">${esc(t.manage)}</h2>
        <div class="row">
          <a class="btn-line" href="#/bearbeiten">${esc(t.edit)}</a>
          <button type="button" class="btn-line" data-copy="${esc(keyLink())}">${esc(t.copyKey)}</button>
          <a class="btn-line" href="#/vergleichen">${esc(t.cmpNav)}</a>
          <button type="button" class="btn-line" data-logout>${esc(t.logout)}</button>
          <button type="button" class="btn-line btn-danger" data-delete>${esc(t.del)}</button>
        </div><p class="hint">${esc(t.keyWarning)}</p><p class="hint mail-line">${esc(mailLine)}</p><p class="status-live" aria-live="polite"></p></section>
    </section>`;
  sceneMe(stage, entry);
  if (stage < 3) showPoster();
  focusTitle();
}

/* ---------- E-Mail bestätigen oder abbestellen, Rechtstexte ---------- */
function renderMail() {
  const q = new URLSearchParams(location.hash.split('?')[1] || ''), stop = q.get('do') === 'stop';
  main.innerHTML = `
    <section class="flow solo">
      <h1 class="title">${esc(stop ? t.mailStopTitle : t.mailOkTitle)}</h1>
      <p class="quiet">${esc(stop ? t.mailStopText : t.mailOkText)}</p>
      <div class="row"><button type="button" class="btn" data-mailgo="${stop ? 'stop' : 'ok'}" data-code="${esc(q.get('c') || '')}">${esc(stop ? t.mailStopBtn : t.mailOkBtn)}</button></div>
      <p class="status-live" aria-live="polite"></p>
    </section>`;
  scenePlain(60);
  focusTitle();
}
async function mailGo(b) {
  const box = b.closest('section');
  try {
    const { state } = await api('POST', '/api/mail', { code: b.dataset.code, action: b.dataset.mailgo });
    box.innerHTML = `<h1 class="title">${esc(state === 'stopped' ? t.mailStopped : t.mailConfirmed)}</h1><div class="row"><a class="btn" href="${getKey() ? '#/ich' : '#/'}">${esc(getKey() ? t.toMine : t.back)}</a></div>`;
    focusTitle();
  } catch (e) { box.querySelector('.status-live').textContent = e.message; }
}
function renderGuide() {
  if (!$('.guide', main)) main.innerHTML = guideHtml; // nach einem Abstecher (Impressum, Datenschutz) wieder einsetzen
  const s = shots();
  scene({ ...s.horizon(0.93), lon: 20, spin: 1.2 }); // wie bei den Rechtstexten: nur ein Streifen Erde, hier wird gelesen
}
function renderLegal(which) {
  const [title, body] = LEGAL[lang][which];
  main.innerHTML = `<article class="legal-page"><h1 class="title">${esc(title)}</h1>${body(legalOperator(lang))}<div class="row"><a class="btn-line" href="#/">${esc(t.back)}</a></div></article>`;
  const s = shots();
  scene({ ...s.horizon(0.93), lon: 140, spin: 1.2 }); // nur ein Streifen Erde: hier wird gelesen
  focusTitle();
}

/* ---------- Private comparison: two cards, compared in this browser only ---------- */
// For people who already found each other (on Reddit, in a group chat …). No account, no screenshot upload, nothing stored
// on the server: the other person's card travels in the link fragment (#…), which browsers never send to a server,
// and both directions are scored with the same code the search uses (match.js).
const CMP_KEY = 'wat.theirs';
const b64url = (str) => btoa(Array.from(new TextEncoder().encode(str), (c) => String.fromCharCode(c)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64url = (code) => new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));
const songOf = (x) => {
  if (x && typeof x === 'object') return typeof x.title === 'string' && x.title ? { title: x.title.slice(0, 120), artist: typeof x.artist === 'string' ? x.artist.slice(0, 120) : null } : null;
  if (typeof x !== 'string' || !x.trim()) return null;
  const [title, ...rest] = x.split(/\s+[–—-]\s+/);
  return { title: title.trim().slice(0, 120), artist: rest.join(' - ').trim().slice(0, 120) || null };
};
// Everything decoded from a link is untrusted: keep only the known shape, so scoring cannot break and nothing unexpected is shown.
function cleanCard(x) {
  const str = (v, n = 120) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : null);
  const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
  const list = (v, max = 10) => (Array.isArray(v) ? v.map((i) => str(i)).filter(Boolean).slice(0, max) : []);
  const place = (p) => { if (!p || typeof p !== 'object') return null; const lat = n(p.lat), lon = n(p.lon), ok = lat != null && lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180; return str(p.label, 80) || ok ? { label: str(p.label, 80), lat: ok ? lat : null, lon: ok ? lon : null } : null; };
  const base = (o) => ({ country: /^[A-Z]{2}$/.test(o.country) ? o.country : null, place: place(o.place), age: n(o.age), sign: SIGN_KEYS.includes(o.sign) ? o.sign : null, listen: LISTEN_KEYS.includes(o.listen) ? o.listen : null, joined: o.joined && n(o.joined.y) ? { y: o.joined.y, m: n(o.joined.m) } : null });
  const s = x?.self && typeof x.self === 'object' ? x.self : {}, c = x?.claim && typeof x.claim === 'object' ? x.claim : {};
  const link = c.link && typeof c.link === 'object' ? c.link : {}, gift = c.gift && typeof c.gift === 'object' ? c.gift : {};
  return {
    self: { ...base(s), artists: list(s.artists), genres: list(s.genres), songs: (Array.isArray(s.songs) ? s.songs : []).map(songOf).filter(Boolean).slice(0, 10) },
    claim: { ...base(c), link: { artists: list(link.artists, 2), shared: n(link.shared), genre: str(link.genre, 80), song: songOf(link.song) }, gift: { ...(songOf(gift) || { title: null, artist: null }), plays: n(gift.plays) } },
  };
}
const draftHasCard = (d) => Boolean(d.self.age || d.self.country || hasTwinClue(d.claim));
async function myCompareCard() {
  const d = JSON.parse(sessionStorage.getItem('wat.draft') || 'null');
  if (d && draftHasCard(d)) { await ensurePlaces(d.claim.place, d.self.place); return { card: cleanCard(toPayload(d)), from: 'draft' }; }
  if (getKey()) { try { return { card: cleanCard((await api('GET', '/api/me')).entry), from: 'saved' }; } catch { /* fall through */ } }
  return null;
}
const compareCode = (card) => b64url(JSON.stringify({ v: 1, self: card.self, claim: card.claim }));
const compareLink = (card) => `${location.origin}${homePath(lang)}#/vergleichen?c=${compareCode(card)}`;
function readCompareCode(text) {
  const m = /(?:[?&]c=)?([A-Za-z0-9_-]{16,})\s*$/.exec(String(text).trim());
  if (!m) return null;
  try { const x = JSON.parse(unb64url(m[1])); return x && x.v === 1 ? cleanCard(x) : null; } catch { return null; }
}
const theirCard = () => { try { return JSON.parse(sessionStorage.getItem(CMP_KEY) || 'null'); } catch { return null; } };

let compareShown = null;
async function renderCompare() {
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  if (q.get('c')) {
    const got = readCompareCode(q.get('c'));
    if (got) sessionStorage.setItem(CMP_KEY, JSON.stringify(got));
    history.replaceState(null, '', `${location.pathname}#/vergleichen`); // the code is kept in this tab only, not in the address bar
    if (!got) compareShown = 'bad';
  }
  const view = ++renderCompare.n, mine = await myCompareCard(), theirs = theirCard();
  if (view !== renderCompare.n || route.current !== 'compare') return;
  const result = mine && theirs ? await compareResult(mine.card, theirs) : '';
  if (view !== renderCompare.n || route.current !== 'compare') return;
  const bad = compareShown === 'bad'; compareShown = null;
  main.innerHTML = `
    <section class="flow solo compare" aria-labelledby="cmp-title">
      <h1 class="title" id="cmp-title">${esc(t.cmpTitle)}</h1>
      <p class="quiet">${esc(t.cmpText)}</p>
      ${result}
      <section class="panel" aria-labelledby="cmp-mine"><h2 id="cmp-mine">${esc(t.cmpMine)}</h2>
        ${mine ? `<p class="quiet">${esc(mine.from === 'saved' ? t.cmpFromSaved : t.cmpFromDraft)}</p>
          <div class="row"><button type="button" class="btn" data-cmpshare>${esc(t.cmpSend)}</button><button type="button" class="btn-line" data-copy="${esc(compareLink(mine.card))}">${esc(t.cmpCopy)}</button><a class="textlink" href="#/vergleichen/karte">${esc(t.cmpEdit)}</a></div>
          <p class="hint">${esc(t.cmpWarn)}</p>`
        : `<p class="quiet">${esc(t.cmpNoMine)}</p><div class="row"><a class="btn" href="#/vergleichen/karte">${esc(t.cmpFill)}</a></div>`}
        <p class="status-live" aria-live="polite"></p></section>
      <section class="panel" aria-labelledby="cmp-theirs"><h2 id="cmp-theirs">${esc(t.cmpTheirs)}</h2>
        ${theirs ? `<p class="quiet">${esc(t.cmpHaveTheirs)}</p><div class="row"><button type="button" class="btn-line" data-cmpclear>${esc(t.cmpClear)}</button></div>`
        : `<form class="form" novalidate data-cmpform><div class="field wide"><label for="cmp-in">${esc(t.cmpPaste)}</label><input class="input" id="cmp-in" autocomplete="off" spellcheck="false"></div>
          <p class="error" role="alert">${bad ? esc(t.cmpBad) : ''}</p><div class="flow-nav"><span></span><button class="btn" type="submit">${esc(t.cmpOpen)}</button></div></form>`}
      </section>
    </section>`;
  if (mine) $('[data-cmpshare]', main).dataset.link = compareLink(mine.card);
  scenePlain(20);
  focusTitle();
}
renderCompare.n = 0;

async function compareResult(mine, theirs) {
  const m = await import('/match.js');
  const st = m.buildStats([]); // priors only: two people, no crowd to estimate from
  const out = m.score(m.prepare(mine.claim, st), theirs.self), inn = m.score(m.prepare(theirs.claim, st), mine.self);
  const checks = (r) => Object.fromEntries(r.fields.map((f) => [f.f, f.o]));
  const rows = (claim, r) => factRows({ ...claim, place: claim.place?.label || null }, checks(r));
  const strongOut = m.strong(out, 2), strongIn = m.strong(inn, 2);
  const contra = [...new Set([...out.fields, ...inn.fields].filter((f) => f.o === 'disagree').map((f) => t.f[f.f] || f.f))];
  const rare = out.rareAgree + inn.rareAgree;
  const verdict = contra.length ? t.cmpContra(contra.join(', ')) : strongOut && strongIn ? t.cmpBoth : strongOut || strongIn ? t.cmpOne : t.cmpThin;
  const side = (title, claim, r) => (r.fields.length ? `<article class="link-card"><h2>${esc(title)}</h2>${factsHtml(rows(claim, r))}</article>` : `<article class="link-card"><h2>${esc(title)}</h2><p class="quiet">${esc(t.cmpEmpty)}</p></article>`);
  return `<div class="callout cmp-verdict"><p><b>${esc(verdict)}</b></p><p>${esc(t.cmpRare(rare))}</p></div>
    ${side(t.cmpOut, mine.claim, out)}${side(t.cmpIn, theirs.claim, inn)}
    <p class="hint">${esc(t.cmpOpenText)}</p><p class="hint">${esc(t.cmpNoScore)}</p>`;
}
function takeCompareCode(form) {
  const got = readCompareCode($('#cmp-in', form).value);
  if (!got) { form.querySelector('.error').textContent = t.cmpBad; return; }
  sessionStorage.setItem(CMP_KEY, JSON.stringify(got));
  renderCompare();
}
async function shareCompare(b) {
  const url = b.dataset.link;
  try { if (navigator.share) return await navigator.share({ text: t.cmpMsg, url }); } catch (e) { if (e?.name === 'AbortError') return; }
  await copy(`${t.cmpMsg} ${url}`, b);
}

/* ---------- Suchbild: ein Bild zum Teilen, damit der Twin die Suche sieht ---------- */
let posterBlob = null;
async function makePoster(labels) {
  const W = 1080, H = 1350;
  const glc = document.createElement('canvas');
  glc.width = W; glc.height = H;
  const f = createField(glc, { still: true });
  if (f.ok) {
    await f.loaded;
    // Deliberately fixed geometry: no location, identifiers, or other card clues in pixels.
    f.set({ gx: W / 2, gy: 690, gr: 206, halo: 1, lon: 10, lat: 30, aS: 0, ox: W / 2, oy: 690, orx: 470, ory: 590, lw: 330, snap: true });
    f.frame(0);
  }
  const out = document.createElement('canvas');
  out.width = W; out.height = H;
  const g = out.getContext('2d');
  if (!g) return null;
  if (f.ok) {
    g.drawImage(glc, 0, 0);
    f.destroy();
  } else {
    g.fillStyle = '#0b0e08';
    g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2 - 85, 635, 15, W / 2, 690, 325);
    glow.addColorStop(0, '#e8fd77'); glow.addColorStop(0.39, '#5e9825'); glow.addColorStop(0.62, '#263918'); glow.addColorStop(1, '#0b0e08');
    g.fillStyle = glow;
    g.fillRect(0, 365, W, 650);
  }
  await document.fonts?.load('800 64px Anybody');
  const text = (str, y, size, { weight = 800, wide = true, color = '#d2f66a', lh = 1.14, max = W - 330 } = {}) => {
    g.font = `${weight} ${size}px Anybody, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = wide ? 'extra-expanded' : 'normal';
    g.fillStyle = color; g.textAlign = 'center';
    const rows = [''];
    for (const w of String(str).split(' ')) { const test = rows.at(-1) ? `${rows.at(-1)} ${w}` : w; if (g.measureText(test).width > max && rows.at(-1)) rows.push(w); else rows[rows.length - 1] = test; }
    rows.forEach((r, i) => g.fillText(r, W / 2, y + i * size * lh));
    return y + rows.length * size * lh;
  };
  text(labels.posterTitle, 275, 62, { max: 680 });
  text(labels.posterCall, 1085, 37, { weight: 700, wide: false, color: '#eef2e2', max: 650 });
  text('wrappedaudiotwin.com', 1215, 34, { max: 640 });
  return new Promise((res) => out.toBlob(res, 'image/jpeg', 0.92)); // JPEG: das Korn macht ein PNG fast 3 MB groß
}
let posterUrl = null;
async function showPoster() {
  const img = $('#poster'), button = $('[data-poster]');
  posterBlob = null;
  if (posterUrl) { URL.revokeObjectURL(posterUrl); posterUrl = null; }
  try {
    const blob = await makePoster(t);
    if (!blob || !img?.isConnected || img !== $('#poster')) return;
    posterBlob = blob;
    posterUrl = URL.createObjectURL(blob);
    img.src = posterUrl;
    img.hidden = false;
    if (button) button.disabled = false;
    if (route.current === 'me' && meData) sceneMe(meStage, meData.entry);
  } catch { /* the public link remains available */ }
}
function savePoster() {
  if (!posterUrl) return;
  const a = document.createElement('a');
  a.href = posterUrl;
  a.download = 'wrapped-audio-twin.jpg';
  a.click();
}
async function shareSearch(el) {
  const url = publicInviteUrl(), message = t.inviteMsg;
  const file = el.closest('.share')?.querySelector('#poster') && posterBlob && typeof File === 'function'
    ? new File([posterBlob], 'wrapped-audio-twin.jpg', { type: 'image/jpeg' }) : null;
  try {
    if (file && navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], text: `${message} ${url}` });
    if (navigator.share) return await navigator.share({ text: message, url });
  } catch (e) { if (e?.name === 'AbortError') return; }
  await copy(`${message} ${url}`, el);
}

/* ---------- Server ---------- */
async function api(method, path, body) {
  let res;
  try {
    res = await fetch(path, { method, headers: { 'content-type': 'application/json', ...(getKey() && { authorization: `Bearer ${getKey()}` }) }, body: body && JSON.stringify(body) });
  } catch {
    throw Object.assign(new Error(t.netError), { status: 0 });
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(json.error || res.statusText), { status: res.status });
  return json;
}
async function loadPulse() {
  try {
    pulseData = await api('GET', '/api/pulse');
    // Ehrlich gezählt: wie viele Karten seit dem letzten Besuch auf diesem Gerät dazugekommen sind.
    const last = Number(localStorage.getItem('wat.pulse')) || 0;
    if (last && pulseData.entries > last) pulseNew = pulseData.entries - last;
    localStorage.setItem('wat.pulse', pulseData.entries);
    if ($('#pulse') && route.current === 'home') {
      $('#pulse-n').textContent = pulseData.entries; $('#pulse').textContent = t.pulse(pulseData.entries);
      $('#pulse-new').textContent = pulseNew > 0 ? t.newSince(pulseNew) : '';
      sceneHome(true);
    }
  } catch { /* die Zeile bleibt bei "noch niemand" */ }
}

async function finishFlow(form) {
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    await ensurePlaces(draft.claim.place, draft.self.place); // sonst fehlen einer kleineren Stadt die Koordinaten
    if (mode === 'edit') {
      lastMail = (await api('PUT', '/api/me', toPayload(draft))).mail;
      draft = blank(); mode = 'new'; flowStep = 0; scanMarks = {};
      location.hash = '#/ich';
    } else {
      const { token, mail } = await api('POST', '/api/entries', toPayload(draft));
      lastMail = mail;
      localStorage.setItem(KEY, token);
      sessionStorage.removeItem('wat.draft');
      draft = blank(); flowStep = 0; scanMarks = {}; // sonst startet der nächste Eintrag beim letzten Schritt
      location.hash = '#/gespeichert';
    }
  } catch (e) {
    form.querySelector('.error').textContent = e.message;
    btn.disabled = false;
  }
}

async function verdict(pair, confirm, share, card) {
  const key = getKey(), request = ++meRequest;
  const refresh = $('[data-refresh]');
  const actions = [...main.querySelectorAll('button[data-yes], button[data-no], button[data-sharenow], input[data-share]')];
  for (const action of actions) action.disabled = true;
  if (refresh) refresh.disabled = true;
  const current = () => request === meRequest && route.current === 'me' && getKey() === key;
  try {
    const { status } = await api('POST', '/api/me/verdict', { pair, confirm, share });
    if (!current()) return;
    meData.status = status;
    drawMe();
  } catch (e) {
    if (!current()) return;
    if (e.status === 404 || e.status === 401) return renderMe(refresh);
    card.querySelector('.status-live').textContent = e.message;
  } finally {
    for (const action of actions) action.disabled = false;
    if (refresh) refresh.disabled = false;
  }
}

async function copy(text, el) {
  const live = el.closest('.keybox, .panel, .link-card')?.querySelector('.status-live');
  try { await navigator.clipboard.writeText(text); if (live) live.textContent = t.copied; } catch { if (live) live.textContent = text; }
}

/* ---------- Ereignisse ---------- */
main.addEventListener('input', (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  setPath(k, e.target.type === 'checkbox' ? e.target.checked : e.target.value);
  if (k === 'claim.place' || k === 'self.place') {
    suggest(e.target.value);
    const el = e.target, had = PLACES.length;
    ensurePlaces(el.value).then(() => { if (PLACES.length !== had) suggest(el.value); }); // jetzt mit den Städten dieses Buchstabens
  }
  if (k === 'self.place') { draft.self.geo = null; const s = $('#locate-status'); if (s) s.textContent = ''; }
  e.target.removeAttribute('aria-invalid');
  if (scanMarks[k]) { delete scanMarks[k]; e.target.classList.remove('scan-ok', 'scan-check'); e.target.closest('.field, fieldset')?.querySelector('.scan-note')?.remove(); }
  const next = $('#next');
  if (next) next.textContent = nextLabel();
  saveDraft();
});
main.addEventListener('change', async (e) => {
  if (e.target.matches('[data-scan]')) return runScan(e.target);
  const k = e.target.dataset.k;
  if (!k || !/^(claim|self)\.(place|country)$/.test(k)) return;
  const who = k.split('.')[0];
  await ensurePlaces(draft[who].place);
  const p = resolvePlace(draft[who].place, draft[who].country);
  const sel = $(`#${idOf(`${who}.country`)}`);
  const hint = $(`#${idOf(`${who}.place`)}-h`);
  if (p && sel && k.endsWith('place')) { draft[who].country = p.cc; sel.value = p.cc; }
  if (hint) hint.textContent = draft[who].place && !p ? t.placeUnknown : t.placeHint;
  saveDraft();
  sceneFlow(); // die Erde dreht sich zu dem Ort, den du gerade eingetragen hast
});
main.addEventListener('submit', (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.matches('[data-keyform]')) {
    const m = /([A-Za-z0-9_-]{43})\s*$/.exec($('#key-in').value.trim());
    if (!m) { form.querySelector('.error').textContent = t.keyBad; return; }
    localStorage.setItem(KEY, m[1]);
    updateChrome();
    if (location.hash === '#/ich') renderMe(); else location.hash = '#/ich';
    return;
  }
  if (form.matches('[data-notify]')) return void notify(form);
  if (form.matches('[data-cmpform]')) return void takeCompareCode(form);
  if (!form.matches('[data-flow]')) return;
  const err = STEPS[flowStep].check();
  if (err) { form.querySelector('.error').textContent = err; return; }
  if (flowStep < stepCount() - 1) { flowStep++; scrollTo(0, 0); renderFlow(); } else if (mode === 'compare') location.hash = '#/vergleichen'; else finishFlow(form);
});
main.addEventListener('click', (e) => {
  if (story) {
    // Wie in Wrapped: rechts tippen geht weiter, links zurück. Die Knöpfe unten tun dasselbe für Tastatur und Screenreader.
    const sb = e.target.closest('[data-story]');
    if (sb) return sb.dataset.story === 'skip' ? endStory() : stepStory(sb.dataset.story === 'prev' ? -1 : 1);
    if (!dragged && !e.target.closest('button, a')) stepStory(e.clientX < innerWidth * 0.3 ? -1 : 1);
    return;
  }
  const b = e.target.closest('button, a');
  if (!b) return;
  const d = b.dataset;
  if ('go' in d && field.ok && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // Die Farbe schließt sich über dem Bild, dann geht es weiter.
    e.preventDefault();
    field.set({ orx: 0, ory: 0 });
    return void setTimeout(() => { location.hash = b.getAttribute('href'); }, 480);
  }
  if ('back' in d) { if (flowStep === 0) location.hash = mode === 'edit' ? '#/ich' : mode === 'compare' ? '#/vergleichen' : '#/'; else { flowStep--; scrollTo(0, 0); renderFlow(); } }
  else if ('refresh' in d) renderMe(b);
  else if ('copy' in d) copy(d.copy, b);
  else if ('invite' in d) shareSearch(b);
  else if ('poster' in d) savePoster();
  else if ('locate' in d) locate();
  else if (d.mailgo) mailGo(b);
  else if ('cmpshare' in d) shareCompare(b);
  else if ('cmpclear' in d) { sessionStorage.removeItem(CMP_KEY); renderCompare(); }
  else if (d.replay) { const l = meData.status.links.find((x) => x.pair === d.replay); if (l) playStory(l, meData.entry, drawMe); }
  else if (d.yes) { const card = b.closest('.link-card'); verdict(d.yes, true, card.querySelector('[data-share]').checked, card); }
  else if (d.no) {
    const card = b.closest('.link-card');
    if (b.dataset.armed) verdict(d.no, false, false, card);
    else { b.dataset.armed = '1'; b.textContent = t.noSure; }
  } else if (d.sharenow) verdict(d.sharenow, true, true, b.closest('.link-card'));
  else if ('logout' in d) { localStorage.removeItem(KEY); updateChrome(); location.hash = '#/'; }
  else if ('delete' in d) {
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = t.delSure; return; }
    api('DELETE', '/api/me').then(() => {
      localStorage.removeItem(KEY); updateChrome();
      main.innerHTML = `<section class="flow solo"><h1 class="title">${esc(t.deleted)}</h1><div class="row"><a class="btn-line" href="#/">${esc(t.back)}</a></div></section>`;
      scenePlain(); focusTitle(); loadPulse();
    }).catch((err) => { b.closest('.panel').querySelector('.status-live').textContent = err.message; });
  }
});

function locate() {
  const status = $('#locate-status');
  if (!navigator.geolocation) { status.textContent = t.locateFail; return; }
  status.textContent = t.locating;
  navigator.geolocation.getCurrentPosition(async (pos) => {
    const lat = Math.round(pos.coords.latitude * 10) / 10, lon = Math.round(pos.coords.longitude * 10) / 10;
    await loadCities();
    const p = nearestPlace(lat, lon);
    draft.self.geo = { lat, lon };
    if (p) { draft.self.place = placeLabel(p); if (!draft.self.country) draft.self.country = p.cc; }
    saveDraft();
    renderFlow();
    $('#locate-status').textContent = t.located;
  }, () => { status.textContent = t.locateFail; }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 6e5 });
}

addEventListener('scroll', () => {
  if (scene.tied) field.offsetY = scrollY;
  if (route.current === 'home') sceneHome();
}, { passive: true });
let resizeTimer = 0;
addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(relayout, 150);
});
function relayout() {
  {
    if (story) { story.slides = storySlides(story.l, story.entry); story.i = Math.min(story.i, story.slides.length - 1); return showSlide(); }
    if (route.current === 'home') { if (renderHome.m !== mobile()) renderHome(); else sceneHome(true); }
    else if (route.current === 'flow' || route.current === 'edit') { if ($('[data-flow]', main)) sceneFlow(); }
    else if (route.current === 'me' && meData) drawMe();
    else if (route.current === 'saved') renderSaved();
    else scenePlain();
  }
}
/* ---------- Erde anfassen ---------- */
// Nur auf freier Fläche: Wo Text oder ein Bedienelement liegt, bleibt Markieren und Klicken, wie man es kennt.
const NO_GRAB = 'a, button, input, select, textarea, label, h1, h2, h3, p, li, dl, code, img, .link-card, .panel, .story-nav';
let grab = null, dragged = false;
addEventListener('pointerdown', (e) => {
  dragged = false;
  if (e.button || e.target.closest?.(NO_GRAB) || !field.grab(e.clientX, e.clientY)) return;
  grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, touch: e.pointerType === 'touch', moved: 0 };
  document.documentElement.classList.add('grabbing');
});
addEventListener('pointermove', (e) => {
  field.pointer(e.clientX, e.clientY);
  if (!grab) {
    if (e.pointerType === 'mouse') document.documentElement.classList.toggle('can-grab', !e.target.closest?.(NO_GRAB) && field.hit(e.clientX, e.clientY));
    return;
  }
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y;
  if ((grab.moved += Math.abs(dx) + Math.abs(dy)) > 6) dragged = true;
  field.drag(dx, grab.touch ? 0 : dy, (e.timeStamp - grab.t) / 1000); // auf dem Handy gehört die Senkrechte dem Scrollen
  Object.assign(grab, { x: e.clientX, y: e.clientY, t: e.timeStamp });
});
const letGo = (e) => { if (e?.pointerType === 'touch') field.pointer(null); if (!grab) return; grab = null; field.release(); document.documentElement.classList.remove('grabbing'); };
addEventListener('pointerup', letGo);
addEventListener('pointercancel', letGo);
document.addEventListener('pointerleave', () => field.pointer(null));
/* ---------- Kopfzeile, Sprache ---------- */
function updateChrome() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-t]')) el.textContent = t[el.dataset.t];
  // Die Fußzeile zeigt die Sprache der aktuellen Seite.
  $('#lang').value = lang;
  $('#lang').setAttribute('aria-label', t.language);
  $('#guide').setAttribute('href', `${homePath(lang)}audio-twin/`);
  $('#mine').hidden = !getKey() || route.current === 'me';
  main.dataset.view = route.current || 'home';
}
$('#lang').addEventListener('change', (e) => {
  const to = known(e.target.value) || 'en';
  // Beim Sprachwechsel bleiben Ratgeber und Hash-Ansicht erhalten.
  const toPath = homePath(to) + (GUIDE_PAGE ? GUIDE_SLUG + '/' : '');
  if (toPath !== location.pathname) return void (location.href = toPath + location.hash);
  lang = to;
  t = T[lang];
  endStory(false);
  updateChrome();
  if (route.current === 'me' && meData) drawMe(); else route();
});

/* ---------- Routen ---------- */
function route() {
  const k = /[?&]k=([A-Za-z0-9_-]{43})/.exec(location.hash);
  if (k) { localStorage.setItem(KEY, k[1]); history.replaceState(null, '', '#/ich'); }
  const h = location.hash.replace(/\?.*$/, '') || '#/';
  if (h === '#main') return;
  const prev = route.current;
  ++meRequest; // Ergebnisse einer vorherigen Ansicht dürfen die aktuelle Seite nicht überschreiben.
  endStory(false);
  route.current = { '#/eintragen': 'flow', '#/bearbeiten': 'edit', '#/ich': 'me', '#/schluessel': 'key', '#/gespeichert': 'saved', '#/mail': 'mail', '#/impressum': 'imprint', '#/datenschutz': 'privacy', '#/vergleichen': 'compare', '#/vergleichen/karte': 'cmpflow' }[h] || (GUIDE_PAGE ? 'guide' : 'home');
  updateChrome();
  if (route.current !== prev) { scrollTo(0, 0); if (prev) field.flood(); }
  switch (route.current) {
    case 'flow':
      if (mode !== 'new') { mode = 'new'; draft = JSON.parse(sessionStorage.getItem('wat.draft') || 'null') || blank(); flowStep = 0; }
      return renderFlow();
    case 'edit':
      if (!getKey()) return renderKey();
      return api('GET', '/api/me').then(({ entry }) => { mode = 'edit'; draft = fromEntry(entry); flowStep = 0; renderFlow(); }).catch((e) => renderKey(e.message));
    case 'cmpflow':
      if (mode !== 'compare') { mode = 'compare'; draft = JSON.parse(sessionStorage.getItem('wat.draft') || 'null') || blank(); flowStep = 0; }
      return renderFlow();
    case 'compare': return renderCompare();
    case 'me': return renderMe();
    case 'key': return renderKey();
    case 'mail': return renderMail();
    case 'imprint': case 'privacy': return renderLegal(route.current);
    case 'guide': return renderGuide();
    case 'saved': return getKey() ? renderSaved() : renderHome();
    default: return renderHome();
  }
}

suggest();
addEventListener('hashchange', route);
route();
loadPulse();
