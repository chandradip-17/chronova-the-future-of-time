/** Countdown engine. Pure functions over an absolute end time, so it cannot drift. */
export type PhaseKind = 'focus' | 'break' | 'work' | 'rest' | 'timer';

export interface Phase {
  kind: PhaseKind;
  label: string;
  ms: number;
}

export interface TimerPlan {
  title: string;
  phases: Phase[];
  taskId?: string | null;
  autoAdvance: boolean;
}

export interface TimerState extends TimerPlan {
  /** `ready` means a phase is waiting for someone to start it. */
  status: 'idle' | 'running' | 'paused' | 'ready' | 'done';
  index: number;
  startedAt: number;
  endsAt: number;
  remaining: number;
}

export interface FinishedPhase {
  phase: Phase;
  startedAt: number;
  endedAt: number;
  ms: number;
  completed: boolean;
}

export const IDLE: TimerState = {
  status: 'idle', title: '', phases: [], taskId: null, autoAdvance: true, index: 0, startedAt: 0, endsAt: 0, remaining: 0,
};

const enter = (state: TimerState, index: number, now: number): TimerState => ({
  ...state, status: 'running', index, startedAt: now, endsAt: now + state.phases[index]!.ms, remaining: state.phases[index]!.ms,
});

export const start = (plan: TimerPlan, now: number): TimerState =>
  plan.phases.length ? enter({ ...IDLE, ...plan }, 0, now) : IDLE;

export const remainingAt = (s: TimerState, now: number): number =>
  s.status === 'running' ? Math.max(0, s.endsAt - now) : s.remaining;

export const pause = (s: TimerState, now: number): TimerState =>
  s.status === 'running' ? { ...s, status: 'paused', remaining: remainingAt(s, now) } : s;

export function resume(s: TimerState, now: number): TimerState {
  if (s.status === 'paused') return { ...s, status: 'running', endsAt: now + s.remaining };
  return s.status === 'ready' ? enter(s, s.index, now) : s;
}

export const addTime = (s: TimerState, ms: number): TimerState => {
  if (s.status !== 'running' && s.status !== 'paused') return s;
  const phases = s.phases.map((p, i) => (i === s.index ? { ...p, ms: p.ms + ms } : p));
  return { ...s, phases, endsAt: s.endsAt + ms, remaining: s.remaining + ms };
};

/** Closes the current phase early, reporting the time actually spent in it. */
export function skip(s: TimerState, now: number): { state: TimerState; finished: FinishedPhase | null } {
  const phase = s.phases[s.index];
  if (!phase || s.status === 'idle' || s.status === 'done') return { state: IDLE, finished: null };
  const ms = s.status === 'ready' ? 0 : phase.ms - remainingAt(s, now);
  const finished = ms > 0 ? { phase, startedAt: s.startedAt, endedAt: now, ms, completed: false } : null;
  const next = s.index + 1;
  return { state: next < s.phases.length ? enter(s, next, now) : IDLE, finished };
}

/** Moves past every phase that has ended by `now`, even several at once after sleep. */
export function advance(s: TimerState, now: number): { state: TimerState; finished: FinishedPhase[] } {
  const finished: FinishedPhase[] = [];
  let state = s;
  while (state.status === 'running' && state.endsAt <= now) {
    const phase = state.phases[state.index]!;
    const endedAt = state.endsAt;
    finished.push({ phase, startedAt: state.startedAt, endedAt, ms: phase.ms, completed: true });
    const next = state.index + 1;
    if (next >= state.phases.length) state = { ...state, status: 'done', remaining: 0 };
    else if (state.autoAdvance) state = enter(state, next, endedAt);
    else state = { ...state, status: 'ready', index: next, remaining: state.phases[next]!.ms };
  }
  return { state, finished };
}

const min = (m: number) => m * 60_000;

export function focusPhases(focusMin: number, breakMin: number, rounds = 4): Phase[] {
  const phases: Phase[] = [];
  for (let i = 1; i <= rounds; i++) {
    phases.push({ kind: 'focus', label: `Focus ${i} of ${rounds}`, ms: min(focusMin) });
    if (i < rounds) phases.push({ kind: 'break', label: 'Break', ms: min(breakMin) });
  }
  phases.push({ kind: 'break', label: 'Long break', ms: min(breakMin * 3) });
  return phases;
}

export function workoutPhases(workSec: number, restSec: number, rounds: number): Phase[] {
  const phases: Phase[] = [];
  for (let i = 1; i <= rounds; i++) {
    phases.push({ kind: 'work', label: `Round ${i} of ${rounds}`, ms: workSec * 1000 });
    if (i < rounds) phases.push({ kind: 'rest', label: 'Rest', ms: restSec * 1000 });
  }
  return phases;
}
