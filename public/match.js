// Abgleich nach dem Fellegi-Sunter-Prinzip (Record Linkage).
//
// Richtung zählt: "claim" ist, was der Jahresrückblick von Person C über ihren Twin gezeigt hat,
// "self" ist, was Person D über sich selbst einträgt. score(C.claim -> D.self) und
// score(D.claim -> C.self) sind getrennte Belege, denn es ist nicht belegt, dass Twins immer gegenseitig sind.
//
// Jedes Feld liefert log2(m/u) Bits:
//   m = P(Ausprägung | echtes Paar)       -> ANNAHMEN unten, nicht an echten Paaren validiert
//   u = P(Ausprägung | zufälliges Paar)   -> aus den eingetragenen Daten geschätzt (geglättet mit Vorwissen)
// Fehlende Felder geben 0 Bits, nie einen Widerspruch. Musikfelder zählen nur, wenn sie vorhanden sind,
// denn eine Top-5-Liste muss den Verbindungs-Artist nicht enthalten.
// Die Summe ist eine Evidenz, keine kalibrierte Trefferwahrscheinlichkeit.

export const M = {
  country: { agree: 0.97, disagree: 0.03 },
  place: [0.7, 0.2, 0.06, 0.04], // Bänder: <=40 km, <=120 km, <=300 km, weiter
  age: { agree: 0.85, near: 0.12, disagree: 0.03 },
  sign: { agree: 0.97, disagree: 0.03 },
  listen: { agree: 0.85, disagree: 0.15 },
  joined: { agree: 0.88, near: 0.07, disagree: 0.05, yearAgree: 0.9, yearDisagree: 0.1 },
  linkArtist: 0.6,
  linkGenre: 0.6,
  linkSong: 0.5,
  giftSong: 0.4,
  giftArtist: 0.5,
};

const PRIOR_U = { country: 1 / 40, place: [0.004, 0.015, 0.05], age: 1 / 45, sign: 1 / 12, listen: 1 / 4, joinedYM: 1 / 160, joinedY: 1 / 14, artist: 0.02, genre: 0.05, song: 0.005 };
const BANDS = [40, 120, 300];
const ALPHA = 50; // Gewicht des Vorwissens gegenüber den Daten, bis genug Einträge da sind

export const MARGIN = 8; // Bits Vorsprung vor dem zweitbesten Kandidaten (256:1), sonst gilt es als mehrdeutig
export const threshold = (n) => Math.max(20, Math.log2(Math.max(n, 2)) + 10);
// Einseitig (nur eine Karte passt) braucht deutlich mehr: In dichten Städten gibt es zufällige Doppelgänger
// mit gleichen Eckdaten. Gespiegelte Paare (beide Karten passen) sind dagegen praktisch nie Zufall.
// Gemessen in test/stress.test.js.
export const ONE_WAY_EXTRA = 10;

const log2 = Math.log2;
const blend = (count, n, u0) => (count + ALPHA * u0) / (n + ALPHA);

const normCache = new Map();
export function norm(s) {
  if (!s) return '';
  let v = normCache.get(s);
  if (v === undefined) {
    if (normCache.size > 100_000) normCache.clear();
    normCache.set(s, (v = normRaw(s)));
  }
  return v;
}

function normRaw(s) {
  return s
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\((feat|ft|with)[^)]*\)|\[[^\]]*\]/g, ' ')
    .replace(/\s(feat|ft)\.?\s.*$/, '')
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/^the /, '');
}

function lev(a, b) {
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length];
}

// Gleich bis auf Tippfehler: 1 Fehler ab 7 Zeichen, 2 ab 12. Kurze Namen müssen exakt passen.
export function same(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const len = Math.min(x.length, y.length);
  const tol = len >= 12 ? 2 : len >= 7 ? 1 : 0;
  return tol > 0 && Math.abs(x.length - y.length) <= tol && lev(x, y) <= tol;
}

export function km(a, b) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

const bandOf = (d) => { const i = BANDS.findIndex((b) => d <= b); return i < 0 ? 3 : i; };
const cellKey = (lat, lon) => `${Math.floor(lat * 2)}:${Math.floor(lon * 2)}`; // 0,5°-Raster

function bump(map, key) { if (key) map.set(key, (map.get(key) || 0) + 1); }

