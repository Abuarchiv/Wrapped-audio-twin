// The draft of a card while it is being typed: every field is a string, exactly as it sits in the form.
// `toPayload` turns it into the request body, `fromEntry` turns a stored card back into a draft for editing.
import type { Locale } from '../domain/locales.ts';
import { norm } from '../domain/match.ts';
import { tidyPlace } from '../domain/people.ts';
import type { Entry, EntryInput, GeoPoint, Place, Sign } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import type { TextPath } from './draft-fields.ts';
import { limitProblem } from './limits.ts';
import type { Problem } from './limits.ts';
import { fold } from './places.ts';
import type { City, PlaceIndex } from './places.ts';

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
  alias: string; email: string; adult: boolean; store: boolean;
  /** "Show me to people like me": never pre-selected. */
  visible: boolean;
  /** "Say yes for me when a card mirrors mine without doubt": never pre-selected. */
  advance: boolean;
  /** A few words for the profile. */
  bio: string;
  /**
   * Whose country nobody chose: the guess from where the connection comes from, or the one a city brought along.
   * Such a country never rules out a city of another country; only one the person picked does.
   */
  guessed: { claim: boolean; self: boolean };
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
  alias: '', email: '', adult: false, store: false, visible: false, advance: false, bio: '',
  guessed: { claim: false, self: false },
});

// A new card survives a reload within the tab, and the private comparison reads it from there.
// Nothing is stored while an existing card is being edited.
const DRAFT_KEY = 'wat.draft';
export function loadDraft(): Draft {
  try {
    const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? 'null') as Partial<Draft> | null;
    const blank = blankDraft();
    // Merged over a blank draft, so a draft saved by an older version of the site can never lack a field.
    return saved ? { ...blank, ...saved, claim: { ...blank.claim, ...saved.claim }, self: { ...blank.self, ...saved.self }, guessed: { ...blank.guessed, ...saved.guessed } } : blank;
  } catch {
    return blankDraft();
  }
}

// The name of the save of this draft: 32 random bytes, sent with every try to store it. A retry after an error or a lost
// answer, a double tap or a reload of the tab then brings back the one card the first try stored (and its key) instead of
// storing a second one. It lives as long as the draft and goes with it once the card is saved.
const REQUEST_KEY = 'wat.draft.request';
let requestInMemory: string | null = null;
const randomRequest = (): string => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** The request id of the draft's save; `anew` names the draft afresh (the server knew the old one with another card). */
export function draftRequest(anew = false): string {
  let kept: string | null = null;
  try { kept = sessionStorage.getItem(REQUEST_KEY); } catch { /* private mode: in memory only */ }
  if (!anew && (kept ?? requestInMemory)) return (kept ?? requestInMemory) as string;
  requestInMemory = randomRequest();
  try { sessionStorage.setItem(REQUEST_KEY, requestInMemory); } catch { /* in memory only */ }
  return requestInMemory;
}
export const saveDraft = (draft: Draft): void => { try { sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* private mode: the draft lives in memory only */ } };
export const clearDraft = (): void => { try { sessionStorage.removeItem(DRAFT_KEY); sessionStorage.removeItem(REQUEST_KEY); } catch { /* nothing to clear */ } requestInMemory = null; };

/**
 * What "Is a card already describing you?" was asked with, put into the person's own half of a card: the twin's card
 * names these three facts, so they are what lets the two cards find each other. Whatever else the draft holds stays.
 */
export const withOwnFacts = (draft: Draft, own: { country: string; age: string; sign: string }): Draft => ({ ...draft, self: { ...draft.self, ...own } });

const num = (v: string): number | null => (v.trim() === '' ? null : Number(v));
const lines = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter(Boolean);

/**
 * The city a draft's place stands for. A country that was chosen decides; one that is only a guess may settle a name
 * that several cities share ("Springfield" for someone in the United States), but a city that is clear without it
 * wins: "Zürich" is Zurich also for someone whose connection says Germany.
 */
export function draftCity(index: PlaceIndex, draft: Draft, who: 'claim' | 'self'): City | null {
  const { place, country } = draft[who];
  return draft.guessed[who] ? index.resolve(place) ?? index.resolve(place, country) : index.resolve(place, country);
}

function placeFor(text: string, city: City | null, geo: GeoPoint | null = null): Partial<Place> | null {
  if (geo) return { label: text || null, lat: geo.lat, lon: geo.lon };
  if (city) return { label: text, lat: city.lat, lon: city.lon };
  return text ? { label: text } : null;
}

/** Where a draft's place is on the globe, if it is known. */
/** Longitude and latitude in degrees. */
export type LonLat = readonly [lon: number, lat: number];
export function draftCoords(index: PlaceIndex, draft: Draft, who: 'claim' | 'self'): LonLat | null {
  if (who === 'self' && draft.self.geo) return [draft.self.geo.lon, draft.self.geo.lat];
  const city = draftCity(index, draft, who);
  return city ? [city.lon, city.lat] : null;
}

