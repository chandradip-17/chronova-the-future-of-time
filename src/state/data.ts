import type { Alarm } from '../core/alarms';
import type { Session } from '../core/insights';
import { STANDARD_DAYS, type Participant } from '../core/meeting';
import type { RankableTask } from '../core/plan';
import { cityById } from '../core/cities';
import { IDLE, type TimerState } from '../core/timer';
import { createStore, isRecord, reviveList, reviveObject, uid } from './store';
import { isValidZone } from '../core/time';

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const str = (v: unknown): v is string => typeof v === 'string';
const days = (v: unknown) => Array.isArray(v) && v.every((d) => num(d) && d >= 0 && d <= 6);

export const alarmsStore = createStore<Alarm[]>([], {
  key: 'alarms',
  revive: reviveList<Alarm>((v) => str(v.id) && str(v.label) && num(v.minutes) && v.minutes >= 0 && v.minutes < 1440 &&
    days(v.days) && typeof v.enabled === 'boolean' && str(v.sound) && num(v.snoozeMin) &&
    (v.snoozedUntil === null || num(v.snoozedUntil))),
});

export interface Task extends RankableTask {
  createdAt: number;
}
export const tasksStore = createStore<Task[]>([], {
  key: 'tasks',
  revive: reviveList<Task>((v) => str(v.id) && str(v.title) && ['high', 'normal', 'low'].includes(v.priority as string) && typeof v.done === 'boolean'),
});
export const addTask = (title: string, priority: Task['priority'] = 'normal', due: number | null = null) =>
  tasksStore.set((list) => [...list, { id: uid(), title, priority, due, done: false, createdAt: Date.now() }]);

export const sessionsStore = createStore<Session[]>([], {
  key: 'sessions',
  revive: reviveList<Session>((v) => str(v.id) && str(v.title) && num(v.start) && num(v.end) && num(v.ms) &&
    typeof v.completed === 'boolean' && ['recorded', 'estimated', 'demo'].includes(v.source as string)),
});

export interface CalendarEvent {
  id: string;
  title: string;
  start: number;
  end: number;
  /** The zone the event was written in, kept so editing shows the same reading. */
  zone: string;
  /** Minutes before the start, or null for no reminder. */
  remindMin: number | null;
}
export const eventsStore = createStore<CalendarEvent[]>([], {
  key: 'events',
  revive: reviveList<CalendarEvent>((v) => str(v.id) && str(v.title) && num(v.start) && num(v.end) && str(v.zone) &&
    isValidZone(v.zone) && (v.remindMin === null || num(v.remindMin))),
});

const person = (id: string): Participant => {
  const c = cityById(id)!;
  return { id, name: c.name, zone: c.zone, start: 540, end: 1080, days: STANDARD_DAYS };
};
export const teamStore = createStore<Participant[]>([person('london'), person('new-york'), person('singapore')], {
  key: 'team',
  revive: reviveList<Participant>((v) => str(v.id) && str(v.name) && str(v.zone) && isValidZone(v.zone) && num(v.start) && num(v.end) && days(v.days)),
});

export const timerStore = createStore<TimerState>(IDLE, {
  key: 'timer',
  revive: (raw, initial) => {
    const s = reviveObject(raw, initial);
    const ok = ['idle', 'running', 'paused', 'ready', 'done'].includes(s.status) &&
      s.phases.every((p) => isRecord(p) && num(p.ms) && p.ms > 0 && str(p.label)) &&
      (s.status === 'idle' || s.phases[s.index] !== undefined);
    return ok ? { ...s, taskId: isRecord(raw) && str(raw.taskId) ? raw.taskId : null } : initial;
  },
});

export interface StopwatchState {
  running: boolean;
  /** On the monotonic timeline, see `monotonicNow`. */
  startedAt: number;
  accumulated: number;
  /** Total elapsed at the end of each lap. */
  laps: number[];
}
export const stopwatchStore = createStore<StopwatchState>({ running: false, startedAt: 0, accumulated: 0, laps: [] }, {
  key: 'stopwatch',
  revive: (raw, initial) => {
    const s = reviveObject(raw, initial);
    return { ...s, laps: s.laps.filter(num) };
  },
});

/**
 * performance.now() on an epoch timeline: immune to system clock changes while
 * the page is open, and still comparable after a reload.
 */
export const monotonicNow = () => performance.timeOrigin + performance.now();

export const stopwatchElapsed = (s: StopwatchState, now = monotonicNow()) =>
  s.accumulated + (s.running ? Math.max(0, now - s.startedAt) : 0);
