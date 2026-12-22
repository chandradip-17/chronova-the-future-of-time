import { test as base, expect, type Page } from '@playwright/test';

/** 10:40 on Wednesday 17 June 2026 in Mumbai. */
export const NOW = new Date('2026-06-17T05:10:00Z');

export const WEATHER = {
  current: { temperature_2m: 31.4, apparent_temperature: 36, relative_humidity_2m: 74, wind_speed_10m: 12, weather_code: 61, is_day: 1 },
};

/** Every test gets canned network answers and fails on any console error or uncaught exception. */
export const test = base.extend<{ page: Page; allowErrors: { value: boolean } }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires a destructured argument
  allowErrors: async ({}, use) => use({ value: false }),
  page: async ({ page, allowErrors }, use) => {
    const problems: string[] = [];
    const failed: string[] = [];
    page.on('pageerror', (e) => problems.push(e.message));
    page.on('requestfailed', (r) => failed.push(`${r.failure()?.errorText} ${r.url()}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(m.text()));
    await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: WEATHER }));
    await page.route('https://geocoding-api.open-meteo.com/**', (r) => r.fulfill({
      json: { results: [{ id: 99, name: 'Tromsø', admin1: 'Troms', country: 'Norway', timezone: 'Europe/Oslo', latitude: 69.65, longitude: 18.96 }] },
    }));
    await use(page);
    if (!allowErrors.value) expect(problems, `Failed requests: ${failed.join(', ') || 'none'}`).toEqual([]);
  },
});

/** Opens a route, optionally with stored data and a fixed clock. */
export async function visit(page: Page, route: string, { stored = {}, at }: { stored?: Record<string, unknown>; at?: Date } = {}) {
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(`chronova:${k}`, JSON.stringify(v));
  }, stored);
  if (at) await page.clock.install({ time: at });
  await page.goto(`/#${route}`);
  // Mounted, so shortcuts are listening.
  await page.getByRole('heading', { level: 1 }).waitFor({ state: 'attached' });
}
export const saved = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(`chronova:${k}`) ?? 'null'), key);
export { expect };
