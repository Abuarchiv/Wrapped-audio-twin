import { useState, useSyncExternalStore } from 'react';
import { installStore } from '../client/install.ts';
import type { InstallState } from '../client/install.ts';
import type { Messages } from '../i18n/index.ts';

const none = (): InstallState => 'none';

/** "Install app" in the footer. Shown only where the browser can install the site and it is not running as an app yet. */
export function InstallButton({ t }: { t: Messages }) {
  const state = useSyncExternalStore(installStore.subscribe, installStore.state, none);
  const [hint, setHint] = useState(false);
  if (state === 'none') return null;
  if (hint) return <span id="install-hint" role="status">{t.installHint}</span>;
  return <button type="button" id="install" onClick={() => { if (state === 'prompt') void installStore.prompt(); else setHint(true); }}>{t.install}</button>;
}
