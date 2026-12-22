/** Meeting intelligence: scores every start time and can explain each score. */
import { dayNumber, MINUTE, minutesOfDay, WEEKDAYS, weekday } from './time.js';

export interface Participant {
  id: string;
  name: string;
  zone: string;
  /** Working hours in minutes after local midnight. */
  start: number;
  end: number;
  /** Working weekdays, 0 = Sunday. */
  days: number[];
}

export type Comfort = 'work' | 'stretch' | 'offhours' | 'sleep' | 'dayoff';

export const COMFORT: Record<Comfort, { score: number; label: string; detail: string }> = {
  work: { score: 100, label: 'Working hours', detail: 'inside working hours' },
  stretch: { score: 60, label: 'Early or late', detail: 'within two hours of the working day' },
  offhours: { score: 25, label: 'Personal time', detail: 'outside working hours' },
  dayoff: { score: 10, label: 'Day off', detail: 'not a working day' },
  sleep: { score: 0, label: 'Sleeping hours', detail: 'between 11 PM and 6 AM' },
};

export const STANDARD_DAYS = [1, 2, 3, 4, 5];
const STRETCH = 120;
const SLEEP_START = 23 * 60;
const SLEEP_END = 6 * 60;

export interface Seat {
  participant: Participant;
  comfort: Comfort;
  localMinutes: number;
}

export interface Slot {
  ts: number;
  score: number;
  seats: Seat[];
}

export interface MeetingWindow {
  /** Best start inside the window. */
  start: number;
  /** Latest start that is just as good. */
  latestStart: number;
  score: number;
  seats: Seat[];
}

export function comfortAt(ts: number, durationMin: number, p: Participant): Comfort {
  const from = minutesOfDay(ts, p.zone);
  const to = from + durationMin;
  // Sleep outranks everything: a 2 AM call is not rescued by being on a Tuesday.
  if (from < SLEEP_END || to > SLEEP_START) return 'sleep';
  if (!p.days.includes(weekday(ts, p.zone))) return 'dayoff';
  if (from >= p.start && to <= p.end) return 'work';
  if (from >= p.start - STRETCH && to <= p.end + STRETCH) return 'stretch';
  return 'offhours';
}

/** The worst-off person counts for 60%, so nobody is sacrificed for the average. */
export function scoreSlot(ts: number, durationMin: number, people: Participant[]): Slot {
  const seats = people.map((participant) => ({
    participant,
    comfort: comfortAt(ts, durationMin, participant),
    localMinutes: minutesOfDay(ts, participant.zone),
  }));
  const scores = seats.map((s) => COMFORT[s.comfort].score);
  const mean = scores.reduce((a, b) => a + b, 0) / (scores.length || 1);
  return { ts, score: Math.round(0.6 * Math.min(...scores) + 0.4 * mean), seats };
}

export function scanDay(from: number, durationMin: number, people: Participant[], stepMin = 30, hours = 24): Slot[] {
  if (people.length === 0) return [];
  return Array.from({ length: (hours * 60) / stepMin }, (_, i) =>
    scoreSlot(from + i * stepMin * MINUTE, durationMin, people),
  );
}

/** Groups neighbouring equally good slots, then returns the best few. */
export function bestWindows(slots: Slot[], limit = 3): MeetingWindow[] {
  const windows: MeetingWindow[] = [];
  for (const slot of slots) {
    const last = windows.at(-1);
    const prev = last && slots[slots.indexOf(slot) - 1];
    if (last && prev && prev.score === slot.score && last.latestStart === prev.ts) last.latestStart = slot.ts;
    else windows.push({ start: slot.ts, latestStart: slot.ts, score: slot.score, seats: slot.seats });
  }
  return windows.sort((a, b) => b.score - a.score || a.start - b.start).slice(0, limit);
}

/**
 * The soonest of the next days whose best remaining slot is about as good as any of them.
 * Skips an evening with nothing left, and a weekend nobody works. `dayStarts` are midnights in order.
 */
export function bestDay(dayStarts: number[], now: number, durationMin: number, people: Participant[]): number {
  const top = dayStarts.map((from) => Math.max(-1, ...scanDay(from, durationMin, people).filter((s) => s.ts >= now).map((s) => s.score)));
  return Math.max(0, top.findIndex((score) => score >= Math.max(...top) - 5));
}

/** Minutes in the scanned range when everyone is inside working hours at once. */
export function overlapMinutes(from: number, people: Participant[], hours = 24): number {
  if (people.length === 0) return 0;
  let total = 0;
  for (let m = 0; m < hours * 60; m += 15) {
    const ts = from + m * MINUTE;
    if (people.every((p) => comfortAt(ts, 15, p) === 'work')) total += 15;
  }
  return total;
}

export function verdict(score: number): { label: string; tone: 'good' | 'fair' | 'poor' } {
  if (score === 100) return { label: 'Works for everyone', tone: 'good' };
  if (score >= 60) return { label: 'Good compromise', tone: 'good' };
  if (score >= 30) return { label: 'Someone stretches', tone: 'fair' };
  return { label: 'Hard on someone', tone: 'poor' };
}

const list = (names: string[]) =>
  names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;

/** A plain-language reason for the score, built from the same data as the score. */
export function explain(w: { seats: Seat[]; score: number; start: number }): string {
  const by = (c: Comfort) => w.seats.filter((s) => s.comfort === c).map((s) => s.participant.name);
  const parts: string[] = [];
  const work = by('work');
  if (work.length === w.seats.length) parts.push('Everyone is inside working hours.');
  else if (work.length) parts.push(`${list(work)} ${work.length > 1 ? 'are' : 'is'} inside working hours.`);
  const stretch = by('stretch');
  if (stretch.length) parts.push(`${list(stretch)} would join early or late, within two hours of the working day.`);
  const off = by('offhours');
  if (off.length) parts.push(`${list(off)} would give up personal time.`);
  const sleep = by('sleep');
  if (sleep.length) parts.push(`It falls in sleeping hours for ${list(sleep)}.`);
  for (const s of w.seats.filter((seat) => seat.comfort === 'dayoff')) {
    parts.push(`It is ${WEEKDAYS[weekday(w.start, s.participant.zone)]} in ${s.participant.name}, a day off.`);
  }
  const dates = new Set(w.seats.map((s) => dayNumber(w.start, s.participant.zone)));
  if (dates.size > 1) parts.push('The date is not the same for everyone.');
  return parts.join(' ');
}
