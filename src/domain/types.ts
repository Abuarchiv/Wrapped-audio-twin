// The data model shared by server and browser: what a card holds, and the shape of every API response.
// Types only (plus two constant lists), so this module is safe to import anywhere.
import type { Locale } from './locales.ts';

export const SIGNS = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'] as const;
export type Sign = (typeof SIGNS)[number];
export const LISTEN_TIMES = ['morning', 'afternoon', 'evening', 'latenight'] as const;
export type ListenTime = (typeof LISTEN_TIMES)[number];

export interface Place { label: string | null; lat: number | null; lon: number | null }
/** A place with coordinates. */
export interface GeoPoint { lat: number; lon: number }
export interface Joined { y: number; m: number | null }
export interface Song { title: string; artist: string | null }

interface Profile {
  country: string | null;
  place: Place | null;
  age: number | null;
  sign: Sign | null;
  listen: ListenTime | null;
  joined: Joined | null;
}
/** What a person says about themselves. */
export interface SelfCard extends Profile { artists: string[]; genres: string[]; songs: Song[] }
/** What Wrapped showed a person about their twin. */
export interface ClaimCard extends Profile {
  link: { artists: string[]; shared: number | null; genre: string | null; song: Song | null };
  gift: { title: string | null; artist: string | null; plays: number | null };
}

/** A validated card as it is stored. */
export interface Entry {
  alias: string | null;
  /** Kept for cards stored before chats existed. Never shown to anyone: people get in touch in the chat. */
  contact: string;
  /** Only for match notifications. Never shown to another person. */
  email: string | null;
  lang: Locale;
  self: SelfCard;
  claim: ClaimCard;
  /** Listed for people like this person, and sees them. Cards stored before this existed have no value: not listed. */
  visible?: boolean;
  /** A few words for the profile. Only people who see the profile see it. */
  bio?: string | null;
  /**
   * "If a card mirrors mine without doubt, say yes for me and open the chat." Off unless the person turned it on. It gives
   * this person's yes to a pair at the moment the pair appears (see `Link.sure`); the chat still needs the other person's
   * yes too.
   */
  advance?: boolean;
  /**
   * The card is or was listed for people like this person. Its owner's facts and taste have then been readable, so a card
   * could have been written from them: such a card never gets this person's yes in advance (see `advance`), now or later.
   */
  listedOnce?: boolean;
}
export interface StoredEntry extends Entry { id: string }

/** How one fact on a card compares with the other person's own data. */
export type Outcome = 'agree' | 'near' | 'disagree' | 'unknown';
export type Checks = Partial<Record<string, Outcome>>;

/** The part of another person's claim that describes the viewer. The place is reduced to its label. */
export interface PublicCard extends Omit<ClaimCard, 'place'> { place: string | null }

export type LinkKind = 'mutual' | 'inbound' | 'outbound';
export interface Link {
  /** Stable id of the two people, `${idA}:${idB}` in sorted order. */
  pair: string;
  kind: LinkKind;
  /** What the other person's Wrapped showed about the viewer, i.e. data about the viewer. */
  aboutMe: { card: PublicCard; checks: Checks } | null;
  /** How well the viewer's own card fits: an outcome per field, never the other person's raw data. */
  myCard: Checks | null;
  contradictions: number;
  me: {
    confirm: 0 | 1 | null;
    share: boolean;
    /** The yes was given by the choice made in advance, not by a tap on this pair. Always set by the server; absent counts as false. */
    early?: boolean;
  };
  /** `open`: the other person said yes and is open to be contacted. */
  them: { confirm: 0 | 1 | null; open: boolean };
  /** Both said yes and both are open to be contacted: the chat is open. */
  connected: boolean;
  /**
   * The strongest class of pair: found in both directions, the two connection cards name the same two artists and
   * nothing contradicts. Only such a pair is said yes to in advance. Never a possible twin, never a one-way pair.
   */
  sure?: boolean;
  /** The evidence for this pair in bits (the stronger direction), rounded to 0.1. */
  bits: number;
  /** Once connected: the other person's name, if they gave one. */
  alias: string | null;
  /** Once connected: artists both put on their own card. Empty before. */
  together: string[];
}
/**
 * A card that might describe the viewer but is not shown as a connection. The viewer sees what that card says about
 * them (data about the viewer) and, for `ask: 'artist'`, the connection artist their own card names too; what is asked is the
 * check question.
 */
