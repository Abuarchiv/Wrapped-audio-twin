import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../client/api.ts';
import { farApart, farPlaces } from '../client/distance.ts';
import { PUBLIC_INVITE_URL, copyPosterImage, shareInvitation } from '../client/invite.ts';
import { FAR_FILE, POSTER_SIZE, makeFarPoster } from '../client/poster.ts';
import type { Entry } from '../domain/types.ts';
import { useApp } from './app-context.ts';

interface Drawn { blob: Blob; url: string }

/**
 * "How far away does your twin live?": a picture to post that does not need the twin, drawn on this device from the two
 * places on the card. The distance is rounded; the places are on the picture only when the person turns that on. The
 * picture is drawn when they ask for it, so a visit to "my search" does not pay for it.
 */
export function FarShare({ entry }: { entry: Entry }) {
  const { t, locale } = useApp();
  const far = useMemo(() => farApart(entry), [entry]);
  const places = useMemo(() => farPlaces(entry, locale), [entry, locale]);
  const [made, setMade] = useState(false);
  const [named, setNamed] = useState(false);
  const [drawn, setDrawn] = useState<Drawn | null>(null);
  const [status, setStatus] = useState('');
  // One bare event name when someone makes the picture, to see whether it is used: nothing about the card or the places goes with it.
  const counted = useRef(false);
  const km = far ? new Intl.NumberFormat(locale).format(far.km) : '';
  const rough = far?.rough ?? false, withPlaces = named && places ? places : null;
  useEffect(() => {
    if (!made || !km) return;
    let live = true;
    let url: string | null = null;
    makeFarPoster(t, { km, rough }, withPlaces, locale).then((blob) => {
      if (!live || !blob) return;
      url = URL.createObjectURL(blob);
      setDrawn({ blob, url });
      if (!counted.current) { counted.current = true; void api.count('far').catch(() => { /* a counter that is down must not touch the page */ }); }
    }, () => { /* no picture: the button stays where it was */ });
    return () => { live = false; if (url) URL.revokeObjectURL(url); };
  }, [made, t, locale, km, rough, withPlaces]);
  if (!far) return null;

  const text = `${t.farPoster(km, rough)} ${t.farCall}`;
  const save = (): void => {
    if (!drawn) return;
    const a = document.createElement('a');
    a.href = drawn.url;
    a.download = FAR_FILE;
    a.click();
    setStatus(t.posterSaved);
  };
  const share = async (): Promise<void> => {
    if (!drawn) return;
    const file = new File([drawn.blob], FAR_FILE, { type: 'image/jpeg' });
    const toCopy = await shareInvitation({ text, url: PUBLIC_INVITE_URL, poster: file });
    if (!toCopy) return;
    if (await copyPosterImage(drawn.blob, toCopy)) { setStatus(t.posterCopied); return; }
    save();
  };
  return (
    <section className="panel sheet far" aria-labelledby="far-title" data-far>
      <h2 id="far-title">{t.farTitle}</h2>
      <p className="quiet" data-far-text>{t.farText(km, rough)}</p>
      {!made ? (
        <div className="row"><button type="button" className="btn-line" data-far-make onClick={() => setMade(true)}>{t.farMake}</button></div>
      ) : (
        <>
          <div className="pcard-wrap">
            <div className={drawn ? 'pcard' : 'pcard drawing'}>
              <div className="pcard-in">
                {/* A picture generated in the browser (a blob URL): nothing for the image optimiser to do. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img className="pface" alt={t.farAlt} width={POSTER_SIZE.width} height={POSTER_SIZE.height} hidden={!drawn} src={drawn?.url} data-far-picture />
              </div>
            </div>
          </div>
          {places && <label className="check"><input type="checkbox" data-far-places checked={named} onChange={(e) => setNamed(e.target.checked)} /><span>{t.farPlaces}</span></label>}
          <div className="row">
            <button type="button" className="btn" data-far-share disabled={!drawn} onClick={() => void share()}>{t.farShare}</button>
            <button type="button" className="btn-line" data-far-save disabled={!drawn} onClick={save}>{t.savePoster}</button>
          </div>
          <p className="status-live" aria-live="polite">{status}</p>
        </>
      )}
    </section>
  );
}
