/**
 * Time-zone engine. Everything is derived from the IANA database that ships
 * with the JavaScript runtime (via Intl), so no UTC offset is ever hardcoded.
 */
export const SECOND = 1_000;
export const MINUTE = 60_000;
export const HOUR = 3_600_000;
export const DAY = 86_400_000;

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
export const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
] as const;

export interface WallTime {
  year: number;
  /** 1-12 */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export interface Transition {
  /** First instant at which the new offset applies. */
  at: number;
  beforeMinutes: number;
  afterMinutes: number;
}

const partFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(zone: string): Intl.DateTimeFormat {
  let f = partFormatters.get(zone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      hourCycle: 'h23',
      year: 'numeric', month: 'numeric', day: 'numeric',
      hour: 'numeric', minute: 'numeric', second: 'numeric',
    });
    partFormatters.set(zone, f);
  }
  return f;
}

export function isValidZone(zone: string): boolean {
  try {
    partsFormatter(zone);
    return true;
  } catch {
    return false;
  }
}

function computeOffset(ts: number, zone: string): number {
  const v: Record<string, number> = {};
  for (const p of partsFormatter(zone).formatToParts(ts)) {
    if (p.type !== 'literal') v[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(v.year!, v.month! - 1, v.day!, v.hour!, v.minute!, v.second!);
  return Math.round((asUtc - Math.floor(ts / SECOND) * SECOND) / MINUTE);
}

// Offsets only change on quarter-hour boundaries, so one lookup per zone per
// quarter hour is enough. Bounded so scrubbing cannot grow it forever.
const offsetCache = new Map<string, number>();
const OFFSET_CACHE_LIMIT = 20_000;

/** Minutes east of UTC in `zone` at the instant `ts`. */
export function offsetMinutes(ts: number, zone: string): number {
  const key = `${zone}|${Math.floor(ts / (15 * MINUTE))}`;
  let offset = offsetCache.get(key);
  if (offset === undefined) {
    offset = computeOffset(ts, zone);
    if (offsetCache.size >= OFFSET_CACHE_LIMIT) offsetCache.clear();
    offsetCache.set(key, offset);
  }
  return offset;
}

/** The date and time a wall clock in `zone` shows at `ts`. */
export function wallTime(ts: number, zone: string): WallTime {
  const d = new Date(ts + offsetMinutes(ts, zone) * MINUTE);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    second: d.getUTCSeconds(),
  };
}

/** 0 = Sunday, on the calendar in `zone`. */
export function weekday(ts: number, zone: string): number {
  return new Date(ts + offsetMinutes(ts, zone) * MINUTE).getUTCDay();
}

export function minutesOfDay(ts: number, zone: string): number {
  const w = wallTime(ts, zone);
  return w.hour * 60 + w.minute;
}

/** Days since 1970-01-01 on the calendar in `zone`. */
export function dayNumber(ts: number, zone: string): number {
  return Math.floor((ts + offsetMinutes(ts, zone) * MINUTE) / DAY);
}

export type Resolution = 'exact' | 'skipped' | 'repeated';

/**
 * Converts a wall-clock reading to an instant. Out-of-range fields roll over
 * (day 32 becomes the 1st), which keeps date arithmetic simple.
 *
 * - `skipped`: the reading does not exist (clocks jumped forward); the result
 *   is moved later by the size of the jump.
 * - `repeated`: the reading happens twice (clocks went back); the first is used.
 */
export function wallToInstant(
  wall: Omit<WallTime, 'second'> & { second?: number },
  zone: string,
): { ts: number; resolution: Resolution } {
  const guess = Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second ?? 0);
  const before = offsetMinutes(guess - DAY, zone);
  const after = offsetMinutes(guess + DAY, zone);
  const candidates = [...new Set([guess - before * MINUTE, guess - after * MINUTE])]
    .filter((ts) => ts + offsetMinutes(ts, zone) * MINUTE === guess)
    .sort((a, b) => a - b);
  if (candidates.length === 0) return { ts: guess - before * MINUTE, resolution: 'skipped' };
  return { ts: candidates[0]!, resolution: candidates.length > 1 ? 'repeated' : 'exact' };
}

/** Midnight (or the first existing moment) of the day containing `ts`, shifted by whole days. */
export function startOfDay(ts: number, zone: string, addDays = 0): number {
  const w = wallTime(ts, zone);
  return wallToInstant({ year: w.year, month: w.month, day: w.day + addDays, hour: 0, minute: 0 }, zone).ts;
}

/** The given minute-of-day on the same local date as `ts`, shifted by whole days. */
export function atMinutes(ts: number, zone: string, minutes: number, addDays = 0): number {
  const w = wallTime(ts, zone);
  return wallToInstant(
    { year: w.year, month: w.month, day: w.day + addDays, hour: Math.floor(minutes / 60), minute: minutes % 60 },
    zone,
  ).ts;
}

