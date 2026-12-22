import { Play } from 'lucide-react';
import { useState } from 'react';
import { formatDuration, HOUR, MINUTE, SECOND } from '../core/time';
import { focusPhases, workoutPhases, type Phase } from '../core/timer';
import { startTimer } from '../services/engine';
import { timerStore } from '../state/data';
import { settingsStore, updateSettings, useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { TimerRing } from './TimerRing';
import { Button, Field, Panel, Segmented, Slider, Switch } from './ui';

type Kind = 'countdown' | 'pomodoro' | 'study' | 'workout' | 'break';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'countdown', label: 'Countdown' }, { value: 'pomodoro', label: 'Pomodoro' }, { value: 'study', label: 'Study' },
  { value: 'workout', label: 'Workout' }, { value: 'break', label: 'Break' },
];
const minutes = (v: number) => `${v} min`;

export function TimerTab() {
  const timer = useStore(timerStore);
  const s = useSettings();
  const [kind, setKind] = useState<Kind>('countdown');
  const [label, setLabel] = useState('');
  const [hms, setHms] = useState({ h: 0, m: 10, s: 0 });
  const [study, setStudy] = useState({ focus: 50, rest: 10 });
  const [workout, setWorkout] = useState({ work: 45, rest: 15, rounds: 8 });
  const [rest, setRest] = useState(5);
  const active = timer.status !== 'idle' && timer.status !== 'done';

  const countdownMs = hms.h * HOUR + hms.m * MINUTE + hms.s * SECOND;
  const plans: Record<Kind, { phases: Phase[]; title: string }> = {
    countdown: { phases: countdownMs > 0 ? [{ kind: 'timer', label: label.trim() || 'Countdown', ms: countdownMs }] : [], title: '' },
    pomodoro: { phases: focusPhases(s.focusMin, s.breakMin), title: label.trim() || 'Pomodoro' },
    study: { phases: focusPhases(study.focus, study.rest, 3), title: label.trim() || 'Study' },
    workout: { phases: workoutPhases(workout.work, workout.rest, workout.rounds), title: label.trim() || 'Workout' },
    break: { phases: [{ kind: 'break', label: label.trim() || 'Break', ms: rest * MINUTE }], title: '' },
  };
  const plan = plans[kind];
  const total = plan.phases.reduce((sum, p) => sum + p.ms, 0);
  const start = () => startTimer({ ...plan, autoAdvance: kind === 'workout' || settingsStore.get().autoAdvance });
  const part = (key: 'h' | 'm' | 's', name: string, max: number) => (
    <Field label={name} type="number" inputMode="numeric" min={0} max={max} value={hms[key]}
      onChange={(e) => setHms({ ...hms, [key]: Math.min(max, Math.max(0, Math.floor(Number(e.target.value) || 0))) })} />
  );

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel>
        <TimerRing idleLabel={plan.phases[0]?.label ?? 'Set a duration'} idleMs={plan.phases[0]?.ms ?? 0}>
          <Button look="primary" className="min-w-32" disabled={!plan.phases.length} onClick={start}><Play size={18} aria-hidden />Start</Button>
        </TimerRing>
      </Panel>
      <Panel title="Set up">
        <div className="grid gap-5">
          <Segmented label="Timer type" value={kind} onChange={setKind} options={KINDS} />
          {kind === 'countdown' && (
            <>
              <div className="grid grid-cols-3 gap-3">{part('h', 'Hours', 99)}{part('m', 'Minutes', 59)}{part('s', 'Seconds', 59)}</div>
              <div role="group" aria-label="Quick durations" className="flex flex-wrap gap-2">
                {[1, 3, 5, 10, 15, 30, 45].map((m) => <Button key={m} onClick={() => setHms({ h: 0, m, s: 0 })}>{m} min</Button>)}
              </div>
            </>
          )}
          {kind === 'pomodoro' && (
            <>
              <Slider label="Focus" value={s.focusMin} min={5} max={90} step={5} format={minutes} onChange={(focusMin) => updateSettings({ focusMin })} />
              <Slider label="Break" value={s.breakMin} min={1} max={30} format={minutes} onChange={(breakMin) => updateSettings({ breakMin })} />
              <p className="text-sm text-muted">Four rounds, then a long break of {s.breakMin * 3} minutes.</p>
            </>
          )}
          {kind === 'study' && (
            <>
              <Slider label="Study" value={study.focus} min={20} max={120} step={5} format={minutes} onChange={(focus) => setStudy({ ...study, focus })} />
              <Slider label="Break" value={study.rest} min={5} max={30} step={5} format={minutes} onChange={(r) => setStudy({ ...study, rest: r })} />
              <p className="text-sm text-muted">Three longer rounds for reading and problem sets.</p>
            </>
          )}
          {kind === 'workout' && (
            <>
              <Slider label="Work" value={workout.work} min={10} max={180} step={5} format={(v) => `${v} s`} onChange={(work) => setWorkout({ ...workout, work })} />
              <Slider label="Rest" value={workout.rest} min={5} max={120} step={5} format={(v) => `${v} s`} onChange={(r) => setWorkout({ ...workout, rest: r })} />
              <Slider label="Rounds" value={workout.rounds} min={1} max={30} format={String} onChange={(rounds) => setWorkout({ ...workout, rounds })} />
            </>
          )}
          {kind === 'break' && <Slider label="Break" value={rest} min={1} max={60} format={minutes} onChange={setRest} />}
          <Field label="Label" placeholder="What is this for?" maxLength={60} value={label} onChange={(e) => setLabel(e.target.value)} />
          {(kind === 'pomodoro' || kind === 'study') && <Switch label="Start the next phase automatically" checked={s.autoAdvance} onChange={(autoAdvance) => updateSettings({ autoAdvance })} />}
          <p className="text-sm text-muted">{active ? 'Changes here apply to the next timer you start.' : total ? `Total: ${total < MINUTE ? `${total / SECOND} seconds` : formatDuration(total)}.` : 'Choose at least one second.'}{(kind === 'pomodoro' || kind === 'study') && ' Focus time is saved to your insights.'}</p>
        </div>
      </Panel>
    </div>
  );
}
