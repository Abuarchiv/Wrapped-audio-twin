# Contributing

Thanks for taking the time. Bug reports, fixes and translations are all welcome.

## Before you start

- For anything larger than a small fix, open an issue first so we can agree on the direction.
- Security problems do not belong in public issues. See [SECURITY.md](SECURITY.md).

## Setup

```sh
npm ci
npm run dev        # http://localhost:4173, SQLite in data/twin.db, emails in data/outbox.log
```

Node 24 is required. No account, key or database is needed for local work.

## Checks

A pull request has to pass all of these. CI runs the same commands.

```sh
npm run typecheck
npm run lint
npm test                               # unit and API tests, about a minute
npx playwright install chromium        # once
npm run test:e2e                       # builds the site and drives it in a browser, about 3 minutes
```

The unit and API tests use SQLite. Production uses Postgres, and CI runs the same tests against one. To do that
locally, point `TEST_DATABASE_URL` at an empty database (each test file creates a schema of its own in it and removes it):

```sh
TEST_DATABASE_URL=postgres://user:pw@127.0.0.1:5432/wat_test npm test
```

## Ground rules

- Everything in the repository is written in English: code, comments, commit messages, tests. The texts people see
  on the site live in `src/i18n/` and exist in nine languages. A change to one language needs the other eight.
- Comments explain why, not what.
- Behaviour changes come with a test that fails without the change.
- The Content Security Policy is strict (`default-src 'self'`, no inline styles or scripts, no third-party hosts).
  Changes must keep it that way.
- Screenshots people import never leave their device, and no card detail ever goes into an email. Please keep both
  guarantees intact.
- No new dependency for something a few lines of code can do.

## Pull requests

1. Branch from `main`.
2. Keep the change focused. One topic per pull request.
3. Describe what changed and how you verified it.

Pull requests are squash-merged. By contributing you agree that your work is licensed under the
[Apache License 2.0](LICENSE).
