/**
 * CHRONO AI, on-device engine. A deterministic intent parser on top of the time
 * engine: it works offline, never guesses an offset, and says so when it does
 * not understand. The Claude-backed assistant calls these same functions as tools.
 */
import { CITIES, findPlaces, type City, type PlaceMatch } from './cities.js';
import {
  bestDay, bestWindows, explain, overlapMinutes, scanDay, STANDARD_DAYS, type MeetingWindow, type Participant,
} from './meeting.js';
import { buildPlan, rankTasks, type PlanItem, type RankableTask } from './plan.js';
import { nextSunEvent, sunTimes } from './solar.js';
import {
  atMinutes, DAY, dayShift, formatDate, formatDifference, formatDuration, formatOffset, formatTime, MINUTE,
  nextTransition, offsetMinutes, startOfDay, wallTime, wallToInstant, WEEKDAYS, weekday,
} from './time.js';

export interface AssistantEvent {
  id: string;
  title: string;
  start: number;
  end: number;
}

export interface AssistantContext {
  now: number;
  home: City;
  cities: City[];
  hour12: boolean;
  events: AssistantEvent[];
  tasks: RankableTask[];
  focusMin: number;
  breakMin: number;
}

export interface TimeRow {
  city: string;
  zone: string;
  time: string;
  date: string;
  note: string;
}

export type Block =
  | { type: 'times'; rows: TimeRow[] }
  | { type: 'windows'; durationMin: number; options: MeetingWindow[]; homeZone: string }
  | { type: 'schedule'; items: PlanItem[]; zone: string }
  | { type: 'list'; items: { title: string; detail: string }[] };

export type Action =
  | { type: 'timer'; label: string; minutes: number; title: string }
  | { type: 'alarm'; label: string; hour: number; minute: number; title: string }
  | { type: 'events'; label: string; events: { title: string; start: number; end: number }[] }
  | { type: 'travel'; label: string; ts: number }
  | { type: 'open'; label: string; route: string };

export interface Reply {
  text: string;
  blocks: Block[];
  actions: Action[];
}

const reply = (text: string, blocks: Block[] = [], actions: Action[] = []): Reply => ({ text, blocks, actions });

/* ---------- parsing helpers ---------- */

export interface ParsedTime {
  hour: number;
  minute: number;
  index: number;
  length: number;
}

export function parseTime(text: string): ParsedTime | null {
  const meridiem = /\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)(?![a-z])/i.exec(text);
  if (meridiem) {
    const h = Number(meridiem[1]);
    const minute = Number(meridiem[2] ?? 0);
    if (h < 1 || h > 12 || minute > 59) return null;
    const pm = meridiem[3]!.toLowerCase().startsWith('p');
    return { hour: (h % 12) + (pm ? 12 : 0), minute, index: meridiem.index, length: meridiem[0].length };
  }
  const clock = /\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);
  if (clock) return { hour: Number(clock[1]), minute: Number(clock[2]), index: clock.index, length: clock[0].length };
  const word = /\b(noon|midday|midnight)\b/i.exec(text);
  if (word) return { hour: word[1]!.toLowerCase() === 'midnight' ? 0 : 12, minute: 0, index: word.index, length: word[0].length };
  return null;
}

export function parseDuration(text: string): number | null {
  let total = 0;
  let found = false;
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s*-?\s*(hours?|hrs?|h|minutes?|mins?|m)\b/gi)) {
    total += Number(m[1]) * (m[2]!.toLowerCase().startsWith('h') ? 60 : 1);
    found = true;
  }
  if (!found && /\bhalf an hour\b/i.test(text)) return 30;
  if (!found && /\ban hour\b/i.test(text)) return 60;
  return found && total > 0 ? Math.round(total) : null;
}

