import { defineConfig, devices } from '@playwright/test';

// E2E_PORT lets parallel checkouts (worktrees) test side by side without reusing each other's server.
const PORT = Number(process.env.E2E_PORT) || 4391;

// End-to-end tests run against a production build with an in-memory database, so they never touch real cards.
export default defineConfig({
  testDir: 'e2e',
  // The tests share one server and its rate limits, so one worker runs them one after the other. Each test still counts
  // as a unit of its own, so that --shard (CI) splits by test and not by file: site.spec.ts alone is over half the time.
  fullyParallel: true,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  // The animated scene is rendered in software where there is no graphics card (CI), which slows every step down.
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: { baseURL: `http://localhost:${PORT}`, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] }, grep: /@phone/ },
  ],
  webServer: {
    command: `npm run build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/api/pulse/`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: { SQLITE_FILE: ':memory:', PUBLIC_URL: 'https://twin.example', E2E_CARDS_PER_HOUR: '300', E2E_MAILS_PER_HOUR: '100', E2E_PULSE_PER_HOUR: '100000' },
  },
});
