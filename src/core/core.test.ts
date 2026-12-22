import { describe, expect, it } from 'vitest';
import { answer, parseDuration, parseTime, type AssistantContext } from './assistant';
import { CITIES, cityById, cityForZone, findPlaces, searchCities } from './cities';
import { bestWindows, comfortAt, explain, overlapMinutes, scanDay, STANDARD_DAYS, type Participant } from './meeting';
import { buildPlan, rankTasks } from './plan';
import { solarAltitude, subsolarPoint, sunTimes } from './solar';
import {
  clockText, dayShift, formatCountdown, formatDuration, formatOffset, formatStopwatch, formatTime, HOUR, isValidZone,
  MINUTE, nextTransition, offsetMinutes, startOfDay, wallTime, wallToInstant,
} from './time';

const utc = (s: string) => Date.parse(`${s}Z`);

describe('offsets', () => {
  it('reads fractional offsets', () => {
    const t = utc('2026-07-01T00:00:00');
    expect(offsetMinutes(t, 'Asia/Kolkata')).toBe(330);
    expect(offsetMinutes(t, 'Asia/Kathmandu')).toBe(345);
    expect(offsetMinutes(t, 'America/St_Johns')).toBe(-150);
    expect(formatOffset(345)).toBe('UTC+5:45');
    expect(formatOffset(-150)).toBe('UTC−2:30');
  });

  it('follows New York across both 2026 clock changes to the minute', () => {
    expect(offsetMinutes(utc('2026-03-08T06:59:59'), 'America/New_York')).toBe(-300);
    expect(offsetMinutes(utc('2026-03-08T07:00:00'), 'America/New_York')).toBe(-240);
    expect(offsetMinutes(utc('2026-11-01T05:59:59'), 'America/New_York')).toBe(-240);
    expect(offsetMinutes(utc('2026-11-01T06:00:00'), 'America/New_York')).toBe(-300);
  });

  it('every bundled city has a valid zone, coordinates and a unique id', () => {
    for (const c of CITIES) {
      expect(isValidZone(c.zone), c.zone).toBe(true);
      expect(Math.abs(c.lat)).toBeLessThanOrEqual(90);
      expect(Math.abs(c.lon)).toBeLessThanOrEqual(180);
    }
    expect(new Set(CITIES.map((c) => c.id)).size).toBe(CITIES.length);
  });
});

describe('transitions', () => {
  it('finds London, Sydney and the 30 minute Lord Howe change', () => {
    expect(nextTransition(utc('2026-01-01T00:00:00'), 'Europe/London')?.at).toBe(utc('2026-03-29T01:00:00'));
    const sydney = nextTransition(utc('2026-01-01T00:00:00'), 'Australia/Sydney')!;
    expect(sydney.at).toBe(utc('2026-04-04T16:00:00'));
    expect(sydney.afterMinutes - sydney.beforeMinutes).toBe(-60);
    const howe = nextTransition(utc('2026-01-01T00:00:00'), 'Australia/Lord_Howe')!;
    expect(howe.afterMinutes - howe.beforeMinutes).toBe(-30);
  });
  it('returns null where clocks never change', () => {
    expect(nextTransition(utc('2026-01-01T00:00:00'), 'Asia/Tokyo')).toBeNull();
  });
});

describe('wall time to instant', () => {
  const ny = 'America/New_York';
  it('round-trips ordinary times', () => {
    const { ts, resolution } = wallToInstant({ year: 2026, month: 6, day: 15, hour: 9, minute: 30 }, ny);
    expect(resolution).toBe('exact');
    expect(ts).toBe(utc('2026-06-15T13:30:00'));
    expect(wallTime(ts, ny)).toMatchObject({ day: 15, hour: 9, minute: 30 });
  });
  it('moves a skipped hour forward', () => {
    const { ts, resolution } = wallToInstant({ year: 2026, month: 3, day: 8, hour: 2, minute: 30 }, ny);
    expect(resolution).toBe('skipped');
    expect(wallTime(ts, ny)).toMatchObject({ hour: 3, minute: 30 });
  });
  it('uses the first of a repeated hour', () => {
    const { ts, resolution } = wallToInstant({ year: 2026, month: 11, day: 1, hour: 1, minute: 30 }, ny);
    expect(resolution).toBe('repeated');
    expect(ts).toBe(utc('2026-11-01T05:30:00'));
  });
  it('sees 23 and 25 hour days', () => {
    const spring = utc('2026-03-08T12:00:00');
    expect(startOfDay(spring, ny, 1) - startOfDay(spring, ny)).toBe(23 * HOUR);
    const autumn = utc('2026-11-01T12:00:00');
    expect(startOfDay(autumn, ny, 1) - startOfDay(autumn, ny)).toBe(25 * HOUR);
  });
  it('compares calendar dates between zones', () => {
    const t = utc('2026-12-31T20:00:00');
    expect(dayShift(t, 'Asia/Tokyo', ny)).toBe('Tomorrow');
    expect(dayShift(t, ny, 'Asia/Tokyo')).toBe('Yesterday');
    expect(dayShift(t, 'Europe/London', ny)).toBe('');
  });
});

