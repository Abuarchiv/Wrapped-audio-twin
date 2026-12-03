# Wrapped Audio Twin

[Live app](https://wrappedaudiotwin.com/) · [Interactive matching demo](https://wrappedaudiotwin.com/audio-twin-match/) · Built by [Abuarchiv](https://github.com/Abuarchiv)

[![Test](https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml/badge.svg)](https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](LICENSE)

Spotify Wrapped shows you an anonymous "Audio Twin": a place, an age, a few artists, but no name. This site lets the
two people behind such a pair find each other. Both type in their own card, whenever they like. Only unambiguous
matches are reported, never just the most similar person, and a contact detail is shown only after both have
confirmed and both have chosen to share it.

Independent project, not affiliated with Spotify, and not a ManaWG project: only the brand mark in the header comes
from there. The repository contains no Spotify assets.

## Quick start

```sh
npm ci
npm run seed     # optional: 73 invented cards, prints three example links
npm run dev      # http://localhost:4173
```

Node 24 is required. Locally the app needs no configuration: cards go into SQLite (`data/twin.db`) and emails are
written to `data/outbox.log` instead of being sent.

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 4173 |
| `npm run build` / `npm start` | Production build and server |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint with the Next.js rules |
| `npm test` | Unit and API tests on Node's built-in test runner (about 20 seconds) |
| `npm run test:e2e` | Playwright: builds the site and drives it in a browser (about 3 minutes) |
| `npm run check` | Typecheck, lint and unit tests in one go |

## How it works

- **No accounts.** Saving a card returns a random key (32 bytes, stored only as a SHA-256 hash). It lives in the
  link `#/me?k=…`; the part after `#` never reaches a server log.
- **Matching** follows the Fellegi-Sunter model of record linkage: each field of a card adds or removes evidence,
  and a pair is only reported when it is clearly ahead of every alternative. The two connection cards are compared
  with each other as well (both twins see the same artist pair), and a twin in the same country counts against a
  match. Looser fits are offered as candidates behind a check question. `src/domain/match.ts` has the details,
  `test/stress.test.ts` measures it on thousands of invented cards.
- **Privacy by construction.** Cards cannot be browsed. `/api/pulse` returns a count and at most 40 centres of a 5°
  grid, never an entered place. Your own location is rounded to about 10 km before it is stored. Cards expire after
  180 days without a change.
- **Screenshots stay on the device.** Tesseract.js reads the twin cards and a person's own Wrapped summary in the
  browser, in English plus the language of the page, and fills in the form. Fields it was unsure about are marked
  for a second look. Only the form values are submitted.
- **Private comparison.** Two people who already found each other can compare their cards at `#/compare`. A card
  travels in the link fragment and is scored in the browser by the same code the search uses; nothing is stored.
- **Email is opt-in.** An address must be confirmed before anything is sent, each event is mailed once, and no
  card detail ever appears in a mail.

## Architecture

Next.js (Pages Router) with TypeScript, statically generated pages and one API route. PostgreSQL in production,
SQLite locally, both behind the same SQL.

| Path | Purpose |
|---|---|
| `src/pages/` | The routes: home, guides, licences, 404, and `api/[...route].ts` as the single API entry |
| `src/components/` | The interface: page shell, scrolling home story, the six-step form, "my search", the match story |
| `src/client/` | Browser logic without React: the WebGL scene, places, screenshot import, form draft, private comparison, share poster |
| `src/server/` | The API, validation of untrusted input, storage (`pg` / `node:sqlite`), email, security headers |
| `src/domain/` | What browser and server share: languages, addresses, card data, and the matching rules |
| `src/i18n/` | Interface texts in English, German, Spanish, Portuguese and French |
| `src/content/` | Guides and legal texts |
| `scripts/` | `prebuild.ts` (city files, `robots.txt`, sitemap), `seed.ts`, `indexnow.ts`, `build-cities.py` |
| `test/`, `e2e/` | Unit and API tests, end-to-end tests |

Some decisions worth knowing:

- **Pages Router and webpack.** The site ships a strict Content Security Policy (`default-src 'self'`, no inline
  scripts or styles). The Pages Router renders static HTML that needs no inline script, so the policy works without
  nonces and every page can be served from the CDN.
- **App views live behind the `#`.** The form, "my search" and the legal texts are views of the page you are on
  (`#/add`, `#/me`, `#/compare`, `#/privacy`, …), so the server never learns which one is open. The German hash names the site
  started with (`#/eintragen`, `#/ich`, …) keep working, because emails with those links are already out there.
- **The address decides the language.** English is the default at `/`; the other languages live under `/de/`,
  `/es/`, `/pt/` and `/fr/`. Every page exists in all five and names the other four to search engines.
- **Links in emails come from configuration** (`PUBLIC_URL`), never from a request header.

### API

| Route | Purpose |
|---|---|
| `POST /api/entries` | Save a card, returns the key |
| `GET` / `PUT` / `DELETE /api/me` | Read, change or delete your card (`Authorization: Bearer <key>`) |
| `POST /api/me/verdict` | Confirm or reject a possible match, share contact |
| `POST /api/me/candidate` | Claim a possible card by naming the hidden second artist of its connection card (5 tries per hour), or reject it |
| `POST /api/mail` | Confirm an email address or unsubscribe |
| `GET /api/pulse` | Public: number of cards and coarse grid cells |

## Deployment

The site runs on Vercel with a PostgreSQL database. Environment variables are documented in
[`.env.example`](.env.example). A production build takes its public address from `PUBLIC_URL`, or from the Vercel
project; preview builds have none and therefore claim no canonical URL and ship no sitemap.

- **Production.** Vercel builds `main` for [wrappedaudiotwin.com](https://wrappedaudiotwin.com). `vercel.json`
  sets the build command and the Frankfurt region. Production has `DATABASE_URL`, `DB_SSL_CA_B64`, `PUBLIC_URL`,
  `IP_SALT`, `RESEND_API_KEY` and `MAIL_FROM`.
- **Preview.** Vercel protects previews with a login. They use a database of their own and a separate `IP_SALT`.
  `PUBLIC_URL` and the mail variables exist in production only, so a preview sends no mail.
- **After changing environment variables**, redeploy the environment they belong to. A healthy production
  answers 200 on `/`, `/sitemap.xml` and `/api/pulse/`, and `/api/pulse/` reports `"mail": true`. On a 503, check
  the database connection and its TLS settings first.

## Adding a language

1. Add the code to `LOCALES` in `src/domain/locales.ts` (and to `OG_LOCALES` and `LOCALE_NAMES`).
2. Add `src/i18n/<code>.ts`, the legal texts in `src/content/legal.ts`, the guides in `src/content/guides/` and the
   mail texts in `src/server/mail.ts`.

TypeScript and the test "every language is complete" report whatever is still missing.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md). Security reports go to the
address in [SECURITY.md](SECURITY.md).

## License

[Apache License 2.0](LICENSE). Third-party material is listed in [NOTICE](NOTICE) and on the site's
[licences page](https://wrappedaudiotwin.com/credits/).
