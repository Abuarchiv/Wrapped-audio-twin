import { useMemo, useState } from 'react';
import { copyPosterImage, shareInvitation } from '../client/invite.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { POSTER_FILE } from '../client/poster.ts';
import { NETWORKS, NETWORK_NAMES, networkUrl, postFor } from '../client/share-kit.ts';
import { LOCALE_NAMES } from '../domain/locales.ts';
import { useApp } from './app-context.ts';
import { useCopy, useTwinTexts } from './hooks.ts';
import type { DrawnPoster } from './PosterPreview.tsx';

interface InvitationProps {
  /** The search poster, once it has been drawn. `undefined`: this place offers no poster. */
  poster?: DrawnPoster | null;
  /** Only the buttons, with posting the card as the main one: the card above already says what it is. */
  bare?: boolean;
  /** The twin's side of the card. What Wrapped showed about the twin goes into the post, so the twin can recognise themselves. */
  claim?: PosterClaim;
}

/**
 * Inviting the twin: a post written for where the twin lives, with a link that asks them "Is this you?", and plain links
 * to the networks that post can go to. Nothing in it carries the private key or anything about the owner; it says
 * only what Wrapped already printed on the twin's card.
 */
export function Invitation({ poster, bare = false, claim }: InvitationProps) {
  const { t, locale } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  // The twin lives in another country: the words are theirs, whatever the sender reads.
  const twin = useTwinTexts(claim?.country);
  const post = useMemo(() => postFor(twin.t, twin.locale, claim), [twin.t, twin.locale, claim]);
  const { text, url } = post;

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
        {poster !== undefined && <button type="button" className="btn-line" data-poster disabled={!poster} onClick={savePoster}>{t.savePoster}</button>}
      </div>
      {/* Plain links: no script of another site and no request to it until a tap. */}
      <div className="row nets" data-nets>
        {NETWORKS.map((network) => (
          <a key={network} className="btn-line" data-net={network} href={networkUrl(network, post)} target="_blank" rel="noopener noreferrer" aria-label={t.shareOn(NETWORK_NAMES[network])}>{NETWORK_NAMES[network]}</a>
        ))}
        <button type="button" className="btn-line" data-copy={url} onClick={() => void copy(`${text} ${url}`)}>{t.copyPost}</button>
      </div>
      <p className="hint" data-share-note>
        {twin.locale !== locale && <span data-share-lang>{t.shareLangNote(LOCALE_NAMES[twin.locale])}</span>}
        <span>{t.shareAdvice}</span>
      </p>
      <p className="status-live" aria-live="polite">{status}</p>
    </div>
  );
}
