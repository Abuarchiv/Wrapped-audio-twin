// Turning cards and connections into the words shown on screen.
import { LISTEN_TIMES, SIGNS } from '../domain/types.ts';
import type { Checks, ChatSummary, ClaimCard, Link, MeResponse, Outcome, PublicCard, Song } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { LOCALES } from '../domain/locales.ts';
import { regionName } from './places.ts';
import type { Stage } from './scenes.ts';
import { same } from '../domain/match.ts';

export const monthName = (month: number, locale: string): string => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2020, month - 1, 1));
const songText = (song: Song | { title: string; artist: string | null }): string => (song.artist ? `${song.title} – ${song.artist}` : song.title);
const signName = (t: Messages, sign: string): string => t.signs[(SIGNS as readonly string[]).indexOf(sign)] ?? sign;
const listenName = (t: Messages, time: string): string => t.listens[(LISTEN_TIMES as readonly string[]).indexOf(time)] ?? time;

/** One line of a comparison: what the field is called, what the card says, and how it fits. */
export interface FactRow { label: string; value: string; outcome: Outcome }

/**
 * A place as the reader says it: the card keeps the country in the words of whoever put it in ("La Paz, Bolivien"),
 * so a country it names is put in the reader's language. Anything else after the last comma (a state) stays.
 */
export function placeIn(place: string, country: string, locale: string): string {
  const cut = place.lastIndexOf(',');
  if (cut < 0) return `${place}, ${regionName(country, locale)}`;
  const tail = place.slice(cut + 1).trim().toLowerCase();
  const names = new Set([country.toLowerCase(), ...LOCALES.map((l) => regionName(country, l).toLowerCase())]);
  return names.has(tail) ? `${place.slice(0, cut)}, ${regionName(country, locale)}` : place;
}

/** The facts of a card, each with the outcome of comparing it. Only fields the card actually carries. */
export function factRows(card: PublicCard, checks: Checks | null, t: Messages, locale: string): FactRow[] {
  // A fact can be checked twice: against the other person's own data, and against their connection card. Agreement on
  // either counts; otherwise the first check that could be made.
  const outcome = (...keys: string[]): Outcome => {
    const found = keys.map((key) => checks?.[key]).filter((o): o is Outcome => o != null && o !== 'unknown');
    return found.includes('agree') ? 'agree' : found[0] ?? 'unknown';
  };
  const rows: FactRow[] = [];
  const add = (label: string, value: string | number, ...keys: string[]): void => { rows.push({ label, value: String(value), outcome: outcome(...keys) }); };
  const place = card.place ? (card.country ? placeIn(card.place, card.country, locale) : card.place) : card.country ? regionName(card.country, locale) : null;
  if (place) rows.push({ label: t.f.place, value: place, outcome: checks?.place ?? checks?.country ?? 'unknown' });
  if (card.age != null) add(t.f.age, card.age, 'age');
  if (card.sign) add(t.f.sign, signName(t, card.sign), 'sign');
  if (card.listen) add(t.f.listen, listenName(t, card.listen), 'listen');
  if (card.joined) add(t.f.joined, `${card.joined.m ? `${monthName(card.joined.m, locale)} ` : ''}${card.joined.y}`, 'joined');
  card.link.artists.forEach((artist, i) => add(i === 0 ? t.f.linkArtist0 : t.f.linkArtist1, artist, `linkArtist${i}`, 'cardPair', 'cardArtist'));
  if (card.link.genre) add(t.f.linkGenre, card.link.genre, 'linkGenre', 'cardGenre');
  if (card.link.song) add(t.f.linkSong, songText(card.link.song), 'linkSong', 'cardSong');
  if (card.gift.title) add(t.f.giftSong, songText({ title: card.gift.title, artist: card.gift.artist }), 'giftSong');
  return rows;
}

/** The rows for a connection: what the other card says about the viewer, or how the viewer's own card fits. */
export function linkRows(link: Link, ownClaim: ClaimCard, t: Messages, locale: string): FactRow[] {
  return link.aboutMe
    ? factRows(link.aboutMe.card, link.aboutMe.checks, t, locale)
    : factRows({ ...ownClaim, place: ownClaim.place?.label ?? null }, link.myCard, t, locale);
}

export const outcomeText = (t: Messages, outcome: Outcome): string => ({ agree: t.agree, near: t.near, disagree: t.disagree, unknown: t.unknownCheck })[outcome];

/** 1: found, not yet decided by both. 2: both confirmed. 3: connected, the chat is open. */
export const stageOf = (link: Link): Exclude<Stage, 0> => (link.connected ? 3 : link.me.confirm === 1 && link.them.confirm === 1 ? 2 : 1);
/** What waits at home: twins not answered yet, hellos to answer, and unread messages in any chat. */
export const attention = (me: Pick<MeResponse, 'status' | 'chats' | 'people'>): number =>
  me.status.links.reduce((n, l) => n + (!l.connected && l.me.confirm === null ? 1 : 0), me.people.hi) + (me.status.candidates?.length ?? 0) + me.chats.reduce((n, c) => n + c.unread, 0);
export const titleOf = (link: Link, t: Messages): string => (link.connected ? t.foundTitle : { mutual: t.mutualTitle, inbound: t.inboundTitle, outbound: t.outboundTitle }[link.kind]);
export const introOf = (link: Link, t: Messages): string => (link.connected ? t.foundText : { mutual: t.mutualText, inbound: t.inboundText, outbound: t.outboundText }[link.kind]);

/** The music two connected twins share: what their connection cards named, and what both put on their own card. */
export interface Music { artists: string[]; song: Song | null; genre: string | null }
export function sharedMusic(entry: { claim: ClaimCard }, link: Link): Music {
  const theirs = link.aboutMe?.card.link;
  const artists: string[] = [];
  for (const a of [...entry.claim.link.artists, ...(theirs?.artists ?? []), ...link.together]) if (!artists.some((b) => same(a, b))) artists.push(a);
  return { artists: artists.slice(0, 6), song: entry.claim.link.song ?? theirs?.song ?? null, genre: entry.claim.link.genre ?? theirs?.genre ?? null };
}

/** How unlikely it is that this pair is a coincidence among `n` cards: the evidence as odds, "1 in …". */
export const coincidence = (bits: number, n: number): number => 2 ** bits / Math.max(n, 2);
/** The odds as a short number in the reader's language, e.g. "4.2 million". Beyond a trillion: "1 trillion+". */
export const oddsText = (odds: number, locale: string): string =>
  new Intl.NumberFormat(locale, { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 2 }).format(Math.max(2, Math.min(odds, 1e12))) + (odds > 1e12 ? '+' : '');

/** A chat with someone who said hi back, shaped like a connected link so the "It's mutual" story can tell it. */
export const personLink = (c: Pick<ChatSummary, 'pair' | 'alias' | 'shared'>): Link => ({
  pair: c.pair, kind: 'mutual', aboutMe: null, myCard: null, contradictions: 0, me: { confirm: 1, share: true }, them: { confirm: 1, open: true },
  connected: true, bits: 0, alias: c.alias, together: c.shared,
});
