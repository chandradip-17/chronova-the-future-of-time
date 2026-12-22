import { Maximize, Play, Plus, Target, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { dailyTotals } from '../core/insights';
import { rankTasks } from '../core/plan';
import { atMinutes, formatDate, formatDuration, MINUTE, wallToInstant } from '../core/time';
import { focusPhases } from '../core/timer';
import { go } from '../hooks/useRoute';
import { startTimer } from '../services/engine';
import { useNow } from '../state/clock';
import { addTask, sessionsStore, tasksStore, timerStore, type Task } from '../state/data';
import { useHome } from '../state/places';
import { updateSettings, useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { TimerRing } from './TimerRing';
import { Button, cx, Empty, IconButton, Panel, Segmented, SelectField, Slider, Switch } from './ui';

const minutes = (v: number) => `${v} min`;
const PRIORITY = { high: 'High', normal: 'Normal', low: 'Low' };

export function FocusSession() {
  const s = useSettings();
  const home = useHome();
  const now = useNow('minute');
  const tasks = useStore(tasksStore);
  const timer = useStore(timerStore);
  const sessions = useStore(sessionsStore);
  const [taskId, setTaskId] = useState<string | null>(null);
  const task = tasks.find((t) => t.id === taskId && !t.done);
  const today = dailyTotals(sessions, now, home.zone, 1)[0]!;
  const done = today.recordedMs + today.estimatedMs;
  const active = timer.status !== 'idle' && timer.status !== 'done';
  const start = () => startTimer({ title: task?.title ?? 'Focus session', taskId: task?.id ?? null, phases: focusPhases(s.focusMin, s.breakMin), autoAdvance: s.autoAdvance });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel>
        <TimerRing idleLabel={task ? task.title.slice(0, 40) : 'Ready to focus'} idleMs={s.focusMin * MINUTE}>
          <Button look="primary" className="min-w-36" onClick={start}><Play size={18} aria-hidden />Start focus</Button>
        </TimerRing>
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
          <p className="text-sm"><strong>{done < MINUTE ? '0 min' : formatDuration(done)}</strong><span className="text-muted"> of {formatDuration(s.goalMin * MINUTE)} today</span></p>
          <Button onClick={() => go('/cinema')}><Maximize size={18} aria-hidden />Distraction-free screen</Button>
        </div>
        <details className="mt-3 border-t border-line pt-1">
          <summary className="min-h-11 content-center text-sm font-semibold">Rhythm and daily goal</summary>
          <div className="grid gap-3 pt-2">
            <Slider label="Focus" value={s.focusMin} min={5} max={90} step={5} format={minutes} onChange={(focusMin) => updateSettings({ focusMin })} />
            <Slider label="Break" value={s.breakMin} min={1} max={30} format={minutes} onChange={(breakMin) => updateSettings({ breakMin })} />
            <Slider label="Daily goal" value={s.goalMin} min={15} max={480} step={15} format={(v) => formatDuration(v * MINUTE)} onChange={(goalMin) => updateSettings({ goalMin })} />
            <Switch label="Start breaks and rounds automatically" checked={s.autoAdvance} onChange={(autoAdvance) => updateSettings({ autoAdvance })} />
            {active && <p className="text-sm text-muted">Changes apply to your next session.</p>}
          </div>
        </details>
      </Panel>
      <Tasks tasks={tasks} selected={task?.id ?? null} onSelect={setTaskId} now={now} zone={home.zone} />
    </div>
  );
}

function Tasks({ tasks, selected, onSelect, now, zone }: { tasks: Task[]; selected: string | null; onSelect: (id: string | null) => void; now: number; zone: string }) {
  const [view, setView] = useState<'open' | 'done'>('open');
  const [ranked, setRanked] = useState(false);
  const [title, setTitle] = useState('');
  const [priority, setPriority] = useState<Task['priority']>('normal');
  const [due, setDue] = useState('');
  const ranking = rankTasks(tasks, now);
  const reasons = new Map(ranking.map((r) => [r.task.id, r.reasons]));
  const list = view === 'done' ? tasks.filter((t) => t.done) : ranked ? ranking.map((r) => tasks.find((t) => t.id === r.task.id)!) : tasks.filter((t) => !t.done);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const [y, m, d] = due.split('-').map(Number);
    // Due means the end of that day.
    addTask(title.trim(), priority, y && m && d ? atMinutes(wallToInstant({ year: y, month: m, day: d, hour: 12, minute: 0 }, zone).ts, zone, 1439) : null);
    setTitle('');
    setDue('');
    setPriority('normal');
  };

  return (
    <Panel title="Tasks" action={<Segmented label="Show tasks" value={view} onChange={setView} options={[{ value: 'open', label: 'Open' }, { value: 'done', label: 'Done' }]} />}>
      <form onSubmit={submit} className="mb-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div className="sm:col-span-3">
          <label htmlFor="new-task" className="mb-1.5 block text-sm font-medium">New task</label>
          <input id="new-task" value={title} maxLength={140} onChange={(e) => setTitle(e.target.value)} placeholder="What needs doing?" className="min-h-11 w-full rounded-xl border border-control bg-raised px-3 text-base placeholder:text-muted sm:text-sm" />
        </div>
        <SelectField label="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Task['priority'])}>
          {Object.entries(PRIORITY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </SelectField>
        <div>
          <label htmlFor="task-due" className="mb-1.5 block text-sm font-medium">Due</label>
          <input id="task-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className="min-h-11 w-full rounded-xl border border-control bg-raised px-3 text-sm" />
        </div>
        <Button look="primary" type="submit" disabled={!title.trim()} className="self-end"><Plus size={18} aria-hidden />Add</Button>
      </form>
      {view === 'open' && list.length > 1 && <div className="mb-1"><Switch label="Suggest an order and say why" checked={ranked} onChange={setRanked} /></div>}
      {list.length === 0 ? (
        <Empty title={view === 'open' ? 'Nothing open' : 'Nothing finished yet'}>{view === 'open' ? 'Add a task above, then choose it as the target of your next focus session.' : 'Tasks you tick off are kept here.'}</Empty>
      ) : (
        <ul className="divide-y divide-line">
          {list.map((t) => (
            <li key={t.id} className="flex items-center gap-2 py-1.5">
              <label className="grid size-11 shrink-0 cursor-pointer place-items-center">
                <input type="checkbox" className="size-5 accent-(--accent)" checked={t.done} aria-label={`${t.title} done`} onChange={(e) => tasksStore.set((l) => l.map((x) => (x.id === t.id ? { ...x, done: e.target.checked } : x)))} />
              </label>
              <div className="min-w-0 flex-1 py-1">
                <p className={cx('break-words font-medium', t.done && 'text-muted line-through')}>{t.title}</p>
                {!t.done && (
                  <p className={cx('text-sm', t.due && t.due < now ? 'text-bad' : 'text-muted')}>
                    {ranked ? `Because ${reasons.get(t.id)?.join(', and ')}` : `${PRIORITY[t.priority]} priority${t.due ? `, ${t.due < now ? 'was due' : 'due'} ${formatDate(t.due, zone, 'medium')}` : ''}`}
                  </p>
                )}
              </div>
              {!t.done && (
                <Button look={selected === t.id ? 'primary' : 'soft'} aria-pressed={selected === t.id} aria-label={`Focus on ${t.title}`} onClick={() => onSelect(selected === t.id ? null : t.id)} className="px-3">
                  <Target size={17} aria-hidden /><span className="max-sm:hidden">{selected === t.id ? 'Chosen' : 'Focus'}</span>
                </Button>
              )}
              <IconButton label={`Delete ${t.title}`} onClick={() => tasksStore.set((l) => l.filter((x) => x.id !== t.id))}><Trash2 size={17} aria-hidden /></IconButton>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