/** Whole days from today for "tomorrow", "on Friday"; 0 when no day is named. */
export function parseDayOffset(text: string, now: number, zone: string): number {
  if (/\bday after tomorrow\b/i.test(text)) return 2;
  if (/\btomorrow\b/i.test(text)) return 1;
  if (/\byesterday\b/i.test(text)) return -1;
  const day = WEEKDAYS.findIndex((d) => new RegExp(`\\b${d}\\b`, 'i').test(text));
  return day === -1 ? 0 : (day - weekday(now, zone) + 7) % 7;
}

const uniqueCities = (places: PlaceMatch[]) => [...new Map(places.map((p) => [p.city.id, p.city])).values()];

export function toParticipant(city: City): Participant {
  return { id: city.id, name: city.name, zone: city.zone, start: 540, end: 1080, days: STANDARD_DAYS };
}

function timeRow(ts: number, city: City, ctx: AssistantContext, reference = ctx.home): TimeRow {
  const diff = offsetMinutes(ts, city.zone) - offsetMinutes(ts, reference.zone);
  const shift = dayShift(ts, city.zone, reference.zone);
  return {
    city: city.name,
    zone: city.zone,
    time: formatTime(ts, city.zone, ctx.hour12),
    date: formatDate(ts, city.zone, 'medium'),
    note: [formatOffset(offsetMinutes(ts, city.zone)), city.id === reference.id ? '' : formatDifference(diff), shift && `${shift}`]
      .filter(Boolean).join(', '),
  };
}

const abbreviationNote = (places: PlaceMatch[]) => {
  const short = places.find((p) => p.abbreviation && p.abbreviation !== 'UTC' && p.abbreviation !== 'GMT');
  return short ? ` I read ${short.abbreviation} as ${short.city.name} time.` : '';
};

/* ---------- shared operations, also used as Claude tools ---------- */

export function timesIn(cities: City[], ts: number, ctx: AssistantContext): Reply {
  const [first] = cities;
  const text = cities.length === 1 && first
    ? `It is ${formatTime(ts, first.zone, ctx.hour12)} on ${formatDate(ts, first.zone)} in ${first.name}.`
    : `Here is the time in ${cities.length} places at the same moment.`;
  return reply(text, [{ type: 'times', rows: cities.map((c) => timeRow(ts, c, ctx)) }]);
}

export function convert(
  time: { hour: number; minute: number }, from: City, to: City[], dayOffset: number, ctx: AssistantContext,
): Reply {
  const today = wallTime(ctx.now, from.zone);
  const { ts, resolution } = wallToInstant({ ...today, day: today.day + dayOffset, ...time, second: 0 }, from.zone);
  const target = to[0]!;
  const shift = dayShift(ts, target.zone, from.zone);
  const when = shift === 'Tomorrow' ? ' the next day' : shift === 'Yesterday' ? ' the previous day' : '';
  let text = `${formatTime(ts, from.zone, ctx.hour12)} in ${from.name} is ${formatTime(ts, target.zone, ctx.hour12)} in ${target.name}${when}.`;
  if (resolution === 'skipped') text += ` That time does not exist in ${from.name} on this date because the clocks jump forward, so I used the moment just after.`;
  if (resolution === 'repeated') text += ` That time happens twice in ${from.name} on this date because the clocks go back; I used the first.`;
  return reply(
    text,
    [{ type: 'times', rows: [from, ...to].map((c) => timeRow(ts, c, ctx, from)) }],
    [{ type: 'travel', label: 'See this moment on the map', ts }],
  );
}

