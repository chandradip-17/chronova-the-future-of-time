import { afterEach, describe, expect, it, vi } from 'vitest';
import { cityById } from '../core/cities';
import { focusPhases } from '../core/timer';
import { alarmsStore, eventsStore, sessionsStore, timerStore } from '../state/data';
import { noticesStore, ringingStore } from '../state/notices';
import { homeStore } from '../state/places';
import { resetEverything } from '../state/store';
import { dismissAlarm, snoozeAlarm, startTimer, stopTimer, tick } from './engine';

const T = Date.parse('2026-06-01T11:00:00Z'); // 07:00 in New York
const alarm = { id: 'a', label: 'Run', minutes: 420, days: [], enabled: true, sound: 'chime', snoozeMin: 5, snoozedUntil: null };

const setup = (now = T) => {
  vi.useFakeTimers({ now });
  homeStore.set(cityById('new-york')!);
};
afterEach(() => {
  vi.useRealTimers();
  resetEverything();
  noticesStore.set([]);
  ringingStore.set(null);
});

describe('engine', () => {
  it('rings on time, once, and switches a one-time alarm off', () => {
    setup();
    alarmsStore.set([alarm]);
    tick(T - 500, T);
    expect(ringingStore.get()).toMatchObject({ label: 'Run', at: T });
    expect(alarmsStore.get()[0]!.enabled).toBe(false);
    dismissAlarm();
    tick(T, T + 500);
    expect(ringingStore.get()).toBeNull();
  });
  it('rings again after a snooze', () => {
    setup();
    alarmsStore.set([alarm]);
    tick(T - 500, T);
    snoozeAlarm();
    tick(T, T + 4 * 60_000);
    expect(ringingStore.get()).toBeNull();
    tick(T + 4 * 60_000, T + 5 * 60_000);
    expect(ringingStore.get()).not.toBeNull();
  });
  it('reports a missed alarm instead of ringing late', () => {
    setup();
    alarmsStore.set([alarm]);
    tick(T - 500, T + 3 * 3_600_000);
    expect(ringingStore.get()).toBeNull();
    expect(noticesStore.get()[0]!.title).toBe('Missed alarm: Run');
  });
  it('logs focus as recorded when watched and estimated when not', () => {
    setup();
    const plan = { title: 'Paper', taskId: null, autoAdvance: true, phases: focusPhases(25, 5, 2) };
    startTimer(plan);
    tick(T, T + 25 * 60_000);
    expect(sessionsStore.get()).toMatchObject([{ title: 'Paper', ms: 25 * 60_000, source: 'recorded', completed: true }]);
    tick(T + 25 * 60_000, T + 9 * 3_600_000);
    expect(sessionsStore.get()[1]).toMatchObject({ source: 'estimated' });
    expect(timerStore.get().status).toBe('done');
  });
  it('logs an early stop with the time really spent, and ignores very short ones', () => {
    setup();
    const plan = { title: '', taskId: null, autoAdvance: true, phases: focusPhases(25, 5, 2) };
    startTimer(plan);
    vi.setSystemTime(T + 10 * 60_000);
    stopTimer();
    expect(sessionsStore.get()).toMatchObject([{ ms: 10 * 60_000, completed: false }]);
    startTimer(plan);
    vi.setSystemTime(T + 10 * 60_000 + 5000);
    stopTimer();
    expect(sessionsStore.get()).toHaveLength(1);
  });
  it('sends one reminder before an event', () => {
    setup();
    eventsStore.set([{ id: 'e', title: 'Sync', start: T + 600_000, end: T + 900_000, zone: 'UTC', remindMin: 10 }]);
    tick(T - 500, T);
    tick(T, T + 500);
    expect(noticesStore.get().map((n) => n.title)).toEqual(['Sync starts in 10 min']);
  });
});
