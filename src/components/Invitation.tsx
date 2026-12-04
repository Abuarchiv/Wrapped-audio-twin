import { useState } from 'react';
import { PUBLIC_INVITE_URL, shareInvitation } from '../client/invite.ts';
import { POSTER_FILE } from '../client/poster.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import type { DrawnPoster } from './PosterPreview.tsx';

interface InvitationProps {
  /** The search poster, once it has been drawn. `undefined`: this place offers no poster. */
  poster?: DrawnPoster | null;
  /** Only the buttons, with posting the card as the main one: the card above already says what it is. */
  bare?: boolean;
}

/** Inviting the twin: a public link (and picture). Neither carries the private key or anything about the owner; the picture may describe the twin. */
export function Invitation({ poster, bare = false }: InvitationProps) {
  const { t } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const url = PUBLIC_INVITE_URL;

  const share = async (): Promise<void> => {
    const file = poster ? new File([poster.blob], POSTER_FILE, { type: 'image/jpeg' }) : null;
    const toCopy = await shareInvitation({ text: t.inviteMsg, url, poster: file });
    if (toCopy) await copy(toCopy);
  };
  const savePoster = (): void => {
    if (!poster) return;
    const a = document.createElement('a');
    a.href = poster.url;
    a.download = POSTER_FILE;
    a.click();
  };
  return (
    <div className="invite">
      {!bare && <><h2 id="inv">{t.invite}</h2><p className="quiet">{t.inviteText}</p></>}
      <div className="row">
        <button type="button" className="btn" data-invite onClick={() => void share()}>{bare ? t.postCard : t.shareBtn}</button>
        {!bare && <button type="button" className="btn-line" data-copy={url} onClick={() => void copy(url)}>{t.copyInvite}</button>}
        {poster !== undefined && <button type="button" className="btn-line" data-poster disabled={!poster} onClick={savePoster}>{t.savePoster}</button>}
      </div>
      <p className="status-live" aria-live="polite">{status}</p>
    </div>
  );
}
