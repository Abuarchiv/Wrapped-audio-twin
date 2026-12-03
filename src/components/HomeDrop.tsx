import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { go } from '../client/hash-route.ts';
import { handOverScreenshots } from '../client/pending-scan.ts';
import { HOME_SHOTS } from '../client/scenes.ts';
import { useApp } from './app-context.ts';
import { prefersReducedMotion } from './hooks.ts';

// Only the very first picture after loading the page opens out of the colour.
let opened = false;

/**
 * The home page is one task: drop the Wrapped twin screenshots (or pick them) and the form opens with the card read.
 * People arrive from Wrapped and know what an Audio Twin is, so nothing here explains it.
 */
export function HomeDrop() {
  const { t, locale, stage, layout, setNewCardStep } = useApp();
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const depth = useRef(0);

  // The opening in the colour is the drop zone; while files hover over the page it widens.
  useEffect(() => {
    const target = HOME_SHOTS.intro(stage.shots(), 0.5);
    if (!opened) {
      opened = true;
      stage.show({ ...target, orx: 20, ory: 20 }, { snap: true });
    }
    stage.show({ ...target, spin: 2.4 });
  }, [stage, layout]);
  useEffect(() => {
    const s = stage.shots(), base = HOME_SHOTS.intro(s, 0.5);
    stage.field.set({ orx: (base.orx ?? 0) * (over ? 1.18 : 1), ory: (base.ory ?? 0) * (over ? 1.35 : 1) });
  }, [over, stage]);

  const open = (files: File[]): void => {
    if (!handOverScreenshots(files)) { setNote(t.dropNoImage); return; }
    setNewCardStep(0);
    if (!stage.field.ok || prefersReducedMotion()) return go('#/add');
    // The colour closes over the picture, then the form opens and reads the screenshots.
    stage.field.set({ orx: 0, ory: 0 });
    setTimeout(() => go('#/add'), 420);
  };

  // The whole window takes the drop, not only the visible zone: a phone screenshot dragged in lands anywhere.
  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const enter = (e: DragEvent): void => { if (!hasFiles(e)) return; e.preventDefault(); depth.current++; setOver(true); };
    const overDoc = (e: DragEvent): void => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent): void => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const drop = (e: DragEvent): void => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      open([...(e.dataTransfer?.files ?? [])]);
    };
    addEventListener('dragenter', enter);
    addEventListener('dragover', overDoc);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragenter', enter);
      removeEventListener('dragover', overDoc);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }); // re-bound each render so `open` sees the current texts

  const picked = (e: ChangeEvent<HTMLInputElement>): void => { open([...(e.target.files ?? [])]); e.target.value = ''; };

  return (
    <section className={`drop${over ? ' over' : ''}`} aria-labelledby="drop-title">
      <h1 className="say" id="drop-title">{over ? t.dropRelease : t.dropTitle}</h1>
      <ul className="drop-screens" aria-label={t.dropScreens}>
        {t.dropScreenNames.map((name) => <li key={name}><span aria-hidden="true" />{name}</li>)}
      </ul>
      <div className="go">
        <button type="button" className="btn" onClick={() => picker.current?.click()}>{t.dropPick}</button>
        <input ref={picker} className="sr" type="file" accept="image/*" multiple tabIndex={-1} aria-hidden="true" onChange={picked} />
        <a className="textlink" href="#/add" data-go>{t.dropType}</a>
      </div>
      <p className="drop-note" role="status">{note || t.dropPromise}</p>
      <a className="textlink drop-back" href="#/key">{t.haveKey}</a>
      <p className="drop-note">
        <Link className="textlink" href="/audio-twin-card-checklist/" locale={locale}>{t.cardHelp}</Link>
        {' · '}<Link className="textlink" href="/audio-twin-not-showing/" locale={locale}>{t.missingTwinHelp}</Link>
        {' · '}<Link className="textlink" href="/contact-audio-twin/" locale={locale}>{t.contactGuide}</Link>
        {' · '}<Link className="textlink" href="/audio-twin-match/" locale={locale}>{t.matchGuide}</Link>
        {' · '}<Link className="textlink" href="/spotify-wrapped-2026/" locale={locale}>Spotify Wrapped 2026</Link>
        {' · '}<a className="textlink" href="#/compare">{t.cmpNav}</a>
      </p>
    </section>
  );
}
