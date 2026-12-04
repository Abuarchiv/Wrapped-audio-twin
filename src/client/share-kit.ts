// The share kit: one post, written for the twin, and the plain links that hand it to the networks where a twin may be
// reading. They are links, not widgets: no script of another site is loaded and nothing is requested from another
// site until the person taps one. The post names what Wrapped said about the twin and ends in the recognition link.
import type { Locale } from '../domain/locales.ts';
import type { Messages } from '../i18n/index.ts';
import { PUBLIC_INVITE_URL, xIntent } from './invite.ts';
import { clueRows } from './poster-text.ts';
import type { PosterClaim, PosterTexts } from './poster-text.ts';
import { cluesOfClaim, recognitionLink } from './recognition.ts';

export type ShareTexts = Pick<Messages, 'shareWanted' | 'shareAsk' | 'inviteMsg'> & PosterTexts;
export interface Post { text: string; url: string }

export const NETWORKS = ['whatsapp', 'telegram', 'reddit', 'x'] as const;
export type Network = (typeof NETWORKS)[number];
export const NETWORK_NAMES: Record<Network, string> = { whatsapp: 'WhatsApp', telegram: 'Telegram', reddit: 'Reddit', x: 'X' };

/** A post on X is 280 characters with its link (counted as 23) and the tag. Reddit's title may be longer; one limit serves all. */
const MAX_TEXT = 245;

/**
 * The post for a twin card, in the language of `t`. Without any clue on the card it is the plain invitation, which
 * gives a reader nothing to recognise but also nothing to leak. When names run long, the last clues go first: the call
 * to answer must always stay.
 */
export function postFor(t: ShareTexts, locale: Locale, claim: PosterClaim | null | undefined): Post {
  const clues = claim ? cluesOfClaim(claim) : null;
  if (!clues) return { text: t.inviteMsg, url: PUBLIC_INVITE_URL };
  const { rows, hop } = clueRows(clues, t, locale);
  const facts = rows.map((row) => `${row.label}: ${row.value}`);
  // The hop ends in a blank (the second artist, which is the secret), written as an ellipsis.
  const items = hop ? [...facts, `${hop} …`] : facts;
  const build = (): string => `${t.shareWanted} ${items.join(' · ')} ${t.shareAsk}`.replace(/\s+/g, ' ');
  while (items.length > 0 && [...build()].length > MAX_TEXT) items.pop();
  return { text: build(), url: recognitionLink(clues) };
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
