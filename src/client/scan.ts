// Screenshot import: reads the twin cards from Wrapped, and a person's own Wrapped summary, right in the browser.
// No image ever leaves the device.
// The text recognition (tesseract.js, Apache-2.0) is served from /vendor/ and only loads once someone picks an image.
import { SIGNS } from '../domain/types.ts';
import type { ClaimDraft, ClaimField, SelfDraft } from './draft.ts';
import { COUNTRIES, fold, placeLabel, placeText, regionName } from './places.ts';
import type { PlaceIndex } from './places.ts';

/** What a scan found: only fields that were recognised unambiguously. Everything else stays empty. */
export type ScanResult = Partial<ClaimDraft>;
/** What a person's own summary card adds: lists with one entry per line. */
export type SummaryResult = Partial<Pick<SelfDraft, 'artists' | 'songs' | 'genres'>>;

// Region and month names are read in these languages. Czech and Serbian/Croatian/Bosnian cards are verified from posted cards.
const SCAN_LOCALES = ['en', 'de', 'es', 'fr', 'it', 'pt', 'nl', 'pl', 'sv', 'tr', 'cs', 'sk', 'hr', 'sr-Latn', 'bs', 'da', 'nb', 'fi', 'ro', 'hu'];
// Star signs in the languages Wrapped is used in most. Same order as SIGNS.
const SCAN_SIGNS = [
  'aries widder belier ariete carneiro ram beran', 'taurus stier tauro taureau toro touro', 'gemini zwillinge geminis gemeaux gemelli gemeos tweelingen',
  'cancer krebs cancro kreeft rak', 'leo lowe lion leone leao leeuw', 'virgo jungfrau vierge vergine virgem maagd', 'libra waage balance bilancia weegschaal',
  'scorpio skorpion escorpio scorpion scorpione escorpiao schorpioen', 'sagittarius schutze sagitario sagittaire sagittario boogschutter',
  'capricorn steinbock capricornio capricorne capricorno steenbok', 'aquarius wassermann acuario verseau acquario aquario waterman', 'pisces fische piscis poissons pesci peixes vissen',
].map((names) => names.split(' '));
// Polish, Swedish, Turkish, Czech and Serbian/Croatian/Bosnian names that are plain dictionary words but not yet seen on a card
// (Czech "Beran" and Serbian "Rak" are, and sit above): a hit fills the field and marks it for a second look.
const SCAN_SIGNS_GUESS = [
  'baran vaduren koc ovan', 'byk oxen boga byk bik', 'blizneta tvillingarna ikizler blizenci blizanci', 'kraftan yengec', 'lew lejonet aslan lev lav', 'panna jungfrun basak devica',
  'waga vagen terazi vahy vaga', 'skorpion skorpionen akrep stir skorpija', 'strzelec skytten yay strelec strelac', 'koziorozec stenbocken oglak kozoroh kozorog jarac',
  'wodnik vattumannen kova vodnar vodolija vodenjak', 'ryby fiskarna balik ribe',
].map((names) => names.split(' '));
const SCAN_LISTEN: [RegExp, string][] = [[/late night|spat|nacht|night|kasno uvece/, 'latenight'], [/afternoon|nachmittag|tagsuber|mittag|apr\S*s midi|por la tarde|odpoledne/, 'afternoon'], [/morning|morgen|vormittag/, 'morning'], [/evening|abend/, 'evening']];
// Spanish "Por la tarde", French "L'après-midi", Czech "Odpoledne" and Serbian "Kasno uveče" are verified from posted cards
// (2026-12-04); the other words are likely, so a hit fills the field but marks it for a second look.
const SCAN_LISTEN_GUESS: [RegExp, string][] = [
  [/madrugada|nuit|kasno nave|\bv noci|\bnotte\b|\bnoc\b|\bnatt\b|\bgece\b/, 'latenight'],
  [/apr\S*s midi|tarde|pomeriggio|popodne|eftermiddag|\bpo ?poludniu|\bogleden|\bmiddag/, 'afternoon'],
  [/manana|manha|matin|\brano\b|dopoledne|ujutru|\bmattina|\bochtend|\bmorgon|\bsabah/, 'morning'],
  [/noche|noite|soir|\bvecer|\buvece|\bnavece|\bsera\b|\bavond|\bwieczor|\bkvall|\baksam/, 'evening'],
];

// `fold` leaves the dotless Turkish "ı" and the Polish "ł" alone, so "Balık" and "Po południu" would never meet their word lists.
const plain = (s: string): string => fold(s).replace(/ı/g, 'i').replace(/ł/g, 'l');

