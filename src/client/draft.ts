// The draft of a card while it is being typed: every field is a string, exactly as it sits in the form.
// `toPayload` turns it into the request body, `fromEntry` turns a stored card back into a draft for editing.
import type { Locale } from '../domain/locales.ts';
import type { Entry, EntryInput, GeoPoint, Place } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import type { LonLat } from './field.ts';
import { fold } from './places.ts';
import type { PlaceIndex } from './places.ts';

export interface ClaimDraft {
  place: string; country: string; age: string; sign: string; listen: string; jm: string; jy: string;
  /** Connection card: the two artists, shared artist count, genre, shared song. */
  a1: string; a2: string; shared: string; genre: string; songT: string; songA: string;
  /** The gifted song and how often the twin played it. */
  giftT: string; giftA: string; plays: string;
}
export interface SelfDraft {
  place: string; country: string;
  /** Set by "use my location": coordinates rounded to 0.1°. Cleared as soon as the place is typed over. */
  geo: GeoPoint | null;
  age: string; sign: string; listen: string; jm: string; jy: string;
  /** One per line. */
  artists: string; genres: string; songs: string;
}
export interface Draft {
  claim: ClaimDraft;
  self: SelfDraft;
  alias: string; contact: string; email: string; adult: boolean; store: boolean;
}
export type ClaimField = keyof ClaimDraft;
export type SelfField = Exclude<keyof SelfDraft, 'geo'>;
/** The fields a person's own Wrapped summary fills. */
export type SummaryField = 'artists' | 'songs' | 'genres';
/** How a field filled from a screenshot is shown until it is edited: read fine, or worth a second look. */
export type ScanMark = 'ok' | 'check';

export const blankDraft = (): Draft => ({
  claim: { place: '', country: '', age: '', sign: '', listen: '', jm: '', jy: '', a1: '', a2: '', shared: '', genre: '', songT: '', songA: '', giftT: '', giftA: '', plays: '' },
  self: { place: '', country: '', geo: null, age: '', sign: '', listen: '', jm: '', jy: '', artists: '', genres: '', songs: '' },
  alias: '', contact: '', email: '', adult: false, store: false,
});

// A new card survives a reload within the tab, and the private comparison reads it from there.
// Nothing is stored while an existing card is being edited.
const DRAFT_KEY = 'wat.draft';
export function loadDraft(): Draft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null;
    const blank = blankDraft();
    // Merged over a blank draft, so a draft saved by an older version of the site can never lack a field.
    return saved ? { ...blank, ...saved, claim: { ...blank.claim, ...saved.claim }, self: { ...blank.self, ...saved.self } } : blank;
  } catch {
    return blankDraft();
  }
}
export const saveDraft = (draft: Draft): void => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* private mode: the draft lives in memory only */ } };
export const clearDraft = (): void => { try { sessionStorage.removeItem(DRAFT_KEY); } catch { /* nothing to clear */ } };

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v));
const lines = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean);

function placeFor(index: PlaceIndex, text: string, country: string, geo: GeoPoint | null = null): Partial<Place> | null {
  if (geo) return { label: text || null, lat: geo.lat, lon: geo.lon };
  const city = index.resolve(text, country);
  if (city) return { label: text, lat: city.lat, lon: city.lon };
  return text ? { label: text } : null;
}

/** Where a draft's place is on the globe, if it is known. */
export function draftCoords(index: PlaceIndex, draft: Draft, who: 'claim' | 'self'): LonLat | null {
  if (who === 'self' && draft.self.geo) return [draft.self.geo.lon, draft.self.geo.lat];
  const city = index.resolve(draft[who].place, draft[who].country);
  return city ? [city.lon, city.lat] : null;
}

export function toPayload(draft: Draft, locale: Locale, index: PlaceIndex): EntryInput {
  const c = draft.claim, s = draft.self;
  return {
    alias: draft.alias, contact: draft.contact, email: draft.email.trim() || null, lang: locale,
    consent: { adult: draft.adult, store: draft.store },
    self: {
      country: s.country || null, place: placeFor(index, s.place, s.country, s.geo), age: num(s.age), sign: (s.sign || null) as Entry['self']['sign'], listen: (s.listen || null) as Entry['self']['listen'],
      joined: s.jy ? { y: Number(s.jy), m: num(s.jm) } : null,
      artists: lines(s.artists).slice(0, 10), genres: lines(s.genres).slice(0, 10), songs: lines(s.songs).slice(0, 10),
    },
    claim: {
      country: c.country || null, place: placeFor(index, c.place, c.country), age: num(c.age), sign: (c.sign || null) as Entry['claim']['sign'], listen: (c.listen || null) as Entry['claim']['listen'],
      joined: c.jy ? { y: Number(c.jy), m: num(c.jm) } : null,
      link: { artists: [c.a1, c.a2].map((x) => x.trim()).filter(Boolean), shared: num(c.shared), genre: c.genre || null, song: c.songT ? { title: c.songT, artist: c.songA || null } : null },
      gift: { title: c.giftT || null, artist: c.giftA || null, plays: num(c.plays) },
    },
  };
}

