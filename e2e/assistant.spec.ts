import type { Page } from '@playwright/test';
import { expect, NOW, saved, test, visit } from './fixtures';

const ask = async (page: Page, q: string) => {
  await page.getByRole('textbox', { name: 'Ask CHRONO AI' }).fill(q);
  await page.keyboard.press('Enter');
};
const log = (page: Page) => page.getByRole('log');

test('says that no AI service is connected and still answers', async ({ page }) => {
  await visit(page, '/', { at: NOW });
  await page.keyboard.press('Control+k');
  await expect(page.getByText('No AI service is connected.')).toBeVisible();
  await page.getByRole('button', { name: 'Convert 9 AM IST into New York time' }).click();
  await expect(log(page)).toContainText('23:30');
  await expect(log(page)).toContainText('Answered on this device');
  await ask(page, 'Find a meeting time for London, Tokyo and New York');
  await expect(log(page).getByRole('button', { name: 'Add the best time to my planner' })).toBeVisible();
  await log(page).getByRole('button', { name: 'Add the best time to my planner' }).click();
  expect(await saved(page, 'events')).toHaveLength(1);
  await ask(page, 'Create a study schedule for today');
  await expect(log(page).getByRole('article').last().getByRole('listitem').first()).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'CHRONO AI' })).toBeHidden();
});

test('uses Claude when the server offers it, and actions wait for a press', async ({ page }) => {
  await page.route('**/api/status', (r) => r.fulfill({ json: { ai: true } }));
  let sent: any;
  await page.route('**/api/assistant', (r) => {
    sent = r.request().postDataJSON();
    const frames = [
      { type: 'text', delta: 'A short sprint ' }, { type: 'text', delta: 'would suit you.' },
      { type: 'cards', blocks: [], actions: [{ type: 'timer', label: 'Start 25 minutes', minutes: 25, title: 'Sprint' }] }, { type: 'done' },
    ];
    return r.fulfill({ contentType: 'text/event-stream', body: frames.map((f) => `data: ${JSON.stringify(f)}\n\n`).join('') });
  });
  await visit(page, '/', { at: NOW });
  await page.keyboard.press('Control+k');
  await expect(page.getByText('are sent to Claude.')).toBeVisible();
  await ask(page, 'Help me focus');
  await expect(log(page)).toContainText('A short sprint would suit you.');
  await expect(log(page)).toContainText('Written by Claude');
  expect(sent.messages).toEqual([{ role: 'user', text: 'Help me focus' }]);
  expect(sent.context.home.id).toBe('mumbai');
  expect((await saved(page, 'timer'))?.status ?? 'idle').toBe('idle');
  await page.getByRole('button', { name: 'Start 25 minutes' }).click();
  expect((await saved(page, 'timer')).status).toBe('running');
});

test('falls back openly when Claude fails', async ({ page, allowErrors }) => {
  allowErrors.value = true;
  await page.route('**/api/status', (r) => r.fulfill({ json: { ai: true } }));
  await page.route('**/api/assistant', (r) => r.fulfill({ status: 429, json: { error: 'You have asked a lot in a short time.' } }));
  await visit(page, '/', { at: NOW });
  await page.keyboard.press('Control+k');
  await expect(page.getByText('are sent to Claude.')).toBeVisible();
  await ask(page, 'What time is it in Tokyo?');
  await expect(log(page)).toContainText('You have asked a lot in a short time. Here is the on-device answer instead.');
  await expect(log(page)).toContainText('14:10');
  await expect(log(page)).toContainText('Answered on this device');
});

test('text from people and models is shown as text, never as markup', async ({ page }) => {
  await visit(page, '/');
  await page.keyboard.press('Control+k');
  await ask(page, '<img src=x onerror="document.title=1">');
  await expect(log(page)).toContainText('<img src=x');
  await expect(log(page).locator('img')).toHaveCount(0);
});
