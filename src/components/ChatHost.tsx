import { coincidence, oddsText, sharedMusic } from '../client/cards.ts';
import { icebreakers } from '../client/icebreakers.ts';
import { placeText } from '../client/places.ts';
import type { MeResponse, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useTwinCountry } from './hooks.ts';
import { Chat } from './Chat.tsx';

interface ChatHostProps {
  /** The pair whose chat to open: a connected twin or someone who said hi back. */
  pair: string;
  data: MeResponse;
  onClose(): void;
  onEnded(status?: Status): void;
}

/** Opens the chat for a pair with what the page knows about it. Nothing when the pair is not (or no longer) in a chat. */
export function ChatHost({ pair, data, onClose, onEnded }: ChatHostProps) {
  const { t, locale } = useApp();
  // A card that names only a city still gets its country, in the reader's language: "Barcelona, İspanya", not "Barcelona".
  const country = useTwinCountry(data.entry.claim);
  const link = data.status.links.find((l) => l.pair === pair && l.connected);
  if (link) {
    const odds = oddsText(coincidence(link.bits, data.status.search.entries), locale);
    return (
      <Chat
        pair={pair} name={link.alias || t.twin} sub={t.chat.sub(placeText(data.entry.claim.place?.label, country, locale))}
        odds={{ short: t.cn.oddsShort(odds), long: t.cn.odds(odds) }} ice={icebreakers(sharedMusic(data.entry, link), t)}
        onClose={onClose} onEnded={onEnded}
      />
    );
  }
  const person = data.chats.find((c) => c.pair === pair && c.kind === 'person');
  if (!person) return null;
  return <Chat pair={pair} name={person.alias || t.pplSomeone} sub={t.chat.subPerson} ice={icebreakers({ artists: person.shared, song: null, genre: null }, t)} onClose={onClose} onEnded={onEnded} />;
}