describe('formatting', () => {
  it('handles midnight and noon in both formats', () => {
    const midnight = utc('2026-01-01T00:05:09');
    expect(formatTime(midnight, 'UTC', true)).toBe('12:05 AM');
    expect(formatTime(midnight, 'UTC', false)).toBe('00:05');
    expect(formatTime(midnight + 12 * HOUR, 'UTC', true)).toBe('12:05 PM');
    expect(clockText(midnight, 'UTC', false).second).toBe('09');
  });
  it('formats durations, countdowns and laps', () => {
    expect(formatDuration(125 * MINUTE)).toBe('2 h 5 min');
    expect(formatDuration(30_000)).toBe('under a minute');
    expect(formatCountdown(61_000)).toBe('01:01');
    expect(formatCountdown(1)).toBe('00:01');
    expect(formatStopwatch(61_007.9)).toEqual({ main: '01:01', fraction: '007' });
  });
});

describe('sun', () => {
  it('puts the sun over the tropics at the solstices', () => {
    expect(subsolarPoint(utc('2026-06-21T12:00:00')).lat).toBeCloseTo(23.43, 1);
    expect(subsolarPoint(utc('2026-12-21T12:00:00')).lat).toBeCloseTo(-23.43, 1);
  });
  it('matches published London times on the 2026 June solstice within 3 minutes', () => {
    const s = sunTimes(utc('2026-06-21T12:00:00'), 51.51, -0.13, 'Europe/London');
    expect(Math.abs(s.sunrise! - utc('2026-06-21T03:43:00'))).toBeLessThan(3 * MINUTE);
    expect(Math.abs(s.sunset! - utc('2026-06-21T20:21:00'))).toBeLessThan(3 * MINUTE);
  });
  it('knows polar day and polar night in Tromso', () => {
    const c = cityById('tromso')!;
    expect(sunTimes(utc('2026-06-21T12:00:00'), c.lat, c.lon, c.zone).kind).toBe('polar-day');
    expect(sunTimes(utc('2026-12-21T12:00:00'), c.lat, c.lon, c.zone).kind).toBe('polar-night');
  });
  it('keeps sunrise on the right local date far from Greenwich', () => {
    for (const id of ['auckland', 'honolulu', 'apia', 'tokyo', 'los-angeles']) {
      const c = cityById(id)!;
      const now = utc('2026-05-10T23:30:00');
      const s = sunTimes(now, c.lat, c.lon, c.zone);
      expect(wallTime(s.sunrise!, c.zone).day, id).toBe(wallTime(now, c.zone).day);
      expect(solarAltitude(s.sunrise!, c.lat, c.lon)).toBeCloseTo(-0.833, 1);
    }
  });
});

describe('meetings', () => {
  const person = (id: string): Participant => {
    const c = cityById(id)!;
    return { id, name: c.name, zone: c.zone, start: 540, end: 1080, days: STANDARD_DAYS };
  };
  const tuesday = utc('2026-06-16T00:00:00');

  it('finds the London and New York overlap', () => {
    const people = [person('london'), person('new-york')];
    expect(overlapMinutes(tuesday, people)).toBe(240);
    const best = bestWindows(scanDay(tuesday, 60, people))[0]!;
    expect(best.score).toBe(100);
    expect(best.start).toBe(utc('2026-06-16T13:00:00'));
    expect(best.latestStart).toBe(utc('2026-06-16T16:00:00'));
    expect(explain(best)).toContain('Everyone is inside working hours');
  });
  it('is honest that London, Tokyo and New York never overlap', () => {
    const people = [person('london'), person('tokyo'), person('new-york')];
    expect(overlapMinutes(tuesday, people)).toBe(0);
    const best = bestWindows(scanDay(tuesday, 60, people))[0]!;
    expect(best.score).toBeLessThan(100);
    expect(best.seats.some((s) => s.comfort === 'sleep')).toBe(false);
  });
  it('respects weekends and sleep', () => {
    expect(comfortAt(utc('2026-06-20T12:00:00'), 30, person('london'))).toBe('dayoff');
    expect(comfortAt(utc('2026-06-16T02:00:00'), 30, person('london'))).toBe('sleep');
    expect(comfortAt(utc('2026-06-16T16:45:00'), 60, person('london'))).toBe('stretch');
  });
});

describe('places', () => {
  it('searches names, accents, airport codes and countries', () => {
    expect(searchCities('tok')[0]?.id).toBe('tokyo');
    expect(searchCities('são')[0]?.id).toBe('sao-paulo');
    expect(searchCities('jfk')[0]?.id).toBe('new-york');
    expect(searchCities('germany').map((c) => c.id)).toContain('berlin');
    expect(searchCities('   ')).toEqual([]);
  });
  it('finds places in sentences without matching inside words', () => {
    expect(findPlaces('Convert 9 AM IST into New York time').map((p) => p.city.id)).toEqual(['mumbai', 'new-york']);
    expect(findPlaces('the romedy of la vida')).toEqual([]);
  });
  it('maps legacy and unknown device zones', () => {
    expect(cityForZone('Asia/Calcutta').zone).toBe('Asia/Kolkata');
    expect(cityForZone('Asia/Pyongyang')).toMatchObject({ name: 'Pyongyang', approximate: true });
    expect(cityForZone('Not/AZone').zone).toBe('UTC');
  });
});

