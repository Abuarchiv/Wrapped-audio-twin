// Screenshot import: reads the twin cards from Wrapped right in the browser. No image ever leaves the device.
// The text recognition (tesseract.js, Apache-2.0) is served from /vendor/ and only loads once someone picks an image.
import { SIGNS } from '../domain/types.ts';
import type { ClaimDraft } from './draft.ts';
import { COUNTRIES, fold, placeLabel, regionName } from './places.ts';
import type { PlaceIndex } from './places.ts';

/** What a scan found: only fields that were recognised unambiguously. Everything else stays empty. */
export type ScanResult = Partial<ClaimDraft>;

const SCAN_LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'nl', 'pl', 'sv', 'tr'];
// Star signs in the languages Wrapped is used in most. Same order as SIGNS.
const SCAN_SIGNS = [
  'aries widder belier ariete carneiro ram', 'taurus stier tauro taureau toro touro', 'gemini zwillinge geminis gemeaux gemelli gemeos tweelingen',
  'cancer krebs cancro kreeft', 'leo lowe lion leone leao leeuw', 'virgo jungfrau vierge vergine virgem maagd', 'libra waage balance bilancia weegschaal',
  'scorpio skorpion escorpio scorpion scorpione escorpiao schorpioen', 'sagittarius schutze sagitario sagittaire sagittario boogschutter',
  'capricorn steinbock capricornio capricorne capricorno steenbok', 'aquarius wassermann acuario verseau acquario aquario waterman', 'pisces fische piscis poissons pesci peixes vissen',
].map((names) => names.split(' '));
const SCAN_LISTEN: [RegExp, string][] = [[/late night|spat|nacht|night/, 'latenight'], [/afternoon|nachmittag|tagsuber|mittag/, 'afternoon'], [/morning|morgen|vormittag/, 'morning'], [/evening|abend/, 'evening']];

let months: Map<string, number> | undefined;
function monthTable(): Map<string, number> {
  if (months) return months;
  months = new Map();
  for (const locale of SCAN_LOCALES) {
    for (const style of ['long', 'short'] as const) {
      for (let m = 0; m < 12; m++) months.set(fold(new Intl.DateTimeFormat(locale, { month: style }).format(new Date(2020, m, 1))), m + 1);
    }
  }
  return months;
}
const regionTables = new WeakMap<PlaceIndex, Map<string, string>>();
function regionTable(index: PlaceIndex): Map<string, string> {
  let table = regionTables.get(index);
  if (!table) {
    table = new Map(index.regionCodes);
    for (const locale of SCAN_LOCALES) for (const cc of COUNTRIES) { const k = fold(regionName(cc, locale)); if (!table.has(k)) table.set(k, cc); }
    regionTables.set(index, table);
  }
  return table;
}

