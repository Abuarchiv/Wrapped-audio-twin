import { useState } from 'react';
import { PUBLIC_INVITE_URL, copyPosterImage, shareInvitation, xIntent } from '../client/invite.ts';
import { posterClues } from '../client/poster-text.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { POSTER_FILE } from '../client/poster.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import type { DrawnPoster } from './PosterPreview.tsx';

interface InvitationProps {
  /** The search poster, once it has been drawn. `undefined`: this place offers no poster. */
  poster?: DrawnPoster | null;
  /** Only the buttons, with posting the card as the main one: the card above already says what it is. */
  bare?: boolean;
  /** The twin's side of the card. Its place goes into the text: a twin who reads their own city recognises themselves. */
  claim?: PosterClaim;
}

/** Inviting the twin: a public link (and picture). Neither carries the private key or anything about the owner; the picture may describe the twin. */
export function Invitation({ poster, bare = false, claim }: InvitationProps) {
  const { t, locale } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const url = PUBLIC_INVITE_URL;
  const place = claim ? posterClues(claim, t, locale).rows.find((r) => r.label === t.twinPlace)?.value : undefined;
  const text = place ? t.inviteFrom(place) : t.inviteMsg;

  const share = async (): Promise<void> => {
    const file = poster ? new File([poster.blob], POSTER_FILE, { type: 'image/jpeg' }) : null;
    const toCopy = await shareInvitation({ text, url, poster: file });
    if (!toCopy) return;
    // No share sheet (a desktop): the picture is what gets posted, so it goes on the clipboard with the text, or into a file.
    if (poster && await copyPosterImage(poster.blob, toCopy)) { setStatus(t.posterCopied); return; }
    if (poster) { savePoster(); await navigator.clipboard?.writeText(toCopy).catch(() => { /* the file is the point */ }); return; }
    await copy(toCopy);
  };
  function savePoster(): void {
    if (!poster) return;
    const a = document.createElement('a');
    a.href = poster.url;
    a.download = POSTER_FILE;
    a.click();
    setStatus(t.posterSaved);
  }
  return (
    <div className="invite">
      {!bare && <><h2 id="inv">{t.invite}</h2><p className="quiet">{t.inviteText}</p></>}
      <div className="row">
        <button type="button" className="btn" data-invite onClick={() => void share()}>{bare ? t.postCard : t.shareBtn}</button>
        {!bare && <button type="button" className="btn-line" data-copy={url} onClick={() => void copy(url)}>{t.copyInvite}</button>}
        <a className="btn-line" data-post-x href={xIntent(text, url)} target="_blank" rel="noopener noreferrer">{t.postX}</a>
        {poster !== undefined && <button type="button" className="btn-line" data-poster disabled={!poster} onClick={savePoster}>{t.savePoster}</button>}
      </div>
      <p className="status-live" aria-live="polite">{status}</p>
    </div>
  );
}
