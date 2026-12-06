// A match as a short story to tap through, as in Wrapped: one sentence per picture, with the scene telling along.
// It plays once per pair and stage; after that only via "Watch again".
import type { Entry, Link } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { clueSummary, linkRows, sharedMusic, stageOf, titleOf } from './cards.ts';
import type { FactRow, Music } from './cards.ts';
import type { FieldTarget } from './field.ts';
import { storyScene } from './scenes.ts';
import type { Shots, Story } from './scenes.ts';

export interface Slide {
  title: string;
  text?: string;
  /** One line under the text: how many clues fit (see `clueSummary`). Only on the picture the story starts with. */
  summary?: string;
  facts?: FactRow[];
  /** The colour this picture speaks in. */
  story: Story;
  scene: FieldTarget;
  /** Label of the button on the last slide. Slides without it advance by themselves. */
  last?: string;
  /** Pictures that carry more than a sentence: the decision to connect, the mutual yes, the shared music, and the place the twin's card points to. */
  kind?: 'connect' | 'mutual' | 'shared' | 'place';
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

/** `shared`: the music to show when it is not the twin's (people who said hi to each other). */
export function storySlides(link: Link, entry: Entry, s: Shots, t: Messages, locale: string, shared?: Music): Slide[] {
  const slide = (story: Story, cells: Parameters<typeof storyScene>[2], rest: Omit<Slide, 'story' | 'scene'>): Slide => ({ ...rest, story, scene: storyScene(s, story, cells) });
  if (stageOf(link) === 3) {
    const music = shared ?? sharedMusic(entry, link);
    const hasMusic = music.artists.length > 0 || music.song !== null;
    // The two avatars stand in for the bodies here: they meet in the middle of the rings.
    const mutual = slide('match', 'none', { kind: 'mutual', title: t.cn.mutual, text: t.cn.mutualText });
    return hasMusic ? [mutual, slide('match', 'none', { kind: 'shared', title: t.cn.music, music, last: t.cn.hi })] : [{ ...mutual, last: t.cn.hi }];
  }
  const label = entry.claim.place?.label;
  const line = clueSummary(link, entry.claim, t, locale);
  const summary = line ? { summary: line } : {};
  // Facts nobody can check say nothing: since the short way in asks nothing about the person, that is the usual case.
  const facts = linkRows(link, entry.claim, t, locale).slice(0, s.m ? 5 : 6);
  const slides: (Slide | null)[] = [
    slide('you', 'swarm', { title: t.y1a, text: t.y1b, ...summary }),
    slide('twin', 'far', link.aboutMe ? { title: t.y2a, text: t.y2b } : { title: t.y2c, text: t.y2d }),
    link.myCard && label ? slide('twin', 'near', { kind: 'place', title: t.y3, text: label }) : null,
    facts.some((r) => r.outcome !== 'unknown') ? slide('proof', 'small', { title: link.aboutMe ? t.y4in : t.y4out, facts }) : null,
    // The last picture asks: connect? It says so when the twin has already said yes.
    slide('twin', 'none', { kind: 'connect', title: link.them.open ? t.cn.title : titleOf(link, t), text: link.them.open ? t.cn.text : t.cn.first, last: t.cn.not }),
  ];
  return slides.filter((x): x is Slide => x !== null);
}