export function buildStats(entries) {
  const st = { n: entries.length, country: new Map(), age: new Map(), sign: new Map(), listen: new Map(), joinedYM: new Map(), joinedY: new Map(), artists: new Map(), genres: new Map(), songs: new Map(), grid: new Map() };
  for (const { self: s } of entries) {
    bump(st.country, s.country);
    bump(st.age, s.age);
    bump(st.sign, s.sign);
    bump(st.listen, s.listen);
    if (s.joined) { bump(st.joinedY, s.joined.y); if (s.joined.m) bump(st.joinedYM, `${s.joined.y}-${s.joined.m}`); }
    new Set(s.artists.map(norm)).forEach((k) => bump(st.artists, k));
    new Set(s.genres.map(norm)).forEach((k) => bump(st.genres, k));
    new Set(s.songs.map((x) => norm(x.title))).forEach((k) => bump(st.songs, k));
    if (s.place?.lat != null) bump(st.grid, cellKey(s.place.lat, s.place.lon));
  }
  return st;
}

// Anteil der Einträge je Entfernungsband um einen Punkt, aus dem Raster geschätzt (O(Zellen), nicht O(N)).
function placeU(p, st) {
  const counts = [0, 0, 0];
  const dLat = 3, dLon = Math.min(180, 3 / Math.max(0.1, Math.cos((p.lat * Math.PI) / 180)));
  for (let la = Math.floor((p.lat - dLat) * 2); la <= Math.floor((p.lat + dLat) * 2); la++) {
    for (let lo = Math.floor((p.lon - dLon) * 2); lo <= Math.floor((p.lon + dLon) * 2); lo++) {
      const c = st.grid.get(`${la}:${lo}`); // ponytail: ignoriert die Datumsgrenze (Fidschi, Ostsibirien); dort ist u nur geschätzt
      if (!c) continue;
      const b = bandOf(km(p, { lat: la / 2 + 0.25, lon: lo / 2 + 0.25 }));
      if (b < 3) counts[b] += c;
    }
  }
  const u = counts.map((c, i) => blend(c, st.n, PRIOR_U.place[i]));
  return [...u, Math.max(0.05, 1 - u[0] - u[1] - u[2])];
}

// Bereitet einen "claim" einmal vor, damit der Vergleich mit N Personen billig bleibt.
export function prepare(claim, st) {
  st.prepared ??= new WeakMap();
  if (st.prepared.has(claim)) return st.prepared.get(claim);
  const q = prepareUncached(claim, st);
  st.prepared.set(claim, q);
  return q;
}

function prepareUncached(claim, st) {
  const n = st.n;
  const q = { claim, n };
  if (claim.country) q.uCountry = blend(st.country.get(claim.country) || 0, n, PRIOR_U.country);
  if (claim.place?.lat != null) q.uPlace = placeU(claim.place, st);
  if (claim.age != null) {
    q.uAge = blend(st.age.get(claim.age) || 0, n, PRIOR_U.age);
    q.uAgeNear = blend((st.age.get(claim.age - 1) || 0) + (st.age.get(claim.age + 1) || 0), n, 2 * PRIOR_U.age);
  }
  if (claim.sign) q.uSign = blend(st.sign.get(claim.sign) || 0, n, PRIOR_U.sign);
  if (claim.listen) q.uListen = blend(st.listen.get(claim.listen) || 0, n, PRIOR_U.listen);
  if (claim.joined) {
    q.uY = blend(st.joinedY.get(claim.joined.y) || 0, n, PRIOR_U.joinedY);
    if (claim.joined.m) q.uYM = blend(st.joinedYM.get(`${claim.joined.y}-${claim.joined.m}`) || 0, n, PRIOR_U.joinedYM);
  }
  const uArtist = (a) => blend(st.artists.get(norm(a)) || 0, n, PRIOR_U.artist);
  q.linkArtists = claim.link.artists.map((a) => ({ a, u: uArtist(a) }));
  if (claim.link.genre) q.uGenre = blend(st.genres.get(norm(claim.link.genre)) || 0, n, PRIOR_U.genre);
  if (claim.link.song) q.uLinkSong = blend(st.songs.get(norm(claim.link.song.title)) || 0, n, PRIOR_U.song);
  if (claim.gift.title) q.uGiftSong = blend(st.songs.get(norm(claim.gift.title)) || 0, n, PRIOR_U.song);
  if (claim.gift.artist) q.uGiftArtist = uArtist(claim.gift.artist);
  return q;
}

const DEMO = new Set(['country', 'place', 'age', 'sign', 'listen', 'joined']);

