<h1 align="center">Wrapped Audio Twin</h1>

<p align="center">
  Find the person behind the anonymous “Audio Twin” that Spotify Wrapped showed you.
</p>

<p align="center">
  <a href="https://wrappedaudiotwin.com/"><strong>wrappedaudiotwin.com</strong></a>
  &nbsp;·&nbsp;
  <a href="https://wrappedaudiotwin.com/audio-twin-match/">Try the matching in your browser</a>
  &nbsp;·&nbsp;
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<p align="center">
  <a href="https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml"><img alt="Test" src="https://github.com/Abuarchiv/Wrapped-audio-twin/actions/workflows/test.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue.svg"></a>
  <img alt="Node 24" src="https://img.shields.io/badge/node-24-339933.svg">
</p>

<p align="center">
  <img src="docs/screenshots/home.jpg" width="250" alt="Home page: “Find your Spotify Audio Twin”, with a button to start the search">
  <img src="docs/screenshots/form.jpg" width="250" alt="Step 1 of the form: what the twin card said, typed in or read from screenshots">
  <img src="docs/screenshots/match.jpg" width="250" alt="A match: place, age, star sign and listening time of the card, each marked as fitting">
</p>

Spotify Wrapped shows you an anonymous “Audio Twin”: a place, an age, a few artists, but no name. This site lets the
two people behind such a pair find each other. Both enter their own card, whenever they like. A match is shown when
two cards clearly describe each other, never just because someone is the most similar person in the database, and a
contact detail appears only after both have confirmed and both have chosen to share it.

> [!NOTE]
> An independent fan project. It is not affiliated with, endorsed by or connected to Spotify, and it uses no
> Spotify account, API or asset.

## How it works

1. **Enter the card.** Pick your Wrapped screenshots or type in what the twin card says, plus the same few facts
   about yourself. The screenshots are read in your browser and are never uploaded.
2. **Keep the link.** Saving returns a private link. It is the only key to your search: there is no account and no
   password.
3. **Wait for the other side.** People rarely search at the same moment. When someone enters a card that fits
   yours, you see it the next time you open your link, or by email if you asked for one.
4. **Decide together.** Both look at the two cards side by side. A contact detail is exchanged only after two yeses.

## What the site promises, and where the code keeps it

| Promise | How | Code |
|---|---|---|
| Screenshots never leave the device | Tesseract.js reads them in the browser. The Content Security Policy allows connections to the site's own origin only. | [`src/client/scan.ts`](src/client/scan.ts), [`src/server/headers.ts`](src/server/headers.ts) |
| No accounts | Saving returns a random 32-byte key that is stored only as a SHA-256 hash. It travels after the `#` of the link, which browsers never send to a server. | [`src/server/api.ts`](src/server/api.ts), [`src/client/session.ts`](src/client/session.ts) |
| Cards cannot be browsed | There is no list or search endpoint. The public `/api/pulse` returns a count and at most 40 centres of a 5° grid. | [`src/server/api.ts`](src/server/api.ts) |
| Your own location stays coarse | It is rounded to 0.1° (about 10 km) before it is stored. | [`src/server/entry.ts`](src/server/entry.ts) |
| Contact needs two yeses | Both sides confirm the match, and both opt in to sharing, before either sees the other's contact. | [`src/domain/match.ts`](src/domain/match.ts) |
| Nothing is kept forever | A card is deleted after 180 days without a change, or at once by its owner. | [`src/server/api.ts`](src/server/api.ts) |
| Email is opt-in | The address is confirmed first, and no card detail appears in a mail. | [`src/server/mail.ts`](src/server/mail.ts) |
| No tracking | No analytics and no third-party requests. The only cookie remembers a language picked in the footer. | [`src/server/headers.ts`](src/server/headers.ts), [`src/proxy.ts`](src/proxy.ts) |

## Matching

Matching follows the Fellegi-Sunter model of record linkage. A card has two halves: what Wrapped said about your
twin (the *claim*) and what you say about yourself (*self*). Each field of one person's claim is compared with the
other person's self, and adds or removes evidence:

```
bits = log2( P(outcome | same pair) / P(outcome | two random people) )
```

How common a value is among random people is estimated from the stored cards, so “lives in Berlin” counts for less
than “lives in Tromsø”. A missing field adds nothing; it is never a contradiction.

- A pair is shown when its evidence exceeds `max(20, log2(n) + 10)` bits for `n` stored cards **and** leads the
  runner-up by at least 8 bits. A lookalike that is merely the best available is not a match.
