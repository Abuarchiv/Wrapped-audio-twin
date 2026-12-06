import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useApp } from './app-context.ts';
import { usePlainScene } from './Me.tsx';
import { PeopleFeed } from './PeopleFeed.tsx';

/** The People tab: the feed of people who listen like you, and a magnifier for a search of one's own. */
export function People({ onChat, onMutual }: { onChat(pair: string): void; onMutual(): void }) {
  const { t, setStoryOpen } = useApp();
  usePlainScene('match');
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [artists, setArtists] = useState<string[]>([]);
  // The feed has the whole screen, as a story does.
  useEffect(() => { setStoryOpen(true); return () => setStoryOpen(false); }, [setStoryOpen]);
  const search = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q') ?? '').trim()); };
  return (
    <>
      {/* The feed takes the keyboard (the arrow keys move it), so the heading is there to be found, not focused. */}
      <h1 className="sr">{t.tabPeople}</h1>
      <PeopleFeed q={q} tabs onArtists={setArtists} onChat={onChat} onMutual={onMutual} />
      <button type="button" className="lens feed-lens" data-search-toggle aria-label={t.pplSearch} aria-expanded={searching} onClick={() => { setSearching((on) => !on); if (searching) setQ(''); }}>
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
      </button>
      {searching && (
        <form role="search" noValidate onSubmit={search} className="people-search feed-search">
          <label className="sr" htmlFor="ppl-q">{t.pplSearch}</label>
          <input className="input" id="ppl-q" name="q" type="search" enterKeyHint="search" maxLength={80} autoComplete="off" autoFocus placeholder={t.pplSearch} />
          {/* One tap instead of typing: the artists most of these people share with you. */}
          {artists.length > 0 && (
            <div className="search-picks" data-search-picks>
              {/* Plain buttons: a submit button here would be what Enter in the field presses. */}
              {artists.map((name) => <button key={name} type="button" className={name === q ? 'pick on' : 'pick'} onClick={(e) => { const input = e.currentTarget.form?.elements.namedItem('q'); if (input instanceof HTMLInputElement) input.value = name; setQ(name); }}>{name}</button>)}
            </div>
          )}
        </form>
      )}
    </>
  );
}
