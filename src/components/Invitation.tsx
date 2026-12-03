import { useState } from 'react';
import { publicInviteUrl, shareInvitation } from '../client/invite.ts';
import { POSTER_FILE } from '../client/poster.ts';
import type { ClaimCard } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import { PosterPreview, usePosterOffer } from './PosterPreview.tsx';

interface InvitationProps {
  /** The search poster, once it has been drawn. `undefined`: this place offers no poster. */
  poster?: { blob: Blob; url: string } | null;
  /**
   * The card's claim (what Wrapped showed about the twin). Given, the invitation draws the poster itself, offers the
   * choice to put the twin's clues on it and shows the picture; `poster` is then ignored.
   */
  claim?: ClaimCard;
}

/** Inviting the twin: a public link (and picture). Neither carries the private key or anything about the owner; the picture may describe the twin. */
export function Invitation({ poster: given, claim }: InvitationProps) {
  const { t, locale } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const offer = usePosterOffer(claim);
  const poster = claim ? offer.poster : given;
  const url = publicInviteUrl(locale);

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
    <div>
      <h2 id="inv">{t.invite}</h2><p className="quiet">{t.inviteText}</p>
      <div className="row">
        <button type="button" className="btn-line" data-invite onClick={() => void share()}>{t.shareBtn}</button>
        <button type="button" className="btn-line" data-copy={url} onClick={() => void copy(url)}>{t.copyInvite}</button>
        {poster !== undefined && <button type="button" className="btn-line" data-poster disabled={!poster} onClick={savePoster}>{t.savePoster}</button>}
      </div>
      <p className="status-live" aria-live="polite">{status}</p>
      {claim && <PosterPreview poster={offer.poster} clues={offer.clues} onClues={offer.setClues} />}
    </div>
  );
}