describe('planning', () => {
  const base = { zone: 'UTC', focusMin: 50, breakMin: 10, topics: ['A', 'B'], busy: [] };
  it('never overlaps events or itself', () => {
    const busy = [{ start: utc('2026-06-16T10:00:00'), end: utc('2026-06-16T11:30:00'), title: 'Class' }];
    const { items } = buildPlan({ ...base, now: utc('2026-06-16T09:07:00'), busy });
    expect(items.some((i) => i.title === 'Class')).toBe(true);
    for (let i = 1; i < items.length; i++) expect(items[i]!.start).toBeGreaterThanOrEqual(items[i - 1]!.end);
    expect(items[0]!.start).toBe(utc('2026-06-16T09:15:00'));
    expect(items.some((i) => i.title === 'Lunch')).toBe(true);
  });
  it('plans tomorrow when it is late', () => {
    const { items, tomorrow } = buildPlan({ ...base, now: utc('2026-06-16T22:00:00') });
    expect(tomorrow).toBe(true);
    expect(items[0]!.start).toBe(utc('2026-06-17T09:00:00'));
  });
  it('ranks overdue and high priority work first, with reasons', () => {
    const now = utc('2026-06-16T09:00:00');
    const ranked = rankTasks([
      { id: '1', title: 'Tidy desk', priority: 'low', done: false },
      { id: '2', title: 'Essay', priority: 'normal', done: false, due: now - HOUR },
      { id: '3', title: 'Old', priority: 'high', done: true },
    ], now);
    expect(ranked.map((r) => r.task.id)).toEqual(['2', '1']);
    expect(ranked[0]!.reasons).toContain('it is overdue');
  });
});

describe('assistant', () => {
  const ctx: AssistantContext = {
    now: utc('2026-06-16T08:00:00'), home: cityById('mumbai')!, cities: [cityById('london')!], hour12: true,
    events: [{ id: 'e', title: 'Standup', start: utc('2026-06-16T09:30:00'), end: utc('2026-06-16T10:00:00') }],
    tasks: [], focusMin: 25, breakMin: 5,
  };
  it('parses times and durations', () => {
    expect(parseTime('at 12 am')).toMatchObject({ hour: 0, minute: 0 });
    expect(parseTime('12:30 p.m.')).toMatchObject({ hour: 12, minute: 30 });
    expect(parseTime('18:45')).toMatchObject({ hour: 18, minute: 45 });
    expect(parseTime('13 pm')).toBeNull();
    expect(parseDuration('1 hour 30 minutes')).toBe(90);
    expect(parseDuration('nothing')).toBeNull();
  });
  it('answers the four example questions from the brief', () => {
    expect(answer('Convert 9 AM IST into New York time.', ctx).text).toContain('9:00 AM in Mumbai is 11:30 PM in New York the previous day');
    expect(answer('How much time remains until my next meeting?', ctx).text).toContain('1 h 30 min');
    const meeting = answer('Find a suitable meeting time for London, Tokyo, and New York.', ctx);
    expect(meeting.blocks[0]?.type).toBe('windows');
    expect(meeting.text).toContain('do not overlap');
    const study = answer('Create a productive study schedule for today.', ctx);
    expect(study.blocks[0]?.type).toBe('schedule');
  });
  it('gets the direction of single-city conversions right', () => {
    expect(answer('what is 3pm in London', ctx).text).toContain('3:00 PM in London is 7:30 PM in Mumbai');
    expect(answer('convert 3pm to London time', ctx).text).toContain('3:00 PM in Mumbai is 10:30 AM in London');
    expect(answer('time in Tokyo when it is 3 PM in Paris', ctx).text).toContain('3:00 PM in Paris is 10:00 PM in Tokyo');
  });
  it('explains differences and clock changes', () => {
    expect(answer('time difference between London and Tokyo', ctx).text).toContain('Tokyo is 8 h ahead of London');
    expect(answer('when do the clocks change in London', ctx).text).toContain('back by 1 h on Sunday 25 October 2026');
  });
  it('proposes actions instead of silently acting', () => {
    expect(answer('set an alarm for 6:45 am', ctx).actions[0]).toMatchObject({ type: 'alarm', hour: 6, minute: 45 });
    expect(answer('start a 40 minute focus session', ctx).actions[0]).toMatchObject({ type: 'timer', minutes: 40 });
  });
  it('admits when it does not understand', () => {
    expect(answer('write me a poem about cheese', ctx).text).toContain('did not understand');
  });
});
