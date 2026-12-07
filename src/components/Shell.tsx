import dynamic from 'next/dynamic';
import Head from 'next/head';
import Link from 'next/link';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { api, ApiError } from '../client/api.ts';
import { attention, initialsOf } from '../client/cards.ts';
import { hashStore, isHomeView } from '../client/hash-route.ts';
import type { View } from '../client/hash-route.ts';
import { viewTitle } from '../client/view-title.ts';
import { keyFromHash, session } from '../client/session.ts';
import { createStage } from '../client/stage.ts';
import type { Stage } from '../client/stage.ts';
import { LOCALES, LOCALE_NAMES, isLocale, pagePath, REPO_URL } from '../domain/locales.ts';
import type { Locale, PageSlug } from '../domain/locales.ts';
import { LOCALE_COOKIE } from '../domain/preferred-locale.ts';
import type { MailState, PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import { AppContext, SiteContext } from './app-context.ts';
import type { App, Site } from './app-context.ts';
import { useHashRoute, useLayoutTick, useOfferedKey, useSessionKey } from './hooks.ts';
import { InstallButton } from './InstallButton.tsx';
import { shown, ViewLoading } from './lazy-view.tsx';
import { Mark } from './Mark.tsx';
import { NowPill } from './NowPill.tsx';

// A guide or the home page shows its own content until the "#" names a view, and every view renders only once the stage
// exists: the views are fetched when one opens, so the first picture of a page waits for none of them. Until a view has
// rendered, or when it cannot be fetched, lazy-view.tsx says what shows.
const Flow = dynamic(() => import('./Flow.tsx').then((m) => shown(m.Flow)), { ssr: false, loading: ViewLoading });
const EditFlow = dynamic(() => import('./Flow.tsx').then((m) => shown(m.EditFlow)), { ssr: false, loading: ViewLoading });
const Me = dynamic(() => import('./Me.tsx').then((m) => shown(m.Me)), { ssr: false, loading: ViewLoading });
const ProfilePage = dynamic(() => import('./Profile.tsx').then((m) => shown(m.ProfilePage)), { ssr: false, loading: ViewLoading });
const KeyForm = dynamic(() => import('./KeyForm.tsx').then((m) => shown(m.KeyForm)), { ssr: false, loading: ViewLoading });
const SavedStory = dynamic(() => import('./SavedStory.tsx').then((m) => shown(m.SavedStory)), { ssr: false, loading: ViewLoading });
const MailAction = dynamic(() => import('./MailAction.tsx').then((m) => shown(m.MailAction)), { ssr: false, loading: ViewLoading });
const Pulse = dynamic(() => import('./Pulse.tsx').then((m) => shown(m.Pulse)), { ssr: false, loading: ViewLoading });
const Peek = dynamic(() => import('./Peek.tsx').then((m) => shown(m.Peek)), { ssr: false, loading: ViewLoading });
// The legal texts of all nine languages are only fetched when someone opens them, and so is the private comparison
// with the matching code it runs in the browser.
const LegalPage = dynamic(() => import('./LegalPage.tsx').then((m) => shown(m.LegalPage)), { ssr: false, loading: ViewLoading });
const Compare = dynamic(() => import('./Compare.tsx').then((m) => shown(m.Compare)), { ssr: false, loading: ViewLoading });
const TasteSend = dynamic(() => import('./Taste.tsx').then((m) => shown(m.TasteSend)), { ssr: false, loading: ViewLoading });
// The page a recognition link opens needs none of that until someone follows such a link.
const Recognise = dynamic(() => import('./Recognise.tsx').then((m) => shown(m.Recognise)), { ssr: false, loading: ViewLoading });

export interface ShellProps {
  locale: Locale;
  /** The texts of this language. Loaded per language by _app, so a visit carries only its own dictionary. */
  t: Messages;
  /** Whether this is the home page, with the scrolling story. Every other page is one to read. */
  home: boolean;
  /** The guide this page shows, or '' for any other page. */
  slug: PageSlug;
  /** The page's own content, shown whenever the hash names no view. */
  children: ReactNode;
}

const PULSE_SEEN = 'wat.pulse';
const AWAY_MS = 60_000;
// The footer leads to every guide, on every page: this is how search engines reach them from the home page.
export const GUIDE_LINKS = ['what-is-audio-twin', 'audio-twin-match', 'audio-twin-card-checklist', 'audio-twin-not-showing', 'contact-audio-twin', 'spotify-wrapped-2026', 'audio-twin-faq', 'is-audio-twin-finder-safe', 'audio-twin-finders-compared'] as const;

/** A card with no name and no artists of its own has no initial: a "?" reads as help, a person reads as "mine". */
function Person() {
  return <svg className="own-person" viewBox="0 0 16 16" width="16" height="16" focusable="false"><circle cx="8" cy="5.2" r="2.9" fill="currentColor" /><path d="M2.4 14c.5-3 2.8-4.7 5.6-4.7s5.1 1.7 5.6 4.7z" fill="currentColor" /></svg>;
}

/** Everything around the content: the scene behind it, header and footer, and the views that live behind the "#". */
export function Shell({ locale, t, home, slug, children }: ShellProps) {
  const mainRef = useRef<HTMLElement>(null);
  const wordRef = useRef<HTMLParagraphElement>(null);
  const [lastMail, setLastMail] = useState<MailState>(null);
  const [newCardStep, setNewCardStep] = useState(0);
  const offered = useOfferedKey();
  const keepRef = useRef<HTMLButtonElement>(null);
  // The question is a dialog: focus goes to the safe answer, and the page under it waits (see `inert` on main).
  useEffect(() => { if (offered) keepRef.current?.focus(); }, [offered]);
  const [stage, setStage] = useState<Stage | null>(null);
  const [storyOpen, setStoryOpen] = useState(false);
  const [pulse, setPulse] = useState<{ data: PulseResponse | null; fresh: number; failed: boolean }>({ data: null, fresh: 0, failed: false });
  const layout = useLayoutTick();
  const sessionKey = useSessionKey();
  const route = useHashRoute();
  // Views need the stage, and the stage needs the canvas: until it exists, the page's own content stays.
  const view: View | null = stage ? route.view : null;

  // The stage lives exactly as long as its canvas is in the document.
  const attachCanvas = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const created = createStage(canvas, wordRef.current);
    setStage(created);
    return () => { created.destroy(); setStage(null); };
  }, []);

  // public/route.js held the page's own content back for a link into the app. A view takes the mark away once it has rendered
  // (lazy-view.tsx); the page's own content does here, once the stage exists, unless a card's home is still about to replace it:
  // then the mark stays until it has. A layout effect on purpose: it runs before the effects that move focus to a heading, and a
  // heading inside hidden content cannot take focus.
  const ownContent = view === null || (view === 'saved' && !sessionKey);
  useLayoutEffect(() => {
    if (stage && ownContent && (view !== null || !sessionKey || !home)) document.documentElement.removeAttribute('data-app');
  }, [stage, ownContent, view, sessionKey, home]);

  // The form is the way in from every page: fetched once the page has nothing else to do, it opens at once, and the installed app
  // keeps it for when it is offline. Not on a connection that asked to save data.
  useEffect(() => {
    if (!stage || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const fetchForm = (): void => { import('./Flow.tsx').catch(() => { /* the form tries again when it opens */ }); };
    if (typeof requestIdleCallback !== 'function') { const timer = setTimeout(fetchForm, 3000); return () => clearTimeout(timer); }
    const handle = requestIdleCallback(fetchForm, { timeout: 5000 });
    return () => cancelIdleCallback(handle);
  }, [stage]);

  // A link that carries the key ("#/me?k=…") signs this device in. The key then leaves the address bar.
  useEffect(() => {
    const key = keyFromHash(hashStore.get());
    if (!key) return;
    // Next.js writes the address it was opened with back into the bar once the page is ready: the same dead key can come around again.
    session.arrive(key);
    hashStore.replace('#/me');
  }, [route]);

  // Someone with a card lands on their home, not on the first page again.
  useEffect(() => {
    if (home && sessionKey && route.view === null && !keyFromHash(hashStore.get())) hashStore.replace('#/me');
  }, [home, sessionKey, route]);

  // One's own mark opens the card. Away from the home, a dot on it says when something waits there: a twin to
  // answer, a hello, or a message to read. Only away from it does the header look itself, again whenever another view opens:
  // on its tabs "my search" has read the card and hands over the initials (setOwnMark), and a second look would cost the
  // server a second search.
  const away = Boolean(sessionKey) && !isHomeView(route.view);
  // A profile shows the tab bar, and the tabs carry the dots there: one's own mark does not say it a second time.
  const marked = away && route.view !== 'profile';
  const [waiting, setWaiting] = useState(0);
  const [markText, setMarkText] = useState('');
  useEffect(() => {
    if (!sessionKey || !away) return;
    let live = true;
    const look = (): void => {
      if (document.visibilityState !== 'visible') return;
      api.me().then((data) => { if (live) { setWaiting(attention(data)); setMarkText(initialsOf(data.entry.alias, data.entry.self.artists)); } }, (err: unknown) => {
        // Away from "my search" nothing else asks: a card that is gone must not stay signed in behind the open page. Any other problem: no dot is the quiet default.
        if (!live || !(err instanceof ApiError && err.status === 401)) return;
        setWaiting(0);
        setMarkText('');
        session.refuse(sessionKey);
      });
    };
    look();
    const timer = setInterval(look, AWAY_MS);
    document.addEventListener('visibilitychange', look);
    return () => { live = false; clearInterval(timer); document.removeEventListener('visibilitychange', look); };
  }, [sessionKey, away, route.view]);

  const refreshPulse = useCallback(() => {
    api.pulse().then((data) => {
      // Counted honestly: how many cards were added since the last visit on this device.
      let last = 0;
      // Blocked storage only means "new since the last visit" cannot be told: the count itself still shows.
      try { last = Number(localStorage.getItem(PULSE_SEEN)) || 0; localStorage.setItem(PULSE_SEEN, String(data.entries)); } catch { /* no memory of earlier visits */ }
      setPulse((prev) => ({ data, fresh: last && data.entries > last ? data.entries - last : prev.fresh, failed: false }));
    }).catch(() => { setPulse((prev) => (prev.failed ? prev : { ...prev, failed: true })); }); // the line stays at "nobody yet"; the view of the numbers says so
  }, []);
  useEffect(refreshPulse, [refreshPulse]);

  // Changing the view starts at the top, and the new picture comes out of the colour. Between the twin's part of
  // a card and one's own, the name of the part crosses the colour.
  const onScreen = view ?? (home ? 'home' : 'guide');
  const previous = useRef(onScreen);
  useLayoutEffect(() => {
    if (previous.current === onScreen) return;
    previous.current = onScreen;
    scrollTo(0, 0);
    stage?.flood();
    // Every view puts focus on its heading when it opens. Coming back home does the same, or focus would be left on the body.
    if (onScreen === 'home') mainRef.current?.querySelector<HTMLElement>('h1')?.focus({ preventScroll: true });
  }, [onScreen, stage]);

  const site = useMemo<Site>(() => ({ locale, t, sessionKey, pulse: pulse.data, pulseNew: pulse.fresh, pulseFailed: pulse.failed, refreshPulse }), [locale, t, sessionKey, pulse, refreshPulse]);
  const app = useMemo<App | null>(
    () => (stage ? { ...site, stage, layout, mainRef, setStoryOpen, lastMail, setLastMail, newCardStep, setNewCardStep, setOwnMark: setMarkText } : null),
    [site, stage, layout, lastMail, newCardStep],
  );

  const changeLanguage = (value: string): void => {
    if (!isLocale(value) || value === locale) return;
    // A choice made here outranks country and device whenever the bare address is opened again (src/proxy.ts).
    document.cookie = `${LOCALE_COOKIE}=${value}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === 'https:' ? '; Secure' : ''}`;
    // A full page load: every text on the page changes with the language.
    location.assign(pagePath(value, slug) + location.hash);
  };

  // Chromium on Windows and Linux and Firefox change the value of a closed list at every arrow key, and with it the page: reaching the ninth
  // language takes eight reloads, each one sending the keyboard back to the top. A choice made with the arrows waits for Enter or for leaving the list.
  const [chosen, setChosen] = useState<string>(locale);
  const byArrow = useRef(false), waitingFor = useRef<string | null>(null);
  const settle = (): void => { const value = waitingFor.current; waitingFor.current = null; if (value) changeLanguage(value); };

  return (
    <SiteContext value={site}>
      <AppContext value={app}>
        <Head>
          <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content" />
          {/* Views behind the "#" replace the page and its <title>: they need one of their own. */}
          {view !== null && <title>{[viewTitle(view, t), 'Wrapped Audio Twin'].filter(Boolean).join(' · ')}</title>}
        </Head>
        <a className="skip" href="#main">{t.skip}</a>
        <p className="flood-word poster" aria-hidden="true" ref={wordRef} />
        <canvas id="field" aria-hidden="true" ref={attachCanvas} />
        {/* The story frame of the brand book (chapter 10): the way in on the left, the mark in the story colour and one's own mark on the right. */}
        <header className="bar">
          {/* A landmark only while it holds its link: an empty one leads screen readers nowhere. The cell keeps the grid either way. */}
          {onScreen === 'home' && !sessionKey
            ? <nav className="bar-nav" aria-label="Wrapped Audio Twin"><a className="bar-link" href="#/key">{t.haveKey}</a></nav>
            : <div className="bar-nav" />}
          {pulse.data && pulse.data.entries > 0 && onScreen === 'home' && (
            <NowPill pulse={pulse.data} t={t} locale={locale} />
          )}
          <div className="bar-end">
            {!home
              ? <Link className="mark" href="/" locale={locale} aria-label="Wrapped Audio Twin"><span>Wrapped Audio Twin</span><Mark /></Link>
              : <a className="mark" href="#/" aria-label="Wrapped Audio Twin"><span>Wrapped Audio Twin</span><Mark /></a>}
            <a className="own-mark" href={marked && waiting > 0 ? '#/me' : '#/card'} id="mine" aria-label={marked && waiting > 0 ? `${t.manage}, ${t.chat.unread(waiting)}` : t.manage} aria-current={view === 'card' ? 'page' : undefined} hidden={!sessionKey}>
              <span aria-hidden="true">{sessionKey && markText === '?' ? <Person /> : sessionKey && markText ? markText : '·'}</span>
              {marked && waiting > 0 && <span className="dot" data-waiting-count={waiting} />}
            </a>
            {/* What waits is said when it changes, wherever the person is reading: a dot cannot be heard. */}
            <span className="sr" role="status" data-waiting-live>{sessionKey && marked && waiting > 0 ? t.chat.unread(waiting) : ''}</span>
          </div>
        </header>
        {offered && (
          <section className="callout card-swap" role="alertdialog" aria-labelledby="switch-title" aria-describedby="switch-text" data-switch>
            <h2 id="switch-title">{t.switchTitle}</h2>
            <p id="switch-text">{t.switchText}</p>
            <div className="row">
              <button type="button" className="btn" data-switch-yes onClick={() => session.accept()}>{t.switchYes}</button>
              <button type="button" className="btn-line" ref={keepRef} data-switch-no onClick={() => session.decline()}>{t.switchNo}</button>
            </div>
          </section>
        )}
        <main id="main" tabIndex={-1} inert={offered ? true : undefined} data-view={storyOpen ? 'story' : onScreen} ref={mainRef}>
          {view === null ? children
            : view === 'add' ? <Flow key="new" mode="new" />
              : view === 'edit' ? <EditFlow />
                : isHomeView(view) ? <Me tab={view} params={route.params} />
                  : view === 'profile' ? <ProfilePage pair={route.params.get('pair') ?? ''} />
                  : view === 'key' ? <KeyForm />
                    : view === 'saved' ? (sessionKey ? <SavedStory /> : children)
                      : view === 'mail' ? <MailAction stop={route.params.get('do') === 'stop' || route.params.get('do') === 'stopweekly'} weekly={route.params.get('do') === 'stopweekly'} code={route.params.get('c') ?? ''} />
                        : view === 'compare' ? <Compare code={route.params.get('c')} taste={route.params.get('a')} />
                          : view === 'compare/card' ? <Flow key="compare" mode="compare" />
                            : view === 'compare/taste' ? <TasteSend />
                            : view === 'pulse' ? <Pulse />
                            : view === 'peek' ? <Peek />
                            : view === 'you' ? <Recognise params={route.params} />
                            : <LegalPage page={view} />}
        </main>
        <footer className="legal">
          {/* One line on every page: the guides are linked from the guides' own text and from the home page's questions, so "How it works" leads to them. */}
          <Link href="/audio-twin/" locale={locale} id="guide">{t.guide}</Link>
          {/* On the home page the texts open in place, so a card being filled in stays as it is; elsewhere they are pages. */}
          {home ? <a href="#/imprint">{t.imprint}</a> : <Link href="/imprint/" locale={locale}>{t.imprint}</Link>}
          {home ? <a href="#/privacy">{t.privacy}</a> : <Link href="/privacy/" locale={locale}>{t.privacy}</Link>}
          <a href={REPO_URL} className="source" rel="noopener" aria-label={t.sourceLabel}>
            <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
            <span className="source-text">Open Source</span>
          </a>
          <InstallButton t={t} />
          {/* The name is drawn in the footer's small type; the select over it keeps the 16 px text iPhones need not to zoom.
              The item is as wide as the chosen name only: room kept for the longest one pushed it onto a second line on phones.
              On the narrowest phones the code stands in for the name ("FR"), so that Français and Português fit the line too;
              a screen reader hears the select, which names the language in full. */}
          <span className="lang">
            <span aria-hidden="true"><span className="lang-name">{LOCALE_NAMES[isLocale(chosen) ? chosen : locale]}</span><span className="lang-code">{isLocale(chosen) ? chosen : locale}</span></span>
            <select id="lang" aria-label={t.language} value={chosen} onChange={(e) => { setChosen(e.target.value); if (byArrow.current) waitingFor.current = e.target.value; else changeLanguage(e.target.value); }}
              onKeyDown={(e) => { if (e.key === 'Enter') settle(); else byArrow.current = e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End' || e.key === 'PageUp' || e.key === 'PageDown'; }}
              onKeyUp={() => { byArrow.current = false; }} onBlur={settle}>
              {LOCALES.map((l) => <option key={l} value={l} lang={l}>{LOCALE_NAMES[l]}</option>)}
            </select>
          </span>
        </footer>
      </AppContext>
    </SiteContext>
  );
}
