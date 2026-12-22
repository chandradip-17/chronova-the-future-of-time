import AxeBuilder from '@axe-core/playwright';
import { expect, NOW, test, visit } from './fixtures';

const PAGES = ['/', '/world', '/plan', '/plan?tab=meeting', '/time', '/time?tab=timer', '/time?tab=stopwatch', '/focus', '/focus?tab=insights', '/studio', '/cinema'];
const at = NOW.getTime();
const HOUR = 3_600_000;
const stored = {
  events: [{ id: 'e', title: 'Design review', start: at + HOUR, end: at + 2 * HOUR, zone: 'Asia/Kolkata', remindMin: 10 }],
  tasks: [{ id: 't', title: 'Write the launch notes', priority: 'high', due: at + 20 * HOUR, done: false, createdAt: at }],
  alarms: [
    { id: 'a', label: 'Run', minutes: 390, days: [1, 2, 3], enabled: true, sound: 'chime', snoozeMin: 9, snoozedUntil: null },
    { id: 'b', label: '', minutes: 1320, days: [], enabled: false, sound: 'chime', snoozeMin: 9, snoozedUntil: null },
  ],
  sessions: [{ id: 's', title: 'Paper', taskId: null, start: at - 2 * HOUR, end: at - HOUR, ms: HOUR, completed: true, source: 'recorded' }],
  stopwatch: { running: false, startedAt: 0, accumulated: 9000, laps: [2000, 5000] },
};

for (const theme of ['dark', 'light'] as const) {
  for (const route of PAGES) {
    test(`accessible: ${route} in the ${theme} theme`, async ({ page }) => {
      await visit(page, route, { at: NOW, stored: { ...stored, settings: { theme } } });
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
      await page.clock.runFor(1500);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
      expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 4).join(' | ')}`)).toEqual([]);
    });
  }
}

for (const accent of ['violet', 'blue', 'mint', 'amber', 'rose']) {
  test(`accessible: the ${accent} accent in both themes`, async ({ page }) => {
    for (const theme of ['dark', 'light']) {
      await visit(page, '/studio', { at: NOW });
      await page.evaluate((s) => localStorage.setItem('chronova:settings', JSON.stringify(s)), { theme, accent });
      await page.reload();
      await page.getByRole('heading', { level: 1 }).waitFor();
      await page.clock.runFor(1500);
      // Text that is still fading in has less contrast than it will have.
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations === 1).map((a) => a.finished.catch(() => {}))));
      const { violations } = await new AxeBuilder({ page }).withRules(['color-contrast']).analyze();
      expect(violations.flatMap((v) => v.nodes.map((n) => n.target.join(' ')))).toEqual([]);
    }
  });
}

test('accessible: dialogs and the assistant', async ({ page }) => {
  await visit(page, '/time', { at: NOW, stored });
  const check = async () => {
    await page.clock.runFor(600);
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  };
  await page.getByRole('button', { name: 'New alarm' }).click();
  await check();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+k');
  await page.getByRole('button', { name: /Find a meeting/ }).click();
  await check();
});

for (const [width, height] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900], [2560, 1440]] as const) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await visit(page, '/', { stored });
    for (const route of PAGES) {
      await page.goto(`/#${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toBeAttached();
      await page.waitForTimeout(150);
      const wide = await page.evaluate(() => {
        const w = document.documentElement.clientWidth;
        const clipped = (el: Element | null): boolean => !!el && (/(auto|scroll|hidden|clip)/.test(getComputedStyle(el).overflowX) && el !== document.body && el !== document.documentElement ? true : clipped(el.parentElement));
        return [...document.querySelectorAll('main *, header *, nav *')]
          .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.right > w + 1 || r.left < -1) && !clipped(el.parentElement); })
          .slice(0, 3).map((el) => `${el.tagName} ${el.className}`.slice(0, 120));
      });
      expect(wide, `${route} at ${width}`).toEqual([]);
    }
  });
}

test('works from the keyboard alone', async ({ page }) => {
  await visit(page, '/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#main')).toBeFocused();
  await page.goto('/#/time');
  await page.getByRole('tab', { name: 'Alarms' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Timer' })).toBeFocused();
  await expect(page.getByRole('tab', { name: 'Timer' })).toHaveAttribute('aria-selected', 'true');
});

test('respects reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visit(page, '/cinema', { stored: { settings: { backdrop: 'aurora' } } });
  await expect(page.getByTestId('clock')).toBeVisible();
  // Reduced motion shortens every animation to a hundredth of a millisecond.
  const longest = await page.evaluate(() => Math.max(0, ...document.getAnimations().map((a) => Number(a.effect?.getTiming().duration))));
  expect(longest).toBeLessThan(1);
});

test('recovers from corrupted saved data', async ({ page }) => {
  await page.addInitScript(() => {
    for (const k of ['settings', 'cities', 'alarms', 'events', 'timer', 'sessions', 'home', 'team', 'stopwatch', 'tasks']) localStorage.setItem(`chronova:${k}`, k.length % 2 ? '{"bad":' : '[{"id":5}]');
  });
  await page.goto('/#/');
  await expect(page.getByTestId('clock')).toBeVisible();
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });
  test('every page opens offline after a single visit', async ({ page, context, allowErrors }) => {
    allowErrors.value = true;
    await visit(page, '/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await context.setOffline(true);
    await page.reload();
    for (const [route, title] of [['/world', 'The whole world'], ['/plan', 'Plan'], ['/time', 'Timers'], ['/focus', 'Focus'], ['/studio', 'Studio'], ['/cinema', 'Cinematic clock'], ['/', 'Mumbai']]) {
      await page.goto(`/#${route}`);
      await expect(page.getByRole('heading', { level: 1 })).toContainText(title!);
    }
  });
});

test('phone: the planner date never breaks inside a word, and no preview text is unreadably small', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await visit(page, '/plan', { at: new Date('2026-12-23T05:10:00Z') });
  const box = await page.getByRole('heading', { name: /Wednesday 23 December 2026/ }).boundingBox();
  expect(box!.height).toBeLessThan(70);
  await page.goto('/#/studio');
  await page.getByRole('heading', { level: 1, name: 'Studio' }).waitFor();
  const tiny = await page.evaluate(() => [...document.querySelectorAll('fieldset .clock span')]
    .filter((e) => !e.children.length && e.textContent!.trim() && !e.closest('.sr-only') && parseFloat(getComputedStyle(e).fontSize) < 9).map((e) => e.textContent));
  expect(tiny).toEqual([]);
});

test('timeline labels stay inside the timeline at every hour of the day', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await visit(page, '/', { at: new Date('2026-12-22T18:35:00Z') });
  for (let hour = 0; hour < 24; hour++) {
    const out = await page.getByTestId('scrubber').evaluate((el) => {
      const track = el.getBoundingClientRect();
      return [...el.parentElement!.nextElementSibling!.children].filter((c) => { const r = c.getBoundingClientRect(); return r.width > 0 && (r.left < track.left - 1 || r.right > track.right + 1); }).map((c) => c.textContent);
    });
    expect(out, `${hour} hours in`).toEqual([]);
    await page.clock.fastForward(3_600_000);
  }
});
