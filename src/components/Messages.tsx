import type { ChatSummary } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';
import { usePlainScene } from './Me.tsx';
import { Avatar } from './Profile.tsx';

/** Every chat in one place, with the twin or with someone who said hi back. Newest first. */
export function Messages({ chats, onOpen }: { chats: ChatSummary[]; onOpen(pair: string): void }) {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene();
  const sorted = [...chats].sort((a, b) => b.unread - a.unread || (b.last?.at ?? 0) - (a.last?.at ?? 0));
  return (
    <section className={sorted.length === 0 ? 'home-tab empty' : 'home-tab'} aria-labelledby="msg-title">
      <h1 className="title" id="msg-title" tabIndex={-1} ref={titleRef}>{t.tabMessages}</h1>
      {sorted.length === 0 && (
        <>
          <p className="quiet" data-msg-empty>{t.msgEmpty}</p>
          <a className="btn-line" href="#/people" data-msg-find>{t.msgFindPeople}</a>
        </>
      )}
      <ul className="msg-list">
        {sorted.map((c) => {
          const name = c.alias || (c.kind === 'twin' ? t.msgTwinName : t.pplSomeone);
          return (
            <li key={c.pair}>
              <button type="button" className="msg-row" data-chat-row={c.pair} data-kind={c.kind} onClick={() => onOpen(c.pair)}>
                <Avatar seed={c.pair} alias={c.alias} artists={c.shared} photo={c.photo} />
                <span className="msg-text">
                  <span className="msg-name">{name}</span>
                  <span className="msg-last">{c.last ? `${c.last.mine ? t.msgYou : ''}${c.last.body}` : c.shared.join(', ')}</span>
                </span>
                {c.unread > 0 && <span className="badge" data-unread>{t.chat.unread(c.unread)}</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
