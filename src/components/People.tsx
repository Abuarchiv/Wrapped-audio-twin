import { useEffect, useEffectEvent, useState } from 'react';
import type { FormEvent } from 'react';
import { api, ApiError, errorText } from '../client/api.ts';
import { notePeople } from '../client/people-seen.ts';
import { regionName } from '../client/places.ts';
import { PEOPLE_FILTERS } from '../domain/types.ts';
import type { MeResponse, PeopleFilter, PeopleQuery, PeopleResponse, Person } from '../domain/types.ts';
import { listenName, signName } from '../i18n/index.ts';
import type { Messages } from '../i18n/index.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';
import { Invitation } from './Invitation.tsx';
import { Avatar, OwnProfile } from './Profile.tsx';

interface PeopleProps {
  summary: MeResponse['people'];
  /** The twin search already found someone: the list is then an extra, not the answer. */
  hasTwin: boolean;
  /** Saying hi needs a way to be reached once both said it. */
  hasContact: boolean;
}

type Loaded = { kind: 'idle' } | { kind: 'ready'; data: PeopleResponse };

/** "People like you": everyone who opted in and shares something with this card. Both directions: switch on to see and be seen. */
export function People({ summary, hasTwin, hasContact }: PeopleProps) {
  const { t, sessionKey } = useApp();
  // People this browser had not shown for this card before; they keep their badge for this visit.
  const [fresh, setFresh] = useState<ReadonlySet<string>>(new Set());
  const [visible, setVisible] = useState(summary.visible);
  const [count, setCount] = useState(summary.total);
  const [hi, setHi] = useState(summary.hi);
  const [query, setQuery] = useState<PeopleQuery>({ by: 'all' });
  const [loaded, setLoaded] = useState<Loaded>({ kind: 'idle' });
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [attempt, setAttempt] = useState(0);

  const failed = (err: unknown): void => {
    setStatus(err instanceof ApiError && err.code === 'rate_limited' ? t.pplLimit : errorText(err, t));
  };
  const arrived = useEffectEvent((data: PeopleResponse): void => {
    setLoaded({ kind: 'ready', data });
    const added = notePeople(sessionKey ?? '', data.people.map((p) => p.pair));
    if (added.length) setFresh((had) => new Set([...had, ...added]));
    setVisible(data.visible);
    setHi(data.hi);
    if (!query.q && !query.country && (query.by ?? 'all') === 'all') setCount(data.total);
  });
  const fail = useEffectEvent(failed);
  useEffect(() => {
    if (!visible) return;
    let live = true; // an answer for an older query must not replace the newer one
    api.people(query).then((data) => { if (live) arrived(data); }, (err: unknown) => { if (live) fail(err); });
    return () => { live = false; };
  }, [visible, query, attempt]);

  const toggle = (on: boolean): void => {
    setBusy(true);
    setStatus('');
    setVisible(on); // the box follows the click at once; only a refusal of the switch itself turns it back
    api.setVisible(on)
      .then((res) => {
        setVisible(res.visible);
        // Switched off: the list goes, the count of people who would be there stays. Not getting the count changes nothing.
        if (!res.visible) { setLoaded({ kind: 'idle' }); api.people({}).then((r) => setCount(r.total), failed); }
      }, (err: unknown) => { setVisible(!on); failed(err); })
      .finally(() => setBusy(false));
  };
  const more = (): void => {
    if (loaded.kind !== 'ready') return;
    setBusy(true);
    const { data } = loaded;
    api.people({ ...query, offset: data.people.length })
      .then((next) => setLoaded({ kind: 'ready', data: { ...next, people: [...data.people, ...next.people] } }), failed)
      .finally(() => setBusy(false));
  };
  /** Replaces the list after a hello or a hide. A person that is gone makes the list load again. */
  const act = (call: () => Promise<PeopleResponse>): void => {
    setBusy(true);
    setStatus('');
    call()
      .then((data) => { setHi(data.hi); setAttempt((n) => n + 1); })
      .catch((err: unknown) => { if (err instanceof ApiError && err.status === 404) setAttempt((n) => n + 1); else failed(err); })
      .finally(() => setBusy(false));
  };

  const title = !hasTwin && count > 0 ? t.pplTitle(count) : t.pplTitleTwin;
  const data = loaded.kind === 'ready' ? loaded.data : null;
  const searching = Boolean(query.q || query.country);
  return (
    <section className="panel people" aria-labelledby="ppl" data-people>
      <h2 id="ppl">{title}</h2>
      {visible && hi > 0 && <p className="hi-count" data-hi-count>{t.pplHiCount(hi)}</p>}
      {visible && fresh.size > 0 && <p className="hi-count" data-new-count>{t.pplNewCount(fresh.size)}</p>}
      <label className="check">
        <input type="checkbox" data-visible checked={visible} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        <span>{t.pplSwitch}</span>
      </label>
      <details className="more" data-who-sees>
        <summary>{t.pplWhoSees}</summary>
        <p className="hint">{t.pplSwitchHint}</p>
      </details>
      {!visible ? <p className="quiet" data-ppl-off>{t.pplOff(count)}</p> : (
        <>
          <OwnProfile />
          <Filters query={query} countries={data?.countries ?? []} onQuery={setQuery} />
          {data && data.people.length === 0 && <p className="quiet" data-ppl-empty>{searching || query.by !== 'all' ? t.pplNoHit : t.pplEmpty}</p>}
          {!hasContact && <p className="hint" data-need-contact>{t.pplNeedContact} <a className="textlink" href="#/edit">{t.edit}</a></p>}
          {data && data.people.length > 0 && <ul className="people-list">{data.people.map((p) => <li key={p.pair}><PersonCard person={p} fresh={fresh.has(p.pair)} busy={busy} hasContact={hasContact} onHi={() => act(() => api.sayHi(p.pair))} /></li>)}</ul>}
          {data && data.people.length < data.total && <div className="row"><button type="button" className="btn-line" data-more disabled={busy} onClick={more}>{t.pplMore}</button></div>}
          {/* Few people yet: the way to more of them is more cards. */}
          {data && data.people.length < 3 && !searching && (query.by ?? 'all') === 'all' && (
            <div className="ppl-invite" data-ppl-invite>
              <p className="hi-count">{t.pplInvite}</p>
              <Invitation headingId="ppl-inv" />
            </div>
          )}
        </>
      )}
      <p className="status-live" aria-live="polite">{status}</p>
    </section>
  );
}

