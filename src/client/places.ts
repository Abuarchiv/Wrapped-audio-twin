// Places: resolving what someone typed to a city with coordinates, and suggesting cities while they type.
// The big cities ship with the page (places-data.ts). The rest of the world (GeoNames, about 30,000 cities) is split
// by first letter into /cities/<letter>.txt and loads once someone types a place: one letter is about 20 KB,
// the whole list over 400. Large cities carry their names in every language of the site (aliases), and the file also
// brings those names to the hand-kept cities, so that people find "Viena" or "Londres" under the name they know.
import { LOCALES } from '../domain/locales.ts';
import { tidyPlace } from '../domain/people.ts';
import { BUILT_IN_CITIES, COUNTRIES } from './places-data.ts';

export { COUNTRIES };

export interface City {
  /** names[0] is the German or local name, names[1] (if any) the international one. */
  names: string[];
  /** The names of the languages of the site, so that "Viena" and "Londres" find the city. Only large cities have them. */
  aliases: string[];
  /** The name to show in a language where it is neither the German nor the international one. */
  shown: Record<string, string>;
  /** ISO 3166-1 alpha-2 country code. */
  cc: string;
  lat: number;
  lon: number;
}

/** Makes names comparable: no accents, lower case, letters and digits only. */
export const fold = (s: string): string => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** The file a city name is filed under: its first folded letter, or "0" for anything outside a to z. */
export function cityShard(text: string): string {
  const c = fold(text)[0];
  return !c ? '' : c >= 'a' && c <= 'z' ? c : '0';
}
export const CITY_SHARDS: readonly string[] = [...'abcdefghijklmnopqrstuvwxyz', '0'];

const displayNames = new Map<string, Intl.DisplayNames>();
/** A country's name in a language, or the code itself if the runtime does not know it. */
export function regionName(cc: string, locale: string): string {
  try {
    let names = displayNames.get(locale);
    if (!names) displayNames.set(locale, (names = new Intl.DisplayNames([locale], { type: 'region' })));
    return names.of(cc) ?? cc;
  } catch {
    return cc;
  }
}
/** A language's name in the reader's language ("Französisch" in a German sentence), never in its own spelling: "Text und Bild sind auf Français" reads as a mistake. */
export function languageName(code: string, locale: string): string {
  try {
    return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code;
  } catch {
    return code;
  }
}
/** The name a reader of this language knows the city by. */
export const cityName = (city: City, locale: string): string => city.shown[locale] ?? ((locale !== 'de' && city.names[1]) || city.names[0] || '');
export const placeLabel = (city: City, locale: string): string => `${cityName(city, locale)}, ${regionName(city.cc, locale)}`;
/** A place as people read it: the label with its country added when the label has none, and never twice. */
export function placeText(label: string | null | undefined, cc: string | null | undefined, locale: string): string | null {
  const text = tidyPlace(label);
  if (!text || !cc) return text ?? (cc ? regionName(cc, locale) : null);
  // A label saved in another language ends in the country's name there: say it once, in the reader's language.
  const names = new Set(LOCALES.map((l) => fold(regionName(cc, l))));
  const parts = text.split(', ');
  if (parts.length === 1 && names.has(fold(text))) return regionName(cc, locale);
  const kept = parts.filter((part, i) => i === 0 || !names.has(fold(part)));
  if (kept.length === parts.length && text.includes(',')) return text;
  return [...kept, regionName(cc, locale)].join(', ');
}

const NO_NAMES: readonly string[] = [];
/** Every name a city goes by: where someone typing may find it. */
export const allNames = (city: City): readonly string[] => (city.aliases.length ? [...city.names, ...city.aliases] : city.names);

/** `shown` of a line, "es2,pl4": the index into the names and aliases together, per language. */
function parseShown(field: string | undefined, all: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const part of field ? field.split(',') : NO_NAMES) {
    const name = all[Number(part.slice(2))];
    if (name !== undefined) out[part.slice(0, 2)] = name;
  }
  return out;
}

