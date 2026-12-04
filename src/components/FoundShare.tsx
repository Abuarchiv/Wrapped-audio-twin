import { useEffect, useState } from 'react';
import { coincidence, oddsText, sharedMusic } from '../client/cards.ts';
import { FOUND_FILE, makeFoundPoster } from '../client/poster.ts';
import { PUBLIC_HOST } from '../client/invite.ts';
import type { Entry, Link } from '../domain/types.ts';
import { useApp } from './app-context.ts';

/**
 * "Share this moment": the found picture, drawn ahead of time (share sheets need the tap itself, not a tap a second
 * ago), then handed to the system's share sheet, or saved where there is none.
 */
export function FoundShare({ link, entry, total, quiet = false }: { link: Link; entry: Entry; total: number; quiet?: boolean }) {
  const { t, locale } = useApp();
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState('');
  // Drawn again only when what is on the picture changes, not on every look at the server.
  const what = JSON.stringify([sharedMusic(entry, link), t.cn.odds(oddsText(coincidence(link.bits, total), locale))]);
  useEffect(() => {
    let live = true;
    const [music, odds] = JSON.parse(what) as [ReturnType<typeof sharedMusic>, string];
    makeFoundPoster(t, music, odds, locale).then((blob) => {
      if (live && blob) setFile(new File([blob], FOUND_FILE, { type: 'image/jpeg' }));
    }, () => { /* no picture: the button stays hidden */ });
    return () => { live = false; };
  }, [t, locale, what]);
  if (!file) return null;

  const share = async (): Promise<void> => {
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${t.found.title} ${PUBLIC_HOST}` }); return; }
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return; // closed the share sheet
    }
    const url = URL.createObjectURL(file), a = document.createElement('a');
    a.href = url; a.download = FOUND_FILE; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setStatus(t.found.saved);
  };
  return (
    <div className="found-share">
      <button type="button" className={quiet ? 'textlink' : 'btn-line'} data-share-found onClick={() => void share()}>{t.found.share}</button>
      <p className="hint">{t.found.hint}</p>
      <p className="status-live" aria-live="polite">{status}</p>
    </div>
  );
}