// The country whose card is written in a language, for the words that mean different months in two of them.
const LOCALE_COUNTRY: Partial<Record<string, string>> = { pl: 'PL', cs: 'CZ', sk: 'SK', hr: 'HR', bs: 'BA', 'sr-Latn': 'RS' };
interface MonthWord { locale: string; month: number }
let months: Map<string, MonthWord[]> | undefined;
function monthTable(): Map<string, MonthWord[]> {
  if (months) return months;
  months = new Map();
  for (const locale of SCAN_LOCALES) {
    for (const style of ['long', 'short'] as const) {
      for (let m = 0; m < 12; m++) {
        const name = plain(new Intl.DateTimeFormat(locale, { month: style }).format(new Date(2020, m, 1)));
        const words = months.get(name) ?? [];
        if (!words.some((w) => w.locale === locale)) words.push({ locale, month: m + 1 });
        months.set(name, words); // the more common language comes first
      }
    }
  }
  return months;
}
/**
 * The month a word names. "Listopad" is November in Polish and Czech and October in Croatian: the card's own country decides
 * when it speaks one of them; otherwise the word is only a guess and says so.
 */
function monthOf(word: string, country: string): { month: number; guess: boolean } | undefined {
  const words = monthTable().get(word), first = words?.[0];
  if (!words || !first) return undefined;
  if (words.every((w) => w.month === first.month)) return { month: first.month, guess: false };
  const own = words.find((w) => LOCALE_COUNTRY[w.locale] === country);
  return { month: (own ?? first).month, guess: !own };
}
const regionTables = new WeakMap<PlaceIndex, Map<string, string>>();
function regionTable(index: PlaceIndex): Map<string, string> {
  let table = regionTables.get(index);
  if (!table) {
    table = new Map(index.regionCodes);
    for (const locale of SCAN_LOCALES) for (const cc of COUNTRIES) { const k = fold(regionName(cc, locale)); if (!table.has(k)) table.set(k, cc); }
    // Short names Wrapped prints in place of the full one ("New Braunfels, EE. UU." on a Spanish card).
    for (const [k, cc] of [['ee uu', 'US'], ['eeuu', 'US'], ['eua', 'US'], ['usa', 'US'], ['uk', 'GB'], ['uae', 'AE'], ['eau', 'AE'],
      // The parts of the United Kingdom, "Viet Nam" (Spotify writes it in two words) and the city-states Intl names "… SAR China".
      ['england', 'GB'], ['scotland', 'GB'], ['wales', 'GB'], ['northern ireland', 'GB'], ['great britain', 'GB'], ['viet nam', 'VN'], ['hong kong', 'HK'], ['macau', 'MO'], ['macao', 'MO']] as const) if (!table.has(k)) table.set(k, cc);
    regionTables.set(index, table);
  }
  return table;
}