/** The next change of UTC offset after `from`, or null when none falls within the horizon. */
export function nextTransition(from: number, zone: string, horizonDays = 370): Transition | null {
  const start = offsetMinutes(from, zone);
  const end = from + horizonDays * DAY;
  let lo = from;
  // A week is shorter than any daylight-saving period, Ramadan suspensions included.
  for (let hi = from + 7 * DAY; lo < end; lo = hi, hi += 7 * DAY) {
    if (offsetMinutes(hi, zone) === start) continue;
    let a = lo;
    let b = hi;
    while (b - a > SECOND) {
      const mid = Math.floor((a + b) / 2);
      if (offsetMinutes(mid, zone) === start) a = mid;
      else b = mid;
    }
    const at = Math.round(b / MINUTE) * MINUTE;
    return { at, beforeMinutes: start, afterMinutes: offsetMinutes(at, zone) };
  }
  return null;
}

/* ---------- formatting ---------- */

const pad = (n: number) => String(n).padStart(2, '0');

export interface ClockText {
  hour: string;
  minute: string;
  second: string;
  period: '' | 'AM' | 'PM';
}

export function clockText(ts: number, zone: string, hour12: boolean): ClockText {
  const w = wallTime(ts, zone);
  return {
    hour: hour12 ? String(w.hour % 12 || 12) : pad(w.hour),
    minute: pad(w.minute),
    second: pad(w.second),
    period: hour12 ? (w.hour < 12 ? 'AM' : 'PM') : '',
  };
}

export function formatTime(ts: number, zone: string, hour12: boolean): string {
  const c = clockText(ts, zone, hour12);
  return `${c.hour}:${c.minute}${c.period && ` ${c.period}`}`;
}

export function formatMinutes(minutes: number, hour12: boolean): string {
  const m = ((minutes % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  if (!hour12) return `${pad(h)}:${pad(m % 60)}`;
  return `${h % 12 || 12}:${pad(m % 60)} ${h < 12 ? 'AM' : 'PM'}`;
}

export function formatDate(ts: number, zone: string, style: 'full' | 'medium' | 'short' = 'full'): string {
  const w = wallTime(ts, zone);
  const name = WEEKDAYS[weekday(ts, zone)]!;
  const month = MONTHS[w.month - 1]!;
  if (style === 'full') return `${name} ${w.day} ${month} ${w.year}`;
  if (style === 'medium') return `${name.slice(0, 3)} ${w.day} ${month.slice(0, 3)}`;
  return `${w.day} ${month.slice(0, 3)}`;
}

export function formatOffset(minutes: number): string {
  if (minutes === 0) return 'UTC';
  const abs = Math.abs(minutes);
  const rest = abs % 60;
  return `UTC${minutes < 0 ? '−' : '+'}${Math.floor(abs / 60)}${rest ? `:${pad(rest)}` : ''}`;
}

/** "2 h 05 min", "45 min", "3 days 4 h". Rounds down to whole minutes. */
export function formatDuration(ms: number): string {
  const total = Math.floor(Math.abs(ms) / MINUTE);
  const days = Math.floor(total / 1440);
  const h = Math.floor((total % 1440) / 60);
  const m = total % 60;
  if (days) return `${days} ${days === 1 ? 'day' : 'days'}${h ? ` ${h} h` : ''}`;
  if (h) return m ? `${h} h ${m} min` : `${h} h`;
  return total ? `${m} min` : 'under a minute';
}

/** "5 h 30 min ahead", "same time". `minutes` is target offset minus reference offset. */
export function formatDifference(minutes: number): string {
  if (minutes === 0) return 'Same time';
  return `${formatDuration(minutes * MINUTE)} ${minutes > 0 ? 'ahead' : 'behind'}`;
}

/** "Tomorrow", "Yesterday" or "" comparing calendar dates in two zones at one instant. */
export function dayShift(ts: number, zone: string, reference: string): '' | 'Tomorrow' | 'Yesterday' {
  const diff = dayNumber(ts, zone) - dayNumber(ts, reference);
  return diff > 0 ? 'Tomorrow' : diff < 0 ? 'Yesterday' : '';
}

/** Counts up as h:mm:ss, dropping hours when zero. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / SECOND));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/** Stopwatch reading with milliseconds, truncated rather than rounded. */
export function formatStopwatch(ms: number): { main: string; fraction: string } {
  const whole = Math.max(0, Math.floor(ms));
  const h = Math.floor(whole / HOUR);
  const m = Math.floor((whole % HOUR) / MINUTE);
  const s = Math.floor((whole % MINUTE) / SECOND);
  return {
    main: `${h ? `${h}:` : ''}${pad(m)}:${pad(s)}`,
    fraction: String(whole % SECOND).padStart(3, '0'),
  };
}