export function meet(cities: City[], durationMin: number, dayOffset: number, ctx: AssistantContext): Reply {
  const people = cities.map(toParticipant);
  const dayStart = startOfDay(ctx.now, ctx.home.zone, dayOffset);
  // Never suggest a slot that has already gone.
  let from = dayOffset > 0 ? dayStart : Math.ceil(ctx.now / (30 * MINUTE)) * 30 * MINUTE;
  let options = bestWindows(scanDay(from, durationMin, people));
  let note = '';
  if (dayOffset === 0) {
    // The next 24 hours can be a weekend. Look a little further when that is clearly kinder.
    const days = [1, 2, 3, 4].map((d) => startOfDay(ctx.now, ctx.home.zone, d));
    const later = days[bestDay(days, ctx.now, durationMin, people)]!;
    const better = bestWindows(scanDay(later, durationMin, people));
    if (better[0]!.score > options[0]!.score + 5) {
      note = ` The next 24 hours are harder on someone, so this looks at ${formatDate(later, ctx.home.zone, 'medium')}.`;
      from = later;
      options = better;
    }
  }
  const best = options[0]!;
  const overlap = overlapMinutes(from, people);
  const names = cities.map((c) => c.name).join(', ');
  const lead = best.score === 100
    ? `There is a time that works for everyone in ${names}.`
    : overlap > 0
      ? `Working hours overlap for only ${formatDuration(overlap * MINUTE)}, which is too short for this meeting, so this is the fairest compromise.`
      : `Working hours in ${names} do not overlap in this period, so this is the fairest compromise.`;
  return reply(
    `${lead} Best start: ${formatTime(best.start, ctx.home.zone, ctx.hour12)} on ${formatDate(best.start, ctx.home.zone, 'medium')} in ${ctx.home.name}. ${explain(best)}${note}`,
    [{ type: 'windows', durationMin, options, homeZone: ctx.home.zone }],
    [
      {
        type: 'events', label: 'Add the best time to my planner',
        events: [{ title: `Meeting: ${names}`, start: best.start, end: best.start + durationMin * MINUTE }],
      },
      { type: 'travel', label: 'See this moment on the map', ts: best.start },
    ],
  );
}

export function clockChange(city: City, ctx: AssistantContext): Reply {
  const t = nextTransition(ctx.now, city.zone);
  if (!t) {
    return reply(`${city.name} has no clock change in the next year. It stays at ${formatOffset(offsetMinutes(ctx.now, city.zone))}.`);
  }
  const delta = t.afterMinutes - t.beforeMinutes;
  return reply(
    `In ${city.name} the clocks go ${delta > 0 ? 'forward' : 'back'} by ${formatDuration(delta * MINUTE)} on ${formatDate(t.at - 1, city.zone)}, ${formatDuration(t.at - ctx.now)} from now. The offset changes from ${formatOffset(t.beforeMinutes)} to ${formatOffset(t.afterMinutes)}.`,
    [],
    [{ type: 'travel', label: 'Jump to the hour before the change', ts: t.at - 30 * MINUTE }],
  );
}

export function planDay(
  ctx: AssistantContext, topics: string[], study: boolean, focusMin = ctx.focusMin, breakMin = ctx.breakMin,
): Reply {
  const { items, tomorrow } = buildPlan({
    now: ctx.now, zone: ctx.home.zone, focusMin, breakMin, busy: ctx.events, topics: topics.length ? topics : study
      ? ['Hardest topic first', 'Practice problems', 'Review and recall'] : ['Most important work', 'Second priority', 'Smaller tasks'],
  });
  const focus = items.filter((i) => i.kind === 'focus');
  if (!focus.length) return reply('Your day is already full: there is no free gap long enough for a focus block.');
  const total = focus.reduce((sum, i) => sum + i.end - i.start, 0);
  const around = items.some((i) => i.kind === 'event') ? ' It works around the events in your planner.' : '';
  return reply(
    `${tomorrow ? 'It is late, so this plan is for tomorrow. ' : ''}${focus.length} focus blocks of up to ${focusMin} minutes, ${formatDuration(total)} in total, with breaks in between.${around}`,
    [{ type: 'schedule', items, zone: ctx.home.zone }],
    [
      {
        type: 'events', label: 'Add focus blocks to my planner',
        events: focus.map((i) => ({ title: i.title, start: i.start, end: i.end })),
      },
      { type: 'timer', label: 'Start the first block now', minutes: focusMin, title: focus[0]!.title },
    ],
  );
}

/* ---------- time-management concepts ---------- */