function Filters({ query, countries, onQuery }: { query: PeopleQuery; countries: string[]; onQuery(query: PeopleQuery): void }) {
  const { t, locale } = useApp();
  const [text, setText] = useState(query.q ?? '');
  const base = (): PeopleQuery => ({ by: query.by ?? 'all', ...(query.country ? { country: query.country } : {}) });
  // The text runs on Enter, the country at once.
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    onQuery({ ...base(), ...(text.trim() ? { q: text.trim() } : {}) });
  };
  const pickCountry = (country: string): void => onQuery({ by: query.by ?? 'all', ...(query.q ? { q: query.q } : {}), ...(country ? { country } : {}) });
  return (
    <>
      <div className="chip-row" role="group" aria-label={t.pplFilterLabel}>
        {PEOPLE_FILTERS.map((by: PeopleFilter, i) => (
          <button key={by} type="button" className="btn-line chip" data-by={by} aria-pressed={(query.by ?? 'all') === by} onClick={() => onQuery({ ...query, by })}>{t.pplFilters[i]}</button>
        ))}
      </div>
      <div className="people-find">
        <form role="search" noValidate onSubmit={submit} className="people-search">
          <label className="sr" htmlFor="ppl-q">{t.pplSearch}</label>
          <input className="input" id="ppl-q" type="search" enterKeyHint="search" maxLength={80} autoComplete="off" placeholder={t.pplSearch} value={text} onChange={(e) => setText(e.target.value)} />
        </form>
        <label className="sr" htmlFor="ppl-country">{t.pplAnyCountry}</label>
        <select className="input" id="ppl-country" value={query.country ?? ''} onChange={(e) => pickCountry(e.target.value)}>
          <option value="">{t.pplAnyCountry}</option>
          {countries.map((cc) => <option key={cc} value={cc}>{regionName(cc, locale)}</option>)}
        </select>
      </div>
    </>
  );
}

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

