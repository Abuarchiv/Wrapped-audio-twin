// First lines for the chat, built from the music two twins share. At most three, the most personal first.
import type { Messages } from '../i18n/index.ts';
import type { Music } from './cards.ts';

export function icebreakers(music: Music, t: Messages): string[] {
  const lines: string[] = [];
  if (music.song) lines.push(t.chat.ice.song(music.song.title));
  if (music.artists[0]) lines.push(t.chat.ice.artist(music.artists[0]));
  if (music.genre) lines.push(t.chat.ice.genre(music.genre));
  if (lines.length < 3) lines.push(t.chat.ice.time);
  return lines.slice(0, 3);
}
