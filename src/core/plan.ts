/** Day planning: fits focus blocks, breaks and meals around existing events. */
import { atMinutes, HOUR, MINUTE, minutesOfDay } from './time.js';

export interface PlanItem {
  start: number;
  end: number;
  title: string;
  kind: 'focus' | 'break' | 'meal' | 'event';
}

export interface Busy {
  start: number;
  end: number;
  title: string;
}

export interface PlanOptions {
  now: number;
  zone: string;
  focusMin: number;
  breakMin: number;
  /** Titles to work through, most important first. */
  topics: string[];
  busy: Busy[];
  maxBlocks?: number;
}

export interface Plan {
  items: PlanItem[];
  /** The day was too far gone, so the plan is for tomorrow. */
  tomorrow: boolean;
}

const MEALS = [
  { title: 'Lunch', from: 12.5 * 60, to: 14 * 60, length: 45 },
  { title: 'Dinner', from: 18.5 * 60, to: 20 * 60, length: 45 },
];
const DAY_START = 9 * 60;
const DAY_END = 21 * 60 + 30;
const LATEST_USEFUL_START = 20 * 60;

export function buildPlan(o: PlanOptions): Plan {
  const nowMinutes = minutesOfDay(o.now, o.zone);
  const tomorrow = nowMinutes > LATEST_USEFUL_START;
  const shift = tomorrow ? 1 : 0;
  const quarter = 15 * MINUTE;
  let t = tomorrow || nowMinutes < 6 * 60
    ? atMinutes(o.now, o.zone, DAY_START, shift)
    : Math.ceil(o.now / quarter) * quarter;
  const end = atMinutes(o.now, o.zone, DAY_END, shift);
  const maxBlocks = o.maxBlocks ?? 6;
  const topics = o.topics.length ? o.topics : ['Focus session'];
  const busy = o.busy.filter((b) => b.end > t && b.start < end).sort((a, b) => a.start - b.start);
  const meals = MEALS.map((m) => ({
    ...m,
    fromTs: atMinutes(o.now, o.zone, m.from, shift),
    toTs: atMinutes(o.now, o.zone, m.to, shift),
  }));

  const items: PlanItem[] = [];
  let blocks = 0;
  let sinceLongBreak = 0;
  while (t < end && blocks < maxBlocks) {
    const event = busy[0];
    if (event && event.start <= t) {
      busy.shift();
      if (event.end > t) {
        items.push({ start: event.start, end: event.end, title: event.title, kind: 'event' });
        t = event.end;
      }
      continue;
    }
    const limit = Math.min(end, event ? event.start : Infinity);
    const meal = meals[0];
    if (meal && t > meal.toTs) {
      meals.shift();
      continue;
    }
    if (meal && t >= meal.fromTs && limit - t >= meal.length * MINUTE) {
      items.push({ start: t, end: t + meal.length * MINUTE, title: meal.title, kind: 'meal' });
      t += meal.length * MINUTE;
      sinceLongBreak = 0;
      meals.shift();
      continue;
    }
    const length = Math.min(o.focusMin * MINUTE, limit - t);
    if (length < Math.min(20, o.focusMin) * MINUTE) {
      // Too short to concentrate: leave it as breathing room before the event.
      t = limit;
      continue;
    }
    items.push({ start: t, end: t + length, title: topics[blocks % topics.length]!, kind: 'focus' });
    t += length;
    blocks++;
    sinceLongBreak++;
    if (blocks >= maxBlocks) break;
    const rest = Math.min((sinceLongBreak % 3 === 0 ? o.breakMin * 2 : o.breakMin) * MINUTE, limit - t);
    if (rest > 0) {
      items.push({ start: t, end: t + rest, title: sinceLongBreak % 3 === 0 ? 'Long break' : 'Break', kind: 'break' });
      t += rest;
    }
  }
  return { items, tomorrow };
}

export interface RankableTask {
  id: string;
  title: string;
  priority: 'high' | 'normal' | 'low';
  done: boolean;
  due?: number | null;
}

export interface RankedTask {
  task: RankableTask;
  score: number;
  reasons: string[];
}

const URGENT = /\b(urgent|asap|deadline|exam|submit|submission|due|today|client|interview|pay|bug|fix)\b/i;
const QUICK = /\b(reply|email|call|book|confirm|send|pay|renew)\b/i;

/** Transparent task ordering: every point added comes with its reason. */
export function rankTasks(tasks: RankableTask[], now: number): RankedTask[] {
  return tasks
    .filter((t) => !t.done)
    .map((task) => {
      const reasons: string[] = [];
      let score = task.priority === 'high' ? 40 : task.priority === 'normal' ? 20 : 5;
      if (task.priority === 'high') reasons.push('you marked it high priority');
      if (task.due) {
        const left = task.due - now;
        if (left < 0) { score += 60; reasons.push('it is overdue'); }
        else if (left < 24 * HOUR) { score += 45; reasons.push('it is due within a day'); }
        else if (left < 72 * HOUR) { score += 25; reasons.push('it is due within three days'); }
      }
      const urgent = URGENT.exec(task.title);
      if (urgent) { score += 20; reasons.push(`the title mentions "${urgent[0].toLowerCase()}"`); }
      else if (QUICK.test(task.title)) { score += 6; reasons.push('it looks quick to clear'); }
      if (!reasons.length) reasons.push('no deadline or urgency signals');
      return { task, score, reasons };
    })
    .sort((a, b) => b.score - a.score);
}
