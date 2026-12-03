import type { Messages } from '../i18n/index.ts';

/** First letter of a name, or a sign that stands for "not known yet". */
const initial = (name: string | null | undefined, unknown: string): string => [...(name?.trim() ?? '')][0]?.toUpperCase() ?? unknown;

/**
 * You and your twin as two avatars in colour rings, each with where they stand. A tick pops in once someone is open
 * to be contacted. Only names, never photos.
 */
export function TwinPair({ t, me, twin, meOpen, twinOpen, small = false }: { t: Messages; me: string | null; twin: string | null; meOpen: boolean; twinOpen: boolean; small?: boolean }) {
  return (
    <div className={small ? 'twin-pair small' : 'twin-pair'}>
      <figure className={meOpen ? 'av on' : 'av'}>
        <span className="ring" aria-hidden="true"><span className="face">{initial(me, '★')}</span>{meOpen && <span className="tick" />}</span>
        <figcaption><b>{t.you}</b><span>{meOpen ? `✓ ${t.cn.open}` : t.cn.waitingYou}</span></figcaption>
      </figure>
      <figure className={twinOpen ? 'av b on' : 'av b'}>
        <span className="ring" aria-hidden="true"><span className="face">{initial(twin, meOpen && twinOpen ? '♪' : '?')}</span>{twinOpen && <span className="tick" />}</span>
        <figcaption><b>{twin || t.twin}</b><span>{twinOpen ? `✓ ${t.cn.open}` : t.cn.notYet}</span></figcaption>
      </figure>
    </div>
  );
}
