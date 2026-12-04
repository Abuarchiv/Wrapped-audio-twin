import { useEffect, useMemo, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { POSTER_SIZE, makePoster } from '../client/poster.ts';
import { hasClues, posterClues } from '../client/poster-text.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import type { Locale } from '../domain/locales.ts';
import { useApp } from './app-context.ts';
import { useTwinTexts } from './hooks.ts';

export interface DrawnPoster { blob: Blob; url: string }
export interface PosterOffer {
  /** The side that is turned up, once it has been drawn. */
  poster: DrawnPoster | null;
  plain: DrawnPoster | null;
  story: DrawnPoster | null;
  /** The side with the twin's clues is turned up. */
  clues: boolean;
  setClues(on: boolean): void;
  /** The claim carries clues, so the card has a second side. */
  flippable: boolean;
  /** Gives the card its next look; `drawing` while that one is on its way. */
  shuffle(): void;
  drawing: boolean;
}

const PREF_KEY = 'wat.posterClues', LOOK_KEY = 'wat.posterLook';
const readLook = (): number => {
  try { return Number(localStorage.getItem(LOOK_KEY)) || 0; } catch { return 0; }
};
const readPref = (): boolean => {
  // The card is made to be posted so the twin recognises it: the clue side is up unless its owner turned it down.
  try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; }
};
type Side = 'plain' | 'story';
interface Sides { claim: PosterClaim | null; locale: Locale; look: number; plain: DrawnPoster | null; story: DrawnPoster | null }

/**
 * The search poster is drawn in the browser, as a card with two sides: one that is the same for everyone, and one
 * with the twin's clues, which is turned up only after the owner opts in. Both are drawn again when the language or
 * the claim changes. `null` draws the one side that is the same for everyone; `undefined` draws nothing.
 * The words on it are in the language of the twin's country (English where it has none of ours), not of whoever
 * sends it: a twin reads the card that was written for them.
 */
export function usePosterOffer(claim: PosterClaim | null | undefined): PosterOffer {
  const { t, locale, ready } = useTwinTexts(claim?.country);
  const [wanted, setWanted] = useState(readPref);
  const [sides, setSides] = useState<Sides | null>(null);
  const [look, setLook] = useState(readLook);
  const shuffle = (): void => {
    setLook(look + 1);
    try { localStorage.setItem(LOOK_KEY, String(look + 1)); } catch { /* the look just does not stick */ }
  };
  const setClues = (on: boolean): void => {
    setWanted(on);
    try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* the choice just does not stick */ }
  };
  const flippable = useMemo(() => claim != null && hasClues(posterClues(claim, t, locale)), [claim, t, locale]);
  useEffect(() => {
    if (claim === undefined || !ready) return;
    let live = true;
    const urls: string[] = [];
    const draw = async (): Promise<void> => {
      // The side that is turned up first; the other one follows once the page has settled, because each drawing
      // holds a WebGL context of its own and keeps a slow device busy for a moment.
      const order: Side[] = !flippable ? ['plain'] : readPref() ? ['story', 'plain'] : ['plain', 'story'];
      for (const side of order) {
        if (side !== order[0]) await new Promise((resolve) => setTimeout(resolve, 1400));
        if (!live) return;
        const blob = await makePoster(t, { claim: side === 'story' ? claim : null, locale, look });
        if (!live) return;
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setSides((before) => ({ ...(before && before.claim === claim && before.locale === locale && before.look === look ? before : { claim, locale, look, plain: null, story: null }), [side]: { blob, url } }));
      }
    };
    draw().catch(() => { /* no picture, the public link still works */ });
    return () => { live = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [t, locale, ready, claim, flippable, look]);
  // A card in its old look stays up until the new one is drawn: an empty frame in between would look like a fault.
  const current = sides && sides.claim === claim && sides.locale === locale ? sides : null;
  const clues = wanted && flippable, plain = current?.plain ?? null, story = current?.story ?? null;
  return { poster: clues ? story : plain, plain, story, clues, setClues, flippable, shuffle, drawing: current !== null && current.look !== look };
}

/**
 * The poster as a card in the hand: it leans toward the pointer, light runs over it, and a tap turns it over to the
 * side with the twin's clues, as the artist cards of Wrapped turn. The switch below does the same for the keyboard.
 */
export function PosterCard({ offer, bare = false }: { offer: PosterOffer; /** Only the card: a tap still turns it, the switch and its note stay away. */ bare?: boolean }) {
  const { t, stage } = useApp();
  const { plain, story, clues, setClues, flippable, shuffle, drawing } = offer;
  const lean = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const el = e.currentTarget, box = el.getBoundingClientRect();
    el.style.setProperty('--px', ((e.clientX - box.left) / box.width).toFixed(3));
    el.style.setProperty('--py', ((e.clientY - box.top) / box.height).toFixed(3));
  };
  const rest = (e: ReactPointerEvent<HTMLDivElement>): void => { e.currentTarget.style.removeProperty('--px'); e.currentTarget.style.removeProperty('--py'); };
  const turn = (): void => {
    if (!flippable) return;
    setClues(!clues);
    stage.field.beat(0.7);
    navigator.vibrate?.(8);
  };
  return (
    <div className="pcard-wrap">
      <div className={`pcard${clues ? ' flipped' : ''}${drawing ? ' drawing' : ''}`} data-flippable={flippable || undefined} onPointerMove={lean} onPointerLeave={rest} onClick={turn}>
        <div className="pcard-in">
          {/* Pictures generated in the browser (blob URLs): nothing for the image optimiser to do. The side turned up is "the poster". */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pface" id={clues ? undefined : 'poster'} alt={t.posterAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!plain} src={plain?.url} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {flippable && <img className="pface back" id={clues ? 'poster' : undefined} alt={t.storyAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!story} src={story?.url} />}
        </div>
        {/* Not part of the card that turns: it stays put at the corner, and a tap on it must not turn the card. */}
        {(plain || story) && (
          <button
            type="button" className={drawing ? 'plook busy' : 'plook'} data-poster-look aria-label={t.posterLook} title={t.posterLook} disabled={drawing}
            onClick={(e) => { e.stopPropagation(); shuffle(); stage.field.beat(0.9); navigator.vibrate?.(8); }}
          >
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 1.5Q12 12 19 12Q12 12 12 22.5Q12 12 5 12Q12 12 12 1.5Z" fill="currentColor" /><path d="M19.5 2.5Q19.5 6 22 6Q19.5 6 19.5 9.5Q19.5 6 17 6Q19.5 6 19.5 2.5Z" fill="currentColor" /></svg>
          </button>
        )}
      </div>
      {flippable && !bare && (
        <div className="poster-opt">
          <button type="button" className="choice" role="switch" aria-checked={clues} data-poster-clues onClick={turn}>{t.posterClues}</button>
          <p className="hint">{t.posterCluesHint}</p>
        </div>
      )}
    </div>
  );
}
