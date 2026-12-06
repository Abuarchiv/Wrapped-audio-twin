import { useEffect, useRef } from 'react';
import type { FormEvent, RefObject } from 'react';
import type { TextPath } from '../client/draft-fields.ts';
import { useApp } from './app-context.ts';
import { ArtistField, TextField } from './fields.tsx';
import type { FieldBinding } from './fields.tsx';
import { useArtists } from './hooks.ts';

interface TypedProps {
  bind(path: TextPath): FieldBinding;
  /** What the place line says: that the city is not known, or where the twin lives. */
  placeHint: string;
  /** The biggest city the typed name could be, when the name alone does not say which country, and the tap that takes it. */
  placeMean: string | null;
  onPlaceMean(label: string): void;
  /** What a screen reader is told when the check of the place has something to say ("Did you mean Paris, France?", "not known"). Empty while there is nothing. */
  placeNote: string;
  /** Changes when a save was held back for the "did you mean" tap: the cursor goes there. */
  meanFocus: number;
  /** The cities the place field suggests. */
  cities: readonly string[];
  onPlaceBlur(): void;
  /** Why the last save was refused, and the field it names, if one. */
  error: string;
  errorPath: TextPath | null;
  busy: boolean;
  onSave(e: FormEvent): void;
  onBack(): void;
  object: RefObject<HTMLDivElement | null>;
  titleRef: RefObject<HTMLHeadingElement | null>;
}

/**
 * The typed way in, on one screen: where the twin lives and the two artists of the connection card. That is all a card
 * needs to be found; everything else is asked after saving, one piece at a time (`Surer`). The twin's colour, the
 * labels of the card itself ("You hop from … to …"), and one button that also is the consent it names.
 */
export function Typed({ bind, placeHint, placeMean, onPlaceMean, placeNote, meanFocus, cities, onPlaceBlur, error, errorPath, busy, onSave, onBack, object, titleRef }: TypedProps) {
  const { t } = useApp();
  const known = useArtists();
  const invalid = (path: TextPath): boolean => errorPath === path;
  const mean = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (meanFocus) mean.current?.focus(); }, [meanFocus]);
  return (
    <section className="flow typed" aria-labelledby="flow-title" data-who="twin">
      <div className="duo" aria-hidden="true" ref={object} />
      <div className="step">
        <h1 className="title" id="flow-title" tabIndex={-1} ref={titleRef}>{t.tTitle}</h1>
        <p className="quiet">{t.tText}</p>
      </div>
      <form className="form" noValidate data-typed onSubmit={onSave}>
        <TextField
          {...bind('claim.place')} label={t.twinPlace} wide optional={false} hint={placeHint}
          input={{ list: 'cities', onBlur: onPlaceBlur, ...(invalid('claim.place') ? { 'aria-invalid': true } : {}) }}
        />
        {/* The check runs when the field is left, so what it finds appears where the cursor no longer is: a polite line that was
            there before it changes is what tells someone who does not see the page (the tap and the hint are for the eyes). */}
        <span className="sr" role="status" data-place-note>{placeNote}</span>
        {placeMean && <button type="button" ref={mean} className="textlink did-mean wide" data-place-mean onClick={() => onPlaceMean(placeMean)}>{t.didMean(placeMean)}</button>}
        <ArtistField {...bind('claim.a1')} label={t.linkFrom} srLabel={t.linkFromWho} known={known} invalid={invalid('claim.a1')} />
        <ArtistField {...bind('claim.a2')} label={t.linkTo} srLabel={t.linkToWho} known={known} invalid={invalid('claim.a2')} />
        <p className="hint wide">{t.qConsent} <a className="textlink" href="#/privacy">{t.privacyLink}</a></p>
        <p className="error" role="alert">{error}</p>
        <div className="flow-nav">
          <button type="button" className="btn-line" data-back onClick={onBack}>{t.back}</button>
          <div className="go"><button className="btn" type="submit" data-typed-save disabled={busy}>{busy ? t.saving : t.qGo}</button></div>
        </div>
      </form>
      <datalist id="cities">{cities.map((label) => <option key={label} value={label} />)}</datalist>
    </section>
  );
}
