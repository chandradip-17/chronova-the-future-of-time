/**
 * The heartbeat: rings alarms, advances the timer and sends reminders. A web
 * lock makes sure only one open tab runs it, so nothing rings or logs twice.
 */
import { afterRing, nextRing, snooze } from '../core/alarms';
import { DAY, formatTime, MINUTE } from '../core/time';
import { advance, IDLE, pause, resume, skip, start, type FinishedPhase, type TimerPlan } from '../core/timer';
import { alarmsStore, eventsStore, sessionsStore, timerStore } from '../state/data';
import { notice, ringingStore } from '../state/notices';
import { getHome } from '../state/places';
import { settingsStore } from '../state/settings';
import { createStore, uid } from '../state/store';
import { playSound } from './audio';

/** An alarm later than this is reported as missed instead of ringing. */
const RING_GRACE = 5 * MINUTE;
/** A phase noticed later than this ended unobserved, so its time is an estimate. */
const ATTENDED_GRACE = 90_000;

const lastSeenStore = createStore(0, { key: 'last-seen', revive: (raw) => (typeof raw === 'number' ? raw : 0) });

export const notificationState = (): NotificationPermission | 'unsupported' =>
  typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;

export async function requestNotifications(): Promise<NotificationPermission | 'unsupported'> {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.requestPermission();
}

function systemNotify(title: string, body: string) {
  if (notificationState() !== 'granted' || !document.hidden) return;
  try {
    const n = new Notification(title, { body, icon: '/icon.svg', tag: `chronova-${title}` });
    n.onclick = () => {
      window.focus();
      n.close();
    };
  } catch {
    // Some mobile browsers only allow notifications from a service worker.
  }
}

function logPhase(f: FinishedPhase, title: string, taskId: string | null | undefined, attended: boolean) {
  if (f.phase.kind !== 'focus' || f.ms < MINUTE) return;
  sessionsStore.set((list) => [...list.slice(-1999), {
    id: uid(), title: title || 'Focus session', taskId: taskId ?? null, start: f.startedAt, end: f.endedAt, ms: f.ms,
    completed: f.completed, source: attended ? 'recorded' : 'estimated',
  }]);
}

/* ---------- timer commands ---------- */

export function startTimer(plan: TimerPlan) {
  stopTimer();
  timerStore.set(start(plan, Date.now()));
}
export const pauseTimer = () => timerStore.set((s) => pause(s, Date.now()));
export const resumeTimer = () => timerStore.set((s) => resume(s, Date.now()));
export function skipPhase() {
  const s = timerStore.get();
  const { state, finished } = skip(s, Date.now());
  if (finished) logPhase(finished, s.title, s.taskId, true);
  timerStore.set(state);
}
export function stopTimer() {
  const s = timerStore.get();
  if (s.status === 'running' || s.status === 'paused') {
    const { finished } = skip(s, Date.now());
    if (finished) logPhase(finished, s.title, s.taskId, true);
  }
  timerStore.set(IDLE);
}

/* ---------- alarm commands ---------- */

export const dismissAlarm = () => ringingStore.set(null);
export function snoozeAlarm() {
  const ringing = ringingStore.get();
  if (!ringing) return;
  alarmsStore.set((list) => list.map((a) => (a.id === ringing.alarmId ? snooze(a, Date.now()) : a)));
  ringingStore.set(null);
  notice(`Snoozed for ${ringing.snoozeMin} min`, ringing.label);
}

/* ---------- heartbeat ---------- */

export function tick(from: number, now: number) {
  const zone = getHome().zone;
  const { hour12, volume } = settingsStore.get();

  for (const alarm of alarmsStore.get()) {
    const due = nextRing(alarm, from, zone);
    if (due === null || due > now) continue;
    alarmsStore.set((list) => list.map((a) => (a.id === alarm.id ? afterRing(a) : a)));
    const label = alarm.label || 'Alarm';
    if (now - due > RING_GRACE) {
      notice(`Missed alarm: ${label}`, `It was set for ${formatTime(due, zone, hour12)}, while CHRONOVA was closed or asleep.`, 'warn', 0);
      continue;
    }
    ringingStore.set({ alarmId: alarm.id, label, at: due, sound: alarm.sound, snoozeMin: alarm.snoozeMin });
    systemNotify(label, `It is ${formatTime(due, zone, hour12)}`);
  }

  const before = timerStore.get();
  const { state, finished } = advance(before, now);
  if (finished.length) {
    timerStore.set(state);
    for (const f of finished) logPhase(f, before.title, before.taskId, now - f.endedAt < ATTENDED_GRACE);
    const last = finished.at(-1)!;
    const next = state.status === 'done' ? null : state.phases[state.index];
    const title = `${last.phase.label} finished`;
    const detail = next ? `Next: ${next.label}` : before.title || undefined;
    playSound('chime', volume);
    notice(title, detail, 'good');
    systemNotify(title, detail ?? 'Time is up');
  }

  for (const e of eventsStore.get()) {
    if (e.remindMin === null) continue;
    const due = e.start - e.remindMin * MINUTE;
    if (due <= from || due > now || e.start < now - MINUTE) continue;
    const title = e.remindMin === 0 ? `${e.title} starts now` : `${e.title} starts in ${e.remindMin} min`;
    playSound('chime', volume);
    notice(title, formatTime(e.start, zone, hour12), 'info', 15_000);
    systemNotify(title, formatTime(e.start, zone, hour12));
  }
}

function run() {
  const now = Date.now();
  // Look back at most a day, so a long absence does not produce a flood of notices.
  let last = lastSeenStore.get() ? Math.max(lastSeenStore.get(), now - DAY) : now;
  let saved = 0;
  const beat = () => {
    const t = Date.now();
    if (t > last) tick(last, t);
    last = t; // also follows the system clock when it is set back
    if (Math.abs(t - saved) > 10_000) {
      lastSeenStore.set(t);
      saved = t;
    }
  };
  let stopSound: (() => void) | null = null;
  ringingStore.subscribe(() => {
    stopSound?.();
    const ringing = ringingStore.get();
    stopSound = ringing ? playSound(ringing.sound, settingsStore.get().volume, true) : null;
  });
  document.addEventListener('visibilitychange', beat);
  try {
    new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' }).onmessage = beat;
  } catch {
    setInterval(beat, 500);
  }
  beat();
}

let started = false;
export function startEngine() {
  if (started) return;
  started = true;
  if (navigator.locks) void navigator.locks.request('chronova-engine', () => new Promise<never>(() => run()));
  else run();
}
