// The invitation at the end of every guide: a person who has read a guide but has no card yet can still pass the site
// on, and a pair forms only if both hear of it. Plain links (nothing of another site is loaded until a tap), the
// reader's own words, the public address and no query string.
import { invitationLinks } from '../../client/share-kit.ts';
import type { Locale } from '../../domain/locales.ts';
import { MESSAGES } from '../../i18n/index.ts';

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

export function shareEnd(locale: Locale): string {
  const t = MESSAGES[locale];
  const links = invitationLinks(t, locale).map(({ network, name, href }) =>
    `<a class="btn-line" data-net="${network}" href="${esc(href)}" target="_blank" rel="noopener noreferrer" aria-label="${esc(t.shareOn(name))}">${esc(name)}</a>`);
  // A paragraph, not a subheading: the guides' headings are their questions, and a reader who skims by headings should not meet the invitation among them.
  return `<aside class="invite" data-share-end aria-label="${esc(t.front.share.say)}"><p class="invite-say">${esc(t.front.share.say)}</p><p class="quiet">${esc(t.front.share.sub)}</p><div class="row nets" data-nets>${links.join('')}</div></aside>`;
}