const straightQuotes = (s: string): string => s.replace(/[’‘`]/g, "'");
/** A row of words: at least two, and nearly all of them real words, not the single letters and marks a cover picture leaves behind. */
const wordsOnly = (row: string): boolean => {
  const tokens = row.split(/\s+/).filter(Boolean), real = tokens.filter((token) => /\p{L}{2}/u.test(token));
  return real.length >= 2 && real.length >= tokens.length * 0.8;
};

/**
 * The text of one or more cards -> fields for the draft. Only what was recognised clearly; the rest stays empty.
 * Fields read by structure instead of verified wording are added to `guessed`, so the form marks them for a check.
 */
export function parseWrapped(text: string, index: PlaceIndex, locale: string, guessed: Set<string> = new Set()): ScanResult {
  const regions = regionTable(index);
  const out: ScanResult = {};
  // Rows without a letter or digit ("[]", from a cover or an icon) say nothing and must not stand between the rows of one city.
  const rows = text.split('\n').map((line) => line.replace(/[|_~«»<>]+/g, ' ').trim()).filter((line) => /[\p{L}\p{N}]/u.test(line));
  // The country at the end of a row after its last comma, without the noise the picture next to it leaves behind
  // ("Berlin, Deutschland PN § g" on a screenshot of two story pages side by side): trailing marks, single letters, short capitals.
  const countryOf = (row: string): { country: string; city: string } | undefined => {
    const comma = row.lastIndexOf(',');
    if (comma <= 0) return undefined;
    const words = row.slice(comma + 1).trim().split(/\s+/);
    for (;;) {
      const country = regions.get(fold(words.join(' ')));
      if (country) return { country, city: row.slice(0, comma).replace(/^[^\p{L}]+/u, '').trim() };
      if (words.length < 2 || !/^(?:[^\p{L}\p{N}]+|\p{L}|\p{N}{1,2}|\p{Lu}{1,3}[^\p{L}]*)$/u.test(words.at(-1) ?? '')) return undefined;
      words.pop();
    }
  };
  // Card 1: "City, Country" on one line, or a city-state ("Hong Kong") on its own. Age, star sign and listening time
  // only count after it, otherwise numbers and words from the other cards would slip in.
  const CITY_STATES = ['HK', 'SG', 'MO', 'MC', 'LU', 'VA', 'GI'];
  const where = (row: string): { country: string; city: string } | undefined => {
    const country = regions.get(fold(row));
    return countryOf(row) ?? (country && CITY_STATES.includes(country) && fold(row).length > 2 ? { country, city: row.replace(/[^\p{L}\p{N}]+$/u, '') } : undefined);
  };
  // A long city name breaks the line after the comma ("Jakarta," / "Indonesia"), inside the country ("Ho Chi Minh City, Viet" / "Nam"),
  // or both ("Ho Chi Minh City," / "Viet" / "Nam"): one line again. A city-state can break too ("Hong" / "Kong").
  for (let i = rows.length - 2; i >= 0; i--) {
    const row = rows[i] ?? '', next = rows[i + 1] ?? '';
    if (row.includes(',') && !countryOf(row)) {
      const take = [2, 3].find((n) => i + n <= rows.length && countryOf(rows.slice(i, i + n).join(' ')));
      if (take) rows.splice(i, take, rows.slice(i, i + take).join(' '));
    } else if (!where(row) && !where(next) && where(`${row} ${next}`)) rows.splice(i, 2, `${row} ${next}`);
  }
  // "Top-" at the end of a line and "Artists" on the next are one word again.
  const flat = straightQuotes(rows.join(' ').replace(/\s+/g, ' ')).replace(/(\p{L})- (\p{L})/gu, '$1-$2');
  // Rows "1 …" to "5 …": a person's own summary list. It never says anything about a twin, so nothing below is guessed from it.
  const listed = new Set(rows.map((row) => /^([1-5])(?:[.)]?\s+|(?=\p{L}))\S/u.exec(row)?.[1]).filter(Boolean)).size >= 4;

  const at = rows.findIndex((row) => where(row));
  const head = where(rows[at] ?? '');
  // No city row (cut off the picture, or lost by the recognition): the row "33 Virgo" still anchors age, star sign and the rest.
  // Only with the rows after it that belong to the card too (a listening time or a year), so "44 Leo anrufen" is not a card.
  const signRow = head || listed ? -1 : rows.findIndex((row, k) => {
    const [age, ...names] = plain(row).split(' '), after = rows.slice(k + 1).map(plain).join(' ');
    return /^\d{2,3}$/.test(age ?? '') && names.some((n) => [...SCAN_SIGNS, ...SCAN_SIGNS_GUESS].some((list) => list.includes(n)))
      && (/\b20[0-3]\d\b/.test(after) || [...SCAN_LISTEN, ...SCAN_LISTEN_GUESS].some(([pattern]) => pattern.test(after)));
  });
  if (head || signRow >= 0) {
    const from = head ? at + 1 : signRow;
    if (head) {
      const { country } = head;
      let resolved = index.resolve(head.city, country);
      // A long name that breaks inside itself ("Frankfurt am" / "Main, Germany") leaves only its last line before the comma. The row above
      // belongs to the city when the two together are a city of that country; otherwise it is the heading, and stays out.
      const above = rows[at - 1];
      if (above && rows[at]?.includes(',') && !above.includes(',') && above.split(/\s+/).length <= 4) {
        const wrapped = index.resolve(`${above} ${head.city}`, country);
        if (wrapped?.cc === country) { resolved = wrapped; head.city = `${above} ${head.city}`; }
      }
      // A city of the same name in another country ("Sarajevo, Albanija") is not the place on the card.
      const city = resolved?.cc === country ? resolved : undefined;
      out.country = country;
      out.place = !rows[at]?.includes(',') ? head.city : city ? placeLabel(city, locale) : placeText(`${head.city}, ${regionName(country, locale)}`, null, locale) ?? '';
      if (!city && rows[at]?.includes(',')) guessed.add('place');
    }
    // "Marz2021": letters and the year run together.
    const rest = rows.slice(from).map((row) => plain(row.replace(/(\p{L})(20\d\d)\b/gu, '$1 $2')));
    const words = rest.join(' ').split(' ');
    // The age is the number that starts a row ("26 Löwe"), not a number inside the row of labels and noise above it
    // ("Alter Sternzeichen 3 22 3"). Out of range, the field stays empty: a later number would be something else,
    // like the clock of a screenshot ("19:55").
    const firstAge = rest.map((row, k) => ({ row, clock: /^\d{1,2}\s*[:.]\s*\d{2}/.test(rows[from + k] ?? '') })).find(({ row, clock }) => !clock && /^\d{2,3}(?: |$)/.test(row));
    const age = firstAge ? firstAge.row.split(' ')[0] : words.find((w) => /^\d{2,3}$/.test(w));
    if (age && Number(age) >= 18 && Number(age) <= 110) out.age = age;
    const signAt = SCAN_SIGNS.findIndex((names) => names.some((n) => words.includes(n)));
    const signGuessAt = signAt >= 0 ? -1 : SCAN_SIGNS_GUESS.findIndex((names) => names.some((n) => words.includes(n)));
    const sign = SIGNS[signAt >= 0 ? signAt : signGuessAt];
    if (sign) { out.sign = sign; if (signAt < 0) guessed.add('sign'); }
    const listen = SCAN_LISTEN.find(([pattern]) => pattern.test(rest.join(' ')));
    const listenGuess = listen ? undefined : SCAN_LISTEN_GUESS.find(([pattern]) => pattern.test(rest.join(' ')));
    if (listen) out.listen = listen[1];
    else if (listenGuess) { out.listen = listenGuess[1]; guessed.add('listen'); }
    for (let k = 0; k < words.length - 1; k++) {
      // "June 2020", "Juni 2020", "junio de 2020", "junho de 2020"
      const month = monthOf(words[k] ?? '', out.country ?? ''), year = (/^(de|del)$/.test(words[k + 1] ?? '') ? words[k + 2] : words[k + 1]) ?? '';
      if (month && /^20[0-3]\d$/.test(year)) { out.jm = String(month.month); out.jy = year; if (month.guess) guessed.add('jm'); break; }
    }
    if (!out.jy) { const year = words.find((w) => /^20[0-3]\d$/.test(w)); if (year) out.jy = year; }
    // The line broke between month and year ("Early February" / "evening 2026"): a single long month word on the card is the month.
    if (out.jy && !out.jm) {
      const named = new Map(words.filter((w) => w.length >= 4).flatMap((w) => { const m = monthOf(w, out.country ?? ''); return m ? [[m.month, m.guess] as const] : []; }));
      const [only] = named.size === 1 ? named : [];
      if (only) { out.jm = String(only[0]); guessed.add('jm'); }
    }
  }

  // Cards 2 and 3. The English wording is verified; for German, Spanish, Portuguese and French Spotify's exact sentences
  // are not public yet, so the fallbacks read the structure ("5 … artists", "27 … times", "from X to Y") and mark the result.
  // Two wordings are out there: "You two hop from X to Y" and "We both jump from X to Y".
  const hop = /(?:hop|jump) from (.+?) to (.+?) without/i.exec(flat);
  if (hop?.[1] && hop[2]) {
    out.a1 = hop[1].trim(); out.a2 = hop[2].trim();
    // "Back to the Future to Tame Impala": every " to " is a possible split, and only the first is taken.
    if (/ to /i.test(hop[2])) { guessed.add('a1'); guessed.add('a2'); }
  }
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
  // The German card, read from a card people posted (2026-12-04):
  // "Ihr beide wechselt nahtlos von X zu Y. Ihr habt beide das gleiche Top-Genre: G. Ihr habt beide den Song „S“ von A mehr als 21 Mal gehört."
  const hopDe = /nahtlos von (.+?) zu (.+?)\.?(?= (?:ihr|und|euch|eure?r?|beide)\b| \d|$)/i.exec(flat);
  if (!out.a1 && hopDe?.[1] && hopDe[2]) { out.a1 = hopDe[1].trim(); out.a2 = hopDe[2].trim(); }
  const genreDe = /gleiche Top-Genre: (.+?)\.(?: |$)/i.exec(flat);
  if (!out.genre && genreDe?.[1]) out.genre = genreDe[1].trim();
  const songDe = /den Song [„"“”]?(.+?)[“”"]? von (.+?) mehr (?:\S+ ){0,3}?als [\d.,]+ Mal/i.exec(flat);
  if (!out.songT && songDe?.[1] && songDe[2]) { out.songT = songDe[1].trim(); out.songA = songDe[2].trim(); }
  const played = rows.findIndex((line) => /played it [\d.,]+ times/i.test(straightQuotes(line)));
  const plays = played >= 2 ? /played it ([\d.,]+) times/i.exec(straightQuotes(rows[played] ?? ''))?.[1] : undefined;
  // The gifted song sits right above "played it N times": the title, then the artists. Either can wrap onto a second line.
  // Rows with no two letters or digits in a row are what the cover and the icons leave behind.
  const gift = (row: number): { title: string; artists: string } => {
    let k = row;
    const up = (): string | undefined => {
      while (--k >= 0) { const above = rows[k]; if (above && /[\p{L}\p{N}]{2}/u.test(above)) return above; }
      return undefined;
    };
    let artists = up() ?? '', title = up() ?? '';
    // An artist list that goes on in the next line ends its row with a comma.
    while (/,$/.test(title)) {
      const before = up();
      if (before === undefined) break;
      artists = `${title} ${artists}`; title = before; guessed.add('giftA');
    }
    // A row of words above the title is the start of a long title, unless it is the card heading ("From your twin's library").
    // A cover can leave words too, so the field is marked.
    for (;;) {
      const at = k, above = up();
      if (above && !/\btwin|librar|biblio/i.test(above) && wordsOnly(above)) { title = `${above} ${title}`; guessed.add('giftT'); } else { k = at; break; }
    }
    return { title: /\btwin|librar|biblio/i.test(title) ? '' : title, artists };
  };
  if (plays) {
    out.plays = plays.replace(/[.,]/g, '');
    const { title, artists } = gift(played);
    if (title) out.giftT = title;
    if (artists) out.giftA = artists;
  }

  const guess = (field: ClaimField, value: string | undefined): void => { if (out[field] == null && value) { out[field] = value; guessed.add(field); } };
  // "5 deiner Top-Artists", "5 de tus artistas", "5 dos seus artistas", "5 de vos artistes"
  const sharedAny = listed ? null : /\b(\d{1,2})\s+(?:\p{L}+\s+){0,3}(?:top[- ]?)?(?:artist|künstler|kunstler)/iu.exec(flat);
  if (sharedAny) guess('shared', sharedAny[1]);
  // Only in the sentence that also names the shared artists, so city names or song titles elsewhere never match.
  if (sharedAny && !hop) {
    const sentence = flat.slice(Math.max(0, sharedAny.index - 240), sharedAny.index);
    const from = /\b(?:von|de|desde|from)\s+(\p{Lu}[^,.]{0,40}?)\s+(?:zu|bis|a|à|para|to)\s+(\p{Lu}[^,.]{0,40}?)(?=\s+(?:\p{Ll}|und|y|e|et)|[,.]|$)/u.exec(sentence);
    if (from) { guess('a1', from[1]?.trim()); guess('a2', from[2]?.trim()); }
  }
  const genreAny = listed ? null : /(?:teilt|teilen|habt|comparten|compartilham|partagez|partagent)\s+(?:ihr\s+|euch\s+|el\s+|o\s+|le\s+|la\s+)?(.+?)\s+(?:als|como|comme)\s+(?:ein\s+|un\s+|um\s+|une\s+)?(?:top[- ]?)?(?:genre|género|gênero|genero)/iu.exec(flat);
  if (genreAny) guess('genre', genreAny[1]?.trim());
  // "27 Mal gehört", "27 veces", "27 vezes", "27 fois": the two rows above are the song title and its artists.
  const PLAYED_ANY = /(\d[\d.,]*)\s*(?:mal|veces|vezes|fois)\b/i;
  const playedAny = played < 0 && !listed ? rows.findIndex((line) => /\b\d[\d.,]*\s*(?:mal|veces|vezes|fois)\b/i.test(line)) : -1;
  // Every card heading mentions the twin ("Aus der Bibliothek deines Twins"); a heading is never the song title.
  // The connection card counts plays too ("plus de 19 fois"): that is the song both played, never the gift.
  if (playedAny >= 2 && !out.songT && !/\btwin/i.test(rows[playedAny - 2] ?? '') && !/(?:plus|más|mas|mais) (?:de )?\d|\bmehr\b(?: \S+){0,3} als \d/i.test(`${rows[playedAny - 1] ?? ''} ${rows[playedAny] ?? ''}`)) {
    guess('plays', PLAYED_ANY.exec(rows[playedAny] ?? '')?.[1]?.replace(/[.,]/g, ''));
    const { title, artists } = gift(playedAny);
    guess('giftT', title);
    guess('giftA', artists);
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

export function parseSummary(text: string, guessed: Set<string> = new Set()): SummaryResult {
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
  // The card cuts long names off ("Are You Afraid Y..."): half a name is no name. The rest of the list stays, and the field is marked.
  const whole = (field: 'artists' | 'songs', list: SummaryList): string => {
    const items = list.items.filter((item) => !/(?:\.{2,}|…)$/.test(item));
    if (items.length < list.items.length) guessed.add(field);
    return items.join('\n');
  };
  const out: SummaryResult = {};
  if (artists) out.artists = whole('artists', artists);
  if (songs) out.songs = whole('songs', songs);
  if (genre) out.genres = genre;
  return out;
}

/** A word as the text recognition read it, with how sure it was (0 to 100). */
export interface OcrWord { text: string; confidence: number; bbox?: { x0: number; y0: number; x1: number; y1: number } }
export interface OcrLine { words: OcrWord[] }

// A field is unclear when one of its words was read with low confidence, so the form can ask for a second look.
// Typical misreadings that still come with high confidence: "llusao" for "Ilusão" (I read as l), "Ain'tIn" (two words run together).
const LOW_CONFIDENCE = 80;
const MISREAD = /^[l1|][l1|][a-z]|\p{Ll}\p{Lu}|\p{L}\d|\d\p{L}/u;
export function unclearFields(fields: Partial<Record<string, string>>, words: readonly OcrWord[]): string[] {
  const low = new Set(words.filter((w) => w.confidence < LOW_CONFIDENCE || MISREAD.test(w.text)).flatMap((w) => fold(w.text).split(' ')).filter((w) => w.length > 1 || /\d/.test(w)));
  return Object.keys(fields).filter((field) => fold(fields[field] ?? '').split(' ').some((w) => low.has(w)));
}


// One picture can hold several cards side by side (two story pages in a screenshot, a post with three cards). The recognition reads
// along the lines, straight across the gaps between the cards, and that mixes the cards: "54 Pisces BBYWOW". Where the words of the
// picture leave a clear gap from top to bottom, the cards are cut apart there, and each one is read on its own.
const MIN_COLUMN_WORDS = 12, MIN_COLUMN_LINES = 3;
/**
 * The text of each column of a picture that is wider than a phone screenshot, or null when it is one card. A column needs a few
 * lines of words of its own: the labels of one card ("Age" and "Star sign") leave a gap too, but never lines on both sides of it.
 */
export function columnTexts(lines: readonly OcrLine[], width: number, height: number): string[] | null {
  if (!(width >= height * 0.75)) return null; // a phone screenshot is taller than wide
  const boxed = lines.map((line) => line.words.filter((word) => word.bbox && word.text.trim()));
  const words = boxed.flat();
  if (words.length < MIN_COLUMN_WORDS * 2) return null;
  const centre = (word: OcrWord): number => ((word.bbox?.x0 ?? 0) + (word.bbox?.x1 ?? 0)) / 2;
  const heights = words.map((word) => (word.bbox?.y1 ?? 0) - (word.bbox?.y0 ?? 0)).sort((a, b) => a - b);
  const gap = Math.max(width * 0.03, (heights[heights.length >> 1] ?? 0) * 2);
  // The places where no word reaches over: a cut in the middle of each.
  const cuts: number[] = [];
  let reach = -Infinity;
  for (const word of [...words].sort((a, b) => (a.bbox?.x0 ?? 0) - (b.bbox?.x0 ?? 0))) {
    const x0 = word.bbox?.x0 ?? 0, x1 = word.bbox?.x1 ?? 0;
    if (reach > -Infinity && x0 - reach >= gap) cuts.push((reach + x0) / 2);
    reach = Math.max(reach, x1);
  }
  const columnOf = (word: OcrWord, from: readonly number[]): number => from.filter((cut) => centre(word) > cut).length;
  const sizes = (from: readonly number[]): { words: number; lines: number }[] => Array.from({ length: from.length + 1 }, (_, k) => ({
    words: words.filter((word) => columnOf(word, from) === k).length,
    lines: boxed.filter((line) => line.some((word) => columnOf(word, from) === k)).length,
  }));
  // A column that is too small is not a card: it belongs to its neighbour, so the cut next to it goes.
  let cut = cuts.slice();
  for (;;) {
    const found = sizes(cut), small = found.findIndex((c) => c.words < MIN_COLUMN_WORDS || c.lines < MIN_COLUMN_LINES);
    if (small < 0 || !cut.length) break;
    cut = cut.filter((_, k) => k !== (small === 0 ? 0 : small === found.length - 1 ? cut.length - 1 : (found[small - 1]?.words ?? 0) <= (found[small + 1]?.words ?? 0) ? small - 1 : small));
  }
  if (!cut.length) return null;
  return Array.from({ length: cut.length + 1 }, (_, k) => boxed
    .map((line) => line.filter((word) => columnOf(word, cut) === k).map((word) => word.text).join(' '))
    .filter(Boolean).join('\n'));
}

// The slice of tesseract.js this module uses. The library is a classic script that defines a global.
interface OcrPage { text: string; blocks?: { paragraphs: { lines: OcrLine[] }[] }[] | null }
interface OcrWorker { recognize(image: Blob, options: Record<string, unknown>, output: { text: boolean; blocks: boolean }): Promise<{ data: OcrPage }>; terminate?(): Promise<unknown> }
interface TesseractGlobal { createWorker(langs: string[], oem: number, options: Record<string, unknown>): Promise<OcrWorker> }
declare global {
  var Tesseract: TesseractGlobal | undefined;
}

// The recognition model per page language: English always (Spotify often stays English), plus the page's own language.
const OCR_LANGUAGE: Partial<Record<string, string>> = { de: 'deu', es: 'spa', pt: 'por', fr: 'fra', it: 'ita', nl: 'nld', pl: 'pol', tr: 'tur' };
/** A recognition engine being started or ready. `stop` ends the start-up: the downloads and, if it got that far, the engine. */
interface Starting { worker: Promise<OcrWorker>; stop: AbortController; ready: boolean }
const workers = new Map<string, Starting>();
const loadScript = (src: string): Promise<void> => new Promise((resolve, reject) => {
  const script = document.createElement('script');
  script.src = src;
  script.onload = () => resolve();
  script.onerror = () => reject(new Error(`could not load ${src}`));
  document.head.append(script);
});
/**
 * The first reading downloads the library, the engine and the language models (about 6 MB, once; the browser keeps them).
 * `size` is a file after decompression and `wire` what travels when the server compresses it on the way, as a guess. The model
 * files are compressed already, so their own length is both. A test keeps the numbers near the real files.
 */
export const ASSET_SIZES: Record<string, { size: number; wire: number }> = {
  'tesseract.min.js': { size: 62_961, wire: 10_446 },
  'worker.min.js': { size: 111_162, wire: 33_590 },
  'tesseract-core-simd-lstm.wasm.js': { size: 3_954_569, wire: 1_469_826 },
  'tesseract-core-lstm.wasm.js': { size: 3_954_181, wire: 1_469_939 },
  'cities.txt': { size: 898_064, wire: 451_790 },
};
/** The model files: compressed already, so this is what travels. */
export const MODEL_BYTES: Record<string, number> = { eng: 2_937_650, deu: 1_331_558, spa: 2_100_190, por: 1_392_239, fra: 707_406, ita: 1_660_998, nld: 3_005_696, pol: 2_642_356, tur: 2_141_291 };
// The test of `wasm-feature-detect` the engine itself uses to pick its fast build.
const SIMD_MODULE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]);
const hasSimd = (): boolean => { try { return WebAssembly.validate(SIMD_MODULE); } catch { return false; } };

/** How far the first download has come, in bytes as they travel. */
export interface LoadProgress { loaded: number; total: number }
const progressListeners = new Set<(progress: LoadProgress) => void>();
let progressNow: LoadProgress | null = null;
/** Calls `listener` while the recognition loads, and right away with where it stands if it is loading already. */
export function loadProgress(listener: (progress: LoadProgress) => void): () => void {
  progressListeners.add(listener);
  if (progressNow) listener(progressNow);
  return () => { progressListeners.delete(listener); };
}

/**
 * Downloads the files the recognition will ask for, so that the page can tell how far it is. The engine asks for the same
 * addresses afterwards and gets them from the browser's cache (they are cached for good), so nothing travels twice.
 * A file that fails here fails again for the engine, which reports it.
 */
async function download(base: string, langs: string[], signal: AbortSignal): Promise<void> {
  const files = [`${base}tesseract.min.js`, `${base}worker.min.js`, `${base}tesseract-core${hasSimd() ? '-simd' : ''}-lstm.wasm.js`, ...langs.map((lang) => `${base}lang/${lang}.traineddata.gz`), '/cities.txt'];
  const part = files.map(() => ({ read: 0, size: 1, wire: 1 }));
  const report = (): void => {
    const total = part.reduce((sum, p) => sum + p.wire, 0);
    progressNow = { total, loaded: part.reduce((sum, p) => sum + p.wire * Math.min(1, p.read / p.size), 0) };
    for (const listener of progressListeners) listener(progressNow);
  };
  const fetchFile = async (url: string, k: number): Promise<void> => {
    const mine = part[k];
    // A failed fetch is left to the engine, which reports it; a stopped one stops here (see below).
    const res = await fetch(url, { signal }).catch(() => null);
    if (!mine || !res?.ok || !res.body) return;
    const known = ASSET_SIZES[url.split('/').pop() ?? ''];
    const length = Number(res.headers.get('content-length')) || 0;
    // Compressed on the way: the stream counts decompressed bytes, so the known sizes tell how far it is.
    if (res.headers.get('content-encoding') && known) { mine.size = known.size; mine.wire = known.wire; } else { mine.size = mine.wire = length || known?.size || 1_000_000; }
    report();
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      mine.read += value.length;
      report();
    }
    mine.read = mine.size;
    report();
  };
  try {
    await Promise.all(files.map(fetchFile));
  } finally {
    progressNow = null; // done or stopped: a later reading has nothing to wait for, and must not start from old numbers
  }
  // Stopped: the failed fetches above were swallowed, so say it here, or the engine would start and fetch what is missing anyway.
  signal.throwIfAborted();
}

async function startWorker(langs: string[], signal: AbortSignal): Promise<OcrWorker> {
  const base = new URL('/vendor/tesseract/', location.href).href; // absolute: otherwise the worker resolves paths relative to itself
  if (!globalThis.Tesseract) await Promise.all([loadScript(`${base}tesseract.min.js`), download(base, langs, signal)]);
  if (!globalThis.Tesseract) throw new Error('text recognition is unavailable');
  const worker = await globalThis.Tesseract.createWorker(langs, 1, { workerPath: `${base}worker.min.js`, corePath: base, langPath: `${base}lang`, workerBlobURL: false });
  if (signal.aborted) { await worker.terminate?.().catch(() => undefined); signal.throwIfAborted(); } // stopped while the engine started: do not keep it running unseen
  return worker;
}
async function workerFor(locale: string): Promise<OcrWorker> {
  const own = OCR_LANGUAGE[locale], langs = own ? ['eng', own] : ['eng'], key = langs.join('+');
  let starting = workers.get(key);
  if (!starting) {
    const stop = new AbortController();
    const entry: Starting = { worker: startWorker(langs, stop.signal), stop, ready: false };
    entry.worker.then(() => { entry.ready = true; }, () => { if (workers.get(key) === entry) workers.delete(key); }); // a failed start may succeed on the next try
    workers.set(key, entry);
    starting = entry;
  }
  return starting.worker;
}
/**
 * Stops loading the recognition (the downloads) that has not finished, so that cancelling a reading also stops paying for
 * it. The next reading starts clean. An engine that is ready stays: it costs nothing more.
 */
export function stopLoading(): void {
  for (const [key, starting] of workers) if (!starting.ready) { workers.delete(key); starting.stop.abort(); }
}

/**
 * Starts loading the text recognition (about 8 MB the first time) while the person is still in the photo picker,
 * so it is ready, or nearly, when the screenshots arrive. Errors wait for the real scan, which reports them.
 */
export function warmScan(locale: string): void { workerFor(locale).catch(() => undefined); }

/** About how many megabytes the first reading downloads for a page language, to say so before it starts. */
export function scanMegabytes(locale: string): number {
  const own = OCR_LANGUAGE[locale];
  const core = ASSET_SIZES['tesseract-core-simd-lstm.wasm.js']?.wire ?? 0, cities = ASSET_SIZES['cities.txt']?.wire ?? 0;
  return (core + cities + (MODEL_BYTES.eng ?? 0) + (own ? MODEL_BYTES[own] ?? 0 : 0) + 45_000) / 1e6;
}
/** Whether the connection is one where a 6 MB download is a burden: data saver on, or 3G and slower. Unknown (Safari, Firefox) is not. */
export function slowConnection(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return Boolean(connection?.saveData || /^(?:slow-2g|2g|3g)$/.test(connection?.effectiveType ?? ''));
}

/** The most pictures read in one go. */
export const MAX_SCAN_IMAGES = 12;

/** What reading some screenshots gave: the fields, which of them deserve a second look, and the pictures that could not be opened. */
export interface Scan<Fields> { fields: Fields; unclear: string[]; failed: string[] }
export interface ScanOptions<Fields> {
  /** Picture `i` of `n` is being read. */
  onStep?: (i: number, n: number) => void;
  /** A picture has been read: what all pictures read so far gave. */
  onRead?: (scan: Scan<Fields>) => void;
  /** When it aborts, no further picture is read: what was read so far is returned. */
  signal?: AbortSignal;
  /** Whatever `parse` needs besides the text (the list of cities). It is asked for once the recognition is ready: the download has fetched it by then. */
  ready?: () => Promise<unknown>;
}

/**
 * Reads the given screenshots one after the other and merges what they say. `parse` is `parseWrapped` for the twin
 * cards or `parseSummary` for a person's own summary; it adds the fields it only guessed to the set it is given.
 * A picture that cannot be read is skipped and named in `failed`: the others still count. A field that two pictures
 * (or two cards in one picture) fill differently is unclear: one of them is somebody else's.
 */
export async function scanImages<Fields extends Partial<Record<string, string>>>(
  files: readonly File[], locale: string, parse: (text: string, guessed: Set<string>) => Fields, options: ScanOptions<Fields> = {},
): Promise<Scan<Fields>> {
  const ocr = await workerFor(locale);
  await options.ready?.();
  const fields = {} as Fields, unclear = new Set<string>(), failed: string[] = [];
  let i = 0;
  for (const file of files) {
    if (options.signal?.aborted) break; // cancelled: the pictures that are left are not read
    options.onStep?.(++i, files.length);
    try {
      const { data } = await ocr.recognize(file, {}, { text: true, blocks: true });
      const lines = (data.blocks ?? []).flatMap((block) => block.paragraphs.flatMap((paragraph) => paragraph.lines));
      const size = lines.flatMap((line) => line.words).reduce((box, word) => ({ w: Math.max(box.w, word.bbox?.x1 ?? 0), h: Math.max(box.h, word.bbox?.y1 ?? 0) }), { w: 0, h: 0 });
      for (const text of columnTexts(lines, size.w, size.h) ?? [data.text]) {
        const guessed = new Set<string>(), found = parse(text, guessed);
        for (const [field, value] of Object.entries(found)) if (fields[field] && fold(fields[field]) !== fold(value ?? '')) unclear.add(field);
        Object.assign(fields, found);
        for (const field of [...unclearFields(found, lines.flatMap((line) => line.words)), ...guessed]) unclear.add(field);
      }
    } catch (e) {
      console.error(e);
      failed.push(file.name);
    }
    options.onRead?.({ fields: { ...fields }, unclear: [...unclear], failed: [...failed] });
  }
  return { fields, unclear: [...unclear], failed };
}
