<a href="https://wrappedaudiotwin.com/"><img src="docs/banner.jpg" alt="Who’s your Audio Twin? Add your Wrapped card. If your twin adds theirs, you both get asked." width="100%"></a>

<h1 align="center">Wrapped Audio Twin</h1>

<p align="center">
  Find the person behind the anonymous “Audio Twin” that Spotify Wrapped 2026 showed you.
</p>

<p align="center">
  <a href="https://wrappedaudiotwin.com/"><img alt="Open the app: wrappedaudiotwin.com" src="https://img.shields.io/badge/open%20the%20app-wrappedaudiotwin.com-a1a2f7?style=for-the-badge&labelColor=1f1f1f"></a>
</p>

<p align="center">
  <a href="https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml"><img alt="Test" src="https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <img alt="Node 24" src="https://img.shields.io/badge/node-24-339933.svg">
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" width="200" alt="Home: “Somewhere, someone listens like you.”, with a button to choose screenshots">
  <img src="docs/screenshots/match.jpg" width="200" alt="A match: place, age, star sign and listening time of the card, each marked as fitting">
  <img src="docs/screenshots/connect-mutual.jpg" width="200" alt="Both said yes: the moment the chat opens">
  <img src="docs/screenshots/connect-chat.jpg" width="200" alt="The private chat, text only">
</p>

Spotify Wrapped shows you an “Audio Twin”: a place, an age, a few artists, but no name. Here the two people behind
such a pair can find each other. An independent fan project, not affiliated with Spotify.

Mentioned by TechCrunch: [Someone made a website to help you find your Spotify Wrapped Audio Twin](https://techcrunch.com/2026/12/02/someone-made-a-website-to-help-you-find-your-spotify-wrapped-audio-twin/) (2 December 2026) and [Sorry, folks, you might not be your Spotify Wrapped Audio Twin's twin](https://techcrunch.com/2026/12/03/sorry-folks-you-might-not-be-your-spotify-wrapped-audio-twins-twin/) (3 December 2026).

In your language: [Find your Spotify Audio Twin (English)](https://wrappedaudiotwin.com/) ·
[Spotify Wrapped Twin finden (Deutsch)](https://wrappedaudiotwin.com/de/) ·
[Encuentra a tu Audio Twin de Spotify (Español)](https://wrappedaudiotwin.com/es/) ·
[Encontre seu Audio Twin do Spotify (Português)](https://wrappedaudiotwin.com/pt/) ·
[Trouve ton jumeau musical Spotify (Français)](https://wrappedaudiotwin.com/fr/) ·
[Trova il tuo gemello musicale Spotify (Italiano)](https://wrappedaudiotwin.com/it/) ·
[Vind je Spotify-muziektweeling (Nederlands)](https://wrappedaudiotwin.com/nl/) ·
[Znajdź muzycznego bliźniaka ze Spotify (Polski)](https://wrappedaudiotwin.com/pl/) ·
[Spotify ses ikizini bul (Türkçe)](https://wrappedaudiotwin.com/tr/)

Guides: [What is a Spotify Audio Twin?](https://wrappedaudiotwin.com/what-is-audio-twin/) ·
[How to find your Audio Twin](https://wrappedaudiotwin.com/audio-twin/) ·
[Audio Twin not showing up](https://wrappedaudiotwin.com/audio-twin-not-showing/) ·
[Can you contact your Audio Twin?](https://wrappedaudiotwin.com/contact-audio-twin/) ·
[Audio Twin FAQ](https://wrappedaudiotwin.com/audio-twin-faq/) ·
[Is an Audio Twin finder safe?](https://wrappedaudiotwin.com/is-audio-twin-finder-safe/) ·
[Audio Twin finders compared](https://wrappedaudiotwin.com/audio-twin-finders-compared/) ·
[Audio Twin finden (Deutsch)](https://wrappedaudiotwin.com/de/audio-twin/) ·
[Encontrar tu gemelo musical (Español)](https://wrappedaudiotwin.com/es/audio-twin/) ·
[Encontrar seu gêmeo musical (Português)](https://wrappedaudiotwin.com/pt/audio-twin/) ·
[Trouver ton jumeau musical (Français)](https://wrappedaudiotwin.com/fr/audio-twin/)

## How it works

1. Enter what your twin card says, from a screenshot or by hand.
2. Keep the private link you get. There is no account and no password.
3. When your twin enters their card, you both see the match.
4. When you both say yes, a private chat opens on the site: text only, with first lines drawn from the music you
   share. A contact detail is shown only if you added one.
   If you switched on “say yes for me” when a card mirrors yours without doubt, your yes is given in advance, and the
   chat still opens only once the other person has said yes too. "Without doubt" asks for more than the shared artists:
   each card must also fit what the other person told about themselves on at least three facts, so add your own details.
5. No twin yet? You see people who listen like you, and the same two-yes rule applies.

## Install

The site is an installable app. In Chrome, Edge or on Android use the “Install app” link in the footer; on iPhone and
iPad tap Share, then Add to Home Screen. See [docs/architecture.md](docs/architecture.md#installable-app).

## Privacy

- Screenshots are read in your browser and never uploaded.
- Nobody can browse or search the cards.
- Your location is stored rounded to about 10 km.
- Cards expire after 180 days without a visit. No analytics, no third-party requests.

## Development

Requires Node.js 24. No configuration: SQLite and a mail log file stand in for the production services.

```sh
npm ci
npm run dev        # http://localhost:4173
npm run check      # typecheck, lint, unit tests
npm run test:e2e   # end-to-end tests in a browser
```

Built with Next.js, React and TypeScript, with PostgreSQL in production. The matching rules, the API, language
routing and deployment are described in [docs/architecture.md](docs/architecture.md).

## Contributing

Bug reports, fixes and translations are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md) and the
[Code of Conduct](CODE_OF_CONDUCT.md). Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

[Apache-2.0](LICENSE). Third-party material is listed in [NOTICE](NOTICE). “Spotify” and “Wrapped” are trademarks of
Spotify AB; the brand mark in the site's header comes from ManaWG and is not covered by the license.
