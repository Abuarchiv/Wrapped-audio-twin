import { useLayoutEffect } from 'react';
import type { ComponentType } from 'react';
import { useSite } from './app-context.ts';
import { useTitleFocus } from './hooks.ts';

// The views behind the "#" are fetched when one opens (Shell.tsx). Until a view has rendered, the waiting mark of
// public/route.js stands in for it: the page's content and footer stay hidden behind it, so nobody sees an empty page,
// and the footer does not jump when the view arrives.

/** Set after one reload for a view that could not be fetched, and cleared by the next view that renders. */
const RELOADED = 'wat.view-reload';
const waiting = (): void => document.documentElement.setAttribute('data-app', '');
const done = (): void => document.documentElement.removeAttribute('data-app');

/**
 * The view as fetched: its first render takes the waiting mark away. A layout effect, so it runs before the view's own
 * effects, which move focus to its heading: a heading inside hidden content cannot take focus.
 */
export function shown<P extends object>(View: ComponentType<P>): ComponentType<P> {
  return function Shown(props: P) {
    useLayoutEffect(() => {
      done();
      try { sessionStorage.removeItem(RELOADED); } catch { /* no storage: nothing to forget */ }
    }, []);
    return <View {...props} />;
  };
}

/**
 * What stands for a view while it is fetched, and when that failed. The host keeps no files of an older build (no Skew
 * Protection), so after a deploy a page opened before it cannot fetch the views it has not opened yet: loading the page
 * again fetches the new ones. Once only, and not offline, so a view that keeps failing says so instead of reloading for ever.
 */
export function ViewLoading({ error }: { error?: Error | null }) {
  const { t } = useSite();
  const failed = Boolean(error);
  const titleRef = useTitleFocus(failed);
  useLayoutEffect(() => {
    if (!failed) { waiting(); return; }
    let again = false;
    try { again = navigator.onLine && sessionStorage.getItem(RELOADED) === null; if (again) sessionStorage.setItem(RELOADED, '1'); } catch { /* no storage: no reload, the message says it */ }
    if (again) location.reload();
    else done();
  }, [failed]);
  if (!failed) return null;
  return (
    <section className="flow solo" data-view-failed>
      <h1 className="title" tabIndex={-1} ref={titleRef}>{t.netError}</h1>
      <div className="row"><button type="button" className="btn" onClick={() => location.reload()}>{t.tryAgain}</button></div>
    </section>
  );
}
