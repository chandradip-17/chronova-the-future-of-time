import { expect, NOW, saved, test, visit } from './fixtures';

test('shows the time, date and cities at once, and keeps ticking', async ({ page }) => {
  await visit(page, '/', { at: NOW });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mumbai, India');
  await expect(page.getByTestId('clock').locator('.sr-only')).toContainText('10:40, Wednesday 17 June 2026');
  await expect(page.getByRole('list', { name: 'Favorite cities' })).toContainText('Tokyo');
  await page.clock.fastForward(60_000);
  await expect(page.getByTestId('clock').locator('.sr-only')).toContainText('10:41');
});

test('the timeline moves every clock and returns to now', async ({ page }) => {
  await visit(page, '/', { at: NOW });
  const tokyo = page.getByRole('list', { name: 'Favorite cities' }).getByRole('listitem').filter({ hasText: 'Tokyo' });
  await expect(tokyo).toContainText('14:10');
  await page.getByTestId('scrubber').focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  await expect(tokyo).toContainText('15:10');
  await expect(page.getByTestId('clock').locator('.sr-only')).toContainText('11:40');
  await page.getByRole('link', { name: 'Plan', exact: true }).first().click();
  await page.getByRole('button', { name: 'Return to now' }).click();
  await page.getByRole('link', { name: 'Now', exact: true }).first().click();
  await expect(tokyo).toContainText('14:10');
});

test('jumping across a clock change uses the right offset', async ({ page }) => {
  await visit(page, '/world', { at: NOW });
  const ny = page.locator('#city-new-york');
  await expect(ny).toContainText('UTC−4');
  await page.getByLabel('Jump to a date').fill('2026-12-17');
  await expect(ny).toContainText('UTC−5');
});

test('visits every page from the navigation', async ({ page }) => {
  await visit(page, '/');
  for (const [link, heading] of [['World', 'The whole world at one moment'], ['Plan', 'Plan'], ['Timers', 'Timers'], ['Focus', 'Focus'], ['Customization studio', 'Studio']] as const) {
    await page.getByRole('link', { name: link, exact: true }).first().click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
  }
  await page.goBack();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Focus');
  await page.goto('/#/nowhere');
  await expect(page.getByTestId('clock')).toBeVisible();
});

test('studio changes apply at once and survive a reload', async ({ page }) => {
  await visit(page, '/studio', { at: NOW });
  await page.getByRole('radio', { name: 'Neon' }).check({ force: true });
  await page.getByRole('radio', { name: 'Light', exact: true }).check({ force: true });
  await page.getByRole('radio', { name: 'Rose' }).check({ force: true });
  await page.getByRole('radio', { name: '12-hour' }).check({ force: true });
  await page.getByRole('switch', { name: 'Weather and daylight' }).uncheck();
  await page.getByRole('button', { name: 'Move Focus today up' }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'rose');
  await page.goto('/#/');
  await expect(page.locator('.face-neon')).toBeVisible();
  await expect(page.getByTestId('clock').locator('.sr-only')).toContainText('AM');
  await expect(page.getByRole('region', { name: 'Your day' }).getByRole('heading', { level: 2 })).toHaveText(['Next up', 'Focus today', 'Best time to reach everyone']);
});

test('home city can be set and released', async ({ page }) => {
  await visit(page, '/studio', { at: NOW });
  await page.getByRole('combobox', { name: 'Change the home city' }).fill('reyk');
  await page.getByRole('option', { name: /Reykjav/ }).click();
  await expect(page.getByText('is set by you.')).toBeVisible();
  await page.goto('/#/');
  await expect(page.getByTestId('clock').locator('.sr-only')).toContainText('5:10');
  await page.goto('/#/studio');
  await page.getByRole('button', { name: 'Follow this device' }).click();
  await expect(page.getByText('follows the time zone of this device.')).toBeVisible();
});

test('a backup can be saved, everything erased, and the backup restored', async ({ page }) => {
  await visit(page, '/studio', { stored: { tasks: [{ id: 't', title: 'Keep me', priority: 'high', due: null, done: false, createdAt: 1 }] } });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save a backup' }).click();
  const file = await (await download).path();
  await page.getByRole('button', { name: 'Erase everything' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Erase everything' }).click();
  expect(await saved(page, 'tasks')).toEqual([]);
  await page.getByLabel('Backup file').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('nope') });
  await expect(page.getByText('That file could not be restored')).toBeVisible();
  // Restoring reloads the page.
  await Promise.all([page.waitForEvent('load'), page.getByLabel('Backup file').setInputFiles(file)]);
  expect(await saved(page, 'tasks')).toMatchObject([{ title: 'Keep me' }]);
});

test('cinematic clock: controls, shortcuts, fading and exit', async ({ page }) => {
  await visit(page, '/cinema', { stored: { settings: { backdrop: 'plain' } } });
  const bar = page.getByRole('toolbar');
  await expect(bar).toBeVisible();
  await page.keyboard.press('c');
  await expect(page.locator('.face-neon')).toBeVisible();
  await page.getByRole('button', { name: /Ambient mode/ }).click();
  await expect(page.locator('.drift')).toBeVisible();
  await page.keyboard.press('s');
  await expect(page.getByRole('button', { name: /Soundscape: Rain/ })).toBeVisible();
  await page.keyboard.press('f');
  await expect.poll(() => page.evaluate(() => !!document.fullscreenElement)).toBe(true);
  await expect(bar.locator('..')).toHaveClass(/opacity-0/, { timeout: 8000 });
  await page.mouse.move(200, 200);
  await expect(bar.locator('..')).not.toHaveClass(/opacity-0/);
  await page.getByRole('button', { name: /Close the cinematic clock/ }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Mumbai, India');
});

test('weather shows live values, or says plainly that it is unavailable', async ({ page, allowErrors }) => {
  await visit(page, '/', { at: NOW });
  await expect(page.getByText('31°C')).toBeVisible();
  await expect(page.getByText('Feels like 36°C, humidity 74%, wind 12 km/h')).toBeVisible();
  allowErrors.value = true;
  await page.route('https://api.open-meteo.com/**', (r) => r.abort());
  await page.reload();
  await expect(page.getByText('Weather is unavailable')).toBeVisible();
  await expect(page.getByText('31°C')).toHaveCount(0);
  await expect(page.getByText('Sunrise', { exact: true })).toBeVisible();
  await page.unroute('https://api.open-meteo.com/**');
  await page.route('https://api.open-meteo.com/**', (r) => r.fulfill({ json: { current: { temperature_2m: 20, weather_code: 0, is_day: 1 } } }));
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('20°C').first()).toBeVisible();
});
