// The public invitation: what a person shares so that their twin finds the site. It is built without a key, a query
// string or anything from a card, so sharing it can never give a search away.
/** Invitations always point at the public site, also when they are created on a preview or a local build. */
export const PUBLIC_HOST = 'wrappedaudiotwin.com';

/**
 * The invitation names no language: a twin lives in another country, so the site opens in the language of
 * whoever receives the link, not of whoever sent it.
 */
export const PUBLIC_INVITE_URL = `https://${PUBLIC_HOST}/#/add`;

export interface Invitation { text: string; url: string; poster: File | null }

/**
 * Shares the invitation with the system's share sheet. Returns the text to copy instead where sharing is
 * unavailable or failed, and null when it was shared or the person cancelled.
 */
export async function shareInvitation({ text, url, poster }: Invitation): Promise<string | null> {
  try {
    if (poster && navigator.canShare?.({ files: [poster] })) { await navigator.share({ files: [poster], text: `${text} ${url}` }); return null; }
    if (typeof navigator.share === 'function') { await navigator.share({ text, url }); return null; }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null; // cancelled means cancelled
  }
  return `${text} ${url}`;
}

/** A prepared post on X: the searchable text, the public link and the tag people use for it. Nothing is sent until the person posts. */
export const xIntent = (text: string, url: string): string => `https://x.com/intent/post?${new URLSearchParams({ text, url, hashtags: 'AudioTwin' })}`;