const CONCEPTS: { match: RegExp; name: string; text: string }[] = [
  { match: /pomodoro/i, name: 'Pomodoro', text: 'Work on one thing for 25 minutes, rest for 5, and take a longer break after four rounds. The short deadline makes starting easy, and the breaks stop attention from fading.' },
  { match: /time[- ]?block/i, name: 'Time blocking', text: 'Give every task a place in the calendar instead of keeping a loose list. You see straight away when the day is overfull, and you decide once rather than all day.' },
  { match: /time[- ]?box/i, name: 'Timeboxing', text: 'Fix the time first and fit the work into it. When the box ends you stop and judge the result, which protects you from polishing something forever.' },
  { match: /eisenhower|urgent.*important|matrix/i, name: 'Eisenhower matrix', text: 'Sort tasks by urgent and important. Do what is both, schedule what is important but not urgent, hand over what is only urgent, and drop the rest.' },
  { match: /deep work/i, name: 'Deep work', text: 'Long, undistracted stretches on demanding work. Protect one or two blocks a day, keep messages closed, and end each block by writing down the next step.' },
  { match: /parkinson/i, name: "Parkinson's law", text: 'Work expands to fill the time available. Setting a shorter but realistic limit often gets the same result sooner.' },
  { match: /two[- ]minute|2[- ]minute rule/i, name: 'Two-minute rule', text: 'If something takes less than two minutes, do it now. Tracking it costs more than finishing it.' },
  { match: /eat (the|that) frog/i, name: 'Eat the frog', text: 'Do the task you are most tempted to avoid first. The rest of the day feels lighter and it cannot be postponed again.' },
  { match: /jet ?lag/i, name: 'Jet lag', text: 'The body clock shifts by roughly an hour a day. Moving sleep and light exposure toward the destination a few days early shortens the adjustment, and flying east is usually harder than flying west.' },
];

/* ---------- intent router ---------- */

export const SUGGESTIONS = [
  'Find a meeting time for London, Tokyo and New York',
  'Create a study schedule for today',
  'How long until my next meeting?',
  'Convert 9 AM IST into New York time',
];

