import { expect, NOW, saved, test, visit } from './fixtures';

test('world: add from the built-in list and worldwide, compare, favorite, remove', async ({ page }) => {
  await visit(page, '/world', { at: NOW });
  await page.getByRole('button', { name: 'Add city' }).click();
  await expect(page.getByRole('combobox', { name: 'City' })).toBeFocused();
  await page.keyboard.type('kathm');
  await page.keyboard.press('Enter');
  await expect(page.locator('#city-kathmandu')).toContainText('UTC+5:45');
  await expect(page.locator('#city-kathmandu')).toContainText('15 min ahead');
  await page.getByRole('button', { name: 'Add city' }).click();
  await page.getByRole('combobox', { name: 'City' }).fill('troms');
  await page.clock.runFor(500);
  await page.getByRole('option', { name: /Troms, Norway/ }).click();
  await expect(page.locator('#city-geo-99')).toContainText('UTC+2');
  await page.getByLabel('Compare with').selectOption({ label: 'London' });
  await expect(page.locator('#city-kathmandu')).toContainText('4 h 45 min ahead');
  await page.getByRole('button', { name: 'Favorite Dubai' }).click();
  await expect(page.getByRole('button', { name: 'Favorite Dubai' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Remove Sydney' }).click();
  await page.reload();
  await expect(page.locator('#city-sydney')).toHaveCount(0);
  await expect(page.locator('#city-kathmandu')).toBeVisible();
});

test('alarm: create, edit, ring, snooze, stop, delete', async ({ page }) => {
  await visit(page, '/time', { at: NOW });
  await page.getByRole('button', { name: 'Create your first alarm' }).click();
  await page.getByLabel('Time', { exact: true }).fill('');
  await page.getByRole('button', { name: 'Save alarm' }).click();
  await expect(page.getByRole('alert')).toContainText('Enter a full time');
  await page.getByLabel('Time', { exact: true }).fill('10:43');
  await page.getByLabel('Label').fill('Stretch');
  await page.getByRole('checkbox', { name: 'Wednesday' }).check({ force: true });
  await page.getByRole('button', { name: 'Save alarm' }).click();
  await expect(page.getByText('Rings in 3 min')).toBeVisible();
  await page.getByRole('button', { name: 'Edit alarm 10:43' }).click();
  await page.getByLabel('Time', { exact: true }).fill('10:42');
  await page.getByLabel('Snooze').selectOption('5');
  await page.getByRole('button', { name: 'Save alarm' }).click();

  await page.clock.fastForward(121_000);
  const ringing = page.getByRole('alertdialog');
  await expect(ringing).toContainText('Stretch');
  await ringing.getByRole('button', { name: 'Snooze 5 min' }).click();
  await expect(ringing).toBeHidden();
  await page.clock.fastForward(5 * 60_000 + 1000);
  await expect(ringing).toBeVisible();
  await ringing.getByRole('button', { name: 'Stop alarm' }).click();
  await expect(page.getByText(/Rings in 6 d|Rings in 7 d/)).toBeVisible();

  await page.getByRole('button', { name: 'Delete alarm 10:42' }).click();
  await page.getByRole('button', { name: 'Keep it' }).click();
  await page.getByRole('button', { name: 'Delete alarm 10:42' }).click();
  await page.getByRole('button', { name: 'Delete alarm', exact: true }).click();
  await expect(page.getByText('No alarms yet')).toBeVisible();
});

test('timer: counts down, pauses, survives a reload and finishes', async ({ page }) => {
  await visit(page, '/time?tab=timer', { at: NOW });
  await page.getByRole('button', { name: '3 min', exact: true }).click();
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.clock.fastForward(60_000);
  await expect(page.getByTestId('countdown')).toHaveText(/^(02:00|01:59)$/);
  await page.getByRole('button', { name: 'Pause' }).click();
  const frozen = await page.getByTestId('countdown').textContent();
  await page.clock.fastForward(30_000);
  await expect(page.getByTestId('countdown')).toHaveText(frozen!);
  await page.reload();
  await expect(page.getByTestId('countdown')).toHaveText(frozen!);
  await page.getByRole('button', { name: 'Resume' }).click();
  await page.getByRole('link', { name: 'World', exact: true }).first().click();
  await expect(page.getByRole('link', { name: /01:5|02:00/ })).toBeVisible();
  await page.clock.fastForward(125_000);
  await expect(page.getByText('Countdown finished')).toBeVisible();
});

test('timer is accurate against the real clock', async ({ page }) => {
  await visit(page, '/time?tab=timer');
  await page.getByLabel('Minutes').fill('0');
  await page.getByLabel('Seconds').fill('4');
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  await page.waitForFunction(() => JSON.parse(localStorage.getItem('chronova:timer')!).status === 'done', undefined, { polling: 20 });
  const took = await page.evaluate(() => Date.now() - JSON.parse(localStorage.getItem('chronova:timer')!).startedAt);
  expect(took).toBeGreaterThanOrEqual(4000);
  expect(took).toBeLessThan(4600);
});

test('stopwatch: accurate, laps, best and slowest, reset', async ({ page }) => {
  await visit(page, '/time?tab=stopwatch');
  const read = async () => {
    const [m, s] = (await page.getByTestId('stopwatch').textContent())!.split(':').map(Number);
    return (m! * 60 + s!) * 1000;
  };
  await page.getByRole('button', { name: 'Start', exact: true }).click();
  const [a, realA] = [await read(), Date.now()];
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Lap' }).click();
  await page.waitForTimeout(1300);
  await page.getByRole('button', { name: 'Lap' }).click();
  const [b, realB] = [await read(), Date.now()];
  expect(Math.abs((b - a) - (realB - realA))).toBeLessThan(80);
  await page.getByRole('button', { name: 'Pause' }).click();
  await expect(page.getByRole('row').filter({ hasText: 'Best' })).toContainText('1');
  await expect(page.getByRole('row').filter({ hasText: 'Slowest' })).toContainText('2');
  const stopped = await read();
  await page.reload();
  expect(await read()).toBe(stopped);
  await page.getByRole('button', { name: 'Reset' }).click();
  await expect(page.getByTestId('stopwatch')).toHaveText('00:00.000');
});

test('planner: create in another zone, edit, export, delete', async ({ page }) => {
  await visit(page, '/plan', { at: NOW });
  await page.getByRole('button', { name: 'Add an event' }).click();
  await expect(page.getByLabel('Title')).toBeFocused();
  await page.getByRole('button', { name: 'Add event' }).last().click();
  await expect(page.getByRole('alert')).toContainText('Give the event a title');
  await page.getByLabel('Title').fill('Demo day');
  await page.getByLabel('Time zone').selectOption({ label: 'New York' });
  await page.getByLabel('Date', { exact: true }).fill('2026-06-17');
  await page.getByLabel('Starts').fill('09:00');
  await page.getByRole('group', { name: 'Set duration' }).getByRole('button', { name: '1 h 30 min' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Add event' }).click();
  const upcoming = page.getByRole('region', { name: 'Upcoming' });
  await expect(upcoming).toContainText('Wed 17 Jun, 18:30');
  await expect(upcoming).toContainText('lasts 1 h 30 min');
  await upcoming.getByRole('button', { name: 'Edit Demo day' }).click();
  await expect(page.getByLabel('Starts')).toHaveValue('09:00');
  await page.getByLabel('Title').fill('Demo evening');
  await page.getByRole('button', { name: 'Save changes' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export' }).click();
  expect((await download).suggestedFilename()).toBe('chronova.ics');
  await page.reload();
  await page.getByRole('button', { name: 'Delete Demo evening' }).click();
  await page.getByRole('button', { name: 'Delete event', exact: true }).click();
  await expect(page.getByText('Nothing coming up')).toBeVisible();
});

test('meeting planner: finds, explains and books a time', async ({ page }) => {
  await visit(page, '/plan?tab=meeting', { at: NOW });
  await page.getByRole('button', { name: 'Remove Singapore' }).click();
  await expect(page.getByText('Works for everyone, comfort 100 of 100')).toBeVisible();
  await expect(page.getByText('Everyone is inside working hours.')).toBeVisible();
  await expect(page.getByText('4 h of shared working hours')).toBeVisible();
  await page.getByLabel('Meeting start time').focus();
  await page.keyboard.press('Home');
  await expect(page.getByText('This time has already passed.')).toBeVisible();
  await page.getByRole('button', { name: /^Start from/ }).first().click();
  await page.getByRole('button', { name: 'Add to my planner' }).click();
  expect(await saved(page, 'events')).toMatchObject([{ title: 'Meeting: London, New York', start: Date.parse('2026-06-17T13:00:00Z') }]);
});

test('focus: task to session to insights, with demo data labelled', async ({ page }) => {
  await visit(page, '/focus', { at: NOW });
  await page.getByLabel('New task').fill('Write abstract');
  await page.getByLabel('Priority').selectOption('high');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Focus on Write abstract' }).click();
  await page.getByRole('button', { name: 'Start focus' }).click();
  await page.clock.fastForward(25 * 60_000 + 500);
  await expect(page.getByText('Focus 1 of 4 finished')).toBeVisible();
  await expect(page.getByText('25 min of 2 h today')).toBeVisible();
  // The row leaves the open list as soon as it is ticked, so check() could not confirm it.
  await page.getByRole('checkbox', { name: 'Write abstract done' }).click();
  await expect(page.getByText('Nothing open')).toBeVisible();
  await page.getByRole('tab', { name: 'CHRONO Insights' }).click();
  await expect(page.getByRole('region', { name: 'Session history' })).toContainText('Write abstract');
  await expect(page.getByText('All of it recorded')).toBeVisible();
  await expect(page.getByText('Demo data')).toHaveCount(0);
});

test('insights: demo data is labelled and removable', async ({ page }) => {
  await visit(page, '/focus?tab=insights', { at: NOW });
  await page.getByRole('button', { name: 'Show with demo data' }).click();
  await expect(page.getByRole('note')).toContainText('not your own activity');
  await page.getByText('Show as a table').first().click();
  await expect(page.getByRole('table').first()).toBeVisible();
  await page.getByRole('button', { name: 'Remove demo data' }).click();
  await expect(page.getByText('Your insights start with one session')).toBeVisible();
});

test('two tabs share data and an alarm rings in only one engine', async ({ page, context }) => {
  await visit(page, '/focus');
  const second = await context.newPage();
  await second.goto('/#/focus');
  await second.getByLabel('New task').fill('From the other tab');
  await second.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('From the other tab')).toBeVisible();
  const held = await page.evaluate(async () => (await navigator.locks.query()).held!.filter((l) => l.name === 'chronova-engine').length);
  expect(held).toBe(1);
});
