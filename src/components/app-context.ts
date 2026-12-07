import { createContext, useContext } from 'react';
import type { RefObject } from 'react';
import type { Locale } from '../domain/locales.ts';
import type { MailState, PulseResponse } from '../domain/types.ts';
import type { Messages } from '../i18n/index.ts';
import type { Stage } from '../client/stage.ts';

/** What every part of the page can rely on. */
export interface Site {
  locale: Locale;
  t: Messages;
  /** The key to this person's card, if this device knows one. Always null while rendering on the server. */
  sessionKey: string | null;
  /** How many cards are waiting and roughly where. Null until the first answer arrives. */
  pulse: PulseResponse | null;
  /** Cards added since the last visit on this device. */
  pulseNew: number;
  /** The last look at the numbers failed and there is nothing to show yet. */
  pulseFailed: boolean;
  refreshPulse(): void;
}

/** What the interactive views get on top: they only ever render in the browser, once the stage exists. */
export interface App extends Site {
  stage: Stage;
  /** Changes when the window has been resized: scenes depend on it to lay themselves out again. */
  layout: number;
  /** The page's <main> element, for scene measurements passed to CSS. */
  mainRef: RefObject<HTMLElement | null>;
  /** While a match story plays, the page's chrome steps back. */
  setStoryOpen(open: boolean): void;
  /** How the last save went for the email notification, shown once on the next view. */
  lastMail: MailState;
  setLastMail(state: MailState): void;
  /** The step a new card is at. Kept here so a detour to the privacy policy returns to the same step. */
  newCardStep: number;
  setNewCardStep(step: number): void;
  /** The initials on one's own mark in the header. "My search" reads the card anyway and hands them over, so the header does not ask again. */
  setOwnMark(initials: string): void;
}

export const SiteContext = createContext<Site | null>(null);
export const AppContext = createContext<App | null>(null);

export function useSite(): Site {
  const site = useContext(SiteContext);
  if (!site) throw new Error('useSite must be used inside <Shell>');
  return site;
}
export function useApp(): App {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp must be used in a view rendered by <Shell> after hydration');
  return app;
}
/** The app context where it may not exist yet: pages render on the server first and gain the stage after hydration. */
export const useOptionalApp = (): App | null => useContext(AppContext);