interface PersonActionsProps { person: Person; busy: boolean; hasContact: boolean; onHi(): void; onHide(): void; onReport?(): void }

/** Say hi, the answer to a hi, or the contact after two; and hiding for good, which takes a second click. */
export function PersonActions({ person: p, busy, hasContact, onHi, onHide, onReport }: PersonActionsProps) {
  const { t } = useApp();
  const [hideArmed, setHideArmed] = useState(false);
  const [reportArmed, setReportArmed] = useState(false);
  const [status, setStatus] = useState('');
  const copy = useCopy(setStatus, t.copied);
  return (
    <>
      {p.contact ? (
        <div className="contact" data-contact>
          <p className="hi-count" data-mutual>{t.pplMutual}</p>
          <span className="who">{p.alias || t.pplSomeone}</span><span className="how">{p.contact}</span>
          <div className="row"><button type="button" className="btn-line" data-copy onClick={() => void copy(p.contact ?? '')}>{t.copy}</button></div>
        </div>
      ) : p.hi.me ? (
        <p className="quiet" data-hi-sent>{t.pplHiSent}</p>
      ) : !hasContact ? (
        <p className="hint">{t.pplNeedContact} <a className="textlink" href="#/edit">{t.edit}</a></p>
      ) : (
        <>
          <div className="row"><button type="button" className="btn" data-hi disabled={busy} onClick={onHi}>{p.hi.them ? t.pplHiBack : t.pplHi}</button></div>
          <p className="hint">{t.pplHiHint}</p>
        </>
      )}
      <div className="row">
        <button type="button" className="btn-line btn-danger" data-hide disabled={busy} onClick={() => (hideArmed ? onHide() : setHideArmed(true))}>{hideArmed ? t.pplHideSure : t.pplHide}</button>
        {onReport && <button type="button" className="btn-line btn-danger" data-report disabled={busy} onClick={() => (reportArmed ? onReport() : setReportArmed(true))}>{reportArmed ? t.pplReportSure : t.pplReport}</button>}
      </div>
      <p className="status-live" aria-live="polite">{status}</p>
    </>
  );
}

/** The strongest reason someone is listed, in one line: "3 artists in common: Rosalía, Radiohead, Mitski". */
export function whyLine(p: Person, t: Messages, locale: string): string {
  const first = reasonRows(p, t, locale)[0];
  return first ? (first.value ? `${first.label}: ${first.value}` : first.label) : '';
}

/** One person in the list: face, name and line, and saying hi. Everything else of the card opens the profile. */
function PersonCard({ person: p, fresh, busy, hasContact, onHi }: { person: Person; fresh: boolean; busy: boolean; hasContact: boolean; onHi(): void }) {
  const { t, locale } = useApp();
  const name = p.alias || t.pplSomeone;
  const also = p.artists.slice(p.artistsShared);
  const why = whyLine(p, t, locale);
  return (
    <article className="person" aria-label={name} data-person={p.pair}>
      <Avatar seed={p.pair} alias={p.alias} artists={p.artists} photo={p.photo} />
      <div className="person-text">
        <h3 className="person-name"><a className="person-open" href={`#/p/${p.pair}`} data-open>{name}</a>{fresh && <span className="badge" data-new>{t.pplNew}</span>}</h3>
        <p className="person-line">{personLine(p, t, locale)}</p>
      </div>
      <div className="person-act">
        {p.contact ? <span className="person-contact" data-contact><span className="hi-count" data-mutual>{t.pplMutual}</span><span className="how">{p.contact}</span></span>
          : p.hi.me ? <span className="hint" data-hi-sent>{t.pplHiSent}</span>
            : hasContact ? <button type="button" className="btn small" data-hi disabled={busy} onClick={onHi}>{p.hi.them ? t.pplHiBack : t.pplHi}</button> : null}
      </div>
      {(why || (p.hi.them && !p.contact)) && (
        <p className="person-why">
          {p.hi.them && !p.contact && <span className="note" data-hi-them>{t.pplHiThem}</span>}
          {p.hi.them && !p.contact && why && ' · '}
          {why}
        </p>
      )}
      {also.length > 0 && <p className="person-also hint" data-also>{t.pplAlso(also.join(', '))}</p>}
    </article>
  );
}