export function score(q, self) {
  const c = q.claim, s = self;
  const fields = [];
  const add = (f, o, m, u) => fields.push({ f, o, w: log2(m / Math.max(u, 1e-6)) });

  if (c.country && s.country) c.country === s.country ? add('country', 'agree', M.country.agree, q.uCountry) : add('country', 'disagree', M.country.disagree, 1 - q.uCountry);
  if (q.uPlace && s.place?.lat != null) {
    const b = bandOf(km(c.place, s.place));
    add('place', ['agree', 'near', 'near', 'disagree'][b], M.place[b], q.uPlace[b]);
  }
  if (c.age != null && s.age != null) {
    const d = Math.abs(c.age - s.age);
    if (d === 0) add('age', 'agree', M.age.agree, q.uAge);
    else if (d === 1) add('age', 'near', M.age.near, q.uAgeNear);
    else add('age', 'disagree', M.age.disagree, Math.max(0.05, 1 - q.uAge - q.uAgeNear));
  }
  if (c.sign && s.sign) c.sign === s.sign ? add('sign', 'agree', M.sign.agree, q.uSign) : add('sign', 'disagree', M.sign.disagree, 1 - q.uSign);
  if (c.listen && s.listen) c.listen === s.listen ? add('listen', 'agree', M.listen.agree, q.uListen) : add('listen', 'disagree', M.listen.disagree, 1 - q.uListen);
  if (c.joined && s.joined) {
    const sameY = c.joined.y === s.joined.y;
    if (c.joined.m && s.joined.m) {
      if (sameY && c.joined.m === s.joined.m) add('joined', 'agree', M.joined.agree, q.uYM);
      else if (sameY) add('joined', 'near', M.joined.near, Math.max(0.01, q.uY - q.uYM));
      else add('joined', 'disagree', M.joined.disagree, 1 - q.uY);
    } else sameY ? add('joined', 'agree', M.joined.yearAgree, q.uY) : add('joined', 'disagree', M.joined.yearDisagree, 1 - q.uY);
  }

  // Musik: nur Übereinstimmung zählt, Abwesenheit ist kein Widerspruch.
  q.linkArtists.forEach(({ a, u }, i) => {
    if (s.artists.some((x) => same(x, a))) add(`linkArtist${i}`, 'agree', M.linkArtist, u);
    else fields.push({ f: `linkArtist${i}`, o: 'unknown', w: 0 });
  });
  const songHit = (song) => s.songs.some((x) => same(x.title, song.title) && (!song.artist || !x.artist || same(x.artist, song.artist)));
  if (c.link.genre) s.genres.some((g) => same(g, c.link.genre)) ? add('linkGenre', 'agree', M.linkGenre, q.uGenre) : fields.push({ f: 'linkGenre', o: 'unknown', w: 0 });
  if (c.link.song) songHit(c.link.song) ? add('linkSong', 'agree', M.linkSong, q.uLinkSong) : fields.push({ f: 'linkSong', o: 'unknown', w: 0 });
  if (c.gift.title) songHit(c.gift) ? add('giftSong', 'agree', M.giftSong, q.uGiftSong) : fields.push({ f: 'giftSong', o: 'unknown', w: 0 });
  if (c.gift.artist) s.artists.some((x) => same(x, c.gift.artist)) ? add('giftArtist', 'agree', M.giftArtist, q.uGiftArtist) : fields.push({ f: 'giftArtist', o: 'unknown', w: 0 });

  const bits = fields.reduce((a, x) => a + x.w, 0);
  const demo = fields.filter((x) => DEMO.has(x.f));
  const demoAgree = demo.filter((x) => x.o === 'agree').length;
  // Land und Ort sind ein Fakt: zusammen höchstens ein Widerspruch.
  const contradictions = new Set(demo.filter((x) => x.o === 'disagree').map((x) => (x.f === 'place' ? 'country' : x.f))).size;
  const rareAgree = fields.filter((x) => x.o === 'agree' && (x.f === 'joined' && c.joined?.m || !DEMO.has(x.f))).length;
  return { bits, fields, demoAgree, rareAgree, contradictions };
}

// Strenges Kriterium: genug Evidenz, mindestens drei passende Eckdaten, mindestens ein seltenes Detail
// (Beitrittsmonat oder ein Musikdetail) und höchstens ein abweichendes Feld (Tippfehler-Toleranz).
export const strong = (r, n) => r.bits >= threshold(n) && r.demoAgree >= 3 && r.rareAgree >= 1 && r.contradictions <= 1;

// Hat der Eintrag genug Details, um überhaupt eindeutig gefunden werden zu können?
export const claimHasRareDetail = (c) => !!(c.joined?.m || c.link.artists.length || c.link.genre || c.link.song || c.gift.title || c.gift.artist);

export const pairKey = (a, b) => (a < b ? `${a}:${b}` : `${b}:${a}`);

