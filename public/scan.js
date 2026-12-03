// Screenshot-Import: liest die Twin-Karten aus Wrapped direkt im Browser. Kein Bild verlässt das Gerät.
// Die Texterkennung (tesseract.js, Apache-2.0) liegt unter vendor/ und lädt erst, wenn jemand ein Bild wählt.
// Benutzt fold, resolvePlace und byRegion aus app.js (gemeinsamer globaler Gültigkeitsbereich).

const SCAN_LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'nl', 'pl', 'sv', 'tr'];
// Sternzeichen in den Sprachen, in denen Wrapped am häufigsten läuft. Reihenfolge wie SIGN_KEYS.
const SCAN_SIGNS = [
  'aries widder belier ariete carneiro ram', 'taurus stier tauro taureau toro touro', 'gemini zwillinge geminis gemeaux gemelli gemeos tweelingen',
  'cancer krebs cancro kreeft', 'leo lowe lion leone leao leeuw', 'virgo jungfrau vierge vergine virgem maagd', 'libra waage balance bilancia weegschaal',
  'scorpio skorpion escorpio scorpion scorpione escorpiao schorpioen', 'sagittarius schutze sagitario sagittaire sagittario boogschutter',
  'capricorn steinbock capricornio capricorne capricorno steenbok', 'aquarius wassermann acuario verseau acquario aquario waterman', 'pisces fische piscis poissons pesci peixes vissen',
].map((s) => s.split(' '));
const SCAN_LISTEN = [[/late night|spat|nacht|night/, 'latenight'], [/afternoon|nachmittag|tagsuber|mittag/, 'afternoon'], [/morning|morgen|vormittag/, 'morning'], [/evening|abend/, 'evening']];

let scanMonths = null, scanRegions = null;
function scanTables() {
  if (scanMonths) return;
  scanMonths = new Map(); scanRegions = new Map(byRegion);
  for (const l of SCAN_LOCALES) {
    for (const style of ['long', 'short']) for (let m = 0; m < 12; m++) scanMonths.set(fold(new Intl.DateTimeFormat(l, { month: style }).format(new Date(2020, m, 1))), m + 1);
    const dn = new Intl.DisplayNames([l], { type: 'region' });
    for (const cc of COUNTRIES) { const k = fold(dn.of(cc)); if (!scanRegions.has(k)) scanRegions.set(k, cc); }
  }
}

// Text einer oder mehrerer Karten -> Felder für den Entwurf. Nur was eindeutig erkannt wurde; der Rest bleibt leer.
function parseWrapped(text) {
  scanTables();
  const out = {};
  const rows = String(text).split('\n').map((l) => l.replace(/[|_~«»<>]+/g, ' ').trim()).filter(Boolean);
  const flat = rows.join(' ').replace(/\s+/g, ' ').replace(/[’‘`]/g, "'");

  // Karte 1: "Stadt, Land" in einer Zeile. Erst danach gelten Alter, Sternzeichen und Hörzeit, sonst
  // würden Zahlen und Wörter von den anderen Karten hineinrutschen.
  const at = rows.findIndex((l) => { const i = l.lastIndexOf(','); return i > 0 && scanRegions.has(fold(l.slice(i + 1))); });
  if (at >= 0) {
    const line = rows[at].replace(/^[^\p{L}]+|[^\p{L}).]+$/gu, ''), i = line.lastIndexOf(',');
    out.country = scanRegions.get(fold(line.slice(i + 1)));
    const p = resolvePlace(line.slice(0, i), out.country);
    out.place = p ? placeLabel(p) : `${line.slice(0, i).trim()}, ${region(out.country)}`;
    const rest = rows.slice(at + 1).map(fold);
    const words = rest.join(' ').split(' ');
    const age = words.find((w) => /^\d{2,3}$/.test(w) && +w >= 18 && +w <= 110);
    if (age) out.age = age;
    const sign = SCAN_SIGNS.findIndex((names) => names.some((n) => words.includes(n)));
    if (sign >= 0) out.sign = SIGN_KEYS[sign];
    const listen = SCAN_LISTEN.find(([re]) => re.test(rest.join(' ')));
    if (listen) out.listen = listen[1];
    for (let k = 0; k < words.length - 1; k++) {
      if (scanMonths.has(words[k]) && /^20[0-3]\d$/.test(words[k + 1])) { out.jm = String(scanMonths.get(words[k])); out.jy = words[k + 1]; break; }
    }
    if (!out.jy) { const y = words.find((w) => /^20[0-3]\d$/.test(w)); if (y) out.jy = y; }
  }

  // Karte 2 und 3: den Wortlaut kennen wir nur auf Englisch. In anderen Sprachen bleiben diese Felder zum Abtippen.
  const hop = /hop from (.+?) to (.+?) without/i.exec(flat);
  if (hop) { out.a1 = hop[1].trim(); out.a2 = hop[2].trim(); }
  const shared = /(\d+) of your top artists/i.exec(flat);
  if (shared) out.shared = shared[1];
  const genre = /share (.+?) as a top genre/i.exec(flat);
  if (genre) out.genre = genre[1].trim();
  const played = rows.findIndex((l) => /played it [\d.,]+ times/i.test(l.replace(/[’‘`]/g, "'")));
  if (played >= 2) {
    out.plays = /played it ([\d.,]+) times/i.exec(rows[played])[1].replace(/[.,]/g, '');
    out.giftT = rows[played - 2]; out.giftA = rows[played - 1];
  }
  return out;
}

