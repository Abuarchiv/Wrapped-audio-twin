// Screenshot import: reads the twin cards from Wrapped, and a person's own Wrapped summary, right in the browser.
// No image ever leaves the device.
// The text recognition (tesseract.js, Apache-2.0) is served from /vendor/ and only loads once someone picks an image.
import { SIGNS } from '../domain/types.ts';
import type { ClaimDraft, ClaimField, SelfDraft } from './draft.ts';
import { COUNTRIES, fold, placeLabel, regionName } from './places.ts';
import type { PlaceIndex } from './places.ts';

/** What a scan found: only fields that were recognised unambiguously. Everything else stays empty. */
export type ScanResult = Partial<ClaimDraft>;
/** What a person's own summary card adds: lists with one entry per line. */
export type SummaryResult = Partial<Pick<SelfDraft, 'artists' | 'songs' | 'genres'>>;

const SCAN_LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'nl', 'pl', 'sv', 'tr'];
// Star signs in the languages Wrapped is used in most. Same order as SIGNS.
const SCAN_SIGNS = [
  'aries widder belier ariete carneiro ram', 'taurus stier tauro taureau toro touro', 'gemini zwillinge geminis gemeaux gemelli gemeos tweelingen',
  'cancer krebs cancro kreeft', 'leo lowe lion leone leao leeuw', 'virgo jungfrau vierge vergine virgem maagd', 'libra waage balance bilancia weegschaal',
  'scorpio skorpion escorpio scorpion scorpione escorpiao schorpioen', 'sagittarius schutze sagitario sagittaire sagittario boogschutter',
  'capricorn steinbock capricornio capricorne capricorno steenbok', 'aquarius wassermann acuario verseau acquario aquario waterman', 'pisces fische piscis poissons pesci peixes vissen',
].map((names) => names.split(' '));
const SCAN_LISTEN: [RegExp, string][] = [[/late night|spat|nacht|night/, 'latenight'], [/afternoon|nachmittag|tagsuber|mittag|apr\S*s midi|por la tarde/, 'afternoon'], [/morning|morgen|vormittag/, 'morning'], [/evening|abend/, 'evening']];
// Spanish "Por la tarde" and French "L'après-midi" are verified from posted cards (2026-12-04); the other Spanish,
// Portuguese and French words are likely, so a hit fills the field but marks it for a second look.
const SCAN_LISTEN_GUESS: [RegExp, string][] = [[/madrugada|nuit/, 'latenight'], [/apr\S*s midi|tarde/, 'afternoon'], [/manana|manha|matin/, 'morning'], [/noche|noite|soir/, 'evening']];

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
    // Short names Wrapped prints in place of the full one ("New Braunfels, EE. UU." on a Spanish card).
    for (const [k, cc] of [['ee uu', 'US'], ['eeuu', 'US'], ['eua', 'US'], ['usa', 'US'], ['uk', 'GB'], ['uae', 'AE'], ['eau', 'AE']] as const) if (!table.has(k)) table.set(k, cc);
    regionTables.set(index, table);
  }
  return table;
}