/** The names a line of the city files is filed under, which is what the files are split by. */
export const cityLineNames = (line: string): string[] => {
  const [names = '', , , , aliases = ''] = line.split('|');
  return [...names.split(';'), ...(aliases ? aliases.split(';') : NO_NAMES)];
};

/** Parses lines of `name;alt|cc|lat|lon|alias;alias|es2,pl4`. Malformed lines are skipped. */
export function parseCities(text: string): City[] {
  const out: City[] = [];
  for (const line of text.split('\n')) {
    const [names, cc, lat, lon, aliases, shown] = line.split('|');
    if (names && cc && lat && lon) {
      const list = names.split(';'), more = aliases ? aliases.split(';') : [];
      out.push({ names: list, aliases: more, shown: parseShown(shown, [...list, ...more]), cc, lat: Number(lat), lon: Number(lon) });
    }
  }
  return out;
}

const hasNames = (city: City): boolean => city.aliases.length > 0 || Object.keys(city.shown).length > 0;
const cityKey = (city: City): string => `${city.names.join(';')}|${city.cc}`;

export class PlaceIndex {
  /** Sorted by size within each source, so large cities come first in suggestions. */
  readonly cities: City[] = [];
  /** Folded country name (in any site language) or code -> code. */
  readonly regionCodes = new Map<string, string>();
  readonly #byName = new Map<string, City[]>();
  readonly #known = new Map<string, City>();
  readonly #loads = new Map<string, Promise<boolean>>();
  readonly #listeners = new Set<() => void>();
  readonly #fetchText: (path: string) => Promise<string>;
  #version = 0;

  constructor(fetchText: (path: string) => Promise<string>) {
    this.#fetchText = fetchText;
    // German and English names are authoritative; the other languages only fill gaps, so that no foreign name
    // redirects a German or English one.
    for (const cc of COUNTRIES) for (const k of [cc, regionName(cc, 'de'), regionName(cc, 'en')]) this.regionCodes.set(fold(k), cc);
    for (const locale of LOCALES) for (const cc of COUNTRIES) { const k = fold(regionName(cc, locale)); if (!this.regionCodes.has(k)) this.regionCodes.set(k, cc); }
    this.#add(parseCities(BUILT_IN_CITIES));
  }

  /** Changes whenever more cities have loaded. For `useSyncExternalStore`. */
  get version(): number { return this.#version; }
  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => { this.#listeners.delete(listener); };
  };

  #index(city: City, names: readonly string[]): void {
    // Each folded name once per city: "Zürich" and "Zurich" are the same key, not two hits.
    for (const k of new Set(names.map(fold))) {
      const hits = this.#byName.get(k);
      if (!hits) this.#byName.set(k, [city]);
      else if (!hits.includes(city)) hits.push(city);
    }
  }

  #add(list: City[]): void {
    let added = 0;
    for (const city of list) {
      const key = cityKey(city);
      const known = this.#known.get(key);
      if (known) {
        // The same city is filed under every first letter of its names, and in the full list. The files also carry the
        // names of the hand-kept cities in the other languages, which the page itself does not ship.
        if (hasNames(city) && !hasNames(known)) {
          known.aliases = city.aliases;
          known.shown = city.shown;
          this.#index(known, city.aliases);
          added++;
        }
        continue;
      }
      this.#known.set(key, city);
      this.cities.push(city);
      this.#index(city, allNames(city));
      added++;
    }
    if (added) { this.#version++; for (const listener of this.#listeners) listener(); }
  }

