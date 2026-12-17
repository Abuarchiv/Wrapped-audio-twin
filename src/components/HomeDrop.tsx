import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { go } from '../client/hash-route.ts';
import { handOverScreenshots } from '../client/pending-scan.ts';
import { warmScan } from '../client/warm-scan.ts';
import { useApp } from './app-context.ts';
import { HomeFaq } from './HomeFaq.tsx';
import { HomeStory } from './HomeStory.tsx';
import { PressMention } from './PressMention.tsx';
import { prefersReducedMotion } from './hooks.ts';

/**
 * The home page is one task: drop the Wrapped twin screenshots (or pick them) and the form opens with the card read.
 * People arrive from Wrapped and know what an Audio Twin is, so nothing here explains it.
 */
export function HomeDrop({ tries }: { tries: number }) {
  const { t, locale, stage, setNewCardStep } = useApp();
  const [over, setOver] = useState(false);
  const [note, setNote] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const depth = useRef(0);

  const open = (files: File[]): void => {
    if (!handOverScreenshots(files)) { setNote(t.dropNoImage); return; }
    setNewCardStep(0);
    if (!stage.field.ok || prefersReducedMotion()) return go('#/add');
    // The colour closes over the picture, then the form opens and reads the screenshots.
    stage.field.beat(1);
    stage.field.set({ flood: 1 });
    setTimeout(() => go('#/add'), 420);
  };

  // The whole window takes the drop, not only the visible zone: a phone screenshot dragged in lands anywhere.
  useEffect(() => {
    const hasFiles = (e: DragEvent): boolean => [...(e.dataTransfer?.types ?? [])].includes('Files');
    const enter = (e: DragEvent): void => { if (!hasFiles(e)) return; e.preventDefault(); depth.current++; setOver(true); warmScan(locale); };
    const overDoc = (e: DragEvent): void => { if (hasFiles(e)) e.preventDefault(); };
    const leave = (e: DragEvent): void => { if (!hasFiles(e)) return; depth.current = Math.max(0, depth.current - 1); if (!depth.current) setOver(false); };
    const drop = (e: DragEvent): void => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth.current = 0;
      setOver(false);
      open([...(e.dataTransfer?.files ?? [])]);
    };
    // A screenshot from the clipboard counts as well.
    const paste = (e: ClipboardEvent): void => { const files = [...(e.clipboardData?.files ?? [])]; if (files.length) { e.preventDefault(); open(files); } };
    addEventListener('paste', paste);
    addEventListener('dragenter', enter);
    addEventListener('dragover', overDoc);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('paste', paste);
      removeEventListener('dragenter', enter);
      removeEventListener('dragover', overDoc);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }); // re-bound each render so `open` sees the current texts

  const picked = (e: ChangeEvent<HTMLInputElement>): void => { open([...(e.target.files ?? [])]); e.target.value = ''; };
  // How it works and the questions come after the task, in a section of their own: the drop zone keeps no links.
  return (
    <>
    <section className={over ? 'drop over' : 'drop'} aria-labelledby="drop-title">
      <h1 className="sr" id="drop-title" tabIndex={-1}>{t.homeH1}: {t.dropTitle}</h1>
      <HomeStory over={over} note={note} tries={tries} pick={() => { warmScan(locale); picker.current?.click(); }} />
      <input ref={picker} className="sr" type="file" accept="image/*" multiple tabIndex={-1} aria-hidden="true" onChange={picked} />
    </section>
    <HomeFaq folded />
    <PressMention />
    </>
  );
}