const straightQuotes = (s: string): string => s.replace(/[’‘`]/g, "'");

/**
 * The text of one or more cards -> fields for the draft. Only what was recognised clearly; the rest stays empty.
 * Fields read by structure instead of verified wording are added to `guessed`, so the form marks them for a check.
 */
export function parseWrapped(text: string, index: PlaceIndex, locale: string, guessed: Set<string> = new Set()): ScanResult {
  const monthNumbers = monthTable(), regions = regionTable(index);
  const out: ScanResult = {};
  const rows = text.split('\n').map((line) => line.replace(/[|_~«»<>]+/g, ' ').trim()).filter(Boolean);
  // A long city name breaks the line after the comma ("Jakarta," / "Indonesia"): one line again.
  for (let i = rows.length - 2; i >= 0; i--) {
    if (rows[i]?.endsWith(',') && regions.has(fold(rows[i + 1] ?? ''))) rows.splice(i, 2, `${rows[i]} ${rows[i + 1]}`);
  }
  // "Top-" at the end of a line and "Artists" on the next are one word again.
  const flat = straightQuotes(rows.join(' ').replace(/\s+/g, ' ')).replace(/(\p{L})- (\p{L})/gu, '$1-$2');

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
    // The age is the first number after the place. Out of range, the field stays empty: a later number would be
    // something else, like the clock of a screenshot ("19:55").
    const age = words.find((w) => /^\d{2,3}$/.test(w));
    if (age && Number(age) >= 18 && Number(age) <= 110) out.age = age;
    const sign = SIGNS[SCAN_SIGNS.findIndex((names) => names.some((n) => words.includes(n)))];
    if (sign) out.sign = sign;
    const listen = SCAN_LISTEN.find(([pattern]) => pattern.test(rest.join(' ')));
    const listenGuess = listen ? undefined : SCAN_LISTEN_GUESS.find(([pattern]) => pattern.test(rest.join(' ')));
    if (listen) out.listen = listen[1];
    else if (listenGuess) { out.listen = listenGuess[1]; guessed.add('listen'); }
    for (let k = 0; k < words.length - 1; k++) {
      // "June 2020", "Juni 2020", "junio de 2020", "junho de 2020"
      const month = monthNumbers.get(words[k] ?? ''), year = (/^(de|del)$/.test(words[k + 1] ?? '') ? words[k + 2] : words[k + 1]) ?? '';
      if (month && /^20[0-3]\d$/.test(year)) { out.jm = String(month); out.jy = year; break; }
    }
    if (!out.jy) { const year = words.find((w) => /^20[0-3]\d$/.test(w)); if (year) out.jy = year; }
  }

  // Cards 2 and 3. The English wording is verified; for German, Spanish, Portuguese and French Spotify's exact sentences
  // are not public yet, so the fallbacks read the structure ("5 … artists", "27 … times", "from X to Y") and mark the result.
  // Two wordings are out there: "You two hop from X to Y" and "We both jump from X to Y".
  const hop = /(?:hop|jump) from (.+?) to (.+?) without/i.exec(flat);
  if (hop?.[1] && hop[2]) { out.a1 = hop[1].trim(); out.a2 = hop[2].trim(); }
  const shared = /(\d+) of your top artists/i.exec(flat);
  if (shared?.[1]) out.shared = shared[1];
  const genre = /(?:share|have) (.+?) as a top genre/i.exec(flat);
  if (genre?.[1]) out.genre = genre[1].trim();
  // "And you each played BLOOD OF THE LAMB by Barry Jhay more than 54 times", "We each played REDRED by CORTIS …"
  const song = /each played (.+?) by (.+?) more than [\d.,]+ times/i.exec(flat);
  if (song?.[1] && song[2]) { out.songT = song[1].trim(); out.songA = song[2].trim(); }
  // The French and Spanish connection cards, read from cards people posted (2026-12-04):
  // "on peut passer de X a Y sans transition", "On a Rap français parmi nos genres préférés",
  // "On a écouté Daylily par Movements plus de 19 fois", "Pasamos de X a Y sin perder ni un compás",
  // "El Future bass está entre nuestros géneros top", "Coincidimos en 29 artistas de nuestro top".
  const hopLocal = /(?:passer de|pasamos de|passamos de) (.+?) (?:a|à) (.+?) (?:sans|sin|sem)\b/i.exec(flat);
  if (!out.a1 && hopLocal?.[1] && hopLocal[2]) { out.a1 = hopLocal[1].trim(); out.a2 = hopLocal[2].trim(); }
  const genreLocal = /\bon a ([^.;:]{2,40}?) parmi nos genres|(?:^|[.!?] )(?:el|la|los|las) ([^.;:]{2,40}?) (?:está|esta) entre nuestros g[eé]neros/i.exec(flat);
  if (!out.genre && (genreLocal?.[1] ?? genreLocal?.[2])) out.genre = (genreLocal[1] ?? genreLocal[2] ?? '').trim();
  const sharedLocal = /coincidimos en (\d{1,3}) artistas/i.exec(flat);
  if (!out.shared && sharedLocal?.[1]) out.shared = sharedLocal[1];
  const songLocal = /(?:on a écouté|on a ecoute|escuchamos|ouvimos) (.+?) (?:par|de) (.+?) (?:plus de|más de|mas de|mais de) [\d.,]+ (?:fois|veces|vezes)/i.exec(flat);
  if (!out.songT && songLocal?.[1] && songLocal[2]) { out.songT = songLocal[1].trim(); out.songA = songLocal[2].trim(); }
  const played = rows.findIndex((line) => /played it [\d.,]+ times/i.test(straightQuotes(line)));
  const plays = played >= 2 ? /played it ([\d.,]+) times/i.exec(straightQuotes(rows[played] ?? ''))?.[1] : undefined;
  if (plays) {
    out.plays = plays.replace(/[.,]/g, '');
    out.giftT = rows[played - 2] ?? '';
    out.giftA = rows[played - 1] ?? '';
  }

  const guess = (field: ClaimField, value: string | undefined): void => { if (out[field] == null && value) { out[field] = value; guessed.add(field); } };
  // "5 deiner Top-Artists", "5 de tus artistas", "5 dos seus artistas", "5 de vos artistes"
  const sharedAny = /\b(\d{1,2})\s+(?:\p{L}+\s+){0,3}(?:top[- ]?)?(?:artist|künstler|kunstler)/iu.exec(flat);
  if (sharedAny) guess('shared', sharedAny[1]);
  // Only in the sentence that also names the shared artists, so city names or song titles elsewhere never match.
  if (sharedAny && !hop) {
    const sentence = flat.slice(Math.max(0, sharedAny.index - 240), sharedAny.index);
    const from = /\b(?:von|de|desde|from)\s+(\p{Lu}[^,.]{0,40}?)\s+(?:zu|bis|a|à|para|to)\s+(\p{Lu}[^,.]{0,40}?)(?=\s+(?:\p{Ll}|und|y|e|et)|[,.]|$)/u.exec(sentence);
    if (from) { guess('a1', from[1]?.trim()); guess('a2', from[2]?.trim()); }
  }
  const genreAny = /(?:teilt|teilen|habt|comparten|compartilham|partagez|partagent)\s+(?:ihr\s+|euch\s+|el\s+|o\s+|le\s+|la\s+)?(.+?)\s+(?:als|como|comme)\s+(?:ein\s+|un\s+|um\s+|une\s+)?(?:top[- ]?)?(?:genre|género|gênero|genero)/iu.exec(flat);
  if (genreAny) guess('genre', genreAny[1]?.trim());
  // "27 Mal gehört", "27 veces", "27 vezes", "27 fois": the two rows above are the song title and its artists.
  const PLAYED_ANY = /(\d[\d.,]*)\s*(?:mal|veces|vezes|fois)\b/i;
  const playedAny = played < 0 ? rows.findIndex((line) => /\b\d[\d.,]*\s*(?:mal|veces|vezes|fois)\b/i.test(line)) : -1;
  // Every card heading mentions the twin ("Aus der Bibliothek deines Twins"); a heading is never the song title.
  // The connection card counts plays too ("plus de 19 fois"): that is the song both played, never the gift.
  if (playedAny >= 2 && !out.songT && !/\btwin/i.test(rows[playedAny - 2] ?? '') && !/(?:plus|más|mas|mais|mehr) (?:de|als) \d/i.test(rows[playedAny] ?? '')) {
    guess('plays', PLAYED_ANY.exec(rows[playedAny] ?? '')?.[1]?.replace(/[.,]/g, ''));
    guess('giftT', rows[playedAny - 2]);
    guess('giftA', rows[playedAny - 1]);
  }
  return out;
}

// A person's own Wrapped summary card: two numbered lists (top artists, top songs) and a top genre.
// Read by layout, not by wording, so it works in every language: rows like "1 Bad Bunny", or two columns side by side
// ("1 Bad Bunny 1 Papasito"). The label above a list decides artists vs. songs; without labels the first list is artists.
const SUMMARY_SONGS = /song|canci|music|músic|musik|titre|titel|track|tema/i;
const SUMMARY_ARTISTS = /artist|künstler|interpr/i;
const SUMMARY_GENRE = /genre|g[eéê]nero/i;
interface SummaryList { label: string | null; items: string[] }

export function parseSummary(text: string): SummaryResult {
  const rows = text.split('\n').map((line) => line.replace(/[|_~«»<>]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
  const lists: SummaryList[] = [];
  let open: string[] = [], last = 0, label: string | null = null, genre: string | null = null;
  const close = (): void => { if (open.length) lists.push({ label, items: open }); open = []; last = 0; };
  rows.forEach((row, i) => {
    const parts = [...row.matchAll(/(?:^|\s)([1-5])[.)]?\s+(\D.*?)(?=\s+[1-5][.)]?\s+\D|$)/g)].map((m) => [Number(m[1]), (m[2] ?? '').trim()] as const);
    if (!parts.length || !/^[1-5]/.test(row)) {
      close();
      if (SUMMARY_ARTISTS.test(row) || SUMMARY_SONGS.test(row)) label = row;
      const below = rows[i + 1];
      if (SUMMARY_GENRE.test(row) && below) {
        // "Minutes Listened  Top Genre" over "525,600  Dance Pop": the genre is what follows the number.
        const value = below.replace(/^[\d.,\s]+/, '').trim();
        if (/\p{L}{2}/u.test(value)) genre = value;
      }
      return;
    }
    if (parts.length >= 2) { // two columns read as one row
      for (const [k, [n, value]] of parts.slice(0, 2).entries()) {
        const list = lists[k] ??= { label: null, items: [] };
        if (n === list.items.length + 1) list.items.push(value);
      }
      return;
    }
    const [n, value] = parts[0] ?? [0, ''];
    if (n <= last) close();
    if (n === last + 1) { open.push(value); last = n; }
  });
  close();
  const full = lists.filter((list) => list.items.length >= 3);
  if (!full.length) return {};
  let artists = full.find((list) => list.label && SUMMARY_ARTISTS.test(list.label) && !SUMMARY_SONGS.test(list.label));
  let songs = full.find((list) => list !== artists && list.label && SUMMARY_SONGS.test(list.label));
  artists ??= full.find((list) => list !== songs);
  songs ??= full.find((list) => list !== artists);
  const out: SummaryResult = {};
  if (artists) out.artists = artists.items.join('\n');
  if (songs) out.songs = songs.items.join('\n');
  if (genre) out.genres = genre;
  return out;
}

/** A word as the text recognition read it, with how sure it was (0 to 100). */
export interface OcrWord { text: string; confidence: number }

// A field is unclear when one of its words was read with low confidence, so the form can ask for a second look.
// Typical misreadings that still come with high confidence: "llusao" for "Ilusão" (I read as l), "Ain'tIn" (two words run together).
const LOW_CONFIDENCE = 80;
const MISREAD = /^[l1|][l1|][a-z]|\p{Ll}\p{Lu}|\p{L}\d|\d\p{L}/u;
export function unclearFields(fields: Partial<Record<string, string>>, words: readonly OcrWord[]): string[] {
  const low = new Set(words.filter((w) => w.confidence < LOW_CONFIDENCE || MISREAD.test(w.text)).flatMap((w) => fold(w.text).split(' ')).filter((w) => w.length > 1 || /\d/.test(w)));
  return Object.keys(fields).filter((field) => fold(fields[field] ?? '').split(' ').some((w) => low.has(w)));
}

// The slice of tesseract.js this module uses. The library is a classic script that defines a global.
interface OcrPage { text: string; blocks?: { paragraphs: { lines: { words: OcrWord[] }[] }[] }[] | null }
interface OcrWorker { recognize(image: Blob, options: Record<string, unknown>, output: { text: boolean; blocks: boolean }): Promise<{ data: OcrPage }> }
interface TesseractGlobal { createWorker(langs: string[], oem: number, options: Record<string, unknown>): Promise<OcrWorker> }
declare global {
  var Tesseract: TesseractGlobal | undefined;
}

// The recognition model per page language: English always (Spotify often stays English), plus the page's own language.
const OCR_LANGUAGE: Partial<Record<string, string>> = { de: 'deu', es: 'spa', pt: 'por', fr: 'fra' };
const workers = new Map<string, Promise<OcrWorker>>();
const loadScript = (src: string): Promise<void> => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = src;
  script.onload = () => resolve();
  script.onerror = () => reject(new Error(`could not load ${src}`));
  document.head.append(script);
});
async function startWorker(langs: string[]): Promise<OcrWorker> {
  const base = new URL('/vendor/tesseract/', location.href).href; // absolute: otherwise the worker resolves paths relative to itself
  if (!globalThis.Tesseract) await loadScript(`${base}tesseract.min.js`);
  if (!globalThis.Tesseract) throw new Error('text recognition is unavailable');
  return globalThis.Tesseract.createWorker(langs, 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: `${base}lang`, workerBlobURL: false });
}
async function workerFor(locale: string): Promise<OcrWorker> {
  const own = OCR_LANGUAGE[locale], langs = own ? ['eng', own] : ['eng'], key = langs.join('+');
  let worker = workers.get(key);
  if (!worker) { worker = startWorker(langs); workers.set(key, worker); }
  try { return await worker; } catch (e) { workers.delete(key); throw e; } // a failed start may succeed on the next try
}

/**
 * Starts loading the text recognition (about 8 MB the first time) while the person is still in the photo picker,
 * so it is ready, or nearly, when the screenshots arrive. Errors wait for the real scan, which reports them.
 */
export function warmScan(locale: string): void { workerFor(locale).catch(() => undefined); }

/** What reading some screenshots gave: the fields, and which of them deserve a second look. */
export interface Scan<Fields> { fields: Fields; unclear: string[] }

/**
 * Reads the given screenshots one after the other and merges what they say. `parse` is `parseWrapped` for the twin
 * cards or `parseSummary` for a person's own summary; it adds the fields it only guessed to the set it is given.
 */
export async function scanImages<Fields extends Partial<Record<string, string>>>(
  files: readonly File[], locale: string, parse: (text: string, guessed: Set<string>) => Fields, onStep?: (i: number, n: number) => void,
): Promise<Scan<Fields>> {
  const ocr = await workerFor(locale);
  const fields = {} as Fields, unclear = new Set<string>();
  let i = 0;
  for (const file of files) {
    onStep?.(++i, files.length);
    const { data } = await ocr.recognize(file, {}, { text: true, blocks: true });
    const guessed = new Set<string>(), found = parse(data.text, guessed);
    const words = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines.flatMap((line) => line.words)));
    Object.assign(fields, found);
    for (const field of [...unclearFields(found, words), ...guessed]) unclear.add(field);
  }
  return { fields, unclear: [...unclear] };
}
