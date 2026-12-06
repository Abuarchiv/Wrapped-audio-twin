import { Head, Html, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html>
      <Head>
        <meta name="theme-color" content="#0e0e0e" />
        <meta name="color-scheme" content="dark" />
        <link rel="icon" href="/favicon.png" type="image/png" sizes="64x64" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black" />
        <meta name="apple-mobile-web-app-title" content="Audio Twin" />
        {/* eslint-disable-next-line @next/next/no-sync-scripts -- blocking on purpose: it must run before the first paint (see the file) */}
        <script src="/route.js" />
        {/* No font preloads, on purpose: on a throttled phone (1.6 Mbit/s) the two files (73 KB) shared the line with the stylesheet,
            which then arrived at 0.7 s instead of 0.35 s and held the first paint back by about 0.4 s. The fonts load when the text
            first needs them (font-display: swap, in the stylesheet) and the page is fully dressed no later than the app is. */}
      </Head>
      <body>
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
