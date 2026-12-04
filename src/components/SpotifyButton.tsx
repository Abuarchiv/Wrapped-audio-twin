import { useEffect, useState } from 'react';
import { api } from '../client/api.ts';
import { SPOTIFY_TEXT } from '../i18n/spotify.ts';
import { useSite } from './app-context.ts';

export function SpotifyButton({ manage = false }: { manage?: boolean }) {
  const { locale, sessionKey } = useSite();
  const [status, setStatus] = useState<{ enabled: boolean; linked: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const t = SPOTIFY_TEXT[locale];

  useEffect(() => {
    let live = true;
    api.spotifyStatus().then((value) => { if (live) setStatus(value); }, () => {});
    return () => { live = false; };
  }, [sessionKey]);

  if (!status || (!status.enabled && (!manage || !status.linked))) return null;
  const toggle = async (): Promise<void> => {
    setBusy(true);
    setFailed(false);
    try {
      if (manage && status.linked) {
        await api.spotifyUnlink();
        setStatus({ ...status, linked: false });
        setBusy(false);
      } else {
        const { url } = await api.spotifyStart(locale, manage);
        location.assign(url);
      }
    } catch { setFailed(true); setBusy(false); }
  };

  return (
    <>
      <button type="button" className="btn-line" disabled={busy} onClick={() => void toggle()}>
        {manage ? (status.linked ? t.disconnect : t.connect) : t.signIn}
      </button>
      {failed && <span className="error" role="alert">{t.error}</span>}
    </>
  );
}
