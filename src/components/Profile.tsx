import { useEffect, useEffectEvent, useState } from 'react';
import type { CSSProperties } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { squarePhoto } from '../client/photo.ts';
import type { PhotoData } from '../client/photo.ts';
import { placeText } from '../client/places.ts';
import type { Joined, MeResponse, PersonProfile, Song, TwinSummary } from '../domain/types.ts';
import { listenName, signName } from '../i18n/labels.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';
import { ChatHost } from './ChatHost.tsx';
import { MutualMoment } from './MutualMoment.tsx';
import { KeyForm } from './KeyForm.tsx';
import { readingScene } from '../client/scenes.ts';

// The site's Wrapped colours. A person keeps one, picked from their pair id, so the same face shows the same colour.
const TONES = ['var(--lime)', 'var(--coral)', 'var(--turq)', 'var(--lav)', 'var(--ice)'] as const;
export const toneOf = (seed: string): string => TONES[[...seed].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7) % TONES.length] ?? TONES[0];
/** Up to two initials of the name, or the first letter of the first top artist. */
export function initialsOf(alias: string | null, artists: readonly string[]): string {
  const words = (alias ?? '').trim().split(/\s+/).filter(Boolean);
  const letters = words.length ? words.slice(0, 2).map((w) => [...w][0] ?? '') : [[...(artists[0] ?? '?')][0] ?? '?'];
  return letters.join('').toLocaleUpperCase();
}