- Evidence in one direction only needs 10 bits more. When both cards describe each other, chance is practically
  ruled out.
- Both twins see the same artist pair on their connection card, so the two connection cards are compared with
  each other as well.
- Twins almost never live in the same country, so two people from one country count against a match unless their
  connection cards agree completely.
- A plausible card below the bar is offered behind a check question: name the second artist on the connection
  card. A wrong answer reveals nothing about the other person, and tries are limited to five an hour.

The rules live in [`src/domain/match.ts`](src/domain/match.ts) and run unchanged on the server and in the browser.
[`test/stress.test.ts`](test/stress.test.ts) measures false and missed matches on thousands of invented cards, and
the [interactive demo](https://wrappedaudiotwin.com/audio-twin-match/) lets you change a card and watch the score.
The probabilities for true pairs are assumptions, not values fitted to real pairs; the file says so where it
matters.

## Getting started

Requires [Node.js](https://nodejs.org/) 24.

```sh
git clone https://github.com/Abuarchiv/Wrapped-audio-twin.git
cd Wrapped-audio-twin
npm ci
npm run seed     # optional: 73 invented cards, prints three example links
npm run dev      # http://localhost:4173
```

Development needs no configuration, account or database server. Cards go into SQLite (`data/twin.db`) and emails
are written to `data/outbox.log` instead of being sent.

| Command | What it does |
|---|---|
| `npm run dev` | Development server on port 4173 |
| `npm run build` / `npm start` | Production build and server (needs `DATABASE_URL` or `SQLITE_FILE`) |
| `npm run check` | Typecheck, lint and unit tests in one go |
| `npm run typecheck` | TypeScript, strict |
| `npm run lint` | ESLint with the Next.js rules |
| `npm test` | Unit and API tests on Node's built-in test runner (about a minute) |
| `npm run test:e2e` | Playwright: builds the site and drives it in a browser (about 3 minutes) |

### Configuration

Everything is optional locally. [`.env.example`](.env.example) has the full list.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string. Required in production. |
| `DB_SSL_CA_B64` | Base64 of a CA certificate to pin for the database connection |
| `PUBLIC_URL` | Public origin, used for canonical URLs, the sitemap and links in emails |
| `RESEND_API_KEY`, `MAIL_FROM` | Sending match notifications. Without them the site does not offer email. |
| `IP_SALT` | Salts the hashed addresses behind the rate limit |
| `SQLITE_FILE` | Another SQLite file than `data/twin.db`; `:memory:` works |

## Architecture

Next.js (Pages Router) and React with strict TypeScript. Pages are generated statically; one API route holds all
server logic. PostgreSQL in production and SQLite locally run the same SQL. Runtime dependencies are `next`,
`react`, `react-dom` and `pg`.

```mermaid
flowchart LR
  subgraph Browser
    shots["Wrapped screenshots"] -->|read on the device| form["Card form"]
    form --> key["Private key, kept after the #"]
  end
  form -->|form values only| api["/api (one route)"]
  key -->|Authorization header| api
  api --> match["Matching rules"]
  api --> db[("PostgreSQL / SQLite")]
  api -.->|"opt-in, no card details"| mail["Email"]
```

| Path | Purpose |
|---|---|
| `src/pages/` | Routes: home, guides, licences, 404, and `api/[...route].ts` as the single API entry |
| `src/components/` | Interface: page shell, home story, the card form, “my search”, the match story |
| `src/client/` | Browser logic without React: WebGL scene, places, screenshot import, form draft, private comparison, share poster |
| `src/server/` | API, validation of untrusted input, storage (`pg` / `node:sqlite`), email, security headers |
| `src/domain/` | Shared by browser and server: languages, addresses, card types, matching rules |
| `src/i18n/` | Interface texts in English, German, Spanish, Portuguese and French |
| `src/content/` | Guides and legal texts |
| `src/proxy.ts` | Picks the language of the bare address `/` |
| `scripts/` | `prebuild.ts` (city files, `robots.txt`, sitemap), `seed.ts`, `indexnow.ts`, `build-cities.py` |
| `test/`, `e2e/` | Unit and API tests, end-to-end tests |

### Decisions worth knowing

- **Pages Router and webpack.** The site ships a strict Content Security Policy (`default-src 'self'`, no inline
  scripts or styles). The Pages Router renders static HTML that needs no inline script, so the policy works without
  nonces and every page can be served from the CDN.
- **App views live behind the `#`.** The form, “my search” and the legal texts are views of the page you are on
  (`#/add`, `#/me`, `#/compare`, `#/privacy`, …), so the server never learns which one is open. The German names
  the site started with (`#/eintragen`, `#/ich`, …) keep working, because emails with those links are out there.
- **Private comparison.** Two people who already found each other can compare cards at `#/compare`. The card
  travels in the link fragment and is scored in the browser; nothing is sent or stored.
- **Links in emails come from configuration** (`PUBLIC_URL`), never from a request header.
- **One matcher.** Server and browser import the same module, so the demo and the comparison cannot drift from
  what the search does.

### API

All routes are JSON. A card is addressed by its key: `Authorization: Bearer <key>`.

| Route | Purpose |
|---|---|
| `POST /api/entries` | Save a card. Returns the key. |
| `GET` / `PUT` / `DELETE /api/me` | Read, change or delete your card and see its matches |
| `PUT /api/me/email` | Set or remove the address for notifications |
| `POST /api/me/verdict` | Confirm or reject a match, share contact |
| `POST /api/me/candidate` | Answer the check question of a possible match, or dismiss it |
| `POST /api/mail` | Confirm an email address or unsubscribe |
| `GET /api/pulse` | Public: number of cards and coarse grid cells |

## Languages

English, German, Spanish, Portuguese and French. English lives at `/`, the others under `/de/`, `/es/`, `/pt/` and
`/fr/`. Every page exists in all five and names the other four to search engines.

An address with a prefix always shows that language. Only the bare `/` follows the visitor, in this order:

1. a language they picked in the footer (remembered in a cookie),
2. the country the request comes from, where one of the five languages is clearly the everyday one,
3. the language of their device (`Accept-Language`),
4. English.

Countries with several of the five languages, such as Switzerland, Belgium or Canada, skip step 2. A request
without a known country and without a language gets English. Invitation and comparison links name no language:
they open in the language of whoever receives them. The rules are in
[`src/domain/preferred-locale.ts`](src/domain/preferred-locale.ts).

To add a language:

1. Add the code to `LOCALES` in `src/domain/locales.ts` (and to `OG_LOCALES` and `LOCALE_NAMES`), and its countries
   to `src/domain/preferred-locale.ts`.
2. Add `src/i18n/<code>.ts`, the legal texts in `src/content/legal.ts`, the guides in `src/content/guides/` and the
   mail texts in `src/server/mail.ts`.

TypeScript and the test “every language is complete” report whatever is still missing.

## Deployment

The site runs on Vercel with a PostgreSQL database. A production build takes its public address from `PUBLIC_URL`,
or from the Vercel project. Preview builds have none and therefore claim no canonical URL and ship no sitemap.

- **Production.** Vercel builds `main` for [wrappedaudiotwin.com](https://wrappedaudiotwin.com). `vercel.json`
  sets the build command and the Frankfurt region. Production has `DATABASE_URL`, `DB_SSL_CA_B64`, `PUBLIC_URL`,
  `IP_SALT`, `RESEND_API_KEY` and `MAIL_FROM`.
- **Preview.** Vercel protects previews with a login. They use a database of their own and a separate `IP_SALT`.
  `PUBLIC_URL` and the mail variables exist in production only, so a preview sends no mail.
- **Country detection** reads the `x-vercel-ip-country` header. On a host that does not set it, the language of
  `/` follows the device alone.
- **After changing environment variables**, redeploy the environment they belong to. A healthy production
  answers 200 on `/`, `/sitemap.xml` and `/api/pulse/`, and `/api/pulse/` reports `"mail": true`. On a 503, check
  the database connection and its TLS settings first.

## Contributing

Bug reports, fixes and translations are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) covers setup, the checks a pull
request has to pass and the ground rules; the [Code of Conduct](CODE_OF_CONDUCT.md) applies to everyone taking
part. Please report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License and trademarks

Code: [Apache License 2.0](LICENSE). Third-party material (Tesseract.js, the fonts, place names from GeoNames, map
outlines from Natural Earth) is listed in [NOTICE](NOTICE) and on the site's
[licences page](https://wrappedaudiotwin.com/credits/).

The license grants no right to names, logos or trademarks. “Spotify” and “Wrapped” are trademarks of Spotify AB.
The brand mark in the site's header comes from ManaWG; this is not a ManaWG project.
