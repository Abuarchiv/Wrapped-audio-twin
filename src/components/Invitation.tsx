import { useMemo, useState, useSyncExternalStore } from 'react';
import { copyPosterImage, shareInvitation } from '../client/invite.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { POSTER_FILE } from '../client/poster.ts';
import { cluesWanted, subscribeClues } from '../client/poster-pref.ts';
import { languageName } from '../client/places.ts';
import { cluesOfClaim } from '../client/recognition.ts';
import { NETWORKS, NETWORK_NAMES, findersText, networkUrl, postFor } from '../client/share-kit.ts';
import { pagePath } from '../domain/locales.ts';
import { useApp } from './app-context.ts';
import { useCopy, useTwinCountry, useTwinTexts } from './hooks.ts';
import type { DrawnPoster } from './PosterPreview.tsx';

interface InvitationProps {
  /** The search poster, once it has been drawn. `undefined`: this place offers no poster. */
  poster?: DrawnPoster | null;
  /** Only the buttons, with posting the card as the main one: the card above already says what it is. */
  bare?: boolean;
  /** The twin's side of the card. What Wrapped showed about the twin goes into the post, so the twin can recognise themselves. */
  claim?: PosterClaim;
  /** Offer the twin's clues as text for other finders: on "my search" while no twin is connected. */
  finders?: boolean;
}

/**
 * Inviting the twin: a post written for where the twin lives, with a link that asks them "Is this you?", and plain links
 * to the networks that post can go to. Nothing in it carries the private key or the owner's name, place or card; it says
 * only what Wrapped already printed on the twin's card, and only while the switch under the poster lets the clues out:
 * turned off, the text, the four links, the copy and the link are the plain invitation, in the sender's own language.
 */
export function Invitation({ poster, bare = false, claim, finders = false }: InvitationProps) {
  const { t, locale } = useApp();
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  const copyForFinders = useCopy(setStatus, t.findersCopied);
  const country = useTwinCountry(claim);
  // The switch under the poster governs what is posted, not only the picture.
  const cluesOn = useSyncExternalStore(subscribeClues, cluesWanted, () => true);
  const named = useMemo(() => (cluesOn && claim ? { ...claim, country: claim.country ?? country } : null), [cluesOn, claim, country]);
  const onCard = claim != null && cluesOfClaim(claim) !== null;
  const hasClues = onCard && named !== null;
  // The twin lives in another country: the words are theirs, whatever the sender reads.
  const twin = useTwinTexts(country, hasClues);
  const post = useMemo(() => postFor(twin.t, twin.locale, named), [twin.t, twin.locale, named]);
  const { text, url } = post;
  // For other finders the text is in the person's own language: they paste it themselves, on a site they read. Made here, nothing is sent.
  const forFinders = useMemo(() => (finders && hasClues ? findersText(t, locale, named) : null), [finders, hasClues, t, locale, named]);
  // Until the twin's language has arrived the words would be the sender's: a tap now would post them without a note.
  const ready = twin.ready;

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
        <button type="button" className="btn" data-invite disabled={!ready} onClick={() => void share()}>{bare ? t.postCard : t.shareBtn}</button>
        {poster !== undefined && <button type="button" className="btn-line" data-poster disabled={!poster} onClick={savePoster}>{t.savePoster}</button>}
      </div>
      {/* Plain links: no script of another site and no request to it until a tap. */}
      <div className="row nets" data-nets>
        {NETWORKS.map((network) => (
          // No address until the words are final: a link that is already live could be tapped with the wrong language in it.
          <a key={network} className="btn-line" data-net={network} href={ready ? networkUrl(network, post) : undefined} aria-disabled={ready ? undefined : true} role={ready ? undefined : 'link'} target="_blank" rel="noopener noreferrer" aria-label={t.shareOn(NETWORK_NAMES[network])}>{NETWORK_NAMES[network]}</a>
        ))}
        <button type="button" className="btn-line" data-copy={url} disabled={!ready} onClick={() => void copy(`${text} ${url}`)}>{t.copyPost}</button>
        {forFinders && <button type="button" className="btn-line" data-finders-copy onClick={() => void copyForFinders(forFinders)}>{t.findersCopy}</button>}
      </div>
      <p className="hint" data-share-note>
        {twin.failed ? <span data-share-lang="failed">{t.shareLangFailed(languageName(twin.wanted, locale), languageName(twin.locale, locale))}</span>
          : hasClues && twin.locale !== locale && <span data-share-lang>{t.shareLangNote(languageName(twin.locale, locale))}</span>}
        {onCard && !cluesOn ? <span data-share-off>{t.shareCluesOff}</span> : <span>{t.shareAdvice}</span>}
      </p>
      {forFinders && <p className="hint" data-finders-note>{t.findersNote} <a className="textlink" href={pagePath(locale, 'audio-twin-finders-compared')}>{t.standGuide}</a></p>}
      {/* Without a clipboard the text for other finders is shown to copy by hand: its lines must stay lines. */}
      <p className="status-live" aria-live="polite" data-by-hand={forFinders !== null && status === forFinders ? true : undefined}>{status}</p>
    </div>
  );
}
