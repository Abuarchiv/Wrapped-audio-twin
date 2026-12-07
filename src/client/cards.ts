// Turning cards and connections into the words shown on screen.
import type { Candidate, Checks, ChatSummary, ClaimCard, Link, MeResponse, Outcome, PublicCard, Song } from '../domain/types.ts';
import { listenName, signName } from '../i18n/labels.ts';
import type { Messages } from '../i18n/index.ts';
import { placeText } from './places.ts';
import type { Stage } from './scenes.ts';
import { same } from '../domain/match.ts';

export const monthName = (month: number, locale: string): string => new Intl.DateTimeFormat(locale, { month: 'long' }).format(new Date(2020, month - 1, 1));
const songText = (song: Song | { title: string; artist: string | null }): string => (song.artist ? `${song.title} – ${song.artist}` : song.title);

/** One line of a comparison: what the field is called, what the card says, and how it fits. */
export interface FactRow { label: string; value: string; outcome: Outcome }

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
  const place = placeText(card.place, card.country, locale);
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

/**
 * One line before the evidence of a connection: how many of the clues it shows fit, how many differ, and which card
 * describes which person. The clues that cannot be checked are not counted (the short way in asks nothing about the person), and
 * without one that can there is no line.
 */
export function clueSummary(link: Link, ownClaim: ClaimCard, t: Messages, locale: string): string | null {
  const rows = linkRows(link, ownClaim, t, locale).filter((row) => row.outcome !== 'unknown');
  if (rows.length === 0) return null;
  const differ = rows.filter((row) => row.outcome === 'disagree').length;
  return `${t.clues.fit(rows.length - differ, rows.length, differ)} ${t.clues[link.kind]}`;
}

export const outcomeText = (t: Messages, outcome: Outcome): string => ({ agree: t.agree, near: t.near, disagree: t.disagree, unknown: t.unknownCheck })[outcome];

/** 1: found, not yet decided by both. 2: both confirmed. 3: connected, the chat is open. */
export const stageOf = (link: Link): Exclude<Stage, 0> => (link.connected ? 3 : link.me.confirm === 1 && link.them.confirm === 1 ? 2 : 1);
/** What waits at home: twins not answered yet, hellos to answer, and unread messages in any chat. */
export const attention = (me: Pick<MeResponse, 'status' | 'chats' | 'people'>): number =>
  me.status.links.reduce((n, l) => n + (!l.connected && l.me.confirm === null ? 1 : 0), me.people.hi) + (me.status.candidates?.length ?? 0) + me.chats.reduce((n, c) => n + c.unread, 0);
/** Up to two initials of the name, or the first letter of the first top artist. */
export function initialsOf(alias: string | null, artists: readonly string[]): string {
  const words = (alias ?? '').trim().split(/\s+/).filter(Boolean);
  const letters = words.length ? words.slice(0, 2).map((w) => [...w][0] ?? '') : [[...(artists[0] ?? '?')][0] ?? '?'];
  return letters.join('').toLocaleUpperCase();
}
/** What the Twin tab says waits: twins not answered yet, and possible twins while no twin is connected (the page hides them then). */
export const twinWaiting = (status: Pick<MeResponse['status'], 'links' | 'candidates'>): number =>
  status.links.filter((l) => l.me.confirm == null).length + (status.links.some((l) => l.connected) ? 0 : status.candidates?.length ?? 0);
export const titleOf = (link: Link, t: Messages): string => (link.connected ? t.foundTitle : { mutual: t.mutualTitle, inbound: t.inboundTitle, outbound: t.outboundTitle }[link.kind]);
export const introOf = (link: Link, t: Messages): string => (link.connected ? t.foundText : { mutual: t.mutualText, inbound: t.inboundText, outbound: t.outboundText }[link.kind]);
/**
 * What a person who said yes but is not open to being contacted yet is told. "You have both confirmed" is only true when the
 * other side has: a possible twin who named the song is a yes from one side, and the card's owner has heard nothing. Nor does
 * the chat open "as soon as the twin says yes" while this person is not open on their own side: both conditions are named.
 */
export const yesWithoutChatText = (link: Link, t: Messages): string => (link.them.confirm === 1 ? t.waitShare : t.waitYesFirst);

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
/**
 * Beyond this the number would claim more than the evidence can carry: the chances behind the bits are assumptions,
 * not values fitted to real pairs (docs/architecture.md), so "1 in 6.7 billion" was precision nobody had.
 */
const ODDS_CAP = 1e6;
/** The odds as a short number in the reader's language, e.g. "34 thousand". Beyond a million: "1 million+". */
export const oddsText = (odds: number, locale: string): string =>
  new Intl.NumberFormat(locale, { notation: 'compact', compactDisplay: 'long', maximumSignificantDigits: 2 }).format(Math.max(2, Math.min(odds, ODDS_CAP))) + (odds > ODDS_CAP ? '+' : '');

/** A chat with someone who said hi back, shaped like a connected link so the "It's mutual" story can tell it. */
export const personLink = (c: Pick<ChatSummary, 'pair' | 'alias' | 'shared'>): Link => ({
  pair: c.pair, kind: 'mutual', aboutMe: null, myCard: null, contradictions: 0, me: { confirm: 1, share: true }, them: { confirm: 1, open: true },
  connected: true, bits: 0, alias: c.alias, together: c.shared,
});

/**
 * The offers of one page in the two kinds they come in: a card whose connection card is the person's own (the hidden
 * artist answers) and a card that only describes them (the gifted song answers). They are told apart on the page,
 * because "could this be your twin?" over a card that is not the twin's own is the one thing the second kind must not say.
 */
export const candidateGroups = (candidates: readonly Candidate[]): { artist: Candidate[]; song: Candidate[] } => ({
  artist: candidates.filter((c) => c.ask !== 'song'),
  song: candidates.filter((c) => c.ask === 'song'),
});

/** The heading of a page that carries offers: it says "twin" only when no offer on the page is of the second kind. */
export const candidatesTitle = (candidates: readonly Candidate[], t: Pick<Messages, 'candTitle' | 'candOneTitle'>): string =>
  (candidates.some((c) => c.ask === 'song') ? t.candOneTitle : t.candTitle);
