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
  /** How to reach the person once both agreed. Empty when none was given yet: it is needed before contact can open. */
  contact: string;
  /** Only for match notifications. Never shown to another person. */
  email: string | null;
  lang: Locale;
  self: SelfCard;
  claim: ClaimCard;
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
  me: { confirm: 0 | 1 | null; share: boolean };
  /** `open`: the other person said yes and is open to be contacted. */
  them: { confirm: 0 | 1 | null; open: boolean };
  /** Both said yes and both are open to be contacted: the chat is open. */
  connected: boolean;
  /** The evidence for this pair in bits (the stronger direction), rounded to 0.1. */
  bits: number;
  /** Once connected: the other person's name, if they gave one. */
  alias: string | null;
  /** Once connected: artists both put on their own card. Empty before. */
  together: string[];
  /** Only once both are connected and the other person gave a contact detail. */
  contact: { alias: string | null; contact: string } | null;
}
/**
 * A card that might describe the viewer but is not shown as a connection. The viewer sees what that card says about
 * them (data about the viewer) and its first connection artist; the second one is the check question.
 */
export interface Candidate {
  /** Same pair id as for links. */
  pair: string;
  card: Pick<PublicCard, 'country' | 'place' | 'age' | 'sign' | 'listen' | 'joined'>;
  /** The first artist of the connection card. */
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

/** `[longitude, latitude, strength]` of a 5° cell centre. */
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
  artists: [string, number][];
  genres: [string, number][];
  sign: Sign | null; listen: ListenTime | null;
  /** The median age. */
  age: number | null;
}
export interface PulseResponse { entries: number; cells: PulseCell[]; mail: boolean; stand: Stand }
export interface CreateEntryResponse { token: string; mail: MailState }
/** `unread`: per pair, how many of the twin's messages this person has not read yet. */
export interface MeResponse { entry: Entry; status: Status; mail: 'ok' | 'asked' | null; unread: Record<string, number> }
/** One message of the chat between two connected twins, as one of them sees it. */
export interface ChatMessage { id: string; mine: boolean; body: string; at: number; seen: boolean }
/** `open: false` means the pair is not (or no longer) connected; then there are no messages. */
export interface MessagesResponse { messages: ChatMessage[]; open: boolean }
export interface UpdateEntryResponse { ok: true; mail: MailState }
export interface EmailResponse { mail: MailState }
export interface VerdictResponse { status: Status }
/** `correct: false` means the typed artist was not the hidden one. */
export interface CandidateResponse { correct: boolean; status: Status }
export interface MailActionResponse { state: 'ok' | 'stopped' }

/** Stable machine-readable error codes. The browser translates the ones a person can run into. */
export type ErrorCode = 'invalid' | 'too_large' | 'rate_limited' | 'unauthorized' | 'mail_link_invalid' | 'link_gone' | 'not_found' | 'unavailable' | 'internal';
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
  self?: Partial<Omit<SelfCard, 'place' | 'songs'>> & { place?: Partial<Place> | null; songs?: string[] };
  claim?: Partial<Omit<ClaimCard, 'place' | 'link' | 'gift'>> & {
    place?: Partial<Place> | null;
    link?: Partial<ClaimCard['link']>;
    gift?: Partial<ClaimCard['gift']>;
  };
}
