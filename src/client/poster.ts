// The search poster: a picture to share, so that the twin can come across the search.
// It is the same for everyone: no place, no clue from a card and nothing identifying ends up in its pixels.
import type { Messages } from '../i18n/index.ts';
import { createField } from './field.ts';
import { PUBLIC_HOST } from './invite.ts';

const W = 1080, H = 1350;
export const POSTER_SIZE = { width: W, height: H } as const;
export const POSTER_FILE = 'wrapped-audio-twin.jpg';

interface TextStyle { weight?: number; wide?: boolean; color?: string; lineHeight?: number; maxWidth?: number }

/** Renders the poster, or null where the 2D canvas is unavailable. Without WebGL2 a plain glow stands in for the globe. */
export async function makePoster(t: Pick<Messages, 'posterTitle' | 'posterCall'>): Promise<Blob | null> {
  const scene = document.createElement('canvas');
  scene.width = W;
  scene.height = H;
  const field = createField(scene, { still: true });
  if (field.ok) {
    await field.loaded;
    // Like a picture from Wrapped: the globe in a calm opening, colour flowing around it. The geometry is fixed.
    field.set({ gx: W / 2, gy: 690, gr: 206, halo: 1, lon: 10, lat: 30, aS: 0, ox: W / 2, oy: 690, orx: 470, ory: 590, lw: 330, snap: true });
    field.frame(0);
  }
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H;
  const g = out.getContext('2d');
  if (!g) { field.destroy(); return null; }
  if (field.ok) {
    g.drawImage(scene, 0, 0);
  } else {
    g.fillStyle = '#0b0e08';
    g.fillRect(0, 0, W, H);
    const glow = g.createRadialGradient(W / 2 - 85, 635, 15, W / 2, 690, 325);
    glow.addColorStop(0, '#e8fd77'); glow.addColorStop(0.39, '#5e9825'); glow.addColorStop(0.62, '#263918'); glow.addColorStop(1, '#0b0e08');
    g.fillStyle = glow;
    g.fillRect(0, 365, W, 650);
  }
  field.destroy();
  await document.fonts.load('800 64px Anybody');

  /** Draws centred, wrapped text. */
  const text = (str: string, y: number, size: number, { weight = 800, wide = true, color = '#d2f66a', lineHeight = 1.14, maxWidth = W - 330 }: TextStyle = {}): void => {
    g.font = `${weight} ${size}px Anybody, sans-serif`;
    if ('fontStretch' in g) g.fontStretch = wide ? 'extra-expanded' : 'normal';
    g.fillStyle = color;
    g.textAlign = 'center';
    const rows = [''];
    for (const word of str.split(' ')) {
      const current = rows[rows.length - 1] ?? '', test = current ? `${current} ${word}` : word;
      if (g.measureText(test).width > maxWidth && current) rows.push(word); else rows[rows.length - 1] = test;
    }
    rows.forEach((row, i) => g.fillText(row, W / 2, y + i * size * lineHeight));
  };
  text(t.posterTitle, 275, 62, { maxWidth: 680 });
  text(t.posterCall, 1085, 37, { weight: 700, wide: false, color: '#eef2e2', maxWidth: 650 });
  text(PUBLIC_HOST, 1215, 34, { maxWidth: 640 });
  return new Promise((resolve) => out.toBlob(resolve, 'image/jpeg', 0.92)); // JPEG: the grain makes a PNG almost 3 MB
}
