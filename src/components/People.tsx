import { useEffect, useEffectEvent, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { regionName } from '../client/places.ts';
import type { GroupKind, MeResponse, PeopleGroup, PeopleResponse, Person } from '../domain/types.ts';
import { listenName, signName } from '../i18n/index.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';
import { usePlainScene } from './Me.tsx';
import { initialsOf, toneOf } from './Profile.tsx';
import { firstName } from './SavedStory.tsx';

interface PeopleProps {
  summary: MeResponse['people'];
  /** Opens the chat with someone who said hi back. */
  onChat(pair: string): void;
  /** Saying hi made it mutual: the page looks again, and tells the moment. */
  onMutual(): void;
}

type Loaded = { kind: 'idle' } | { kind: 'ready'; data: PeopleResponse };

/** `age · place, country · sign · listening time`, leaving out what is missing. */
export function personLine(p: Pick<Person, 'age' | 'place' | 'country' | 'sign' | 'listen'>, t: Messages, locale: string): string {
  const where = [p.place, p.country ? regionName(p.country, locale) : null].filter(Boolean).join(', ');
  return [p.age != null ? String(p.age) : '', where, p.sign ? signName(t, p.sign) : '', p.listen ? listenName(t, p.listen) : ''].filter(Boolean).join(' · ');
}

/** Why someone is listed: one row per reason, with the shared names where there are some. */
export function reasonRows(p: Person, t: Messages, locale: string): { label: string; value: string }[] {
  return p.reasons.map((r) => {
    switch (r) {
      case 'artists': return { label: t.pplWhy.artists(p.sharedArtists.length), value: p.sharedArtists.join(', ') };
      case 'genres': return { label: t.pplWhy.genres(p.sharedGenres.length), value: p.sharedGenres.join(', ') };
      case 'city': return { label: t.pplWhy.city, value: p.place ?? '' };
      case 'country': return { label: t.pplWhy.country, value: p.country ? regionName(p.country, locale) : '' };
      case 'age': return { label: t.pplWhy.age, value: p.age != null ? String(p.age) : '' };
      case 'sign': return { label: t.pplWhy.sign, value: p.sign ? signName(t, p.sign) : '' };
      case 'listen': return { label: t.pplWhy.listen, value: p.listen ? listenName(t, p.listen) : '' };
      case 'joined': return { label: t.pplWhy.joined, value: '' };
    }
  });
}

/** The heading of a row says why the people in it are there. There is no number: a few people read as chosen, not as few. */
const rowTitle = (g: PeopleGroup, t: Messages): string => {
  const kinds: Record<Exclude<GroupKind, 'artist'>, string> = {
    hi: t.pplHiThem, city: t.pplRowCity, country: t.pplRowCountry, age: t.pplRowAge, sign: t.pplRowSign, listen: t.pplRowListen,
  };
  return g.kind === 'artist' ? t.pplRowArtist(g.artist ?? '') : kinds[g.kind];
};

/** "People like you": rows by reason, swiped sideways. Not listed yet: a first look at a few, and the way in. */
export function People({ summary, onChat, onMutual }: PeopleProps) {
  const { t } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene('match');
  const [visible, setVisible] = useState(summary.visible);
  const [q, setQ] = useState('');
  const [searching, setSearching] = useState(false);
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  const field = useRef<HTMLInputElement>(null);

  const failed = (err: unknown): void => { setStatus(err instanceof ApiError && err.code === 'rate_limited' ? t.pplLimit : errorText(err, t)); };
  const arrived = useEffectEvent((data: PeopleResponse): void => { setLoaded({ kind: 'ready', data }); setVisible(data.visible); });
  const fail = useEffectEvent(failed);
  useEffect(() => {
    let live = true; // an answer for an older query must not replace the newer one
    api.people(q ? { q } : { rows: true }).then((data) => { if (live) arrived(data); }, (err: unknown) => { if (live) fail(err); });
    return () => { live = false; };
  }, [q, attempt, visible]);
  useEffect(() => { if (searching) field.current?.focus(); }, [searching]);

  const show = (): void => {
    setBusy(true);
    setStatus('');
    api.setVisible(true).then((res) => setVisible(res.visible), failed).finally(() => setBusy(false));
  };
  const hi = (p: Person): void => {
    setBusy(true);
    setStatus('');
    api.sayHi(p.pair)
      .then((data) => { setAttempt((n) => n + 1); if (data.people.find((x) => x.pair === p.pair)?.hi.them) onMutual(); })
      .catch((err: unknown) => { if (err instanceof ApiError && err.status === 404) setAttempt((n) => n + 1); else failed(err); })
      .finally(() => setBusy(false));
  };
  const search = (e: FormEvent<HTMLFormElement>): void => { e.preventDefault(); setQ(String(new FormData(e.currentTarget).get('q') ?? '').trim()); };

  const data = loaded.kind === 'ready' ? loaded.data : null;
  const rows = data?.groups ?? [];
  return (
    <section className="home-tab people" aria-labelledby="ppl" data-people>
      <header className="tab-head">
        <h1 className="title" id="ppl" tabIndex={-1} ref={titleRef}>{t.tabPeople}</h1>
        {visible && (
          <button type="button" className="lens" data-search-toggle aria-label={t.pplSearch} aria-expanded={searching} onClick={() => { setSearching((on) => !on); if (searching) setQ(''); }}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><circle cx="10.5" cy="10.5" r="6.5" /><path d="m15.5 15.5 5 5" /></svg>
          </button>
        )}
      </header>
      {searching && (
        <form role="search" noValidate onSubmit={search} className="people-search">
          <label className="sr" htmlFor="ppl-q">{t.pplSearch}</label>
          <input className="input" id="ppl-q" name="q" ref={field} type="search" enterKeyHint="search" maxLength={80} autoComplete="off" placeholder={t.pplSearch} />
        </form>
      )}
      {!visible && (
        <div data-ppl-off>
          <p className="quiet">{t.pplOff}</p>
          {data?.teaser && data.teaser.length > 0 && (
            <>
              <h2 className="row-title">{t.revPeople}</h2>
              <ul className="tiles-row" data-teaser>{data.teaser.map((p) => <li key={p.pair}><Tile person={p} busy={busy} first /></li>)}</ul>
            </>
          )}
          <div className="row"><button type="button" className="btn" data-show-me disabled={busy} onClick={show}>{t.revShowMe}</button></div>
        </div>
      )}
      {visible && q && data && (
        <>
          {data.people.length === 0 && <p className="quiet" data-ppl-empty>{t.pplNoHit}</p>}
          {data.people.length > 0 && <ul className="tiles-grid">{data.people.map((p) => <li key={p.pair}><Tile person={p} busy={busy} onChat={() => onChat(p.pair)} onHi={() => hi(p)} /></li>)}</ul>}
        </>
      )}
      {visible && !q && data && rows.length === 0 && <p className="quiet" data-ppl-empty>{t.pplEmpty}</p>}
      {visible && !q && rows.map((g) => (
        <section key={`${g.kind}-${g.artist ?? ''}`} className="people-row" data-row={g.kind} aria-labelledby={`row-${g.kind}-${g.artist ?? ''}`}>
          <h2 className="row-title" id={`row-${g.kind}-${g.artist ?? ''}`}>{rowTitle(g, t)}</h2>
          <ul className="tiles-row">
            {g.people.map((p) => <li key={p.pair}><Tile person={p} busy={busy} onChat={() => onChat(p.pair)} onHi={() => hi(p)} /></li>)}
          </ul>
        </section>
      ))}
      <p className="status-live" aria-live="polite">{status}</p>
    </section>
  );
}

interface TileProps { person: Person; busy: boolean; first?: boolean; onChat?(): void; onHi?(): void }

/** One person as a tall card: photo or mark, first name and age, the shared artists large, place and sign small. */
function Tile({ person: p, busy, first = false, onChat, onHi }: TileProps) {
  const { t, locale } = useApp();
  const name = firstName(p.alias, t.pplSomeone);
  const small = [p.place, p.sign ? signName(t, p.sign) : null].filter(Boolean).join(' · ');
  const style = { '--tone': toneOf(p.pair) } as CSSProperties;
  const open = p.hi.me && p.hi.them;
  return (
    <article className="tile" aria-label={name} data-person={p.pair} style={style}>
      <div className="tile-face" aria-hidden="true">
        {/* A data URL made in the uploader's browser: next/image adds nothing here. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photo ? <img src={p.photo} alt="" /> : <span>{initialsOf(p.alias, p.artists)}</span>}
      </div>
      <h3 className="tile-name">
        {first ? <span>{name}</span> : <a className="tile-open" href={`#/p/${p.pair}`} data-open>{name}</a>}
        {p.age != null && <span className="tile-age">{p.age}</span>}
      </h3>
      <p className="tile-shared" data-shared>{p.sharedArtists.slice(0, 3).join(' · ') || reasonRows(p, t, locale)[0]?.label || ''}</p>
      {small && <p className="tile-line">{small}</p>}
      {!first && onChat && onHi && (
        <div className="tile-act">
          {open ? <button type="button" className="btn small" data-chat onClick={onChat}>{t.chat.open}</button>
            : p.hi.me ? <span className="hint" data-hi-sent>{t.pplHiSent}</span>
              : <button type="button" className="btn small" data-hi disabled={busy} onClick={onHi}>{p.hi.them ? t.pplHiBack : t.pplHi}</button>}
        </div>
      )}
    </article>
  );
}
