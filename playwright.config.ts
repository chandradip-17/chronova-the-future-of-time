import { defineConfig } from '@playwright/test';

const PORT = 4180;
/** Set PW_BASE_URL to test a deployed site instead of a local build. */
const live = process.env.PW_BASE_URL;

/** Runs against the production build served by the real server, without any AI credentials. */
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // More than this distorts the tests that measure real time.
  workers: 6,
  timeout: 20_000,
  expect: { timeout: 5_000 },
  reporter: 'list',
  use: {
    baseURL: live ?? `http://localhost:${PORT}`,
    // Uses the installed Chrome. Set PW_CHANNEL=chromium after `npx playwright install chromium`.
    channel: process.env.PW_CHANNEL ?? 'chrome',
    timezoneId: 'Asia/Kolkata',
    locale: 'en-GB',
    serviceWorkers: 'block',
    screenshot: 'only-on-failure',
  },
  webServer: live ? undefined : {
    command: 'npm run build && npm start',
    url: `http://localhost:${PORT}/api/status`,
    reuseExistingServer: true,
    timeout: 120_000,
    env: { PORT: String(PORT), ANTHROPIC_API_KEY: '', ANTHROPIC_AUTH_TOKEN: '', CHRONO_AI_ENABLED: '' },
  },
});
