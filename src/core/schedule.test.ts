import { describe, expect, it } from 'vitest';
import { afterRing, nextRing, snooze, type Alarm } from './alarms';
import { bestDay, STANDARD_DAYS, type Participant } from './meeting';
import { startOfDay } from './time';
import { addTime, advance, focusPhases, IDLE, pause, remainingAt, resume, skip, start, workoutPhases } from './timer';

const NY = 'America/New_York';
const at = (iso: string) => Date.parse(iso);
const iso = (ts: number | null) => (ts === null ? null : new Date(ts).toISOString());
const alarm = (p: Partial<Alarm> = {}): Alarm => ({
  id: 'a', label: '', minutes: 7 * 60, days: [], enabled: true, sound: 'chime', snoozeMin: 9, snoozedUntil: null, ...p,
});

describe('alarms', () => {
  it('rings later today, or tomorrow once the time has passed', () => {
    expect(iso(nextRing(alarm(), at('2026-06-01T10:00:00Z'), NY))).toBe('2026-06-01T11:00:00.000Z');
    expect(iso(nextRing(alarm(), at('2026-06-01T12:00:00Z'), NY))).toBe('2026-06-02T11:00:00.000Z');
  });
  it('waits for the next chosen weekday, a full week if needed', () => {
    // 1 June 2026 is a Monday.
    expect(iso(nextRing(alarm({ days: [3] }), at('2026-06-01T12:00:00Z'), NY))).toBe('2026-06-03T11:00:00.000Z');
    expect(iso(nextRing(alarm({ days: [1] }), at('2026-06-01T12:00:00Z'), NY))).toBe('2026-06-08T11:00:00.000Z');
  });
  it('keeps the wall time when the clocks change overnight', () => {
    // New York moves from UTC-5 to UTC-4 on 8 March 2026.
    expect(iso(nextRing(alarm(), at('2026-03-07T13:00:00Z'), NY))).toBe('2026-03-08T11:00:00.000Z');
  });
  it('snoozes, then a one-time alarm switches off and a repeating one stays on', () => {
    const now = at('2026-06-01T11:00:00Z');
    expect(nextRing(snooze(afterRing(alarm()), now), now, NY)).toBe(now + 9 * 60_000);
    expect(afterRing(alarm()).enabled).toBe(false);
    expect(afterRing(alarm({ days: [1] })).enabled).toBe(true);
    expect(nextRing(alarm({ enabled: false }), now, NY)).toBeNull();
  });
});

describe('timer', () => {
  const plan = { title: 'Work', autoAdvance: true, phases: focusPhases(25, 5, 2) };
  const MIN = 60_000;

  it('derives the remaining time from an absolute end', () => {
    const s = start(plan, 1000);
    expect(remainingAt(s, 1000 + 10 * MIN)).toBe(15 * MIN);
    expect(remainingAt(s, 1000 + 99 * MIN)).toBe(0);
  });
  it('does not lose time across a pause', () => {
    const paused = pause(start(plan, 0), 10 * MIN);
    expect(remainingAt(paused, 500 * MIN)).toBe(15 * MIN);
    expect(remainingAt(resume(paused, 500 * MIN), 505 * MIN)).toBe(10 * MIN);
  });
  it('catches up several phases after the device slept', () => {
    const { state, finished } = advance(start(plan, 0), 32 * MIN);
    expect(finished.map((f) => f.phase.kind)).toEqual(['focus', 'break']);
    expect(state.index).toBe(2);
    expect(remainingAt(state, 32 * MIN)).toBe(23 * MIN);
    expect(advance(start(plan, 0), 999 * MIN).state.status).toBe('done');
  });
  it('waits between phases when automatic start is off', () => {
    const { state } = advance(start({ ...plan, autoAdvance: false }, 0), 60 * MIN);
    expect(state.status).toBe('ready');
    expect(remainingAt(resume(state, 60 * MIN), 61 * MIN)).toBe(4 * MIN);
  });
  it('reports only the time really spent when skipping', () => {
    const { state, finished } = skip(start(plan, 0), 7 * MIN);
    expect(finished).toMatchObject({ ms: 7 * MIN, completed: false });
    expect(state.index).toBe(1);
    expect(skip(IDLE, 0).finished).toBeNull();
  });
  it('extends a phase and builds workout rounds without a trailing rest', () => {
    expect(remainingAt(addTime(start(plan, 0), 5 * MIN), 0)).toBe(30 * MIN);
    expect(workoutPhases(40, 20, 3).map((p) => p.kind)).toEqual(['work', 'rest', 'work', 'rest', 'work']);
  });
});

describe('suggested meeting day', () => {
  const p = (zone: string): Participant => ({ id: zone, name: zone, zone, start: 540, end: 1080, days: STANDARD_DAYS });
  const people = [p('Europe/London'), p(NY)];
  const days = (now: number) => [0, 1, 2, 3, 4].map((d) => startOfDay(now, 'Europe/London', d));
  it('keeps today while a good slot is left, otherwise moves on', () => {
    expect(bestDay(days(at('2026-06-01T09:00:00Z')), at('2026-06-01T09:00:00Z'), 60, people)).toBe(0);
    expect(bestDay(days(at('2026-06-01T21:00:00Z')), at('2026-06-01T21:00:00Z'), 60, people)).toBe(1);
  });
  it('skips the weekend', () => {
    const friday = at('2026-06-05T21:00:00Z');
    expect(bestDay(days(friday), friday, 60, people)).toBe(3);
  });
});
