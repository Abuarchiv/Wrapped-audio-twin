// Places: resolving what someone typed to a city with coordinates, and suggesting cities while they type.
// The big cities ship with the page (places-data.ts). The rest of the world (GeoNames, about 30,000 cities) is split
// by first letter into /cities/<letter>.txt and loads once someone types a place: one letter is about 20 KB,
// the whole list over 400.
import { LOCALES } from '../domain/locales.ts';
import { tidyPlace } from '../domain/people.ts';
import { BUILT_IN_CITIES, COUNTRIES } from './places-data.ts';

export { COUNTRIES };

export interface City {
  /** names[0] is the German or local name, names[1] (if any) the international one. */
  names: string[];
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
export const cityName = (city: City, locale: string): string => (locale !== 'de' && city.names[1]) || city.names[0] || '';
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

/** Parses lines of `name;alt|cc|lat|lon`. Malformed lines are skipped. */
export function parseCities(text: string): City[] {
  const out: City[] = [];
  for (const line of text.split('\n')) {
    const [names, cc, lat, lon] = line.split('|');
    if (names && cc && lat && lon) out.push({ names: names.split(';'), cc, lat: Number(lat), lon: Number(lon) });
  }
  return out;
}

const cityKey = (city: City): string => `${city.names.join(';')}|${city.cc}`;

export class PlaceIndex {
  /** Sorted by size within each source, so large cities come first in suggestions. */
  readonly cities: City[] = [];
  /** Folded country name (in any site language) or code -> code. */
  readonly regionCodes = new Map<string, string>();
  readonly #byName = new Map<string, City[]>();
  readonly #known = new Set<string>();
  readonly #loads = new Map<string, Promise<void>>();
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

  #add(list: City[]): void {
    let added = 0;
    for (const city of list) {
      const key = cityKey(city);
      if (this.#known.has(key)) continue; // the same city is filed under every first letter of its names, and in the full list
      this.#known.add(key);
      this.cities.push(city);
      // Each folded name once per city: "Zürich" and "Zurich" are the same key, not two hits.
      for (const k of new Set(city.names.map(fold))) {
        const hits = this.#byName.get(k);
        if (hits) hits.push(city); else this.#byName.set(k, [city]);
      }
      added++;
    }
    if (added) { this.#version++; for (const listener of this.#listeners) listener(); }
  }

  #load(file: string): Promise<void> {
    let pending = this.#loads.get(file);
    if (!pending) {
      // A failed download is forgotten, so the next keystroke tries again.
      pending = this.#fetchText(file).then((text) => this.#add(parseCities(text)), () => { this.#loads.delete(file); });
      this.#loads.set(file, pending);
    }
    return pending;
  }

  /** Afterwards everything that can match these texts is loaded: suggestions and coordinates are complete. */
  async ensure(...texts: string[]): Promise<void> {
    await Promise.all([...new Set(texts.map(cityShard).filter(Boolean))].map((k) => this.#load(`/cities/${k}.txt`)));
  }
  /** The whole list: for text recognition (reads arbitrary places) and geolocation (looks for the nearest city). */
  loadAll(): Promise<void> { return this.#load('/cities.txt'); }

  /**
   * Unambiguous or nothing: "Valencia" without a country stays open until the country is chosen.
   * "Valencia, Spain" carries its country in the text.
   */
  resolve(text: string, cc?: string | null): City | null {
    if (!text) return null;
    let city = text, hits = this.#byName.get(fold(text)) ?? [], country = cc || '';
    const comma = text.lastIndexOf(',');
    if (!hits.length && comma > 0) {
      city = text.slice(0, comma);
      hits = this.#byName.get(fold(city)) ?? [];
      country = this.regionCodes.get(fold(text.slice(comma + 1))) ?? country;
    }
    if (hits.length > 1 && country) hits = hits.filter((p) => p.cc === country);
    // "Löhne" and "Lohne" are the same without the umlaut: then the exact spelling decides.
    if (hits.length > 1) {
      const exact = hits.filter((p) => p.names.some((n) => n.toLowerCase() === city.trim().toLowerCase()));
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
      const hit = p.names.find((x) => fold(x).startsWith(q));
      if (!hit) continue;
      const shown = cityName(p, locale);
      const label = `${fold(shown).startsWith(q) ? shown : hit}, ${regionName(p.cc, locale)}`;
      if (p.names.some((x) => fold(x) === q)) exact.push(label); else if (rest.length < 12) rest.push(label);
    }
    return [...exact, ...rest].slice(0, 12);
  }
}

let shared: PlaceIndex | undefined;
/** The index of this browser tab. City files come from the site's own origin. */
export function places(): PlaceIndex {
  return (shared ??= new PlaceIndex(async (path) => { const res = await fetch(path); return res.ok ? res.text() : ''; }));
}
