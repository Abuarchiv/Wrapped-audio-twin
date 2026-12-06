import { useId, useState } from 'react';
import { keyLink } from '../client/session.ts';
import { useApp } from './app-context.ts';
import { useCopy } from './hooks.ts';

/**
 * The private link, in plain sight with a button to copy it. It is the only way back from another browser or device:
 * no email carries it (the server keeps only a hash of the key, so it cannot write it into a mail), so it has to be put in front of the person where they are.
 */
export function KeyLink() {
  const { t, locale, sessionKey } = useApp();
  const [copied, setCopied] = useState('');
  const copy = useCopy(setCopied, t.copied);
  const title = useId();
  if (!sessionKey) return null;
  const link = keyLink(location.origin, locale, sessionKey);
  return (
    <section className="panel keybox" data-keylink aria-labelledby={title}>
      <h2 className="say part-title" id={title}>{t.linkTitle}</h2>
      <p className="quiet">{t.linkText}</p>
      <code data-link>{link}</code>
      <div className="row">
        <button type="button" className="btn-line" data-copy-link onClick={() => void copy(link)}>{t.copyKey}</button>
      </div>
      <p className="hint">{t.keyWarning}</p>
      <p className="status-live" aria-live="polite">{copied}</p>
    </section>
  );
}
