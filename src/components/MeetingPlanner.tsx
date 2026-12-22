import { CalendarPlus, Copy, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { bestDay, bestWindows, COMFORT, explain, overlapMinutes, scanDay, STANDARD_DAYS, verdict, type Comfort, type Participant } from '../core/meeting';
import { DAY, formatDate, formatDuration, formatMinutes, formatTime, MINUTE, startOfDay, wallToInstant } from '../core/time';
import { useNow } from '../state/clock';
import { eventsStore, teamStore } from '../state/data';
import { notice } from '../state/notices';
import { useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { uid, useStore } from '../state/store';
import { CityPicker } from './CityPicker';
import { dateInput } from './EventForm';
import { Button, cx, Empty, IconButton, Panel, Segmented, SelectField } from './ui';

const STEP = 30;
const SLOTS = (24 * 60) / STEP;
/** Height carries the meaning too, so the chart reads without colour. */
const BAR: Record<Comfort, { height: number; className: string }> = {
  work: { height: 100, className: 'bg-good' },
  stretch: { height: 62, className: 'bg-warn' },
  offhours: { height: 32, className: 'bg-control' },
  dayoff: { height: 32, className: 'border border-control' },
  sleep: { height: 9, className: 'bg-control' },
};
const TONE = { good: 'text-good', fair: 'text-warn', poor: 'text-bad' };
const WEEKS = [
  { id: '1,2,3,4,5', label: 'Mon to Fri' }, { id: '0,1,2,3,4', label: 'Sun to Thu' }, { id: '1,2,3,4,5,6', label: 'Mon to Sat' }, { id: '0,1,2,3,4,5,6', label: 'Every day' },
];

export function MeetingPlanner() {
  const now = useNow('minute');
  const home = useHome();
  const team = useStore(teamStore);
  const { hour12 } = useSettings();
  const [duration, setDuration] = useState(60);
  const [dayChoice, setDay] = useState<number | null>(null);
  const [picked, setPicked] = useState<number | null>(null);

  const suggested = useMemo(
    () => bestDay([0, 1, 2, 3, 4].map((d) => startOfDay(now, home.zone, d)), now, duration, team),
    [now, home.zone, duration, team],
  );
  const day = dayChoice ?? suggested;
  const from = startOfDay(now, home.zone, day);
  const slots = useMemo(() => scanDay(from, duration, team, STEP), [from, duration, team]);
  const future = useMemo(() => slots.filter((s) => s.ts >= now), [slots, now]);
  const windows = useMemo(() => bestWindows(future), [future]);
  const chosen = slots.find((s) => s.ts === picked) ?? slots.find((s) => s.ts === windows[0]?.start) ?? slots[0];
  const index = chosen ? slots.indexOf(chosen) : 0;
  const overlap = overlapMinutes(from, team);
  const homeInTeam = team.some((p) => p.id === home.id);

  const patch = (id: string, p: Partial<Participant>) => teamStore.set((l) => l.map((x) => (x.id === id ? { ...x, ...p } : x)));
  const add = (c: { id: string; name: string; zone: string }) => teamStore.set((l) => [...l, { id: c.id, name: c.name, zone: c.zone, start: 540, end: 1080, days: STANDARD_DAYS }]);
  const invite = () => chosen && [
    `Meeting, ${formatDuration(duration * MINUTE)}`,
    ...chosen.seats.map((s) => `${s.participant.name}: ${formatTime(chosen.ts, s.participant.zone, hour12)}, ${formatDate(chosen.ts, s.participant.zone, 'medium')}`),
  ].join('\n');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(invite() ?? '');
      notice('Times copied', 'Paste them into your invitation.', 'good');
    } catch {
      notice('Copying is blocked', 'Your browser did not allow clipboard access.', 'warn');
    }
  };
  const create = () => {
    if (!chosen) return;
    eventsStore.set((l) => [...l, {
      id: uid(), title: `Meeting: ${team.map((p) => p.name).join(', ')}`.slice(0, 120), start: chosen.ts, end: chosen.ts + duration * MINUTE, zone: home.zone, remindMin: 10,
    }]);
    notice('Added to your planner', `${formatTime(chosen.ts, home.zone, hour12)} on ${formatDate(chosen.ts, home.zone, 'medium')}`, 'good');
  };

  return (
    <div className="grid gap-4">
      <Panel title="Who is joining?">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {team.length === 0 ? <Empty title="Nobody yet">Add at least two cities to compare their working days.</Empty> : (
            <ul className="divide-y divide-line">
              {team.map((p) => (
                <li key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 py-2.5 sm:flex">
                  <span className="min-w-0 flex-1 font-semibold">{p.name}</span>
                  <div className="col-span-full row-start-2 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:gap-3">
                  <SelectField hideLabel label={`${p.name} working day starts`} className="sm:w-28" value={p.start} onChange={(e) => patch(p.id, { start: Number(e.target.value), end: Math.max(p.end, Number(e.target.value) + 60) })}>
                    {Array.from({ length: 34 }, (_, i) => 240 + i * 30).map((m) => <option key={m} value={m}>{formatMinutes(m, hour12)}</option>)}
                  </SelectField>
                  <span className="text-sm text-muted">to</span>
                  <SelectField hideLabel label={`${p.name} working day ends`} className="sm:w-28" value={p.end} onChange={(e) => patch(p.id, { end: Number(e.target.value) })}>
                    {Array.from({ length: 39 }, (_, i) => 300 + i * 30).filter((m) => m >= p.start + 60).map((m) => <option key={m} value={m}>{formatMinutes(m, hour12)}</option>)}
                  </SelectField>
                  <SelectField hideLabel label={`${p.name} working week`} className="max-sm:col-span-full sm:w-32" value={p.days.join(',')} onChange={(e) => patch(p.id, { days: e.target.value.split(',').map(Number) })}>
                    {WEEKS.map((w) => <option key={w.id} value={w.id}>{w.label}</option>)}
                  </SelectField>
                  </div>
                  <IconButton label={`Remove ${p.name}`} onClick={() => teamStore.set((l) => l.filter((x) => x.id !== p.id))}><X size={18} aria-hidden /></IconButton>
                </li>
              ))}
            </ul>
          )}
          <div className="grid content-start gap-3">
            <CityPicker label="Add someone’s city" exclude={team.map((p) => p.id)} onPick={(c) => (team.length < 10 ? add(c) : notice('Ten people is the limit', undefined, 'warn'))} />
            {!homeInTeam && <Button onClick={() => add(home)}>Add me ({home.name})</Button>}
          </div>
        </div>
      </Panel>

      {team.length > 1 && chosen && (
        <Panel title="When can everyone talk?" action={
          <Segmented label="Meeting length" value={duration} onChange={setDuration} options={[15, 30, 60, 90, 120].map((m) => ({ value: m, label: formatDuration(m * MINUTE) }))} />
        }>
          <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
            <p className="max-w-xl text-muted">
              {overlap ? <><strong className="text-text">{formatDuration(overlap * MINUTE)} of shared working hours</strong> on {formatDate(from, home.zone, 'medium')}, {home.name} time.</>
                : <><strong className="text-text">No shared working hours</strong> on this day, so the options below spread the inconvenience as fairly as possible.</>}
            </p>
            <label className="text-sm">
              <span className="mb-1.5 block font-medium">Day</span>
              <input type="date" className="min-h-11 rounded-xl border border-control bg-raised px-3" value={dateInput(from, home.zone)} min={dateInput(now, home.zone)}
                onChange={(e) => {
                  const [y, m, d] = e.target.value.split('-').map(Number);
                  if (!y || y < 2000 || !m || !d) return;
                  const noon = wallToInstant({ year: y, month: m, day: d, hour: 12, minute: 0 }, home.zone).ts;
                  setDay(Math.max(0, Math.round((noon - startOfDay(now, home.zone)) / DAY - 0.5)));
                  setPicked(null);
                }} />
            </label>
          </div>

          <div className="relative grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[8rem_minmax(0,1fr)]">
            {team.map((p, row) => (
              <div key={p.id} className="contents">
                <span className="self-center truncate text-sm font-medium">{p.name}</span>
                <div aria-hidden className="flex h-11 items-end gap-px border-b border-line">
                  {slots.map((s, i) => {
                    const bar = BAR[s.seats[row]!.comfort];
                    return (
                      <div key={s.ts} className={cx('flex h-full flex-1 cursor-pointer items-end', i === index && 'bg-raised-hover', s.ts < now && 'opacity-35')} onClick={() => setPicked(s.ts)}
                        title={`${p.name} ${formatTime(s.ts, p.zone, hour12)}: ${COMFORT[s.seats[row]!.comfort].label}`}>
                        <span className={cx('w-full rounded-t-[3px]', bar.className)} style={{ height: `${bar.height}%` }} />
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            <span className="self-center text-sm text-muted">Start time</span>
            <div className="pt-2">
              <input type="range" className="slider block" min={0} max={SLOTS - 1} value={index} aria-label="Meeting start time"
                aria-valuetext={`${formatTime(chosen.ts, home.zone, hour12)} in ${home.name}, ${verdict(chosen.score).label}`}
                style={{ '--fill': `${(index / (SLOTS - 1)) * 100}%` } as React.CSSProperties}
                onChange={(e) => setPicked(slots[Number(e.target.value)]!.ts)} />
              <div aria-hidden className="tabular flex justify-between text-xs text-muted">
                {[0, 6, 12, 18].map((h) => <span key={h} className="w-1/4">{hour12 ? `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}` : String(h).padStart(2, '0')}</span>)}
              </div>
            </div>
          </div>
          <ul aria-label="Legend" className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
            {(Object.keys(BAR) as Comfort[]).map((c) => (
              <li key={c} className="flex items-center gap-2"><span aria-hidden className="flex h-4 w-3 items-end"><span className={cx('w-full rounded-t-[2px]', BAR[c].className)} style={{ height: `${Math.max(16, BAR[c].height)}%` }} /></span>{COMFORT[c].label}</li>
            ))}
          </ul>

          <div className="mt-6 grid gap-6 border-t border-line pt-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div aria-live="polite">
              <p className={cx('font-semibold', TONE[verdict(chosen.score).tone])}>{verdict(chosen.score).label}, comfort {chosen.score} of 100</p>
              <p className="tabular mt-1 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{formatTime(chosen.ts, home.zone, hour12)}<span className="text-lg text-muted"> in {home.name}</span></p>
              <p className="mt-2 max-w-prose text-muted">{explain({ ...chosen, start: chosen.ts })}{chosen.ts < now && ' This time has already passed.'}</p>
              <ul className="mt-4 grid gap-x-8 gap-y-2 sm:grid-cols-2">
                {chosen.seats.map((s) => (
                  <li key={s.participant.id} className="flex items-baseline justify-between gap-3 border-b border-line pb-2">
                    <span className="min-w-0"><span className="block truncate font-medium">{s.participant.name}</span><span className="block text-sm text-muted">{COMFORT[s.comfort].label}</span></span>
                    <span className="tabular shrink-0 text-right"><span className="block font-semibold">{formatTime(chosen.ts, s.participant.zone, hour12)}</span><span className="block text-sm text-muted">{formatDate(chosen.ts, s.participant.zone, 'medium')}</span></span>
                  </li>
                ))}
              </ul>
              <div className="mt-5 flex flex-wrap gap-3">
                <Button look="primary" onClick={create}><CalendarPlus size={18} aria-hidden />Add to my planner</Button>
                <Button onClick={() => void copy()}><Copy size={18} aria-hidden />Copy all local times</Button>
              </div>
            </div>
            <div>
              <h3 className="mb-2 text-base">Best options</h3>
              {windows.length === 0 ? <p className="text-sm text-muted">Nothing is left on this day. Pick a later one.</p> : (
                <ol className="grid gap-2">
                  {windows.map((w) => (
                    <li key={w.start}>
                      <button type="button" aria-pressed={chosen.ts === w.start} onClick={() => setPicked(w.start)} className={cx('w-full rounded-2xl border px-4 py-3 text-left hover:bg-raised', chosen.ts === w.start ? 'border-accent bg-raised' : 'border-line')}>
                        <span className="tabular block font-semibold">{w.start === w.latestStart ? formatTime(w.start, home.zone, hour12) : `Start from ${formatTime(w.start, home.zone, hour12)} to ${formatTime(w.latestStart, home.zone, hour12)}`}</span>
                        <span className="block text-sm text-muted">{verdict(w.score).label}, comfort {w.score}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              )}
              <details className="mt-4 text-sm text-muted">
                <summary className="min-h-11 content-center font-medium text-text">How is comfort scored?</summary>
                <p>Working hours count 100, up to two hours either side 60, personal time 25, a day off 10 and sleeping hours 0. The person worst off makes up 60% of the score and the average 40%, so nobody is sacrificed for the group.</p>
              </details>
            </div>
          </div>
        </Panel>
      )}
      {team.length === 1 && <Panel><p className="text-muted">Add one more city to compare working days.</p></Panel>}
    </div>
  );
}
