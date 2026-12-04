import { createPortal } from 'react-dom';
import type { HomeView } from '../client/hash-route.ts';
import type { MeResponse } from '../domain/types.ts';
import { useApp } from './app-context.ts';

/**
 * Twin, People, Messages: at the bottom on a phone, as in an app, and at the top on a wide screen. The bar sits on
 * the document, not inside <main>: there it would lie under the top row's veil and the footer.
 */
export function HomeTabs({ tab, data }: { tab: HomeView; data: MeResponse | null }) {
  const { t } = useApp();
  // Before the search is loaded (or when it cannot be) the tabs are there without their dots.
  const unread = data?.chats.reduce((n, c) => n + c.unread, 0) ?? 0;
  const answer = data?.status.links.filter((l) => l.me.confirm == null).length ?? 0;
  const items = [
    { view: 'me', label: t.tabTwin, waiting: answer },
    { view: 'people', label: t.tabPeople, waiting: data?.people.hi ?? 0 },
    { view: 'messages', label: t.tabMessages, waiting: unread },
  ] as const;
  return createPortal(
    <nav className="tabs" aria-label={t.tabsLabel}>
      {items.map((item) => (
        <a key={item.view} href={`#/${item.view}`} data-tab={item.view} aria-current={tab === item.view ? 'page' : undefined}>
          <span className="tab-label">
            {item.label}
            {item.waiting > 0 && <span className="dot" data-tab-waiting={item.waiting}><span className="sr">{t.chat.unread(item.waiting)}</span></span>}
          </span>
        </a>
      ))}
    </nav>,
    document.body,
  );
}
