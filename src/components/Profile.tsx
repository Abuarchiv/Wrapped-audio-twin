import { useEffect, useEffectEvent, useState } from 'react';
import type { CSSProperties } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { squarePhoto } from '../client/photo.ts';
import type { PhotoData } from '../client/photo.ts';
import { regionName } from '../client/places.ts';
import type { Joined, MeResponse, PersonProfile, Song, TwinSummary } from '../domain/types.ts';
import { listenName, signName } from '../i18n/index.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';
import { ChatHost } from './ChatHost.tsx';
import { MutualMoment } from './MutualMoment.tsx';
import { KeyForm } from './KeyForm.tsx';
import { readingScene } from '../client/scenes.ts';
import { PersonActions, personLine, reasonRows } from './People.tsx';

// The site's Wrapped colours. A person keeps one, picked from their pair id, so the same face shows the same colour.
const TONES = ['var(--lime)', 'var(--coral)', 'var(--turq)', 'var(--lav)', 'var(--ice)'] as const;
const toneOf = (seed: string): string => TONES[[...seed].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 9973, 7) % TONES.length] ?? TONES[0];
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
  add(t.f.place, [w.place, w.country ? regionName(w.country, locale) : null].filter(Boolean).join(', '));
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

/** Everything a profile shows. The same for one's own preview and for someone else's page. */
export function ProfileView({ profile: p, own = false, busy = false, onHi, onChat, onHide, onReport }: ProfileViewProps) {
  const [photoArmed, setPhotoArmed] = useState(false);
  const { t, locale } = useApp();
  const name = p.alias || t.pplSomeone;
  const stats = [
    !own && p.sharedArtists.length ? t.pplWhy.artists(p.sharedArtists.length) : '',
    !own && p.sharedGenres.length ? t.pplWhy.genres(p.sharedGenres.length) : '',
    p.joined ? t.profSince(joinedText(p.joined, locale)) : '',
  ].filter(Boolean);
  return (
    <div className="profile" data-profile>
      <div className="profile-head">
        <Avatar seed={p.pair || name} alias={p.alias} artists={p.artists} photo={p.photo} large />
        <div className="profile-who">
          <p className="profile-name">{name}</p>
          <p className="quiet" data-line>{personLine(p, t, locale)}</p>
          {stats.length > 0 && <p className="hint" data-stats>{stats.join(' · ')}</p>}
          {p.distance != null && <p className="hint" data-distance>{t.profDistance(p.distance)}</p>}
        </div>
      </div>
      {!own && p.photo && onReport && (
        <button type="button" className="textlink" data-report-photo disabled={busy} onClick={() => (photoArmed ? onReport('photo') : setPhotoArmed(true))}>{photoArmed ? t.pplReportSure : t.profReportPhoto}</button>
      )}
      {p.bio && <p className="lede" data-bio>{p.bio}</p>}
      {!own && onHi && onChat && onHide && <PersonActions person={p} busy={busy} onChat={onChat} onHi={onHi} onHide={onHide} {...(onReport ? { onReport: () => onReport('profile') } : {})} />}
      {!own && p.reasons.length > 0 && (
        <section aria-labelledby="prof-share">
          <h2 id="prof-share">{t.profShare}</h2>
          <ul className="facts">{reasonRows(p, t, locale).map((row) => <li key={row.label}><span className="k">{row.label}</span><span className="v">{row.value}</span></li>)}</ul>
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
      {p.twin && (
        <section aria-labelledby="prof-twin" data-twin>
          <h2 id="prof-twin">{t.profLooking}</h2>
          <p className="hint">{t.profLookingHint}</p>
          <ul className="facts">{twinRows(p.twin, t, locale).map((row) => <li key={row.label}><span className="k">{row.label}</span><span className="v">{row.value}</span></li>)}</ul>
        </section>
      )}
    </div>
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
          onHide={() => act(() => api.hidePerson(pair), () => go('#/me'))}
          onReport={(reason) => act(() => api.report(pair, reason), () => go('#/me'))}
        />
      )}
      <p className="status-live" aria-live="polite">{status}</p>
      <div className="row"><a className="btn-line" href="#/me" data-back>{t.profBack}</a></div>
      {chat && <ChatHost pair={pair} data={chat} onClose={() => { setChat(null); setAttempt((n) => n + 1); }} onEnded={() => go('#/me')} />}
    </section>
  );
}

/** "Your profile" on my search: one's own, exactly as people like you see it, with the way to change it. */
export function OwnProfile() {
  const { t } = useApp();
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const load = (): void => { api.profile().then(setProfile, (err: unknown) => setStatus(errorText(err, t))); };
  const run = (call: () => Promise<unknown>, done: string): void => {
    setBusy(true);
    setStatus('');
    call().then(() => { setStatus(done); load(); }, (err: unknown) => setStatus(errorText(err, t))).finally(() => setBusy(false));
  };
  return (
    <details className="more own-profile" data-own-profile onToggle={(e) => { const on = e.currentTarget.open; setOpen(on); if (on && !profile) load(); }}>
      <summary>{t.profYour}</summary>
      {open && (
        <>
          <p className="hint">{t.profYourHint}</p>
          {profile?.photoHidden && <p className="callout" data-photo-hidden>{t.profPhotoHidden}</p>}
          {profile && <ProfileView profile={profile} own />}
          <div className="row">
            <PhotoPicker busy={busy} onPhoto={(photo) => run(() => api.setPhoto(photo), t.profPhotoSaved)} onProblem={setStatus} />
            {profile?.photo && <button type="button" className="btn-line" data-photo-remove disabled={busy} onClick={() => run(() => api.deletePhoto(), '')}>{t.profPhotoRemove}</button>}
            <a className="btn-line" href="#/edit">{t.edit}</a>
          </div>
          <p className="hint">{t.profPhotoHint}</p>
          <p className="status-live" aria-live="polite">{status}</p>
        </>
      )}
    </details>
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
  useEffect(() => { stage.show(readingScene(stage.shots(), 140)); }, [stage, layout]);
}
