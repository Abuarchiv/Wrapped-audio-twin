import { useState } from 'react';
import { invitationLinks } from '../client/share-kit.ts';
import { useSite } from './app-context.ts';
import { useCopy } from './hooks.ts';

/**
 * The plain invitation, before there is a card: the four networks as links (nothing of another site is loaded or sent
 * until a tap) and, where scripts run, one button that copies the text with the link. The same words and links as the
 * end of every guide (`shareEnd`); nothing of a card, no key and no query string is in them.
 */
export function ShareLinks({ copy = false }: { copy?: boolean }) {
  const { t, locale } = useSite();
  const [status, setStatus] = useState('');
  const copyText = useCopy(setStatus, t.copied);
  const links = invitationLinks(t, locale);
  const post = links[0]?.post;
  return (
    <div className="invite">
      <div className="row nets" data-nets>
        {links.map(({ network, name, href }) => (
          <a key={network} className="btn-line" data-net={network} href={href} target="_blank" rel="noopener noreferrer" aria-label={t.shareOn(name)}>{name}</a>
        ))}
        {copy && post && <button type="button" className="btn-line" data-copy={post.url} onClick={() => void copyText(`${post.text} ${post.url}`)}>{t.copyPost}</button>}
      </div>
      {copy && <p className="status-live" aria-live="polite">{status}</p>}
    </div>
  );
}