export interface Candidate {
  /** Same pair id as for links. */
  pair: string;
  card: Pick<PublicCard, 'country' | 'place' | 'age' | 'sign' | 'listen' | 'joined'>;
  /**
   * What the viewer has to name. `artist`: the other artist of the connection card than `artist`, which the viewer's own
   * card shows when the two twins see one card. `pair`: both artists, in any order, where the viewer's own card names
   * neither, so the offer shows none (see `offeredArtist`). `song`: the song Wrapped gifted from the viewer's own top
   * tracks, for a card whose connection card is not the viewer's own (twins are not necessarily mutual), where only the
   * viewer's own listening can answer.
   */
  ask: 'artist' | 'pair' | 'song';
  /** For `ask: 'artist'`, the artist of the connection card that the viewer's own card names too, in the viewer's spelling; empty otherwise. */
  artist: string;
  /** Only the basics, compared with the viewer's own card. */
  checks: Checks;
}
export interface Status {
  links: Link[];
  /** At most five. */
  candidates: Candidate[];
  search: { hasRareDetail: boolean; entries: number };
}

export type MailState = 'ok' | 'asked' | 'limit' | 'failed' | null;

/** `[longitude, latitude, strength]` of a 5° cell centre that holds at least `MIN_PLACE` cards (src/domain/stand.ts). The strength is always 1: it stays in the answer for readers that expect three numbers. */
export type PulseCell = [number, number, number];
/**
 * The public state of the search, as totals no single card can be read from: cards added in the last day and week,
 * when the newest came, pairs where both said yes, and what the cards name most often (`[name, cards]`, at most five).
 */
export interface Stand {
  day: number; week: number; latest: number | null; twins: number;
  /** How many different countries the cards come from. */
  countries: number;
  /** Country codes. */
  places: [string, number][];
  /** Country codes the twin cards of the last three days name most, each from ten cards on (at most three). An answer cached before this existed has none. */
  wanted: [string, number][];
  artists: [string, number][];
  genres: [string, number][];
  sign: Sign | null; listen: ListenTime | null;
  /** The median age. */
  age: number | null;
}
/** What is new for one person since a time: cards added, and whether several recent ones come from the country their twin lives in (a yes or no, never a number). */
export interface NewsResponse { added: number; inCountry: boolean; country: string | null }
/**
 * How many stored cards describe a twin with the asked country, age (a year either way) and star sign. Nothing else.
 * `null`: fewer than three. One card or two are never told, so that no single card can be read from the answers.
 */
/**
 * The cards that describe a twin like the asker, from ten on: `scope` says which crowd was counted, the narrowest of ten or
 * more: a star sign within three ages, any sign within six ages (`ages` is that band), or the country alone. `count: null`
 * is the same answer for none and for a few.
 */
export type PeekScope = 'sign' | 'age' | 'country';
export type PeekResponse = { count: null } | { count: number; scope: PeekScope; ages: [number, number] | null };
export interface PulseResponse { entries: number; cells: PulseCell[]; mail: boolean; stand: Stand }
/** Artists that at least five cards name, in one spelling, the most named first: what the form suggests while someone types. */
export interface ArtistsResponse { artists: string[] }
export interface CreateEntryResponse { token: string; mail: MailState }
/** `people.hi`: people who said hi to this person and wait for an answer. `unread`: per pair, how many of the twin's messages this person has not read yet. */
/** `rev`: the revision of the cards and verdicts that `entry` and `status` are from (-1: unknown). */
export interface MeResponse { rev: number; entry: Entry; status: Status; mail: 'ok' | 'asked' | null; /** The person asked for the weekly note (it is sent only to a confirmed address). */ weekly: boolean; people: { visible: boolean; total: number; hi: number }; unread: Record<string, number>; chats: ChatSummary[] }
/** What GET /api/me answers when the page names the `rev` it already has: everything but `entry` and `status`, which are the same. */
export type MeUnchanged = Omit<MeResponse, 'entry' | 'status'> & { unchanged: true };
/** One open chat in the message list: with a connected twin or with someone who said hi back. Newest message first. */
export interface ChatSummary {
  pair: string;
  kind: 'twin' | 'person';
  alias: string | null;
  /** A thumbnail, for people only. */
  photo: string | null;
  unread: number;
  /** Up to three artists both have on their own card, for first lines. People only. */
  shared: string[];
  last: { body: string; mine: boolean; at: number } | null;
}
/** One message of the chat between two connected twins, as one of them sees it. */
export interface ChatMessage { id: string; mine: boolean; body: string; at: number; seen: boolean }
/** `open: false` means the pair is not (or no longer) connected; then there are no messages. */
export interface MessagesResponse { messages: ChatMessage[]; open: boolean }
export interface UpdateEntryResponse { ok: true; mail: MailState }
export interface EmailResponse { mail: MailState }
export interface WeeklyResponse { weekly: boolean }
export interface VerdictResponse { status: Status }
/** `correct: false` means the typed artist was not the hidden one. */
export interface CandidateResponse { correct: boolean; status: Status }
export interface MailActionResponse { state: 'ok' | 'stopped' }

