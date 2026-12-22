import { DAY, dayNumber, HOUR, MINUTE, startOfDay, wallTime } from './time';

export interface Session {
  id: string;
  title: string;
  taskId: string | null;
  start: number;
  end: number;
  /** Time actually counted, pauses excluded. */
  ms: number;
  completed: boolean;
  /** `estimated`: it finished while nobody could observe it. `demo`: sample data. */
  source: 'recorded' | 'estimated' | 'demo';
}

export interface DayTotal {
  /** Local midnight. */
  start: number;
  recordedMs: number;
  estimatedMs: number;
  sessions: number;
}

/** Totals for the last `days` local calendar days, oldest first, today last. */
export function dailyTotals(sessions: Session[], now: number, zone: string, days = 7): DayTotal[] {
  const today = dayNumber(now, zone);
  const totals = Array.from({ length: days }, (_, i) => ({
    start: startOfDay(now, zone, i - days + 1), recordedMs: 0, estimatedMs: 0, sessions: 0,
  }));
  for (const s of sessions) {
    const slot = totals[dayNumber(s.start, zone) - today + days - 1];
    if (!slot) continue;
    if (s.source === 'estimated') slot.estimatedMs += s.ms;
    else slot.recordedMs += s.ms;
    if (s.completed) slot.sessions += 1;
  }
  return totals;
}

/** Focus milliseconds per local hour of day. Pauses are spread evenly over a session. */
export function hourlyPattern(sessions: Session[], zone: string): number[] {
  const hours = Array.from({ length: 24 }, () => 0);
  for (const s of sessions) {
    const span = Math.max(1, s.end - s.start);
    for (let t = s.start; t < s.end; ) {
      const next = Math.min(s.end, (Math.floor(t / (15 * MINUTE)) + 1) * 15 * MINUTE);
      hours[wallTime(t, zone).hour]! += ((next - t) / span) * s.ms;
      t = next;
    }
  }
  return hours;
}

/** Consecutive days with a completed session. Today does not break a streak until it is over. */
export function streak(sessions: Session[], now: number, zone: string): number {
  const active = new Set(sessions.filter((s) => s.completed).map((s) => dayNumber(s.start, zone)));
  let day = dayNumber(now, zone);
  if (!active.has(day)) day--;
  let count = 0;
  while (active.has(day)) {
    count++;
    day--;
  }
  return count;
}

export function byTitle(sessions: Session[], limit = 5): { title: string; ms: number }[] {
  const totals = new Map<string, number>();
  for (const s of sessions) totals.set(s.title, (totals.get(s.title) ?? 0) + s.ms);
  return [...totals].map(([title, ms]) => ({ title, ms })).sort((a, b) => b.ms - a.ms).slice(0, limit);
}

/** Sample sessions for presentations. Always tagged `demo` so they can be labelled and removed. */
export function demoSessions(now: number, zone: string): Session[] {
  const titles = ['Research paper', 'Algorithms practice', 'Design review', 'Inbox'];
  const plan = [[9, 10, 14], [10, 15], [9, 11, 14, 16], [10], [9, 10, 11, 15], [14, 16], [8, 9]];
  const out: Session[] = [];
  plan.forEach((hours, i) => {
    const midnight = startOfDay(now, zone, i - 6);
    hours.forEach((h, j) => {
      const start = midnight + h * HOUR + 5 * MINUTE;
      const ms = (j % 2 ? 25 : 50) * MINUTE;
      if (start + ms > now) return;
      out.push({
        id: `demo-${i}-${j}`, title: titles[(i + j) % titles.length]!, taskId: null, start, end: start + ms, ms,
        completed: true, source: 'demo',
      });
    });
  });
  return out.filter((s) => s.start > now - 7 * DAY);
}