// Your own Wrapped summary card: two numbered lists (top artists, top songs) and a top genre.
// Read by layout, not by wording, so it works in every language: rows like "1 Bad Bunny", or two columns side by side
// ("1 Bad Bunny 1 Papasito"). The label above a list decides artists vs. songs; without labels the first list is artists.
const SUMMARY_SONGS = /song|canci|music|músic|musik|titre|titel|track|tema/i;
const SUMMARY_ARTISTS = /artist|künstler|interpr/i;
const SUMMARY_GENRE = /genre|g[eéê]nero/i;
function parseSummary(text) {
  const rows = String(text).split('\n').map((l) => l.replace(/[|_~«»<>]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const lists = [];
  let open = [], last = 0, label = null, genre = null;
  const close = () => { if (open.length) lists.push({ label, items: open }); open = []; last = 0; };
  rows.forEach((row, i) => {
    const parts = [...row.matchAll(/(?:^|\s)([1-5])[.)]?\s+(\D.*?)(?=\s+[1-5][.)]?\s+\D|$)/g)].map((m) => [+m[1], m[2].trim()]);
    if (!parts.length || !/^[1-5]/.test(row)) {
      close();
      if (SUMMARY_ARTISTS.test(row) || SUMMARY_SONGS.test(row)) label = row;
      if (SUMMARY_GENRE.test(row) && rows[i + 1]) {
        // "Minutes Listened  Top Genre" over "525,600  Dance Pop": the genre is what follows the number.
        const v = rows[i + 1].replace(/^[\d.,\s]+/, '').trim();
        if (/\p{L}{2}/u.test(v)) genre = v;
      }
      return;
    }
    if (parts.length >= 2) { // two columns read as one row
      for (const [k, [n, v]] of parts.slice(0, 2).entries()) { lists[k] ??= { label: null, items: [] }; if (n === lists[k].items.length + 1) lists[k].items.push(v); }
      return;
    }
    const [n, v] = parts[0];
    if (n <= last) close();
    if (n === last + 1) { open.push(v); last = n; }
  });
  close();
  const full = lists.filter((l) => l.items.length >= 3);
  if (!full.length) return {};
  let artists = full.find((l) => l.label && SUMMARY_ARTISTS.test(l.label) && !SUMMARY_SONGS.test(l.label));
  let songs = full.find((l) => l !== artists && l.label && SUMMARY_SONGS.test(l.label));
  artists ??= full.find((l) => l !== songs);
  songs ??= full.find((l) => l !== artists);
  const out = {};
  if (artists) out.artists = artists.items.join('\n');
  if (songs) out.songs = songs.items.join('\n');
  if (genre) out.genres = genre;
  return out;
}

// Text recognition model per page language: English always (Spotify often stays English), plus the page's own language.
const OCR_LANG = { de: 'deu', es: 'spa', pt: 'por', fr: 'fra' };
const ocrWorkers = new Map();
const loadScript = (src) => new Promise((ok, fail) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error(src)); document.head.append(s); });
async function ocrFor(l) {
  const langs = ['eng', OCR_LANG[l]].filter(Boolean), key = langs.join('+');
  if (!ocrWorkers.has(key)) {
    const base = new URL('/vendor/tesseract/', location.href).href; // absolute: the worker would resolve paths relative to itself
    if (!self.Tesseract) await loadScript(`${base}tesseract.min.js`);
    ocrWorkers.set(key, Tesseract.createWorker(langs, 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: `${base}lang`, workerBlobURL: false }));
  }
  return ocrWorkers.get(key);
}

// A field is unclear when one of its words was read with low confidence, so the form can ask for a second look.
// Typical misreadings that still come with high confidence: "llusao" for "Ilusão" (I read as l), "Ain'tIn" (two words run together).
const LOW_CONFIDENCE = 80;
const MISREAD = /^[l1|][l1|][a-z]|\p{Ll}\p{Lu}|\p{L}\d|\d\p{L}/u;
function unclearFields(fields, words) {
  const low = new Set(words.filter((w) => w.confidence < LOW_CONFIDENCE || MISREAD.test(w.text)).flatMap((w) => fold(w.text).split(' ')).filter((w) => w.length > 1 || /\d/.test(w)));
  return Object.keys(fields).filter((k) => fold(fields[k]).split(' ').some((w) => low.has(w)));
}

// files -> { fields, unclear }. `parse` is parseWrapped for the twin cards or parseSummary for your own summary.
async function scanImages(files, onStep, parse = parseWrapped, l = lang) {
  const ocr = await ocrFor(l);
  const fields = {}, unclear = new Set();
  let i = 0;
  for (const f of files) {
    onStep?.(++i, files.length);
    const { data } = await ocr.recognize(f, {}, { text: true, blocks: true });
    const got = parse(data.text);
    const words = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((x) => x.words)));
    Object.assign(fields, got);
    for (const k of unclearFields(got, words)) unclear.add(k);
  }
  return { fields, unclear: [...unclear] };
}
