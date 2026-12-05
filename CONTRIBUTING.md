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
npm test                               # unit and API tests: 1.5 minutes in CI, 4 to 9 minutes on a laptop
npx playwright install chromium        # once
npm run test:e2e                       # builds the site and drives it in a browser: 15 to 40 minutes on a laptop
```

The whole end-to-end suite runs one test at a time, because all tests share one server and its rate limits. CI
splits it into four shards that each build the site, start their own server and take 2 to 8 minutes. To run one
shard, one file or one test locally:

```sh
npm run test:e2e -- --shard=1/4
npx playwright test e2e/share.spec.ts
npx playwright test -g "Is a card already describing you"
node --test test/api.test.ts           # one file of the unit and API tests
```

CI also runs `npm audit --omit=dev --audit-level=high`: a known high-severity hole in a runtime dependency fails the
build. Dev dependencies are left out because they never reach the live site.

The unit and API tests use SQLite. Production uses Postgres, and CI runs every test file that opens a store or starts
the API (about 40 seconds) against one as well. To do that locally, point `TEST_DATABASE_URL` at an empty database
(each test file creates a schema of its own in it and removes it):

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