/** Stable machine-readable error codes. The browser translates the ones a person can run into. */
/** `conflict`: a request id came again with another card (the browser then names its draft anew). */
export type ErrorCode = 'invalid' | 'too_large' | 'rate_limited' | 'rate_limited_day' | 'unauthorized' | 'mail_link_invalid' | 'link_gone' | 'not_found' | 'unavailable' | 'conflict' | 'internal';
export interface ErrorResponse { error: string; code: ErrorCode }

/**
 * The request body for creating or updating a card, as the browser sends it. Songs are lines of "Title – Artist".
 * Everything is untrusted until `normalizeEntry` has seen it.
 */
export interface EntryInput {
  alias?: string | null;
  contact?: string | null;
  email?: string | null;
  lang?: string;
  consent?: { adult?: boolean; store?: boolean };
  visible?: boolean;
  bio?: string | null;
  advance?: boolean;
  self?: Partial<Omit<SelfCard, 'place' | 'songs'>> & { place?: Partial<Place> | null; songs?: string[] };
  claim?: Partial<Omit<ClaimCard, 'place' | 'link' | 'gift'>> & {
    place?: Partial<Place> | null;
    link?: Partial<ClaimCard['link']>;
    gift?: Partial<ClaimCard['gift']>;
  };
}

/** Why someone is listed for a person. */
export type PeopleReason = 'artists' | 'genres' | 'city' | 'country' | 'age' | 'sign' | 'listen' | 'joined';
export const PEOPLE_FILTERS = ['all', 'music', 'country', 'age', 'sign', 'listen'] as const;
export type PeopleFilter = (typeof PEOPLE_FILTERS)[number];
/** Someone who shares something with the viewer, as the viewer sees them. Never contact, email, songs or coordinates. Two hellos open the same private chat as a twin connection. */
export interface Person {
  /** Same pair id as for links: the handle for "say hi" and "hide". */
  pair: string;
  alias: string | null;
  age: number | null;
  country: string | null;
  place: string | null;
  sign: Sign | null;
  listen: ListenTime | null;
  /** Their top artists, shared ones first, at most five (ten on a profile). */
  artists: string[];
  /** How many of `artists` the viewer shares: they come first. */
  artistsShared: number;
  /** In the viewer's own spelling. */
  sharedArtists: string[];
  sharedGenres: string[];
  /** Strongest first. Empty only for a search hit that shares nothing. */
  reasons: PeopleReason[];
  score: number;
  hi: { me: boolean; them: boolean };
  /** A data URL: the thumbnail in the list, the full image on a profile. */
  photo: string | null;
}
/** One person's profile, as the viewer sees it: everything a list entry has, and more of the card. */
export interface PersonProfile extends Person {
  bio: string | null;
  genres: string[];
  joined: Joined | null;
  /** Their top songs, the ones the viewer has too marked. */
  songs: (Song & { shared: boolean })[];
  /** One's own profile only: the photo is hidden because several people reported it. */
  photoHidden?: boolean;
  /** Kilometres to the viewer, rounded (0: under 10). Never coordinates. */
  distance: number | null;
  /** What their Wrapped showed about their twin, or null when it showed nothing of this. */
  twin: TwinSummary | null;
  /** The viewer's own card could be the one that twin card describes. */
  twinFits: boolean;
}
/**
 * "Who I'm looking for": of the twin card only its first connection artist. The twin's facts and the rest of the connection
 * card stay with the card: next to the person's own facts they would be both halves of a card that mirrors theirs.
 */
export interface TwinSummary { artist: string }
/** `rows`: group the people by the reason they are listed instead of returning one flat page. */
export interface PeopleQuery { by?: PeopleFilter; q?: string; country?: string; offset?: number; rows?: boolean }
/** What a row of people has in common: they said hi, listen to one artist, or share the city, country, age, star sign or listening time. */
export type GroupKind = 'hi' | 'artist' | 'city' | 'country' | 'age' | 'sign' | 'listen';
export interface PeopleGroup { kind: GroupKind; /** The shared artist, in the viewer's spelling, for `artist` rows. */ artist?: string; people: Person[] }
/**
 * `visible: false`: the viewer is not listed, so they get only the count of people they would see.
 * `hi`: people who said hi to the viewer and wait for an answer.
 */
export interface PeopleResponse {
  visible: boolean; total: number; hi: number; people: Person[]; countries: string[];
  /** With `rows` in the query: the people grouped by reason (and `people` is empty). */
  groups?: PeopleGroup[];
  /** Only while the viewer is not listed: up to three people who share artists with them, name, photo and those artists only. */
  teaser?: Person[];
}
export interface VisibleResponse { visible: boolean }
export interface AdvanceResponse { advance: boolean }
