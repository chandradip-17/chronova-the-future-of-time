import { ChevronLeft, ChevronRight, Download, Pencil, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { toIcs } from '../core/ics';
import {
  dayNumber, formatDate, formatDuration, formatTime, HOUR, MINUTE, startOfDay, wallTime, wallToInstant,
} from '../core/time';
import { useNow } from '../state/clock';
import { eventsStore, type CalendarEvent } from '../state/data';
import { notice } from '../state/notices';
import { useCities, useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { dateInput, EventForm, type EventDraft } from './EventForm';
import { Button, ConfirmDialog, cx, Dialog, Empty, IconButton, Panel, SelectField } from './ui';

const HOUR_PX = 56;

/** Splits overlapping events into columns. */
function layout(events: CalendarEvent[]) {
  const placed: { event: CalendarEvent; column: number; columns: number }[] = [];
  let group: typeof placed = [];
  let groupEnd = -Infinity;
  const close = () => {
    const columns = Math.max(1, ...group.map((g) => g.column + 1));
    group.forEach((g) => (g.columns = columns));
    group = [];
  };
  for (const event of [...events].sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (event.start >= groupEnd) close();
    const busy = new Set(group.filter((g) => g.event.end > event.start).map((g) => g.column));
    let column = 0;
    while (busy.has(column)) column++;
    const item = { event, column, columns: 1 };
    group.push(item);
    placed.push(item);
    groupEnd = Math.max(groupEnd, event.end);
  }
  close();
  return placed;
}

export function DayPlanner() {
  const now = useNow('minute');
  const home = useHome();
  const cities = useCities();
  const { hour12 } = useSettings();
  const events = useStore(eventsStore);
  const [offset, setOffset] = useState(0);
  const [beside, setBeside] = useState('');
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [deleting, setDeleting] = useState<CalendarEvent | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  const start = startOfDay(now, home.zone, offset);
  const end = startOfDay(now, home.zone, offset + 1);
  // 23 or 25 rows on clock-change days, because rows are real hours.
  const hours = Array.from({ length: Math.round((end - start) / HOUR) }, (_, i) => start + i * HOUR);
  const today = useMemo(() => layout(events.filter((e) => e.end > start && e.start < end)), [events, start, end]);
  const upcoming = events.filter((e) => e.end > now).sort((a, b) => a.start - b.start).slice(0, 6);
  const other = cities.find((c) => c.id === beside);

  useEffect(() => {
    const focusHour = offset === 0 ? wallTime(Date.now(), home.zone).hour - 1 : 8;
    scroller.current?.scrollTo({ top: Math.max(0, focusHour) * HOUR_PX });
  }, [offset, home.zone]);

  const newEvent = (at?: number) => {
    const base = at ?? (offset === 0 ? Math.ceil(now / (30 * MINUTE)) * 30 * MINUTE : start + 9 * HOUR);
    setDraft({ title: '', start: base, end: base + HOUR, zone: home.zone, remindMin: 10 });
  };
  const exportIcs = () => {
    const url = URL.createObjectURL(new Blob([toIcs(events, Date.now())], { type: 'text/calendar' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'chronova.ics';
    a.click();
    URL.revokeObjectURL(url);
    notice('Calendar file saved', `${events.length} ${events.length === 1 ? 'event' : 'events'} in chronova.ics`, 'good');
  };

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <IconButton label="Previous day" onClick={() => setOffset((o) => o - 1)}><ChevronLeft size={20} aria-hidden /></IconButton>
          {/* On a phone the date takes the first row to itself, so its words never break. */}
          <h2 className="min-w-0 flex-1 text-lg max-sm:order-first max-sm:basis-full sm:text-xl" aria-live="polite">{offset === 0 ? 'Today, ' : ''}{formatDate(start, home.zone)}</h2>
          <IconButton label="Next day" onClick={() => setOffset((o) => o + 1)}><ChevronRight size={20} aria-hidden /></IconButton>
          {offset !== 0 && <Button onClick={() => setOffset(0)}>Today</Button>}
          <Button look="primary" onClick={() => newEvent()}><Plus size={18} aria-hidden />Add event</Button>
        </div>
        <div className="mb-4 flex flex-wrap gap-3">
          <label className="text-sm">
            <span className="mb-1.5 block font-medium">Go to date</span>
            <input type="date" value={dateInput(start, home.zone)} className="min-h-11 rounded-xl border border-control bg-raised px-3"
              onChange={(e) => {
                const [y, m, d] = e.target.value.split('-').map(Number);
                if (y && y > 1900 && m && d) setOffset(dayNumber(wallToInstant({ year: y, month: m, day: d, hour: 12, minute: 0 }, home.zone).ts, home.zone) - dayNumber(now, home.zone));
              }} />
          </label>
          <SelectField label="Show beside" className="min-w-44" value={beside} onChange={(e) => setBeside(e.target.value)}>
            <option value="">Only {home.name}</option>
            {cities.filter((c) => c.zone !== home.zone).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
        </div>
        <div ref={scroller} tabIndex={0} role="region" aria-label={`Schedule for ${formatDate(start, home.zone)}`} className="relative h-[34rem] overflow-y-auto rounded-2xl border border-line">
          <div className="relative" style={{ height: hours.length * HOUR_PX }}>
            {hours.map((h, i) => (
              <div key={h} className="absolute inset-x-0 border-t border-line first:border-t-0" style={{ top: i * HOUR_PX, height: HOUR_PX }} onDoubleClick={() => newEvent(h)}>
                <span className="tabular absolute left-3 top-1 text-xs text-muted">{formatTime(h, home.zone, hour12)}</span>
                {other && <span className="tabular absolute left-3 top-5 text-xs text-accent">{formatTime(h, other.zone, hour12)}</span>}
              </div>
            ))}
            {other && <p className="sr-only">Times in {other.name} are shown under each hour.</p>}
            <div className="absolute inset-y-0 left-[5.25rem] right-2">
              {today.map(({ event, column, columns }) => {
                const top = ((Math.max(event.start, start) - start) / HOUR) * HOUR_PX;
                const height = Math.max(26, ((Math.min(event.end, end) - Math.max(event.start, start)) / HOUR) * HOUR_PX - 3);
                return (
                  <button
                    key={event.id} type="button" onClick={() => setDraft(event)}
                    className="absolute overflow-hidden rounded-xl border-l-4 border-accent bg-[color-mix(in_oklab,var(--accent)_22%,var(--surface-solid))] px-3 py-1 text-left text-sm hover:brightness-110"
                    style={{ top, height, left: `${(column / columns) * 100}%`, width: `calc(${100 / columns}% - 4px)` }}
                  >
                    <span className="block truncate font-semibold">{event.title}</span>
                    {height > 42 && <span className="tabular block truncate text-xs text-muted">{formatTime(event.start, home.zone, hour12)} to {formatTime(event.end, home.zone, hour12)}</span>}
                  </button>
                );
              })}
              {now >= start && now < end && (
                <div aria-hidden className="pointer-events-none absolute -left-2 right-0 z-10 h-0.5 bg-bad" style={{ top: ((now - start) / HOUR) * HOUR_PX }}><span className="absolute -left-1 -top-1 size-2.5 rounded-full bg-bad" /></div>
              )}
            </div>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">Double-click an hour to add an event there.</p>
      </Panel>

      <Panel title="Upcoming" action={events.length > 0 && <Button onClick={exportIcs}><Download size={18} aria-hidden />Export</Button>}>
        {upcoming.length === 0 ? (
          <Empty title="Nothing coming up" action={<Button onClick={() => newEvent()}>Add an event</Button>}>Events stay on this device. Export them as a calendar file whenever you like.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {upcoming.map((e) => (
              <li key={e.id} className="flex items-center gap-1 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.title}</p>
                  <p className="tabular text-sm text-muted">{formatDate(e.start, home.zone, 'medium')}, {formatTime(e.start, home.zone, hour12)}</p>
                  <p className={cx('text-sm', e.start <= now ? 'font-semibold text-good' : 'text-muted')}>{e.start <= now ? 'Happening now' : `In ${formatDuration(e.start - now)}`}, lasts {formatDuration(e.end - e.start)}</p>
                </div>
                <IconButton label={`Edit ${e.title}`} onClick={() => setDraft(e)}><Pencil size={17} aria-hidden /></IconButton>
                <IconButton label={`Delete ${e.title}`} onClick={() => setDeleting(e)}><Trash2 size={17} aria-hidden /></IconButton>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit event' : 'New event'}>
        {draft && (
          <>
            <EventForm draft={draft} onDone={() => setDraft(null)} />
            {draft.id && <Button look="danger" className="mt-4" onClick={() => { setDeleting(draft as CalendarEvent); setDraft(null); }}><Trash2 size={17} aria-hidden />Delete event</Button>}
          </>
        )}
      </Dialog>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this event?" confirm="Delete event" body={deleting ? `“${deleting.title}” will be removed from this device.` : ''}
        onConfirm={() => eventsStore.set((l) => l.filter((e) => e.id !== deleting?.id))} />
    </div>
  );
}
