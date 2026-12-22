import { atMinutes, weekday } from './time';

export interface Alarm {
  id: string;
  label: string;
  /** Minutes after midnight in the home zone. */
  minutes: number;
  /** Weekdays to repeat on, 0 = Sunday. Empty means once. */
  days: number[];
  enabled: boolean;
  sound: string;
  snoozeMin: number;
  snoozedUntil: number | null;
}

/** The first moment after `from` when the alarm should ring, or null when off. */
export function nextRing(alarm: Alarm, from: number, zone: string): number | null {
  if (!alarm.enabled) return null;
  let regular: number | null = null;
  for (let i = 0; i <= 7; i++) {
    const ts = atMinutes(from, zone, alarm.minutes, i);
    if (ts > from && (alarm.days.length === 0 || alarm.days.includes(weekday(ts, zone)))) {
      regular = ts;
      break;
    }
  }
  const snoozed = alarm.snoozedUntil !== null && alarm.snoozedUntil > from ? alarm.snoozedUntil : null;
  // A one-time alarm that is snoozed has already had its regular ring.
  if (snoozed !== null && alarm.days.length === 0) return snoozed;
  if (snoozed !== null && regular !== null) return Math.min(snoozed, regular);
  return snoozed ?? regular;
}

/** The alarm as it should be stored once it has rung. */
export const afterRing = (alarm: Alarm): Alarm => ({
  ...alarm, snoozedUntil: null, enabled: alarm.days.length > 0,
});

export const snooze = (alarm: Alarm, now: number): Alarm => ({
  ...alarm, enabled: true, snoozedUntil: now + alarm.snoozeMin * 60_000,
});
