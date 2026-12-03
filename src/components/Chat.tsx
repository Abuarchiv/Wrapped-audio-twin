import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { coincidence, oddsText, sharedMusic } from '../client/cards.ts';
import { icebreakers } from '../client/icebreakers.ts';
import { checkMessage, MAX_MESSAGE } from '../domain/chat.ts';
import type { ChatMessage, Entry, Link, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';

/** How often an open chat looks for new messages, while the page is in view. */
const POLL_MS = 4000;

interface ChatProps {
  link: Link;
  entry: Entry;
  /** Cards stored in all, for the odds of a coincidence. */
  total: number;
  onClose(): void;
  /** The connection ended: blocked here (with the new status), or ended by the other side (without). */
  onEnded(status?: Status): void;
}

/**
 * The chat with a connected twin, as a sheet over the page. Text only; first lines come from the music both share.
 * ponytail: polling every few seconds while open, no push. Enough for two people; a socket only if chats get busy.
 */
export function Chat({ link, entry, total, onClose, onEnded }: ChatProps) {
  const { t, locale } = useApp();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [ended, setEnded] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const [safety, setSafety] = useState<'closed' | 'open' | 'block' | 'report'>('closed');
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const name = link.alias || t.twin;

  const take = (res: { messages: ChatMessage[]; open: boolean }): void => {
    if (!res.open) { setEnded(true); return; }
    setMessages(res.messages);
  };
  const fail = (err: unknown): void => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 401)) setEnded(true);
    else setProblem(errorText(err, t));
  };
  const onLook = useEffectEvent(take), onLookFail = useEffectEvent(fail);
  useEffect(() => {
    let live = true;
    const look = (): void => {
      if (document.visibilityState !== 'visible') return;
      api.chat(link.pair).then((res) => { if (live) onLook(res); }, (err: unknown) => { if (live) onLookFail(err); });
    };
    look();
    const timer = setInterval(look, POLL_MS);
    // Coming back to the tab: look at once instead of waiting for the next tick.
    document.addEventListener('visibilitychange', look);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [link.pair]);
  // With a mouse, the cursor waits in the field. On a phone the keyboard would hide the first lines, so it does not.
  useEffect(() => { if (matchMedia('(pointer: fine)').matches) input.current?.focus(); }, []);
  // New messages scroll into view.
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [messages?.length]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const send = (e?: FormEvent): void => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    // The same rule as on the server, checked here first so a refused line never travels.
    if (checkMessage(body) === null) { setProblem(t.chat.refused); return; }
    setSending(true); setProblem('');
    api.chat(link.pair, body).then((res) => { setText(''); take(res); }, (err: unknown) => {
      if (err instanceof ApiError && err.code === 'invalid') setProblem(t.chat.refused); else fail(err);
    }).finally(() => { setSending(false); input.current?.focus(); });
  };
  const block = (report: boolean): void => {
    api.block(link.pair, report).then((res) => onEnded(res.status), (err: unknown) => {
      if (err instanceof ApiError && err.status === 404) onEnded(); else setProblem(errorText(err, t));
    });
  };

  const mine = messages?.filter((m) => m.mine).at(-1);
  const ice = icebreakers(sharedMusic(entry, link), t);
  return (
    <div className="chat-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="chat" role="dialog" aria-modal="true" aria-labelledby="chat-name">
        <header className="chat-head">
          <span className="av-mini" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
          <div className="chat-who">
            <h2 id="chat-name">{name}<span className="pill" title={t.cn.odds(oddsText(coincidence(link.bits, total), locale))}>{t.cn.oddsShort(oddsText(coincidence(link.bits, total), locale))}</span></h2>
            <p>{t.chat.sub(entry.claim.place?.label ?? null)}</p>
          </div>
          <button type="button" className="chat-x" aria-label={t.chat.close} data-chat-close onClick={onClose}>×</button>
        </header>

        {ended ? (
          <p className="chat-ended" role="status">{t.chat.ended}</p>
        ) : (
          <>
            <div className="chat-body">
              {messages && messages.length === 0 && (
                <div className="chat-empty">
                  <p className="say">{t.chat.nudge}</p>
                  <div className="ice">
                    {ice.map((line) => <button type="button" key={line} className="chip" data-ice onClick={() => { setText(line); input.current?.focus(); }}>{line}</button>)}
                  </div>
                </div>
              )}
              <ol className="msgs" ref={list} aria-live="polite">
                {messages?.map((m) => (
                  <li key={m.id} className={m.mine ? 'msg mine' : 'msg'}>
                    <p>{m.body}</p>
                    {m === mine && <span className="state">{m.seen ? t.chat.seen : t.chat.delivered}</span>}
                  </li>
                ))}
              </ol>
            </div>
            <form className="chat-form" onSubmit={send}>
              <textarea
                ref={input} rows={1} maxLength={MAX_MESSAGE} value={text} placeholder={t.chat.placeholder} aria-label={t.chat.placeholder} data-chat-input
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(); }}
              />
              <button type="submit" className="send" aria-label={t.chat.send} disabled={sending || !text.trim()} data-chat-send>↑</button>
            </form>
            <p className="status-live" aria-live="polite">{problem}</p>
            <p className="hint chat-rules">{t.chat.rules}</p>
          </>
        )}

        <div className="chat-safety">
          {safety === 'closed' ? (
            <button type="button" className="textlink" data-safety onClick={() => setSafety('open')}>{t.chat.safety}</button>
          ) : safety === 'open' ? (
            <div className="row">
              <button type="button" className="btn-line btn-danger" data-block onClick={() => setSafety('block')}>{t.chat.block}</button>
              <button type="button" className="btn-line btn-danger" data-report onClick={() => setSafety('report')}>{t.chat.report}</button>
            </div>
          ) : (
            <div className="row">
              <p className="callout">{t.chat.sure}</p>
              <button type="button" className="btn-line btn-danger" data-block-sure onClick={() => block(safety === 'report')}>{safety === 'report' ? t.chat.report : t.chat.block}</button>
              <button type="button" className="btn-line" onClick={() => setSafety('closed')}>{t.back}</button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
