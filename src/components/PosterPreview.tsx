import { useEffect, useState } from 'react';
import { POSTER_SIZE, makePoster } from '../client/poster.ts';
import type { Locale } from '../domain/locales.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import { useApp } from './app-context.ts';

export interface DrawnPoster { blob: Blob; url: string }

const PREF_KEY = 'wat.posterClues';
const readPref = (): boolean => {
  try { return localStorage.getItem(PREF_KEY) === 'on'; } catch { return false; }
};

/**
 * The search poster is drawn in the browser. The twin's clues are included after the owner opts in.
 * It is drawn again when the language, the claim or the choice changes. `poster` is null until it is ready.
 */
export function usePosterOffer(claim: PosterClaim | undefined): { poster: DrawnPoster | null; clues: boolean; setClues(on: boolean): void } {
  const { t, locale } = useApp();
  const [clues, setCluesState] = useState(readPref);
  const [drawn, setDrawn] = useState<{ poster: DrawnPoster; claim: PosterClaim; locale: Locale; clues: boolean } | null>(null);
  const setClues = (on: boolean): void => {
    setCluesState(on);
    try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* the choice just does not stick */ }
  };
  useEffect(() => {
    if (!claim) return;
    let url = '', live = true;
    makePoster(t, { claim: clues ? claim : null, locale }).then((blob) => {
      if (!blob || !live) return;
      url = URL.createObjectURL(blob);
      setDrawn({ poster: { blob, url }, claim, locale, clues });
    }, () => { /* no picture, the public link still works */ });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [t, locale, claim, clues]);
  const poster = drawn && drawn.claim === claim && drawn.locale === locale && drawn.clues === clues ? drawn.poster : null;
  return { poster, clues, setClues };
}

interface PosterPreviewProps {
  poster: DrawnPoster | null;
  clues: boolean;
  onClues(on: boolean): void;
}

/** The opt-in for the twin's clues and the picture itself. */
export function PosterPreview({ poster, clues, onClues }: PosterPreviewProps) {
  const { t } = useApp();
  return (
    <>
      <div className="poster-opt">
        <label className="check"><input type="checkbox" data-poster-clues checked={clues} onChange={(e) => onClues(e.target.checked)} /><span>{t.posterClues}</span></label>
        <p className="hint">{t.posterCluesHint}</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element -- a picture generated in the browser (blob URL): nothing for the image optimiser to do */}
      <img className="poster" id="poster" alt={clues ? t.storyAlt : t.posterAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!poster} src={poster?.url} />
    </>
  );
}
