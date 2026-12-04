import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { checkMessage, MAX_MESSAGE } from '../domain/chat.ts';
import type { ChatMessage, Status } from '../domain/types.ts';
import { useApp } from './app-context.ts';

/** How often an open chat looks for new messages, while the page is in view. */
const POLL_MS = 4000;

interface ChatProps {
  /** The pair id: twins and people who said hi to each other share one chat per pair. */
  pair: string;
  name: string;
  /** The line under the name. */
  sub: string;
  /** The odds of a coincidence, for twins. */
  odds?: { short: string; long: string };
  /** First lines to offer while nothing has been written. */
  ice: string[];
  onClose(): void;
  /** The connection ended: blocked here (with the new status), or ended by the other side (without). */
  onEnded(status?: Status): void;
}

/**
 * The chat with a connected twin or with someone who said hi back, as a sheet over the page. Text only; first lines come from the music both share.
 * ponytail: polling every few seconds while open, no push. Enough for two people; a socket only if chats get busy.
 */
export function Chat({ pair, name, sub, odds, ice, onClose, onEnded }: ChatProps) {
  const { t, locale } = useApp();
  const [messages, setMessages] = useState<ChatMessage[] | null>(null);
  const [ended, setEnded] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const [safety, setSafety] = useState<'closed' | 'open' | 'block' | 'report'>('closed');
  const list = useRef<HTMLOListElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);

  // Answers can arrive out of order (a poll that started before a send). Only the newest request may set the list.
  const latest = useRef(0);
  // Once the chat has ended it stops asking: there is nothing more to hear, and the card may be gone.
  const over = useRef(false);
  const end = (): void => { over.current = true; setEnded(true); };
  const take = (res: { messages: ChatMessage[]; open: boolean }, seq: number): void => {
    if (seq < latest.current) return;
    latest.current = seq;
    if (!res.open) { end(); return; }
    setMessages(res.messages);
  };
  const asked = useRef(0);
  const fail = (err: unknown): void => {
    if (err instanceof ApiError && (err.status === 404 || err.status === 401)) end();
    else setProblem(errorText(err, t));
  };
  const onLook = useEffectEvent(take), onLookFail = useEffectEvent(fail);
  // Funnel: the chat was opened. Only the event name leaves the page.
  useEffect(() => { void api.count('chat').catch(() => {}); }, []);
  useEffect(() => {
    let live = true;
    const look = (): void => {
      if (document.visibilityState !== 'visible' || over.current) return;
      const seq = ++asked.current;
      api.chat(pair).then((res) => { if (live) onLook(res, seq); }, (err: unknown) => { if (live) onLookFail(err); });
    };
    look();
    const timer = setInterval(look, POLL_MS);
    // Coming back to the tab: look at once instead of waiting for the next tick.
    document.addEventListener('visibilitychange', look);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [pair]);
  // New messages scroll into view.
  useEffect(() => { list.current?.lastElementChild?.scrollIntoView({ block: 'end' }); }, [messages?.length]);
  // A native modal dialog: focus stays inside, Escape closes it, the page behind is inert, and focus returns to the
  // button that opened it.
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = dialog.current, opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    if (d && !d.open) d.showModal();
    // With a mouse, the cursor waits in the field (typing at once must not press "Close", which showModal focuses first).
    // On a phone the keyboard would hide the first lines, so it does not.
    if (matchMedia('(pointer: fine)').matches) input.current?.focus();
    // No close() here: leaving the page takes the dialog out of the top layer by itself, and close() would report a
    // close that nobody asked for (React runs effects twice in development). Focus goes back to whatever opened it.
    return () => { if (opener?.isConnected) opener.focus(); };
  }, []);

  const send = (e?: FormEvent): void => {
    e?.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    // The same rule as on the server, checked here first so a refused line never travels.
    if (checkMessage(body) === null) { setProblem(t.chat.refused); return; }
    // The field empties at once, so whatever is typed while sending is kept; a failed message comes back.
    setSending(true); setProblem(''); setText('');
    const seq = ++asked.current;
    api.chat(pair, body).then((res) => take(res, seq), (err: unknown) => {
      setText((now) => now || body);
      if (err instanceof ApiError && err.code === 'invalid') setProblem(t.chat.refused); else fail(err);
    }).finally(() => { setSending(false); input.current?.focus(); });
  };
  const block = (report: boolean): void => {
    api.block(pair, report).then((res) => onEnded(res.status), (err: unknown) => {
      if (err instanceof ApiError && err.status === 404) onEnded(); else setProblem(errorText(err, t));
    });
  };

  const mine = messages?.filter((m) => m.mine).at(-1);
  // A time under the last message of every run from one side; earlier days with their date.
  const today = new Date().toDateString();
  const when = (at: number): string => new Intl.DateTimeFormat(locale, new Date(at).toDateString() === today ? { timeStyle: 'short' } : { dateStyle: 'short', timeStyle: 'short' }).format(at);
  return (
    <dialog className="chat" ref={dialog} aria-labelledby="chat-name" onClose={onClose} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <section className="chat-in">
        <header className="chat-head">
          <span className="av-mini" aria-hidden="true">{[...name][0]?.toUpperCase()}</span>
          <div className="chat-who">
            <h2 id="chat-name">{name}{odds && <span className="pill" title={odds.long}>{odds.short}</span>}</h2>
            <p>{sub}</p>
          </div>
          <button type="button" className="chat-x" aria-label={t.chat.close} data-chat-close onClick={() => dialog.current?.close()}>×</button>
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
                {messages?.map((m, i) => {
                  const runEnd = messages[i + 1]?.mine !== m.mine;
                  return (
                    <li key={m.id} className={m.mine ? 'msg mine' : 'msg'}>
                      <span className="sr">{m.mine ? t.chat.wroteYou : t.chat.wroteThem(name)}</span>
                      <p>{m.body}</p>
                      {(runEnd || m === mine) && (
                        <span className="state">
                          {runEnd && <time dateTime={new Date(m.at).toISOString()}>{when(m.at)}</time>}
                          {m === mine && <span data-state>{m.seen ? t.chat.seen : t.chat.delivered}</span>}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ol>
            </div>
            <form className="chat-form" onSubmit={send}>
              <textarea
                ref={input} rows={1} maxLength={MAX_MESSAGE} value={text} placeholder={t.chat.placeholder} aria-label={t.chat.placeholder} data-chat-input
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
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
    </dialog>
  );
}
