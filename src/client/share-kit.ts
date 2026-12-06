// The share kit: one post, written for the twin, and the plain links that hand it to the networks where a twin may be
// reading. They are links, not widgets: no script of another site is loaded and nothing is requested from another
// site until the person taps one. The post names what Wrapped said about the twin and ends in the recognition link.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { PUBLIC_INVITE_URL, xIntent } from './invite.ts';
import type { PlaceIndex } from './places.ts';
import { clueRows } from './poster-text.ts';
import type { PosterClaim, PosterRow, PosterTexts } from './poster-text.ts';
import { cluesOfClaim, recognitionLink } from './recognition.ts';

export type ShareTexts = Pick<Messages, 'shareWanted' | 'shareAsk' | 'inviteMsg'> & PosterTexts;
export type FinderTexts = Pick<Messages, 'findersOpen' | 'shareAsk'> & PosterTexts;
export interface Post { text: string; url: string }

export const NETWORKS = ['whatsapp', 'telegram', 'reddit', 'x'] as const;
export type Network = (typeof NETWORKS)[number];
export const NETWORK_NAMES: Record<Network, string> = { whatsapp: 'WhatsApp', telegram: 'Telegram', reddit: 'Reddit', x: 'X' };

/**
 * A post on X is 280 characters: this text, a space, the link (counted as 23), a space and the tag "#AudioTwin" (10).
 * That is 245 + 1 + 23 + 1 + 10, so the longest post lands exactly on the limit. Reddit's title may be longer; one limit serves all.
 * Characters that X counts double (Chinese, Japanese, Korean) could tip it over: the clues are place names and a first artist, which a post in our nine languages rarely writes in them.
 */
export const MAX_TEXT = 245;

/** The country a post for this card is written for: the card's own, or the one its place is in. Null when neither says. */
export function twinCountry(claim: PosterClaim, index: PlaceIndex): string | null {
  if (claim.country) return claim.country;
  // Only a name that is one city: a guess from coordinates could land across a border and write to the wrong country.
  return (claim.place?.label ? index.resolve(claim.place.label)?.cc : null) ?? null;
}

/** "Age: 33". French writes a no-break space before the colon. */
const fact = (row: PosterRow, locale: Locale): string => `${row.label}${locale === 'fr' ? '\u00a0' : ''}: ${row.value}`;

/**
 * The post for a twin card, in the language of `t`. Without any clue on the card it is the plain invitation, which
 * gives a reader nothing to recognise but also nothing to leak. When names run long, the last clues go first: the call
 * to answer must always stay.
 */
export function postFor(t: ShareTexts, locale: Locale, claim: PosterClaim | null | undefined): Post {
  const clues = claim ? cluesOfClaim(claim) : null;
  if (!clues) return { text: t.inviteMsg, url: PUBLIC_INVITE_URL };
  const { rows, hop } = clueRows(clues, t, locale);
  const facts = rows.map((row) => fact(row, locale));
  // The hop ends in a blank (the second artist, which is the secret), written as an ellipsis.
  const items = hop ? [...facts, `${hop} …`] : facts;
  // Blanks collapse, but a no-break space stays: French writes one before "?" and ":" (#106) and a post must keep it.
  const build = (): string => `${t.shareWanted} ${items.join(' · ')} ${t.shareAsk}`.replace(/[^\S\u00a0\u202f]+/g, ' ');
  while (items.length > 0 && [...build()].length > MAX_TEXT) items.pop();
  return { text: build(), url: recognitionLink(clues, locale) };
}

/**
 * The twin's clues as plain text to paste into another finder or a post, in the language of `t`: one line saying what it
 * is, one line per clue, and the recognition link that lets the twin answer. Built from the same clues as the link
 * (`cluesOfClaim`), so it can never carry more: never the second artist, the song or anything about the card's owner.
 * Null when the card carries no clue: there would be nothing to recognise. Made in the browser; nothing is sent.
 */
export function findersText(t: FinderTexts, locale: Locale, claim: PosterClaim | null | undefined): string | null {
  const clues = claim ? cluesOfClaim(claim) : null;
  if (!clues) return null;
  const { rows, hop } = clueRows(clues, t, locale);
  const lines = rows.map((row) => fact(row, locale));
  if (hop) lines.push(`${hop} …`);
  return [t.findersOpen, ...lines, `${t.shareAsk} ${recognitionLink(clues, locale)}`].join('\n');
}

/** Percent-encoded, spaces as %20: the share addresses of chat apps do not all read the "+" of a form. */
const query = (params: Record<string, string>): string => Object.entries(params).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');

/** A prepared post on one network. Opening it sends nothing: the person still has to post. */
export function networkUrl(network: Network, { text, url }: Post): string {
  switch (network) {
    case 'whatsapp': return `https://wa.me/?${query({ text: `${text}\n${url}` })}`;
    case 'telegram': return `https://t.me/share/url?${query({ url, text })}`;
    case 'reddit': return `https://www.reddit.com/submit?${query({ url, title: text })}`;
    case 'x': return xIntent(text, url);
  }
}

/**
 * The plain invitation as links to the four networks, before there is a card: the reader's own words, the public address,
 * and nothing else (no key, no clue of a card, no query string that could count who came from where).
 */
export function invitationLinks(t: ShareTexts, locale: Locale): { network: Network; name: string; href: string; post: Post }[] {
  const post = postFor(t, locale, null);
  return NETWORKS.map((network) => ({ network, name: NETWORK_NAMES[network], href: networkUrl(network, post), post }));
}
