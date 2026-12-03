import { useEffect, useState } from 'react';
import { go } from '../client/hash-route.ts';
import { session } from '../client/session.ts';
import type { MeResponse } from '../domain/types.ts';
import { useApp } from './app-context.ts';
import { useSessionKey } from './hooks.ts';

/** The other cards made or opened on this device, as buttons that switch to them. Cards that are gone drop out. */
export function OtherCards() {
  const { t } = useApp();
  const current = useSessionKey();
  const [cards, setCards] = useState<{ key: string; alias: string }[]>([]);
  useEffect(() => {
    let live = true;
    const others = session.keys().filter((k) => k !== current);
    void Promise.all(others.map(async (key) => {
      try {
        // credentials 'omit': a look at another card must not move the server's cookie to it.
        const res = await fetch('/api/me/', { credentials: 'omit', headers: { authorization: `Bearer ${key}` } });
        return res.ok ? { key, alias: ((await res.json()) as MeResponse).entry.alias ?? '' } : null;
      } catch { return { key, alias: '' }; } // offline: keep the row, the card is still there
    })).then((found) => { if (live) setCards(found.filter((c) => c !== null)); });
    return () => { live = false; };
  }, [current]);
  return cards.map((c) => (
    <button key={c.key} type="button" className="btn-line" data-other-card onClick={() => { session.use(c.key); go('#/card'); }}>{t.otherCard(c.alias)}</button>
  ));
}
