import { useEffect, useMemo } from 'react';
import { api } from '../client/api.ts';
import { personLink } from '../client/cards.ts';
import { markStorySeen } from '../client/story.ts';
import { session } from '../client/session.ts';
import type { ChatSummary, MeResponse } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { Story } from './Story.tsx';

interface MutualMomentProps {
  chat: Pick<ChatSummary, 'pair' | 'alias' | 'shared'>;
  entry: MeResponse['entry'];
  onDone(): void;
  /** "Say hi": on to the chat. */
  onChat(pair: string): void;
}

/** Two people said hi to each other: the same "It's mutual" story as for twins, then the chat. */
export function MutualMoment({ chat, entry, onDone, onChat }: MutualMomentProps) {
  const { setStoryOpen } = useApp();
  const link = useMemo(() => personLink(chat), [chat]);
  const music = useMemo(() => ({ artists: chat.shared, song: null, genre: null }), [chat.shared]);
  // Funnel: a mutual match is on screen. Only the event name leaves the page.
  useEffect(() => { void api.count('match').catch(() => {}); }, []);
  useEffect(() => {
    markStorySeen(session.key(), link);
    setStoryOpen(true);
    return () => setStoryOpen(false);
  }, [link, setStoryOpen]);
  return <Story link={link} entry={entry} total={0} shared={music} onDone={onDone} onStatus={() => undefined} onChat={() => onChat(chat.pair)} />;
}
