import { useState } from 'react';
import { byTitle, dailyTotals, demoSessions, hourlyPattern, streak } from '../core/insights';
import { formatDate, formatDuration, formatMinutes, formatTime, MINUTE, WEEKDAYS, weekday } from '../core/time';
import { go } from '../hooks/useRoute';
import { useNow } from '../state/clock';
import { sessionsStore } from '../state/data';
import { useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { Button, ConfirmDialog, cx, Empty, Panel } from './ui';

const text = (ms: number) => (ms < MINUTE ? '0 min' : formatDuration(ms));
const HATCH = 'repeating-linear-gradient(45deg, var(--accent) 0 2px, transparent 2px 6px)';

interface Column {
  key: string;
  label: string;
  name: string;
  solid: number;
  hatched?: number;
}

/** Columns with a tooltip on hover, an optional reference line and a table twin. */
function Columns({ data, caption, goal, sparse }: { data: Column[]; caption: string; goal?: number; sparse?: boolean }) {
  const top = Math.max(goal ? goal * 1.1 : 0, ...data.map((d) => d.solid + (d.hatched ?? 0)), 30 * MINUTE);
  return (
    <figure>
      <div role="img" aria-label={caption} className="relative flex h-48 items-end gap-0.5 border-b border-line pt-4">
        {goal !== undefined && (
          <div className="pointer-events-none absolute inset-x-0 z-10 border-t-[1.5px] border-dashed border-muted" style={{ bottom: `${(goal / top) * 91}%` }}>
            <span className="absolute right-0 top-0.5 rounded bg-solid px-1 text-xs text-muted">Goal {text(goal)}</span>
          </div>
        )}
        {data.map((d) => {
          const total = d.solid + (d.hatched ?? 0);
          return (
            <div key={d.key} className="group relative flex h-full flex-1 items-end justify-center rounded-t-lg hover:bg-raised">
              <div className="flex w-full max-w-6 flex-col justify-end gap-0.5" style={{ height: '91%' }}>
                {!!d.hatched && <span className="rounded-t-[4px] border border-accent" style={{ height: `${(d.hatched / top) * 100}%`, background: HATCH }} />}
                {d.solid > 0 && <span className={cx('bg-accent', !d.hatched && 'rounded-t-[4px]')} style={{ height: `${(d.solid / top) * 100}%` }} />}
              </div>
              <span className="pointer-events-none absolute bottom-full z-20 mb-1 hidden whitespace-nowrap rounded-lg border border-line bg-solid px-2.5 py-1.5 text-xs shadow-xl group-hover:block">
                <strong className="block text-sm">{text(total)}</strong><span className="text-muted">{d.name}{d.hatched ? `, ${text(d.hatched)} estimated` : ''}</span>
              </span>
            </div>
          );
        })}
      </div>
      <div aria-hidden className="mt-1.5 flex gap-0.5 text-center text-xs text-muted">
        {data.map((d, i) => <span key={d.key} className="flex-1 whitespace-nowrap">{sparse && i % 6 ? '' : d.label}</span>)}
      </div>
      <details className="mt-3 text-sm">
        <summary className="min-h-11 content-center text-muted">Show as a table</summary>
        <table className="tabular w-full max-w-sm">
          <thead className="text-left text-muted"><tr><th className="font-medium">When</th><th className="text-right font-medium">Focus</th></tr></thead>
          <tbody>{data.filter((d) => !sparse || d.solid + (d.hatched ?? 0) > 0).map((d) => <tr key={d.key} className="border-t border-line"><td className="py-1.5">{d.name}</td><td className="text-right">{text(d.solid + (d.hatched ?? 0))}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}

function Stat({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <div className="border-l-2 border-line pl-4">
      <dt className="text-sm text-muted">{label}</dt>
      <dd className="mt-1 font-display text-3xl font-semibold tracking-tight">{value}</dd>
      <dd className="text-sm text-muted">{note}</dd>
    </div>
  );
}

export function Insights() {
  const now = useNow('minute');
  const { zone } = useHome();
  const { goalMin, hour12 } = useSettings();
  const sessions = useStore(sessionsStore);
  const [clearing, setClearing] = useState(false);
  const demo = sessions.some((s) => s.source === 'demo');

  const loadDemo = () => sessionsStore.set((l) => [...l.filter((s) => s.source !== 'demo'), ...demoSessions(Date.now(), zone)]);
  if (sessions.length === 0) {
    return (
      <Panel>
        <Empty title="Your insights start with one session" action={
          <div className="flex flex-wrap gap-3"><Button look="primary" onClick={() => go('/focus')}>Start a session</Button><Button onClick={loadDemo}>Show with demo data</Button></div>
        }>Charts are drawn only from focus sessions recorded on this device. Demo data is labelled and can be removed at any time.</Empty>
      </Panel>
    );
  }

  const week = dailyTotals(sessions, now, zone, 7);
  const weekStart = week[0]!.start;
  const recent = sessions.filter((s) => s.start >= weekStart);
  const total = week.reduce((sum, d) => sum + d.recordedMs + d.estimatedMs, 0);
  const estimated = week.reduce((sum, d) => sum + d.estimatedMs, 0);
  const completed = week.reduce((sum, d) => sum + d.sessions, 0);
  const hours = hourlyPattern(recent, zone);
  const peak = hours.indexOf(Math.max(...hours));
  const goalDays = week.filter((d) => d.recordedMs + d.estimatedMs >= goalMin * MINUTE).length;
  const titles = byTitle(recent);
  const days = streak(sessions, now, zone);

  return (
    <div className="grid gap-4">
      {demo && (
        <div role="note" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-warn bg-solid px-5 py-3">
          <p><strong className="text-warn">Demo data</strong> is mixed into these charts. It is sample data, not your own activity.</p>
          <Button onClick={() => sessionsStore.set((l) => l.filter((s) => s.source !== 'demo'))}>Remove demo data</Button>
        </div>
      )}
      <Panel title="Last seven days">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-6 lg:grid-cols-4">
          <Stat label="Focus time" value={text(total)} note={estimated ? `${text(estimated)} of it estimated` : demo ? 'Includes demo data' : 'All of it recorded'} />
          <Stat label="Completed sessions" value={String(completed)} note={`${recent.length - completed} ended early`} />
          <Stat label="Current streak" value={`${days} ${days === 1 ? 'day' : 'days'}`} note="Days with a finished session" />
          <Stat label="Goal reached" value={`${goalDays} of 7`} note={`Goal: ${formatDuration(goalMin * MINUTE)} a day`} />
        </dl>
      </Panel>
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Focus by day">
          <Columns goal={goalMin * MINUTE} caption={`Focus per day for the last week. ${week.map((d) => `${WEEKDAYS[weekday(d.start, zone)]} ${text(d.recordedMs + d.estimatedMs)}`).join(', ')}.`}
            data={week.map((d) => ({ key: String(d.start), label: WEEKDAYS[weekday(d.start, zone)]!.slice(0, 3), name: formatDate(d.start, zone, 'medium'), solid: d.recordedMs, hatched: d.estimatedMs }))} />
          <p className="mt-2 text-sm text-muted">Solid is recorded while the app was open. Hatched is estimated: the timer ran out while your device was asleep or the app was closed.</p>
        </Panel>
        <Panel title="Focus by hour of day">
          <Columns sparse caption={`Most focus happens around ${formatMinutes(peak * 60, hour12)}.`}
            data={hours.map((ms, h) => ({ key: String(h), label: formatMinutes(h * 60, hour12).replace(':00 ', ' '), name: `${formatMinutes(h * 60, hour12)} to ${formatMinutes((h + 1) * 60, hour12)}`, solid: ms }))} />
          <p className="mt-2 text-sm text-muted">You focused most around <strong className="text-text">{formatMinutes(peak * 60, hour12)}</strong> this week. A good hour to protect.</p>
        </Panel>
      </div>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Panel title="Where the time went">
          <ul className="grid gap-4">
            {titles.map((t) => (
              <li key={t.title}>
                <p className="flex justify-between gap-3 text-sm"><span className="truncate font-medium">{t.title}</span><span className="tabular shrink-0 text-muted">{text(t.ms)}</span></p>
                <span aria-hidden className="mt-1.5 block h-2.5 overflow-hidden rounded-r-[4px]"><span className="block h-full origin-left rounded-r-[4px] bg-accent" style={{ transform: `scaleX(${t.ms / titles[0]!.ms})` }} /></span>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Session history" action={<Button onClick={() => setClearing(true)}>Clear</Button>}>
          <ul tabIndex={0} aria-label="Session history" className="max-h-80 divide-y divide-line overflow-y-auto pr-1">
            {[...sessions].sort((a, b) => b.start - a.start).slice(0, 50).map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <span className="min-w-0"><span className="block truncate font-medium">{s.title}</span><span className="tabular block text-muted">{formatDate(s.start, zone, 'medium')}, {formatTime(s.start, zone, hour12)}</span></span>
                <span className="shrink-0 text-right"><span className="tabular block font-semibold">{text(s.ms)}</span><span className="block text-muted">{s.source === 'demo' ? 'Demo' : s.source === 'estimated' ? 'Estimated' : s.completed ? 'Completed' : 'Ended early'}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
      <ConfirmDialog open={clearing} onClose={() => setClearing(false)} title="Clear all sessions?" confirm="Clear history" body="Your focus history, streak and charts will be erased from this device. This cannot be undone." onConfirm={() => sessionsStore.set([])} />
    </div>
  );
}
