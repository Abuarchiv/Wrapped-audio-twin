// "My Audio Twin lives 4,300 km away. How far is yours?": the distance between the two places on a card, rounded, for a
// picture that does not need the twin to exist. Worked out on the device from the card the device already holds.
import { km } from '../domain/match.ts';
import type { Entry, GeoPoint } from '../domain/types.ts';
import { BUILT_IN_CITIES } from './places-data.ts';
import { placeText } from './places.ts';

export interface Far {
  /** Kilometres, rounded: to 100 between two cities, to 500 when a country stands in for a city. */
  km: number;
  /** A country stood in for at least one of the places: the picture then says "about". */
  rough: boolean;
}

// The built-in list names the larger cities first, so the first city of a country stands in for it. Only used where the
// card names no city: the picture says "about" and rounds to 500 km then.
let anchors: Map<string, GeoPoint> | null = null;
function anchorOf(country: string): GeoPoint | null {
  if (!anchors) {
    anchors = new Map();
    for (const line of BUILT_IN_CITIES.split('\n')) {
      const [, cc, lat, lon] = line.split('|');
      if (cc && lat && lon && !anchors.has(cc)) anchors.set(cc, { lat: Number(lat), lon: Number(lon) });
    }
  }
  return anchors.get(country) ?? null;
}

// Countries too wide for one city to stand in for them: the first city of the list is New York for the US, and a twin on the
// west coast is thousands of kilometres further. Rounded to 500 km the number would claim a precision it does not have, so
// without a city on the card there is no picture for these (all countries of more than a million square kilometres).
const WIDE = new Set('RU CA CN US BR AU IN AR KZ DZ CD SA MX ID SD LY IR MN PE TD NE AO ML ZA CO ET BO MR EG TZ NG VE NA MZ PK TR CL ZM MM AF SS'.split(' '));

type Side = { country: string | null; place: { lat: number | null; lon: number | null } | null };
function pointOf({ country, place }: Side): { at: GeoPoint; city: boolean } | null {
  if (place?.lat != null && place.lon != null) return { at: { lat: place.lat, lon: place.lon }, city: true };
  const at = country && !WIDE.has(country) ? anchorOf(country) : null;
  return at ? { at, city: false } : null;
}

const MIN_FAR = 100;
/**
 * How far the twin lives from the person, from the two places of a card (a city with coordinates, else the country).
 * Null where either side is unknown or the two are too close for a number worth posting.
 */
export function farApart(card: Pick<Entry, 'self' | 'claim'>): Far | null {
  const a = pointOf(card.self), b = pointOf(card.claim);
  if (!a || !b) return null;
  const rough = !a.city || !b.city, step = rough ? 500 : 100;
  const rounded = Math.round(km(a.at, b.at) / step) * step;
  return rounded >= MIN_FAR ? { km: rounded, rough } : null;
}

/** "Berlin, Germany – Lisbon, Portugal" for the picture that names its places; null when the card names fewer than two. */
export function farPlaces(card: Pick<Entry, 'self' | 'claim'>, locale: string): string | null {
  const mine = placeText(card.self.place?.label, card.self.country, locale), theirs = placeText(card.claim.place?.label, card.claim.country, locale);
  return mine && theirs ? `${mine} – ${theirs}` : null;
}