// Wer passt am besten auf den Rückblick von `c`? Gilt nur, wenn stark UND eindeutig.
export function bestFor(c, entries, st, isBlocked) {
  const q = prepare(c.claim, st);
  let best = null, second = -Infinity;
  for (const x of entries) {
    if (x.id === c.id || isBlocked(c.id, x.id)) continue;
    const r = score(q, x.self);
    if (!best || r.bits > best.r.bits) { if (best) second = Math.max(second, best.r.bits); best = { x, r }; }
    else second = Math.max(second, r.bits);
  }
  const valid = !!best && strong(best.r, st.n) && best.r.bits - second >= MARGIN;
  return { best, second, valid };
}

// Alles, was Person `u` sehen darf. Nie Daten anderer Personen außer: was deren Rückblick über `u` sagt,
// und Kontakt erst, wenn beide bestätigt und beide freigegeben haben.
export function statusFor(u, entries, verdicts, st = buildStats(entries)) {
  const v = (pair, person) => verdicts.get(`${pair}|${person}`) || null;
  const isBlocked = (a, b) => { const p = pairKey(a, b); return v(p, a)?.confirm === 0 || v(p, b)?.confirm === 0; };
  const byId = new Map(entries.map((e) => [e.id, e]));
  const links = new Map(); // andere id -> { out, in }

  const mine = bestFor(u, entries, st, isBlocked);
  const myTarget = mine.valid ? mine.best.x.id : null;
  if (myTarget) links.set(myTarget, { out: mine.best.r, in: null });

  // Wer hat einen Rückblick, der eindeutig auf u zeigt?
  for (const x of entries) {
    if (x.id === u.id || isBlocked(u.id, x.id)) continue;
    const r = score(prepare(x.claim, st), u.self);
    if (!strong(r, st.n)) continue;
    const mutual = x.id === myTarget;
    if (!mutual && r.bits < threshold(st.n) + ONE_WAY_EXTRA) continue;
    const b = bestFor(x, entries, st, isBlocked);
    if (b.valid && b.best.x.id === u.id) links.set(x.id, { ...(links.get(x.id) || { out: null }), in: b.best.r });
  }

  // Bestätigte Paare bleiben sichtbar, auch wenn später ähnliche Einträge dazukommen.
  for (const [key, val] of verdicts) {
    const [pair, person] = key.split('|');
    if (val.confirm !== 1 || !pair.split(':').includes(u.id)) continue;
    const other = pair.split(':').find((id) => id !== u.id);
    const x = byId.get(other);
    if (!x || isBlocked(u.id, other) || links.has(other)) continue;
    const out = score(prepare(u.claim, st), x.self);
    const inn = score(prepare(x.claim, st), u.self);
    // Gepinnt in der Richtung, in der jemand bestätigt hat, dass die Karte ihn beschreibt.
    links.set(other, { out: person === other || strong(out, st.n) ? out : null, in: person === u.id || strong(inn, st.n) ? inn : null, pinned: true });
  }

  const result = [];
  for (const [id, l] of links) {
    const x = byId.get(id);
    const pair = pairKey(u.id, id);
    const me = v(pair, u.id), them = v(pair, id);
    const mutual = !!(l.in && l.out);
    // Nur-ausgehend wird erst gezeigt, wenn die beschriebene Person bestätigt hat ("das bin ich").
    if (!l.in && !mutual && them?.confirm !== 1) continue;
    const bothConfirmed = me?.confirm === 1 && them?.confirm === 1;
    result.push({
      pair,
      kind: mutual ? 'mutual' : l.in ? 'inbound' : 'outbound',
      // Was der Rückblick der anderen Person über u gezeigt hat (also Daten über u selbst).
      aboutMe: l.in ? { card: publicCard(x.claim), checks: checks(l.in) } : null,
      // Wie gut u's eigene Karte passt: nur Ergebnis je Feld, keine Rohdaten der anderen Person.
      myCard: l.out ? checks(l.out) : null,
      contradictions: Math.max(l.in?.contradictions || 0, l.out?.contradictions || 0),
      me: { confirm: me?.confirm ?? null, share: !!me?.share },
      them: { confirm: them?.confirm ?? null },
      contact: bothConfirmed && me?.share && them?.share ? { alias: x.alias, contact: x.contact } : null,
    });
  }
  return {
    links: result,
    search: { hasRareDetail: claimHasRareDetail(u.claim), entries: st.n },
  };
}

function checks(r) {
  const o = {};
  for (const f of r.fields) o[f.f] = f.o;
  return o;
}

function publicCard(c) {
  return { country: c.country, place: c.place?.label || null, age: c.age, sign: c.sign, listen: c.listen, joined: c.joined, link: c.link, gift: c.gift };
}