const straightQuotes = (s: string): string => s.replace(/[’‘`]/g, "'");

/** The text of one or more cards -> fields for the draft. */
export function parseWrapped(text: string, index: PlaceIndex, locale: string): ScanResult {
  const monthNumbers = monthTable(), regions = regionTable(index);
  const out: ScanResult = {};
  const rows = text.split('\n').map((line) => line.replace(/[|_~«»<>]+/g, ' ').trim()).filter(Boolean);
  const flat = straightQuotes(rows.join(' ').replace(/\s+/g, ' '));

  // Card 1: "City, Country" on one line. Age, star sign and listening time only count after it, otherwise
  // numbers and words from the other cards would slip in.
  const at = rows.findIndex((line) => { const i = line.lastIndexOf(','); return i > 0 && regions.has(fold(line.slice(i + 1))); });
  const head = rows[at];
  if (head !== undefined) {
    const line = head.replace(/^[^\p{L}]+|[^\p{L}).]+$/gu, ''), comma = line.lastIndexOf(',');
    const country = regions.get(fold(line.slice(comma + 1))) ?? '';
    const city = index.resolve(line.slice(0, comma), country);
    out.country = country;
    out.place = city ? placeLabel(city, locale) : `${line.slice(0, comma).trim()}, ${regionName(country, locale)}`;
    const rest = rows.slice(at + 1).map(fold);
    const words = rest.join(' ').split(' ');
    const age = words.find((w) => /^\d{2,3}$/.test(w) && Number(w) >= 18 && Number(w) <= 110);
    if (age) out.age = age;
    const sign = SIGNS[SCAN_SIGNS.findIndex((names) => names.some((n) => words.includes(n)))];
    if (sign) out.sign = sign;
    const listen = SCAN_LISTEN.find(([pattern]) => pattern.test(rest.join(' ')));
    if (listen) out.listen = listen[1];
    for (let k = 0; k < words.length - 1; k++) {
      const month = monthNumbers.get(words[k] ?? ''), year = words[k + 1] ?? '';
      if (month && /^20[0-3]\d$/.test(year)) { out.jm = String(month); out.jy = year; break; }
    }
    if (!out.jy) { const year = words.find((w) => /^20[0-3]\d$/.test(w)); if (year) out.jy = year; }
  }

  // Cards 2 and 3: we only know the wording in English. In other languages these fields are left for typing.
  const hop = /hop from (.+?) to (.+?) without/i.exec(flat);
  if (hop?.[1] && hop[2]) { out.a1 = hop[1].trim(); out.a2 = hop[2].trim(); }
  const shared = /(\d+) of your top artists/i.exec(flat);
  if (shared?.[1]) out.shared = shared[1];
  const genre = /share (.+?) as a top genre/i.exec(flat);
  if (genre?.[1]) out.genre = genre[1].trim();
  const played = rows.findIndex((line) => /played it [\d.,]+ times/i.test(straightQuotes(line)));
  const plays = played >= 2 ? /played it ([\d.,]+) times/i.exec(straightQuotes(rows[played] ?? ''))?.[1] : undefined;
  if (plays) {
    out.plays = plays.replace(/[.,]/g, '');
    out.giftT = rows[played - 2] ?? '';
    out.giftA = rows[played - 1] ?? '';
  }
  return out;
}

// The slice of tesseract.js this module uses. The library is a classic script that defines a global.
interface OcrWorker { recognize(image: Blob): Promise<{ data: { text: string } }> }
interface TesseractGlobal { createWorker(langs: string[], oem: number, options: Record<string, unknown>): Promise<OcrWorker> }
declare global {
  var Tesseract: TesseractGlobal | undefined;
}

let worker: Promise<OcrWorker> | undefined;
const loadScript = (src: string): Promise<void> => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = src;
  script.onload = () => resolve();
  script.onerror = () => reject(new Error(`could not load ${src}`));
  document.head.append(script);
});
async function startWorker(): Promise<OcrWorker> {
  const base = new URL('/vendor/tesseract/', location.href).href; // absolute: otherwise the worker resolves paths relative to itself
  if (!globalThis.Tesseract) await loadScript(`${base}tesseract.min.js`);
  if (!globalThis.Tesseract) throw new Error('text recognition is unavailable');
  return globalThis.Tesseract.createWorker(['eng', 'deu'], 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: `${base}lang`, workerBlobURL: false });
}

/** Reads the given screenshots one after the other and merges what they say. */
export async function scanImages(files: readonly File[], index: PlaceIndex, locale: string, onStep?: (i: number, n: number) => void): Promise<ScanResult> {
  worker ??= startWorker();
  let ocr: OcrWorker;
  try { ocr = await worker; } catch (e) { worker = undefined; throw e; } // a failed start may succeed on the next try
  const out: ScanResult = {};
  let i = 0;
  for (const file of files) {
    onStep?.(++i, files.length);
    const { data } = await ocr.recognize(file);
    Object.assign(out, parseWrapped(data.text, index, locale));
  }
  return out;
}