export function Avatar({ seed, alias, artists, photo = null, large = false }: { seed: string; alias: string | null; artists: readonly string[]; photo?: string | null; large?: boolean }) {
  const style = { '--tone': toneOf(seed) } as CSSProperties;
  return (
    <span className={large ? 'avatar large' : 'avatar'} style={style} aria-hidden="true" data-avatar>
      {/* A data URL made in the uploader's browser: next/image adds nothing here. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo} alt="" /> : initialsOf(alias, artists)}
    </span>
  );
}

const songText = (s: Song): string => (s.artist ? `${s.title} – ${s.artist}` : s.title);

/** "Who I'm looking for", one row per fact the twin card has. */
export function twinRows(w: TwinSummary, t: Messages, locale: string): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = [];
  const add = (label: string, value: string | null | false): void => { if (value) rows.push({ label, value }); };
  add(t.f.place, placeText(w.place, w.country, locale));
  add(t.f.age, w.age != null && String(w.age));
  add(t.f.sign, w.sign && signName(t, w.sign));
  add(t.f.listen, w.listen && listenName(t, w.listen));
  add(t.f.joined, w.joined && joinedText(w.joined, locale));
  add(t.f.linkArtist0, w.artist);
  add(t.f.cardShared, w.shared != null && String(w.shared));
  add(t.f.linkGenre, w.genre);
  add(t.f.linkSong, w.song && songText(w.song));
  add(t.f.giftSong, w.gift && [songText(w.gift), w.gift.plays != null ? t.profPlays(w.gift.plays) : ''].filter(Boolean).join(' · '));
  return rows;
}

/** "Sep 2016", or "2016" when the month is not known. */
export const joinedText = (j: Joined, locale: string): string => (j.m ? new Intl.DateTimeFormat(locale, { month: 'short', year: 'numeric' }).format(new Date(j.y, j.m - 1, 1)) : String(j.y));

interface ProfileViewProps {
  profile: PersonProfile;
  /** One's own profile: no actions, nothing "in common". */
  own?: boolean;
  busy?: boolean;
  onHi?(): void;
  onChat?(): void;
  onHide?(): void;
  onReport?(reason: 'photo' | 'profile'): void;
}

/** The one sentence that says why two people fit, from the strongest thing they share. */
export function matchSentence(p: Pick<PersonProfile, 'sharedArtists' | 'sharedGenres' | 'reasons' | 'place' | 'sign' | 'age'>, t: Messages, locale: string): string {
  const list = (items: readonly string[]): string => new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(items);
  if (p.sharedArtists.length) return t.profMatchArtists(list(p.sharedArtists));
  if (p.sharedGenres.length) return t.profMatchGenres(list(p.sharedGenres));
  if (p.reasons.includes('city') && p.place) return t.profMatchPlace(p.place);
  if (p.reasons.includes('age')) return t.profMatchAge;
  if (p.reasons.includes('sign') && p.sign) return t.profMatchSign(signName(t, p.sign));
  if (p.reasons.includes('listen')) return t.profMatchListen;
  return t.profMatchNone;
}

/** Everything a profile shows. The same for one's own preview and for someone else's page. */
export function ProfileView({ profile: p, own = false, busy = false, onHi, onChat, onHide, onReport }: ProfileViewProps) {
  const { t, locale } = useApp();
  const name = p.alias || t.pplSomeone;
  const where = [p.age != null ? String(p.age) : '', placeText(p.place, p.country, locale)].filter(Boolean).join(' · ');
  // The rest of what they have in common, and a little about them, in one line.
  const rest = [p.sign ? signName(t, p.sign) : '', p.listen ? listenName(t, p.listen) : '', p.joined ? t.profSince(joinedText(p.joined, locale)) : '', p.distance != null ? t.profDistance(p.distance) : ''].filter(Boolean).join(' · ');
  const mutual = p.hi.me && p.hi.them;
  return (
    <div className="profile" data-profile>
      <div className="profile-head">
        <Avatar seed={p.pair || name} alias={p.alias} artists={p.artists} photo={p.photo} large />
        <div className="profile-who">
          <p className="profile-name" style={{ '--chars': Math.max(...name.split(/[\s-]+/).map((word) => word.length)) } as CSSProperties}>{name}</p>
          {where && <p className="quiet" data-line>{where}</p>}
        </div>
      </div>
      {p.bio && <p className="lede" data-bio>{p.bio}</p>}
      {!own && <p className="say big match-line" data-match>{matchSentence(p, t, locale)}</p>}
      {rest && <p className="hint profile-rest" data-stats>{rest}</p>}
      {/* Straight after what makes you fit: the one thing this page is for must not wait below the twin's card. */}
      {!own && onHi && onChat && (
        <div className="profile-act">
          {mutual ? <button type="button" className="btn" data-chat onClick={onChat}>{t.chat.open}</button>
            : p.hi.me ? <p className="quiet" data-hi-sent>{t.pplHiSent}</p>
              : <button type="button" className="btn" data-hi disabled={busy} onClick={onHi}>{p.hi.them ? t.pplHiBack : t.pplHi}</button>}
          {!p.hi.me && <p className="hint">{t.pplHiHint}</p>}
        </div>
      )}
      {p.twin && (
        <section className="twin-card" aria-labelledby="prof-twin" data-twin data-story="twin">
          {p.twinFits && <p className="fits" data-fits>{t.profCouldBeYou}</p>}
          <h2 id="prof-twin">{t.profLooking}</h2>
          <ul className="facts">{twinRows(p.twin, t, locale).map((row) => <li key={row.label}><span className="k">{row.label}</span><span className="v">{row.value}</span></li>)}</ul>
        </section>
      )}
      {p.artists.length > 0 && (
        <section aria-labelledby="prof-artists">
          <h2 id="prof-artists">{t.profArtists}</h2>
          <ol className="chips" data-artists>
            {p.artists.map((a, i) => <li key={a} className={i < p.artistsShared ? 'shared' : undefined}>{a}{i < p.artistsShared && <span className="sr"> ({t.profShared})</span>}</li>)}
          </ol>
        </section>
      )}
      {p.genres.length > 0 && (
        <section aria-labelledby="prof-genres">
          <h2 id="prof-genres">{t.profGenres}</h2>
          <ul className="chips" data-genres>{p.genres.map((g) => <li key={g}>{g}</li>)}</ul>
        </section>
      )}
      {p.songs.length > 0 && (
        <section aria-labelledby="prof-songs">
          <h2 id="prof-songs">{t.profSongs}</h2>
          <ol className="chips" data-songs>
            {p.songs.map((s) => <li key={songText(s)} className={s.shared ? 'shared' : undefined}>{songText(s)}{s.shared && <span className="sr"> ({t.profShared})</span>}</li>)}
          </ol>
        </section>
      )}
      {!own && onHide && <MoreMenu photo={Boolean(p.photo)} busy={busy} onHide={onHide} {...(onReport ? { onReport } : {})} />}
    </div>
  );
}

/** Hide and report live behind "…": they are for the rare case, so they take a second click. */
export function MoreMenu({ photo, busy, onHide, onReport }: { photo: boolean; busy: boolean; onHide(): void; onReport?(reason: 'photo' | 'profile'): void }) {
  const { t } = useApp();
  const [armed, setArmed] = useState<'hide' | 'profile' | 'photo' | null>(null);
  const ask = (what: 'hide' | 'profile' | 'photo', run: () => void) => (): void => { if (armed === what) run(); else setArmed(what); };
  return (
    <details className="more-menu" data-more>
      <summary aria-label={t.profMore}>…</summary>
      <div className="row">
        <button type="button" className="btn-line btn-danger" data-hide disabled={busy} onClick={ask('hide', onHide)}>{armed === 'hide' ? t.pplHideSure : t.pplHide}</button>
        {onReport && <button type="button" className="btn-line btn-danger" data-report disabled={busy} onClick={ask('profile', () => onReport('profile'))}>{armed === 'profile' ? t.pplReportSure : t.pplReport}</button>}
        {onReport && photo && <button type="button" className="btn-line btn-danger" data-report-photo disabled={busy} onClick={ask('photo', () => onReport('photo'))}>{armed === 'photo' ? t.pplReportSure : t.profReportPhoto}</button>}
      </div>
    </details>
  );
}

type Loaded = { kind: 'loading' } | { kind: 'gone'; message: string } | { kind: 'ready'; profile: PersonProfile };

/** Someone's profile, opened from the people list: "#/p/<pair>". */
export function ProfilePage({ pair }: { pair: string }) {
  const { t, sessionKey } = useApp();
  if (!sessionKey) return <KeyForm />;
  return <ProfileLoader key={`${sessionKey}|${pair}`} pair={pair} gone={t.profGone} />;
}

function ProfileLoader({ pair, gone }: { pair: string; gone: string }) {
  const { t } = useApp();
  useReadingScene();
  const titleRef = useTitleFocus();
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'loading' });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Two hellos open the chat: it needs what the home page knows about the pair.
  const [chat, setChat] = useState<MeResponse | null>(null);
  // Saying hi back makes it mutual: the story first, then the chat.
  const [moment, setMoment] = useState<MeResponse | null>(null);
  const arrived = useEffectEvent((profile: PersonProfile) => setLoaded({ kind: 'ready', profile }));
  const failed = useEffectEvent((err: unknown) => setLoaded({ kind: 'gone', message: err instanceof ApiError && err.status === 404 ? gone : errorText(err, t) }));
  useEffect(() => {
    let live = true;
    api.profile(pair).then((p) => { if (live) arrived(p); }, (err: unknown) => { if (live) failed(err); });
    return () => { live = false; };
  }, [pair, attempt]);

  const act = (call: () => Promise<unknown>, after: () => void): void => {
    setBusy(true);
    setStatus('');
    call().then(after, (err: unknown) => {
      if (err instanceof ApiError && err.status === 404) setAttempt((n) => n + 1);
      else setStatus(errorText(err, t));
    }).finally(() => setBusy(false));
  };
  const name = loaded.kind === 'ready' ? loaded.profile.alias || t.pplSomeone : t.pplTitleTwin;
  const mutualChat = moment?.chats.find((c) => c.pair === pair);
  if (moment && mutualChat) return <MutualMoment chat={mutualChat} entry={moment.entry} onDone={() => setMoment(null)} onChat={() => { setChat(moment); setMoment(null); }} />;
  return (
    <section className="me profile-page" aria-labelledby="prof-title">
      <h1 className="sr" id="prof-title" tabIndex={-1} ref={titleRef}>{name}</h1>
      {loaded.kind === 'loading' && <p className="quiet" role="status">{t.checkingSearch}</p>}
      {loaded.kind === 'gone' && <p className="quiet" role="alert" data-gone>{loaded.message}</p>}
      {loaded.kind === 'ready' && (
        <ProfileView
          profile={loaded.profile} busy={busy}
          onHi={() => act(() => api.sayHi(pair), () => { setAttempt((n) => n + 1); if (loaded.profile.hi.them) void api.me().then(setMoment, () => undefined); })}
          onChat={() => act(() => api.me().then(setChat), () => undefined)}
          onHide={() => act(() => api.hidePerson(pair), () => go('#/people'))}
          onReport={(reason) => act(() => api.report(pair, reason), () => go('#/people'))}
        />
      )}
      <p className="status-live" aria-live="polite">{status}</p>
      <div className="row"><a className="btn-line" href="#/people" data-back>{t.profBack}</a></div>
      {chat && <ChatHost pair={pair} data={chat} onClose={() => { setChat(null); setAttempt((n) => n + 1); }} onEnded={() => go('#/people')} />}
    </section>
  );
}

/** Picks an image and turns it into a square profile photo on this device. */
export function PhotoPicker({ busy = false, onPhoto, onProblem }: { busy?: boolean; onPhoto(photo: PhotoData): void; onProblem(message: string): void }) {
  const { t } = useApp();
  const [reading, setReading] = useState(false);
  const pick = (file: File | undefined): void => {
    if (!file) return;
    setReading(true);
    squarePhoto(file).then(onPhoto, () => onProblem(t.profPhotoBad)).finally(() => setReading(false));
  };
  return (
    <label className="btn-line photo-pick" aria-disabled={busy || reading || undefined}>
      <input className="sr" type="file" accept="image/*" data-photo disabled={busy || reading} onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
      {t.profPhotoPick}
    </label>
  );
}

/** A profile is read top to bottom: only a sliver of the globe, as on the legal pages, so no text sits on it. */
function useReadingScene(): void {
  const { stage, layout } = useApp();
  useEffect(() => { stage.story('match'); stage.show(readingScene()); }, [stage, layout]);
}
