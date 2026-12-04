import { useEffect, useMemo, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { POSTER_SIZE, makePoster } from '../client/poster.ts';
import { hasClues, posterClues } from '../client/poster-text.ts';
import type { PosterClaim } from '../client/poster-text.ts';
import type { Locale } from '../domain/locales.ts';
import { useApp } from './app-context.ts';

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
}

const PREF_KEY = 'wat.posterClues';
const readPref = (): boolean => {
  // The card is made to be posted so the twin recognises it: the clue side is up unless its owner turned it down.
  try { return localStorage.getItem(PREF_KEY) !== 'off'; } catch { return true; }
};
type Side = 'plain' | 'story';
interface Sides { claim: PosterClaim | null; locale: Locale; plain: DrawnPoster | null; story: DrawnPoster | null }

/**
 * The search poster is drawn in the browser, as a card with two sides: one that is the same for everyone, and one
 * with the twin's clues, which is turned up only after the owner opts in. Both are drawn again when the language or
 * the claim changes. `null` draws the one side that is the same for everyone; `undefined` draws nothing.
 */
export function usePosterOffer(claim: PosterClaim | null | undefined): PosterOffer {
  const { t, locale } = useApp();
  const [wanted, setWanted] = useState(readPref);
  const [sides, setSides] = useState<Sides | null>(null);
  const setClues = (on: boolean): void => {
    setWanted(on);
    try { localStorage.setItem(PREF_KEY, on ? 'on' : 'off'); } catch { /* the choice just does not stick */ }
  };
  const flippable = useMemo(() => claim != null && hasClues(posterClues(claim, t, locale)), [claim, t, locale]);
  useEffect(() => {
    if (claim === undefined) return;
    let live = true;
    const urls: string[] = [];
    const draw = async (): Promise<void> => {
      // The side that is turned up first; the other one follows once the page has settled, because each drawing
      // holds a WebGL context of its own and keeps a slow device busy for a moment.
      const order: Side[] = !flippable ? ['plain'] : readPref() ? ['story', 'plain'] : ['plain', 'story'];
      for (const side of order) {
        if (side !== order[0]) await new Promise((resolve) => setTimeout(resolve, 1400));
        if (!live) return;
        const blob = await makePoster(t, { claim: side === 'story' ? claim : null, locale });
        if (!live) return;
        if (!blob) continue;
        const url = URL.createObjectURL(blob);
        urls.push(url);
        setSides((before) => ({ ...(before && before.claim === claim && before.locale === locale ? before : { claim, locale, plain: null, story: null }), [side]: { blob, url } }));
      }
    };
    draw().catch(() => { /* no picture, the public link still works */ });
    return () => { live = false; urls.forEach((url) => URL.revokeObjectURL(url)); };
  }, [t, locale, claim, flippable]);
  const current = sides && sides.claim === claim && sides.locale === locale ? sides : null;
  const clues = wanted && flippable, plain = current?.plain ?? null, story = current?.story ?? null;
  return { poster: clues ? story : plain, plain, story, clues, setClues, flippable };
}

/**
 * The poster as a card in the hand: it leans toward the pointer, light runs over it, and a tap turns it over to the
 * side with the twin's clues, as the artist cards of Wrapped turn. The switch below does the same for the keyboard.
 */
export function PosterCard({ offer, bare = false }: { offer: PosterOffer; /** Only the card: a tap still turns it, the switch and its note stay away. */ bare?: boolean }) {
  const { t, stage } = useApp();
  const { plain, story, clues, setClues, flippable } = offer;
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
      <div className={clues ? 'pcard flipped' : 'pcard'} data-flippable={flippable || undefined} onPointerMove={lean} onPointerLeave={rest} onClick={turn}>
        <div className="pcard-in">
          {/* Pictures generated in the browser (blob URLs): nothing for the image optimiser to do. The side turned up is "the poster". */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="pface" id={clues ? undefined : 'poster'} alt={t.posterAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!plain} src={plain?.url} />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {flippable && <img className="pface back" id={clues ? 'poster' : undefined} alt={t.storyAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!story} src={story?.url} />}
        </div>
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