export function toPayload(draft: Draft, locale: Locale, index: PlaceIndex): EntryInput {
  const c = draft.claim, s = draft.self;
  const claimCity = draftCity(index, draft, 'claim'), selfCity = draftCity(index, draft, 'self');
  // A country that was only guessed gives way to the city that was typed: the card says where the person is.
  const country = (own: string, guessed: boolean, city: City | null): string | null => (guessed && city ? city.cc : own || null);
  return {
    alias: draft.alias, email: draft.email.trim() || null, lang: locale,
    consent: { adult: draft.adult, store: draft.store },
    visible: draft.visible,
    advance: draft.advance,
    bio: draft.bio.trim() || null,
    self: {
      country: country(s.country, draft.guessed.self, selfCity), place: placeFor(s.place, selfCity, s.geo), age: num(s.age), sign: (s.sign || null) as Entry['self']['sign'], listen: (s.listen || null) as Entry['self']['listen'],
      joined: s.jy ? { y: Number(s.jy), m: num(s.jm) } : null,
      artists: lines(s.artists).slice(0, 10), genres: lines(s.genres).slice(0, 10), songs: lines(s.songs).slice(0, 10),
    },
    claim: {
      country: country(c.country, draft.guessed.claim, claimCity), place: placeFor(c.place, claimCity), age: num(c.age), sign: (c.sign || null) as Entry['claim']['sign'], listen: (c.listen || null) as Entry['claim']['listen'],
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
    alias: v(entry.alias), email: v(entry.email), adult: true, store: true, visible: entry.visible === true, advance: entry.advance === true, bio: v(entry.bio),
    guessed: { claim: false, self: false },
  };
}

/** The years someone can have joined Spotify in the form; a link that carries a join year is held to the same range. */
export const JOIN_YEARS = { first: 2008, last: 2026 } as const;

/** The six steps of the form. Steps 0 to 2 are about the twin, 3 and 4 about the person, 5 about reaching them. */
export const STEP_COUNT = 6;
/** The private comparison uses the same form up to the person's music: consent is only for the search. */
export const COMPARE_STEP_COUNT = 5;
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

/**
 * The one-screen way: nothing there was typed, so the screenshot is the truth. A card from another place is another
 * twin and starts from scratch; a card that adds to the same twin (the connection card) keeps what is there.
 */
export function replaceScan(claim: ClaimDraft, found: Partial<ClaimDraft>): ClaimDraft {
  const otherTwin = Boolean(found.place?.trim() && claim.place.trim() && fold(found.place) !== fold(claim.place));
  const next = { ...(otherTwin ? blankDraft().claim : claim) };
  for (const [field, value] of Object.entries(found) as [ClaimField, string][]) if (value.trim()) next[field] = value;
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

/** Text as the server stores it (src/server/entry.ts `str`): control characters become spaces, runs of spaces one, and the ends go. */
const said = (v: string): string => v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * A card can be saved without a location, but not without a clue that can single someone out. The same rule as the
 * server's (`normalizeEntry`), down to how it reads text: a form that lets a card through for the server to refuse
 * would say "Please check your details" and nothing more.
 */
export function hasTwinClue(c: ClaimDraft): boolean {
  const a1 = said(c.a1).toLowerCase(), a2 = said(c.a2).toLowerCase();
  return Boolean(tidyPlace(said(c.place)) || c.country || (a1 && a2 && a1 !== a2) || (said(c.songT) && said(c.songA)) || (said(c.giftT) && said(c.giftA)));
}

/**
 * Whether the draft holds something the person put there. Opening the form alone fills in a guess of their own country
 * (from the connection), and a draft that is only that guess says nothing about them: whatever reads the draft to find
 * "the card being typed" must not take it over a saved card.
 */
export const hasOwnWords = (d: Draft): boolean => Boolean(d.self.age || d.self.place || (d.self.country && !d.guessed.self) || hasTwinClue(d.claim));

/** Where the form ends: name and email, the one consent and the save button. The steps about the person can be skipped to reach it. */
export const FINISH_STEP = STEP_COUNT - 1;
/** The step that closes the twin's cards: from here on a card can already be saved. */
export const LAST_TWIN_STEP = 2;

/**
 * What keeps a step from being left, or null, and the field it names: the form marks that field and moves the cursor
 * there. A problem of no one field (no clue to go on, the consent) names none. The server checks everything again.
 * Only the twin's side needs a clue. Everything about the person themselves can follow later.
 */
export function stepProblem(step: number, draft: Draft, t: Messages): { path: TextPath | null; text: string } | null {
  switch (step) {
    case 0: return limitProblem(draft, t, ['claim.place', 'claim.age']);
    case 1: return limitProblem(draft, t, ['claim.a1', 'claim.a2', 'claim.shared', 'claim.genre', 'claim.songT', 'claim.songA']);
    // the last of the three cards: by now a clue must be there
    case 2: return limitProblem(draft, t, ['claim.giftT', 'claim.giftA', 'claim.plays']) ?? (hasTwinClue(draft.claim) ? null : { path: null, text: t.errWhere });
    case 3: return limitProblem(draft, t, ['self.place', 'self.age']);
    case 4: return limitProblem(draft, t, ['self.artists', 'self.genres', 'self.songs']);
    case 5: return limitProblem(draft, t, ['alias']) ?? (draft.email.trim() && !EMAIL.test(draft.email.trim()) ? { path: 'email', text: t.errEmail } : !draft.adult || !draft.store ? { path: null, text: t.errConsentOne } : null);
    default: return null;
  }
}
export const stepError = (step: number, draft: Draft, t: Messages): string | null => stepProblem(step, draft, t)?.text ?? null;

/**
 * What stops "Save and start searching" before the last step: the twin's cards must be usable, nothing else. The steps
 * in between are checked too, because the person skipped past them: a field that is too long there must not wait for
 * the server to refuse the whole card. The one-screen way asks for the person's own age as well.
 */
export const quickSaveProblem = (draft: Draft, t: Messages): { path: TextPath | null; text: string } | null =>
  stepProblem(0, draft, t) ?? stepProblem(1, draft, t) ?? stepProblem(LAST_TWIN_STEP, draft, t) ?? limitProblem(draft, t, ['self.age']);
export const quickSaveError = (draft: Draft, t: Messages): string | null => quickSaveProblem(draft, t)?.text ?? null;

/**
 * The typed way, one screen: where the twin lives and the two artists of the connection card, nothing else. A card with
 * only a place matches nobody and a card with only one artist cannot be told from thousands, so all three are asked, and
 * the field that is missing or wrong is named, so the screen can say which one to look at.
 */
export function typedProblem(draft: Draft, t: Messages): Problem | null {
  const c = draft.claim;
  const long = limitProblem(draft, t, ['claim.place', 'claim.a1', 'claim.a2']);
  if (long) return long;
  if (!tidyPlace(said(c.place))) return { path: 'claim.place', text: t.errTypePlace };
  if (!said(c.a1) || !said(c.a2)) return { path: said(c.a1) ? 'claim.a2' : 'claim.a1', text: t.errTypeArtists };
  // The matcher folds case, accents and a leading "the": two spellings of one artist are one artist, whatever the server accepts.
  if (norm(c.a1) === norm(c.a2)) return { path: 'claim.a2', text: t.errTypeSame };
  return null;
}

/** Twins almost always live in different countries (1 of 1,541 confirmed pairs did not), so equal countries deserve a second look. */
export const sameCountry = (draft: Draft): boolean => draft.claim.country !== '' && draft.claim.country === draft.self.country;

// Tropical sun signs: the first day (month * 100 + day) of each sign. Before 20 January it is still Capricorn.
const SIGN_STARTS: readonly (readonly [from: number, sign: Sign])[] = [
  [120, 'aquarius'], [219, 'pisces'], [321, 'aries'], [420, 'taurus'], [521, 'gemini'], [621, 'cancer'],
  [723, 'leo'], [823, 'virgo'], [923, 'libra'], [1023, 'scorpio'], [1122, 'sagittarius'], [1222, 'capricorn'],
];

/** A date typed or picked as "YYYY-MM-DD" that exists on the calendar, or null. */
function parseDate(text: string): { y: number; m: number; d: number } | null {
  const found = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (!found) return null;
  const [y, m, d] = [Number(found[1]), Number(found[2]), Number(found[3])];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? { y, m, d } : null;
}

/**
 * The star sign and the age a birthday gives. Only these two answers leave this function: the date itself is never
 * part of a draft, so it can be neither stored nor sent. The age is null when a card would not accept it.
 */
export function fromBirthday(text: string, today: Date = new Date()): { sign: Sign; age: number | null } | null {
  const date = parseDate(text);
  if (!date) return null;
  const key = date.m * 100 + date.d;
  const sign = SIGN_STARTS.reduce<Sign>((current, [from, next]) => (key >= from ? next : current), 'capricorn');
  const todayKey = (today.getMonth() + 1) * 100 + today.getDate();
  const age = today.getFullYear() - date.y - (todayKey < key ? 1 : 0);
  return { sign, age: age >= 18 && age <= 110 ? age : null };
}

/** Optional steps: as long as nothing is filled in, the button says "Skip". */
export function stepIsEmpty(step: number, draft: Draft): boolean {
  const c = draft.claim, s = draft.self;
  const values = step === 0 ? [c.place, c.country, c.age, c.sign, c.listen, c.jm, c.jy]
    : step === 1 ? [c.a1, c.a2, c.shared, c.genre, c.songT, c.songA] : step === 2 ? [c.giftT, c.giftA, c.plays]
    : step === 3 ? [s.country, s.place, s.age, s.sign, s.listen, s.jm, s.jy] : step === 4 ? [s.artists, s.genres, s.songs] : null;
  return values !== null && values.every((x) => !x.trim());
}
