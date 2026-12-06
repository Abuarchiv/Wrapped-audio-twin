import { useEffect, useRef, useState } from 'react';
import { api, errorText } from '../client/api.ts';
import { go } from '../client/hash-route.ts';
import { keyLink, session } from '../client/session.ts';
import { pointsElsewhere } from '../domain/chat.ts';
import type { MeResponse, PersonProfile } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useCopy, useTitleFocus } from './hooks.ts';
import { usePlainScene } from './Me.tsx';
import { OtherCards } from './OtherCards.tsx';
import { PhotoPicker, ProfileView } from './Profile.tsx';

/** Behind one's own mark: the profile (photo, bio, who sees it) and everything that manages the card. */
export function CardAdmin({ data, onDeleted, onChanged }: { data: MeResponse; onDeleted(): void; onChanged(): void }) {
  const { t, locale, sessionKey, pulse, refreshPulse } = useApp();
  const titleRef = useTitleFocus();
  usePlainScene();
  const [profile, setProfile] = useState<PersonProfile | null>(null);
  const [bio, setBio] = useState(data.entry.bio ?? '');
  const [visible, setVisible] = useState(data.people.visible);
  const [advance, setAdvance] = useState(data.entry.advance === true);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [logoutArmed, setLogoutArmed] = useState(false);
  const warning = useRef<HTMLDivElement>(null);
  useEffect(() => { if (logoutArmed) warning.current?.scrollIntoView({ block: 'center' }); }, [logoutArmed]); // the button sits at the foot of the page, the warning below it
  const copyKey = useCopy(setStatus, t.copied);
  // Only a listed card has a profile to preview: for one that is not shown, there is nothing to ask for.
  const load = (listed = visible): void => {
    if (!listed) return;
    api.profile().then(setProfile, (err: unknown) => setStatus(errorText(err, t)));
  };
  useEffect(load, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, when the card opens

  const run = (call: () => Promise<unknown>, done: string, after?: () => void): void => {
    setBusy(true);
    setStatus('');
    call().then(() => { setStatus(done); load(); after?.(); }, (err: unknown) => setStatus(errorText(err, t))).finally(() => setBusy(false));
  };
  const toggle = (on: boolean): void => {
    setVisible(on); // the box follows the click at once
    setBusy(true);
    setStatus('');
    api.setVisible(on).then((res) => { setVisible(res.visible); load(res.visible); onChanged(); }, (err: unknown) => { setVisible(!on); setStatus(errorText(err, t)); }).finally(() => setBusy(false));
  };
  const toggleAdvance = (on: boolean): void => {
    setAdvance(on);
    setBusy(true);
    setStatus('');
    // Switching it on can say yes to a pair that waits: the search behind this view has to look again.
    api.setAdvance(on).then((res) => { setAdvance(res.advance); onChanged(); }, (err: unknown) => { setAdvance(!on); setStatus(errorText(err, t)); }).finally(() => setBusy(false));
  };
  const remove = (): void => {
    if (!deleteArmed) { setDeleteArmed(true); return; }
    api.deleteEntry().then(() => { session.clear(); refreshPulse(); onDeleted(); }, (err: unknown) => setStatus(errorText(err, t)));
  };
  // Signing out forgets the key on this device at once, and the link for another device sits in a closed section: ask first, with the copy button at hand.
  const signOut = (): void => {
    if (!logoutArmed) { setLogoutArmed(true); setDeleteArmed(false); return; }
    session.clear();
    go(session.key() ? '#/card' : '#/');
  };
  const link = keyLink(location.origin, locale, sessionKey ?? '');
  const { entry } = data;
  // The address is managed on the Twin tab (left, confirmed, sent again, corrected, the weekly note): here one line says where it stands.
  const mailLine = data.mail === 'ok' ? t.mailOn(entry.email ?? '') : data.mail === 'asked' && entry.email ? t.mailWait(entry.email) : pulse?.mail === false ? '' : t.mailOff;
  return (
    <section className="home-tab card-admin" aria-labelledby="card-title">
      <h1 className="title" id="card-title" tabIndex={-1} ref={titleRef}>{t.manage}</h1>
      <label className="check">
        <input type="checkbox" data-visible checked={visible} disabled={busy} onChange={(e) => toggle(e.target.checked)} />
        <span>{t.pplSwitch}</span>
      </label>
      <details className="more" data-who-sees>
        <summary>{t.pplWhoSees}</summary>
        <p className="hint">{t.pplSwitchHint}</p>
      </details>
      <label className="check">
        <input type="checkbox" data-advance checked={advance} disabled={busy} onChange={(e) => toggleAdvance(e.target.checked)} />
        <span>{t.advanceSwitch}</span>
      </label>
      {/* The fine print folds away as the one of the first switch does: a consent is a line of its own, and what it covers is one tap behind it. */}
      <details className="more" data-advance-hint>
        <summary>{t.advanceMore}</summary>
        <p className="hint">{t.advanceHint}</p>
      </details>
      {/* What people see, and what makes it up: only for a card that is shown to them. A card nobody sees has no profile to fill in. */}
      {visible && (
        <section className="panel own-profile" aria-labelledby="prof-your" data-own-profile>
          <h2 id="prof-your">{t.profYour}</h2>
          <p className="hint">{t.profYourHint}</p>
          {profile?.photoHidden && <p className="callout" data-photo-hidden>{t.profPhotoHidden}</p>}
          {profile && <ProfileView profile={profile} own />}
          <form className="bio-form" noValidate onSubmit={(e) => { e.preventDefault(); if (pointsElsewhere(bio)) { setStatus(t.chat.refused); return; } run(() => api.setBio(bio.trim() || null), t.bioSaved); }}>
            <label htmlFor="card-bio">{t.profBio}</label>
            <input className="input" id="card-bio" data-bio-input maxLength={160} autoComplete="off" value={bio} onChange={(e) => setBio(e.target.value)} />
            <p className="hint">{t.profBioHint}</p>
            <div className="row"><button type="submit" className="btn-line" data-bio-save disabled={busy}>{t.saveShort}</button></div>
          </form>
          <div className="row">
            <PhotoPicker busy={busy} onPhoto={(photo) => run(() => api.setPhoto(photo), t.profPhotoSaved)} onProblem={setStatus} />
            {profile?.photo && <button type="button" className="btn-line" data-photo-remove disabled={busy} onClick={() => run(() => api.deletePhoto(), '')}>{t.profPhotoRemove}</button>}
          </div>
          <p className="hint">{t.profPhotoHint}</p>
        </section>
      )}
      <section className="panel" aria-label={t.edit}>
        <div className="row">
          <a className="btn-line" href="#/edit">{t.edit}</a>
          <OtherCards />
          <button type="button" className="btn-line" data-logout onClick={signOut}>{logoutArmed ? t.logoutSure : t.logout}</button>
          {/* While signing out asks, its warning and the copy button come right under it: deleting steps aside. */}
          {!logoutArmed && <button type="button" className="btn-line btn-danger" data-delete onClick={remove}>{deleteArmed ? t.delSure : t.del}</button>}
        </div>
        {deleteArmed && <p className="hint" role="alert" data-delete-warning>{t.delWarn}</p>}
        {logoutArmed ? (
          <div className="row" data-logout-warning role="alert" ref={warning}>
            <p className="hint">{t.logoutWarn}</p>
            <button type="button" className="btn-line" data-copy-armed onClick={() => void copyKey(link)}>{t.copyKey}</button>
          </div>
        ) : <p className="hint" data-signed-in>{t.signedIn}</p>}
        <details className="more" data-other-device>
          <summary>{t.otherDevice}</summary>
          <div className="row"><button type="button" className="btn-line" data-copy onClick={() => void copyKey(link)}>{t.copyKey}</button></div>
          <p className="hint">{t.keyWarning}</p>
        </details>
        {mailLine && <p className="hint mail-line">{mailLine}</p>}
      </section>
      <p className="status-live" aria-live="polite">{status}</p>
    </section>
  );
}