export function answer(input: string, ctx: AssistantContext): Reply {
  const text = input.trim();
  const places = findPlaces(text);
  const cities = uniqueCities(places);
  const time = parseTime(text);
  const duration = parseDuration(text);
  const dayOffset = parseDayOffset(text, ctx.now, ctx.home.zone);
  const has = (re: RegExp) => re.test(text);

  if (!text || has(/^(help|hi|hello|hey|what can you do)\b/i)) {
    return reply('I can convert times, compare cities, find fair meeting times, plan your day, rank your tasks, and set timers and alarms. Try one of these.', [
      { type: 'list', items: SUGGESTIONS.map((title) => ({ title, detail: '' })) },
    ]);
  }

  if (has(/\b(alarm|wake me)\b/i)) {
    if (!time) return reply('What time should the alarm ring? For example: "set an alarm for 7:15 AM".');
    const at = formatTime(atMinutes(ctx.now, 'UTC', time.hour * 60 + time.minute), 'UTC', ctx.hour12);
    return reply(`Ready to set an alarm for ${at}, ${ctx.home.name} time. Confirm below.`, [], [
      { type: 'alarm', label: `Set alarm for ${at}`, hour: time.hour, minute: time.minute, title: has(/wake/i) ? 'Wake up' : 'Alarm' },
    ]);
  }

  if (has(/\b(start|set|begin|run)\b.*\b(timer|countdown|focus|pomodoro|session)\b/i) || has(/\btimer for\b/i)) {
    const minutes = Math.min(duration ?? (has(/focus|pomodoro|session/i) ? ctx.focusMin : 10), 24 * 60);
    return reply(`Ready to start ${minutes} minutes. Confirm below.`, [], [
      { type: 'timer', label: `Start ${minutes} minutes`, minutes, title: has(/focus|pomodoro/i) ? 'Focus' : 'Timer' },
    ]);
  }

  if (has(/\b(next|upcoming)\b.*\b(meeting|event|call|appointment|class)\b/i) || has(/\buntil my\b/i)) {
    const next = ctx.events.filter((e) => e.start > ctx.now).sort((a, b) => a.start - b.start)[0];
    if (!next) return reply('You have nothing coming up in your planner.', [], [{ type: 'open', label: 'Open the planner', route: '/plan' }]);
    return reply(`"${next.title}" starts in ${formatDuration(next.start - ctx.now)}, at ${formatTime(next.start, ctx.home.zone, ctx.hour12)} on ${formatDate(next.start, ctx.home.zone, 'medium')}.`);
  }

  if (has(/\b(sunrise|sunset|daylight hours|day length|sun (rise|set))/i)) {
    const city = cities[0] ?? ctx.home;
    if (city.approximate) return reply('Set your home city in the Studio first, so I know where the sun is for you.', [], [{ type: 'open', label: 'Open the Studio', route: '/studio' }]);
    const sun = sunTimes(ctx.now + dayOffset * DAY, city.lat, city.lon, city.zone);
    if (sun.kind !== 'normal') return reply(`${city.name} has ${sun.kind === 'polar-day' ? 'midnight sun: the sun does not set' : 'polar night: the sun does not rise'} on this date.`);
    const next = nextSunEvent(ctx.now, city.lat, city.lon, city.zone);
    return reply(`In ${city.name} the sun rises at ${formatTime(sun.sunrise!, city.zone, ctx.hour12)} and sets at ${formatTime(sun.sunset!, city.zone, ctx.hour12)}, giving ${formatDuration(sun.daylightMs)} of daylight.${next && dayOffset === 0 ? ` The next ${next.type} is in ${formatDuration(next.at - ctx.now)}.` : ''}`);
  }

  if (has(/\b(daylight[- ]saving|dst|summer time|clocks?\s+(change|go|move)|spring forward|fall back)/i)) {
    return clockChange(cities[0] ?? ctx.home, ctx);
  }

  if (has(/\b(meet|meeting|call|overlap|sync|catch up)\b/i) && (cities.length || has(/\b(team|my cities)\b/i))) {
    let group = cities.length ? cities : ctx.cities;
    if (group.length === 1 && group[0]!.id !== ctx.home.id) group = [ctx.home, ...group];
    if (group.length < 2) return reply('Name at least two cities, for example "meeting time for Berlin and Singapore".');
    return meet(group.slice(0, 8), Math.min(duration ?? 60, 8 * 60), dayOffset, ctx);
  }

  if (time && cities.length) {
    const mine = has(/\b(my time|here|local time|home)\b/i);
    const timeEnd = time.index + time.length;
    const intoPlace = places.length === 1 && new RegExp(`\\b(to|into)\\s+$`, 'i').test(text.slice(0, places[0]!.index));
    const note = abbreviationNote(places);
    let result: Reply;
    if (cities.length === 1) {
      const city = cities[0]!;
      result = mine || intoPlace ? convert(time, ctx.home, [city], dayOffset, ctx) : convert(time, city, [ctx.home], dayOffset, ctx);
    } else {
      // The source is the first place after the time; "in Tokyo when it is 3 PM in Paris" still works.
      const source = (places.find((p) => p.index >= timeEnd) ?? places[0]!).city;
      result = convert(time, source, cities.filter((c) => c.id !== source.id), dayOffset, ctx);
    }
    return { ...result, text: result.text + note };
  }

  if (has(/\b(difference|ahead|behind|apart|gap)\b/i) && cities.length) {
    const [a, b] = cities.length > 1 ? [cities[0]!, cities[1]!] : [ctx.home, cities[0]!];
    const diff = offsetMinutes(ctx.now, b.zone) - offsetMinutes(ctx.now, a.zone);
    const change = [a, b].map((c) => ({ c, t: nextTransition(ctx.now, c.zone) })).filter((x) => x.t).sort((x, y) => x.t!.at - y.t!.at)[0];
    const sentence = diff === 0 ? `${b.name} and ${a.name} share the same time.` : `${b.name} is ${formatDifference(diff)} of ${a.name}.`.replace('behind of', 'behind');
    return reply(
      `${sentence}${change ? ` This can shift on ${formatDate(change.t!.at - 1, change.c.zone, 'medium')}, when ${change.c.name} changes its clocks.` : ''}`,
      [{ type: 'times', rows: [timeRow(ctx.now, a, ctx, a), timeRow(ctx.now, b, ctx, a)] }],
    );
  }

  if (has(/\b(priorit|what should i (do|work on|start)|order my tasks|rank)/i)) {
    const inline = text.includes(':') ? text.slice(text.indexOf(':') + 1).split(/[,;\n]/).map((s) => s.trim()).filter(Boolean) : [];
    const source: RankableTask[] = inline.length
      ? inline.map((title, i) => ({ id: String(i), title, priority: 'normal', done: false }))
      : ctx.tasks;
    const ranked = rankTasks(source, ctx.now);
    if (!ranked.length) return reply('You have no open tasks. Add some in Focus, or list them here: "prioritise: finish report, reply to Sam, book travel".', [], [{ type: 'open', label: 'Open Focus', route: '/focus' }]);
    return reply(
      `Start with "${ranked[0]!.task.title}". The order uses your priorities, due dates and wording, so correct me where I am wrong.`,
      [{ type: 'list', items: ranked.slice(0, 8).map((r) => ({ title: r.task.title, detail: `Because ${r.reasons.join(', and ')}.` })) }],
      [{ type: 'timer', label: 'Focus on the first one', minutes: ctx.focusMin, title: ranked[0]!.task.title }],
    );
  }

  if (has(/\b(schedule|plan (my|a|the|today|tomorrow)|study plan|routine|organi[sz]e my day)\b/i)) {
    const study = has(/\b(study|exam|revis|learn|homework)/i);
    const topics = rankTasks(ctx.tasks, ctx.now).map((r) => r.task.title).slice(0, 6);
    return planDay(ctx, topics, study, study ? Math.max(ctx.focusMin, 45) : ctx.focusMin, study ? Math.max(ctx.breakMin, 10) : ctx.breakMin);
  }

  const concept = CONCEPTS.find((c) => c.match.test(text));
  if (concept) return reply(`${concept.name}. ${concept.text}`);

  if (has(/\b(break|rest)s?\b/i)) {
    return reply('Short breaks work best before you feel tired. These rhythms are common starting points, not rules.', [
      { type: 'list', items: [
        { title: '25 minutes on, 5 off', detail: 'Good for getting started and for tasks you are avoiding.' },
        { title: '50 minutes on, 10 off', detail: 'Good for reading, writing and problem sets.' },
        { title: '90 minutes on, 20 off', detail: 'Good for demanding work once you are practised at it.' },
      ] },
    ], [{ type: 'timer', label: 'Start a 5 minute break', minutes: 5, title: 'Break' }]);
  }

  if (time && has(/\b(until|till|to go|left|remain)/i)) {
    let ts = atMinutes(ctx.now, ctx.home.zone, time.hour * 60 + time.minute, dayOffset);
    if (ts <= ctx.now && dayOffset === 0) ts = atMinutes(ctx.now, ctx.home.zone, time.hour * 60 + time.minute, 1);
    return reply(`${formatDuration(ts - ctx.now)} until ${formatTime(ts, ctx.home.zone, ctx.hour12)} on ${formatDate(ts, ctx.home.zone, 'medium')}.`);
  }

  if (cities.length) return timesIn(cities, ctx.now, ctx);
  if (has(/\b(what('s| is)? the )?time\b/i) || has(/\bwhat day\b/i)) return timesIn([ctx.home], ctx.now, ctx);

  return reply(
    `I did not understand that. On this device I handle time questions in ${CITIES.length} cities, meetings, schedules, task order, timers and alarms. Try rephrasing it, or start from one of these.`,
    [{ type: 'list', items: SUGGESTIONS.map((title) => ({ title, detail: '' })) }],
  );
}