export function fromEntry(entry: Entry): Draft {
  const c = entry.claim, s = entry.self;
  const v = (x: string | number | null | undefined): string => (x == null ? '' : String(x));
  return {
    claim: {
      place: v(c.place?.label), country: v(c.country), age: v(c.age), sign: v(c.sign), listen: v(c.listen), jm: v(c.joined?.m), jy: v(c.joined?.y),
      a1: v(c.link.artists[0]), a2: v(c.link.artists[1]), shared: v(c.link.shared), genre: v(c.link.genre), songT: v(c.link.song?.title), songA: v(c.link.song?.artist),
      giftT: v(c.gift.title), giftA: v(c.gift.artist), plays: v(c.gift.plays),
    },
    self: {
      place: v(s.place?.label), country: v(s.country), geo: s.place?.lat != null && s.place.lon != null ? { lat: s.place.lat, lon: s.place.lon } : null,
      age: v(s.age), sign: v(s.sign), listen: v(s.listen), jm: v(s.joined?.m), jy: v(s.joined?.y),
      artists: s.artists.join('\n'), genres: s.genres.join('\n'), songs: s.songs.map((x) => (x.artist ? `${x.title} – ${x.artist}` : x.title)).join('\n'),
    },
    alias: v(entry.alias), contact: v(entry.contact), email: v(entry.email), adult: true, store: true,
  };
}

/** The six steps of the form. Steps 0 to 2 are about the twin, 3 and 4 about the person, 5 about reaching them. */
export const STEP_COUNT = 6;
/** The private comparison uses the same form up to the person's music: contact and consent are only for the search. */
export const COMPARE_STEP_COUNT = 5;
const ageInRange = (v: string): boolean => v === '' || (/^\d+$/.test(v) && Number(v) >= 18 && Number(v) <= 110);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Whether the text has the shape of an email address. The server checks again. */
export const isEmail = (text: string): boolean => EMAIL.test(text);

/**
 * What a screenshot scan adds to a card: only fields that are still empty. Whatever was typed stays, and a place
 * or country that is already there keeps both location fields as they are, so the two never contradict each other.
 */
export function mergeScan(claim: ClaimDraft, found: Partial<ClaimDraft>): ClaimDraft {
  const keepLocation = Boolean(claim.place.trim() || claim.country);
  const next = { ...claim };
  for (const [field, value] of Object.entries(found) as [ClaimField, string][]) {
    if (keepLocation && (field === 'place' || field === 'country')) continue;
    if (!claim[field].trim()) next[field] = value;
  }
  return next;
}

/** A person's own music lists from their summary card: what was typed stays, what the screenshot adds comes after it. */
export function mergeSummary(self: SelfDraft, found: Partial<Record<SummaryField, string>>): SelfDraft {
  const next = { ...self };
  for (const [field, value] of Object.entries(found) as [SummaryField, string][]) {
    const had = lines(self[field]), added = lines(value).filter((x) => !had.some((y) => fold(y) === fold(x)));
    if (added.length) next[field] = [...had, ...added].join('\n');
  }
  return next;
}

/** A card can be saved without a location, but not without a clue that can single someone out. */
export function hasTwinClue(c: ClaimDraft): boolean {
  const a1 = c.a1.trim().toLowerCase(), a2 = c.a2.trim().toLowerCase();
  return Boolean(c.place.trim() || c.country || (a1 && a2 && a1 !== a2) || (c.songT.trim() && c.songA.trim()) || (c.giftT.trim() && c.giftA.trim()));
}

/** The error that keeps a step from being left, or null. The server checks everything again. */
export function stepError(step: number, draft: Draft, t: Messages): string | null {
  switch (step) {
    case 0: return !ageInRange(draft.claim.age) ? t.errAge : null;
    case 2: return hasTwinClue(draft.claim) ? null : t.errWhere; // the last of the three cards: by now a clue must be there
    case 3: return !draft.self.country ? t.errCountry : draft.self.age === '' || !ageInRange(draft.self.age) ? t.errAge : null;
    case 5: return !draft.contact.trim() ? t.errContact : draft.email.trim() && !EMAIL.test(draft.email.trim()) ? t.errEmail : !draft.adult || !draft.store ? t.errConsent : null;
    default: return null;
  }
}

/** Optional steps: as long as nothing is filled in, the button says "Skip". */
export function stepIsEmpty(step: number, draft: Draft): boolean {
  const c = draft.claim, s = draft.self;
  const values = step === 0 ? [c.place, c.country, c.age, c.sign, c.listen, c.jm, c.jy]
    : step === 1 ? [c.a1, c.a2, c.shared, c.genre, c.songT, c.songA] : step === 2 ? [c.giftT, c.giftA, c.plays] : step === 4 ? [s.artists, s.genres, s.songs] : null;
  return values !== null && values.every((x) => !x.trim());
}
