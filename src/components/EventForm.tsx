import { useState, type FormEvent } from 'react';
import { cityForZone } from '../core/cities';
import {
  dayShift, formatDate, formatDuration, formatMinutes, formatTime, MINUTE, minutesOfDay, wallTime, wallToInstant,
} from '../core/time';
import { eventsStore, type CalendarEvent } from '../state/data';
import { useCities, useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { uid } from '../state/store';
import { Button, Field, SelectField } from './ui';

const pad = (n: number) => String(n).padStart(2, '0');
export const dateInput = (ts: number, zone: string) => {
  const w = wallTime(ts, zone);
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`;
};

export type EventDraft = Omit<CalendarEvent, 'id'> & { id?: string };

export function EventForm({ draft, onDone }: { draft: EventDraft; onDone: () => void }) {
  const home = useHome();
  const cities = useCities();
  const { hour12 } = useSettings();
  const [title, setTitle] = useState(draft.title);
  const [zone, setZone] = useState(draft.zone);
  const [date, setDate] = useState(dateInput(draft.start, draft.zone));
  const [from, setFrom] = useState(formatMinutes(minutesOfDay(draft.start, draft.zone), false));
  const [to, setTo] = useState(formatMinutes(minutesOfDay(draft.end, draft.zone), false));
  const [remind, setRemind] = useState(draft.remindMin);
  const [touched, setTouched] = useState(false);

  const [year, month, day] = date.split('-').map(Number);
  const [fh, fm] = from.split(':').map(Number);
  const [th, tm] = to.split(':').map(Number);
  const complete = !!year && year > 1900 && !!month && !!day && fh !== undefined && fm !== undefined && th !== undefined && tm !== undefined && from !== '' && to !== '';
  const start = complete ? wallToInstant({ year, month, day, hour: fh, minute: fm }, zone) : null;
  const overnight = complete && th * 60 + tm <= fh * 60 + fm;
  const end = complete ? wallToInstant({ year, month, day: day + (overnight ? 1 : 0), hour: th, minute: tm }, zone) : null;

  // Every distinct zone in use, one entry each.
  const zones = [...new Map([home, ...cities, cityForZone(draft.zone)].map((c) => [c.zone, c])).values()];
  const others = [home, ...cities.filter((c) => c.favorite)].filter((c, i, l) => c.zone !== zone && l.findIndex((x) => x.zone === c.zone) === i).slice(0, 5);

  const setDuration = (min: number) => setTo(formatMinutes((fh ?? 9) * 60 + (fm ?? 0) + min, false));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!title.trim() || !start || !end) return;
    const event: CalendarEvent = { id: draft.id ?? uid(), title: title.trim(), start: start.ts, end: Math.max(end.ts, start.ts + MINUTE), zone, remindMin: remind };
    eventsStore.set((l) => (draft.id ? l.map((x) => (x.id === draft.id ? event : x)) : [...l, event]));
    onDone();
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} error={touched && !title.trim() ? 'Give the event a title.' : undefined} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} error={touched && !start ? 'Enter a full date and time.' : undefined} />
        <SelectField label="Time zone" value={zone} onChange={(e) => setZone(e.target.value)}>
          {zones.map((c) => <option key={c.zone} value={c.zone}>{c.name}</option>)}
        </SelectField>
        <Field label="Starts" type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Field label="Ends" type="time" value={to} onChange={(e) => setTo(e.target.value)} hint={overnight ? 'Ends the next day.' : undefined} />
      </div>
      <div>
        <p className="mb-2 text-sm">Duration: <strong>{start && end ? formatDuration(end.ts - start.ts) : 'enter both times'}</strong></p>
        <div role="group" aria-label="Set duration" className="flex flex-wrap gap-2">
          {[15, 30, 45, 60, 90, 120].map((m) => <Button key={m} onClick={() => setDuration(m)}>{formatDuration(m * MINUTE)}</Button>)}
        </div>
      </div>
      <SelectField label="Reminder" value={remind ?? 'none'} onChange={(e) => setRemind(e.target.value === 'none' ? null : Number(e.target.value))}>
        <option value="none">No reminder</option>
        <option value={0}>At the start</option>
        {[5, 10, 15, 30, 60].map((m) => <option key={m} value={m}>{formatDuration(m * MINUTE)} before</option>)}
      </SelectField>
      {start && start.resolution !== 'exact' && (
        <p role="alert" className="text-sm text-warn">
          {start.resolution === 'skipped' ? `The clocks jump forward past ${from} that day, so this starts at ${formatTime(start.ts, zone, hour12)}.` : `${from} happens twice that day because the clocks go back. This uses the first one.`}
        </p>
      )}
      {start && others.length > 0 && (
        <div className="rounded-2xl bg-raised p-4 text-sm">
          <p className="mb-2 font-medium">Starts elsewhere at</p>
          <ul className="grid gap-1.5">
            {others.map((c) => {
              const shift = dayShift(start.ts, c.zone, zone);
              return (
                <li key={c.id} className="flex justify-between gap-3">
                  <span className="text-muted">{c.name}</span>
                  <span className="tabular font-medium">{formatTime(start.ts, c.zone, hour12)}{shift && `, ${formatDate(start.ts, c.zone, 'medium')}`}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <div className="flex justify-end gap-3">
        <Button onClick={onDone}>Cancel</Button>
        <Button look="primary" type="submit">{draft.id ? 'Save changes' : 'Add event'}</Button>
      </div>
    </form>
  );
}
