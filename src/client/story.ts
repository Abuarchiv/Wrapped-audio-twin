// A match as a short story to tap through, as in Wrapped: one sentence per picture, with the scene telling along.
// It plays once per pair and stage; after that only via "Watch again".
import type { Entry, Link, Place, PulseCell } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { linkRows, sharedMusic, stageOf, titleOf } from './cards.ts';
import type { FactRow, Music } from './cards.ts';
import type { FieldTarget, LonLat } from './field.ts';
import { mid } from './scenes.ts';
import type { Shots } from './scenes.ts';

export interface Slide {
  title: string;
  text?: string;
  facts?: FactRow[];
  scene: FieldTarget;
  /** Label of the button on the last slide. Slides without it advance by themselves. */
  last?: string;
  /** Pictures that carry more than a sentence: the decision to connect, the mutual yes, and the shared music. */
  kind?: 'connect' | 'mutual' | 'shared';
  music?: Music;
}

const SEEN_KEY = 'wat.story';
type Seen = Record<string, number>;
function seen(): Seen {
  try { return JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Seen; } catch { return {}; }
}
// Per card, in case one device knows several.
const storyId = (key: string | null, link: Link): string => `${(key ?? '').slice(0, 8)}|${link.pair}`;

/** Stage 1: a new match that has not been decided yet. Stage 3: contact is open. */
export function storyDue(key: string | null, link: Link): boolean {
  const shown = seen()[storyId(key, link)] ?? 0;
  return stageOf(link) === 3 ? shown < 3 : link.me.confirm == null && shown < 1;
}
export function markStorySeen(key: string | null, link: Link): void {
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ ...seen(), [storyId(key, link)]: stageOf(link) === 3 ? 3 : 1 })); } catch { /* it simply plays again */ }
}

const geo = (place: Place | null): LonLat | null => (place?.lat != null && place.lon != null ? [place.lon, place.lat] : null);
export const entryCoords = (entry: Entry): { twin: LonLat | null; self: LonLat | null } => ({ twin: geo(entry.claim.place), self: geo(entry.self.place) });

/** `shared`: the music to show when it is not the twin's (people who said hi to each other). */
export function storySlides(link: Link, entry: Entry, s: Shots, pulse: readonly PulseCell[], t: Messages, locale: string, shared?: Music): Slide[] {
  const { W, H } = s;
  const { twin: a, self: b } = entryCoords(entry);
  const focus = (a && b ? mid(a, b) : a ?? b) ?? [10, 40];
  const cy = H * (s.m ? 0.3 : 0.33);
  const cr = Math.min(W * 0.14, H * 0.1, 84);
  const cells = (sep: number, heat: number): FieldTarget => ({ cx: W / 2, cy, cr, cshow: 1, sep, twin: 1, heat, warm: heat });
  const gr = Math.min(W * 0.3, H * 0.19);
  const port = (o: FieldTarget): FieldTarget => ({ gx: W / 2, gy: cy, gr, halo: 1, ...s.open(W / 2, cy + gr * 0.4, gr * (s.m ? 2.7 : 3.4), gr * 3), a: a ?? [0, 0], b: b ?? [0, 0], ...o });
  const far = (o: FieldTarget): FieldTarget => ({ ...s.horizon(s.m ? 0.9 : 0.86), ...s.tight, lon: focus[0], lat: focus[1], ...o });
  // Next to the list of facts the cells move up.
  const small: FieldTarget = { cy: H * (s.m ? 0.2 : 0.29), cr: cr * (s.m ? 0.6 : 0.72) };

  if (stageOf(link) === 3) {
    const music = shared ?? sharedMusic(entry, link);
    const hasMusic = music.artists.length > 0 || music.song !== null;
    // The two avatars stand in for the cells here: the scene keeps only the warm globe and the colour.
    const mutual: Slide = { kind: 'mutual', title: t.cn.mutual, text: t.cn.mutualText, scene: far({ warm: 1 }) };
    return hasMusic
      ? [mutual, { kind: 'shared', title: t.cn.music, music, scene: { ...far({ warm: 1 }), ...s.open(W / 2, H / 2, W * (s.m ? 0.9 : 0.6), H * 0.7) }, last: t.cn.hi }]
      : [{ ...mutual, last: t.cn.hi }];
  }
  const label = entry.claim.place?.label;
  const slides: (Slide | null)[] = [
    { title: t.y1a, text: t.y1b, scene: far({ spin: 6, pts: pulse }) },
    { title: link.aboutMe ? t.y2a : t.y2c, text: link.aboutMe ? t.y2b : t.y2d, scene: port({ lon: (b ?? focus)[0], lat: (b ?? focus)[1] - 4, bS: b ? 1 : 0 }) },
    link.myCard && a && label ? { title: t.y3, text: label, scene: port({ lon: focus[0], lat: focus[1] - 4, aS: 1, bS: b ? 1 : 0, arc: b ? 1 : 0 }) } : null,
    { title: link.aboutMe ? t.y4in : t.y4out, facts: linkRows(link, entry.claim, t, locale).slice(0, s.m ? 5 : 6), scene: { ...far({ warm: 0.15 }), ...cells(1.5, 0.15), ...small } },
    // The last picture asks: connect? It says so when the twin has already said yes.
    { kind: 'connect', title: link.them.open ? t.cn.title : titleOf(link, t), text: link.them.open ? t.cn.text : t.cn.first, scene: far({ warm: 0.5 }), last: t.cn.not },
  ];
  return slides.filter((slide): slide is Slide => slide !== null);
}
