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

/** The poster as a PNG: browsers only let images of this type onto the clipboard. */
const asPng = async (jpeg: Blob): Promise<Blob> => {
  const bitmap = await createImageBitmap(jpeg);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')?.drawImage(bitmap, 0, 0);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob((png) => (png ? resolve(png) : reject(new Error('no png'))), 'image/png'));
};

/**
 * Puts the poster image (and the invitation text next to it) on the clipboard, for a desktop without a share sheet.
 * False where the browser cannot copy images, so the caller can offer the file instead.
 */
export async function copyPosterImage(poster: Blob, text: string): Promise<boolean> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) return false;
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'image/png': asPng(poster), // a promise: the copy keeps the click's permission while the picture is converted
      'text/plain': new Blob([text], { type: 'text/plain' }),
    })]);
    return true;
  } catch { return false; }
}
