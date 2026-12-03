// Response headers for every page and file. The Content Security Policy allows nothing but the site's own origin:
// no inline scripts, no inline styles, no third-party hosts. That is why the site uses the Pages Router built with
// webpack (see README, "Architecture"): it is the Next.js setup that needs no inline script.
export interface Header { key: string; value: string }

const CSP = [
  "default-src 'self'",
  "img-src 'self' data: blob:", // blob: the generated search poster; data: the select and checkbox icons in the stylesheet
  "style-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'", // WebAssembly: text recognition for screenshots, which runs in the browser
  "worker-src 'self'", // the service worker of the installable app, and the text recognition workers
  "manifest-src 'self'", // the web app manifest
  "connect-src 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "form-action 'self'",
];
// `next dev` needs eval for React Refresh, injects styles as <style> elements and talks to its own WebSocket.
const DEV_CSP = CSP.map((directive) =>
  directive.startsWith('style-src') ? "style-src 'self' 'unsafe-inline'"
    : directive.startsWith('script-src') ? "script-src 'self' 'unsafe-eval' 'wasm-unsafe-eval'"
      : directive.startsWith('connect-src') ? "connect-src 'self' ws:"
        : directive);

export const securityHeaders = (dev = false): Header[] => [
  { key: 'content-security-policy', value: (dev ? DEV_CSP : CSP).join('; ') },
  { key: 'referrer-policy', value: 'no-referrer' },
  { key: 'x-content-type-options', value: 'nosniff' },
  { key: 'permissions-policy', value: 'geolocation=(self), camera=(), microphone=()' },
];

/** Files whose content never changes under the same name. */
export const IMMUTABLE: Header = { key: 'cache-control', value: 'public, max-age=31536000, immutable' };
/** The service worker file: revalidated on every check, so a new version reaches installed apps within a day. */
export const NO_CACHE: Header = { key: 'cache-control', value: 'no-cache' };
/** The land mask and the city lists change rarely and have fixed names: one week. */
export const ONE_WEEK: Header = { key: 'cache-control', value: 'public, max-age=604800' };