  /** Resolves to whether the file is in; a failed download is forgotten, so the next keystroke tries again. */
  #load(file: string): Promise<boolean> {
    let pending = this.#loads.get(file);
    if (!pending) {
      pending = this.#fetchText(file).then((text) => { this.#add(parseCities(text)); return true; }, () => { this.#loads.delete(file); return false; });
      this.#loads.set(file, pending);
    }
    return pending;
  }

  /**
   * Afterwards everything that can match these texts is loaded: suggestions and coordinates are complete. False when a file
   * could not be fetched: a city that is missing then is not known to be unknown (offline, "Oslo" is no stranger).
   */
  async ensure(...texts: string[]): Promise<boolean> {
    const done = await Promise.all([...new Set(texts.map(cityShard).filter(Boolean))].map((k) => this.#load(`/cities/${k}.txt`)));
    return done.every(Boolean);
  }
  /** The whole list: for text recognition (reads arbitrary places) and geolocation (looks for the nearest city). */
  async loadAll(): Promise<void> { await this.#load('/cities.txt'); }

  /**
   * Unambiguous or nothing: "Valencia" without a country stays open until the country is chosen.
   * "Valencia, Spain" carries its country in the text. A country that is given always decides: a city of another
   * country never answers.
   */
  resolve(text: string, cc?: string | null): City | null {
    if (!text) return null;
    let city = text, hits = this.#byName.get(fold(text)) ?? [], country = cc || '';
    // The country is what follows the last comma that leaves a known city before it. "Hong Kong, Hong Kong, RAE da China"
    // has a comma inside the country's name, so the last comma alone would not do. "Lahr, Ontario, Canada" has a region
    // in between, so the whole tail alone would not do either: then the last part names the country.
    const last = text.lastIndexOf(',');
    for (let comma = last; !hits.length && comma > 0; comma = text.lastIndexOf(',', comma - 1)) {
      city = text.slice(0, comma);
      hits = this.#byName.get(fold(city)) ?? [];
      if (!hits.length) continue;
      const named = this.regionCodes.get(fold(text.slice(comma + 1))) ?? this.regionCodes.get(fold(text.slice(last + 1)));
      // After a region we cannot read, a country we do not know could be any: "Hamburg, New York, USA" is not
      // Hamburg in Germany. Only a single ", something" may still fall back to the country that is given.
      if (!named && comma < last) return null;
      country = named ?? country;
    }
    // A city of another country is not the one meant: "Vienne, Autriche" is not Vienne in France, and a village
    // called Colonia in New Jersey is not Cologne. Better no coordinates than the wrong ones.
    if (country) hits = hits.filter((p) => p.cc === country);
    // "Löhne" and "Lohne" are the same without the umlaut: then the exact spelling decides. Only within one country:
    // a village abroad that is spelled the same does not beat the city that goes by this name in another language.
    if (hits.length > 1 && hits.every((p) => p.cc === hits[0]?.cc)) {
      const exact = hits.filter((p) => allNames(p).some((n) => n.toLowerCase() === city.trim().toLowerCase()));
      if (exact.length === 1) hits = exact;
    }
    return hits.length === 1 ? (hits[0] ?? null) : null;
  }

  /** The nearest known city within 150 km, or null. */
  nearest(lat: number, lon: number): City | null {
    let best: City | null = null, bestDeg = Infinity;
    for (const p of this.cities) {
      const d = Math.hypot(p.lat - lat, (p.lon - lon) * Math.cos((lat * Math.PI) / 180));
      if (d < bestDeg) { bestDeg = d; best = p; }
    }
    return bestDeg * 111 < 150 ? best : null;
  }

  /** At most twelve suggestions for what has been typed. Exact names first ("Lahr" before "Lahraouyine"). */
  suggest(text: string, locale: string): string[] {
    const q = fold(text.split(',')[0] ?? '');
    if (!q) return [];
    const exact: string[] = [], rest: string[] = [];
    for (const p of this.cities) {
      const hit = allNames(p).find((x) => fold(x).startsWith(q));
      if (!hit) continue;
      const shown = cityName(p, locale);
      const label = `${fold(shown).startsWith(q) ? shown : hit}, ${regionName(p.cc, locale)}`;
      if (allNames(p).some((x) => fold(x) === q)) exact.push(label); else if (rest.length < 12) rest.push(label);
    }
    return [...exact, ...rest].slice(0, 12);
  }
}

let shared: PlaceIndex | undefined;
/** The index of this browser tab. City files come from the site's own origin. */
export function places(): PlaceIndex {
  // A file that cannot be had throws, so that the index forgets the attempt and asks again at the next keystroke.
  return (shared ??= new PlaceIndex(async (path) => {
    const res = await fetch(path);
    if (!res.ok) throw new Error(`${path}: ${res.status}`);
    return res.text();
  }));
}
