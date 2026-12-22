import { describe, expect, it } from 'vitest';
import { toIcs } from './ics';
import { byTitle, dailyTotals, demoSessions, hourlyPattern, streak, type Session } from './insights';
import { contrast, skyColors } from './sky';
import { HOUR } from './time';

const now = Date.parse('2026-06-10T18:00:00Z');
const session = (start: string, p: Partial<Session> = {}): Session => {
  const s = Date.parse(start);
  return { id: start, title: 'Paper', taskId: null, start: s, end: s + HOUR, ms: HOUR, completed: true, source: 'recorded', ...p };
};

describe('insights', () => {
  it('keeps recorded and estimated time apart and uses the local day', () => {
    // 23:30 UTC on the 9th is already the 10th in Paris.
    const totals = dailyTotals([session('2026-06-09T23:30:00Z'), session('2026-06-10T08:00:00Z', { source: 'estimated' })], now, 'Europe/Paris');
    expect(totals).toHaveLength(7);
    expect(totals.at(-1)).toMatchObject({ recordedMs: HOUR, estimatedMs: HOUR, sessions: 2 });
    expect(totals.at(-2)).toMatchObject({ recordedMs: 0, sessions: 0 });
  });
  it('splits a session between the hours it touches', () => {
    const hours = hourlyPattern([session('2026-06-10T08:30:00Z')], 'UTC');
    expect(hours[8]).toBeCloseTo(HOUR / 2);
    expect(hours[9]).toBeCloseTo(HOUR / 2);
  });
  it('counts a streak that today has not broken yet', () => {
    const list = [session('2026-06-08T08:00:00Z'), session('2026-06-09T08:00:00Z')];
    expect(streak(list, now, 'UTC')).toBe(2);
    expect(streak([session('2026-06-07T08:00:00Z')], now, 'UTC')).toBe(0);
    expect(streak([session('2026-06-10T08:00:00Z', { completed: false })], now, 'UTC')).toBe(0);
  });
  it('sums by title and tags every demo session', () => {
    expect(byTitle([session('2026-06-08T08:00:00Z'), session('2026-06-09T08:00:00Z')])).toEqual([{ title: 'Paper', ms: 2 * HOUR }]);
    const demo = demoSessions(now, 'UTC');
    expect(demo.length).toBeGreaterThan(10);
    expect(demo.every((s) => s.source === 'demo' && s.end <= now)).toBe(true);
  });
});

describe('calendar export', () => {
  const ics = toIcs([{ id: '1', title: `Sync; plan, ${'é'.repeat(80)}`, start: now, end: now + HOUR, remindMin: 10 }], now);
  it('writes UTC times, escapes text and folds long lines', () => {
    expect(ics).toContain('DTSTART:20260610T180000Z');
    expect(ics).toContain('SUMMARY:Sync\\; plan\\, ');
    expect(ics).toContain('TRIGGER:-PT10M');
    const lines = ics.split('\r\n');
    expect(lines.every((l) => new TextEncoder().encode(l).length <= 75)).toBe(true);
    expect(lines.at(-1)).toBe('');
  });
});

describe('sky', () => {
  // The colours text uses directly on the sky, from the tokens in index.css.
  it.each([['dark', true, ['#f8fafc', '#e3e9f2']], ['light', false, ['#0b1220', '#27344a']]] as const)('stays readable at every solar altitude in the %s theme', (_, dark, inks) => {
    for (let altitude = -90; altitude <= 90; altitude++) {
      for (const color of skyColors(altitude, dark)) {
        for (const ink of inks) expect(contrast(ink, color), `${ink} on ${color} at ${altitude}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
