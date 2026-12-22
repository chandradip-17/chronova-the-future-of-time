import { BellRing, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { nextRing, type Alarm } from '../core/alarms';
import { formatDate, formatDuration, formatMinutes, MINUTE } from '../core/time';
import { playSound } from '../services/audio';
import { notificationState, requestNotifications } from '../services/engine';
import { useNow } from '../state/clock';
import { alarmsStore } from '../state/data';
import { useHome } from '../state/places';
import { ALARM_SOUNDS, useSettings } from '../state/settings';
import { uid, useStore } from '../state/store';
import { Button, ConfirmDialog, cx, DayPicker, Dialog, Empty, Field, IconButton, Panel, SelectField, Switch } from './ui';

const NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const title = (s: string) => s[0]!.toUpperCase() + s.slice(1);

function repeatText(days: number[]): string {
  if (days.length === 0) return 'Once';
  if (days.length === 7) return 'Every day';
  const key = [...days].sort().join('');
  if (key === '12345') return 'Weekdays';
  if (key === '06') return 'Weekends';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => NAMES[d]).join(', ');
}

export function AlarmsTab() {
  const alarms = useStore(alarmsStore);
  const now = useNow('minute');
  const home = useHome();
  const { hour12, alarmSound } = useSettings();
  const [editing, setEditing] = useState<Alarm | null>(null);
  const [deleting, setDeleting] = useState<Alarm | null>(null);
  const [permission, setPermission] = useState(notificationState);
  const create = () => setEditing({ id: '', label: '', minutes: 7 * 60, days: [], enabled: true, sound: alarmSound, snoozeMin: 9, snoozedUntil: null });

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <Panel title="Alarms" action={<Button look="primary" onClick={create}><Plus size={18} aria-hidden />New alarm</Button>}>
        {alarms.length === 0 ? (
          <Empty title="No alarms yet" action={<Button onClick={create}>Create your first alarm</Button>}>Set one for a single day or repeat it on the weekdays you choose.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {[...alarms].sort((a, b) => a.minutes - b.minutes).map((a) => {
              const at = nextRing(a, now, home.zone);
              return (
                <li key={a.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
                  <div className={cx('min-w-0 flex-1 basis-44', !a.enabled && 'text-muted')}>
                    <p className="tabular font-display text-4xl font-semibold tracking-tight">{formatMinutes(a.minutes, hour12)}</p>
                    <p className="truncate text-sm"><span className="font-medium">{a.label || 'Alarm'}</span><span className="text-muted">, {repeatText(a.days).toLowerCase()}</span></p>
                    <p className="text-sm text-muted">{at === null ? 'Off' : `${a.snoozedUntil && a.snoozedUntil > now ? 'Snoozed, rings' : 'Rings'} in ${formatDuration(at - now)}, ${formatDate(at, home.zone, 'medium')}`}</p>
                  </div>
                  <div className="flex items-center">
                    <IconButton label={`Edit alarm ${formatMinutes(a.minutes, hour12)}`} onClick={() => setEditing(a)}><Pencil size={18} aria-hidden /></IconButton>
                    <IconButton label={`Delete alarm ${formatMinutes(a.minutes, hour12)}`} onClick={() => setDeleting(a)}><Trash2 size={18} aria-hidden /></IconButton>
                    <span className="ml-2"><Switch hideLabel label={`Alarm ${formatMinutes(a.minutes, hour12)}`} checked={a.enabled} onChange={(enabled) => alarmsStore.set((l) => l.map((x) => (x.id === a.id ? { ...x, enabled, snoozedUntil: null } : x)))} /></span>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
      <Panel title="Will it ring?">
        <div className="grid gap-3 text-sm">
          <p><strong>Yes, while CHRONOVA is open</strong> in a tab, even in the background. Keep your device awake and its volume up.</p>
          <p><strong>No, once it is closed.</strong> A web page cannot wake a sleeping device. You get a missed alarm note next time instead, so use your phone for anything critical.</p>
          <p className="text-muted">Alarms follow {home.name} time, clock changes included.</p>
          {permission === 'default' && <Button onClick={() => void requestNotifications().then(setPermission)}><BellRing size={18} aria-hidden />Allow notifications</Button>}
          {permission === 'granted' && <p>Notifications are on for when this tab is hidden.</p>}
          {permission === 'denied' && <p>Notifications are blocked. You can allow them in your browser’s site settings.</p>}
          {permission === 'unsupported' && <p>This browser does not support notifications.</p>}
        </div>
      </Panel>
      <Dialog open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit alarm' : 'New alarm'}>
        {editing && <AlarmForm alarm={editing} onDone={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog open={!!deleting} onClose={() => setDeleting(null)} title="Delete this alarm?" confirm="Delete alarm"
        body={deleting ? `${deleting.label || 'Alarm'} at ${formatMinutes(deleting.minutes, hour12)} will be removed.` : ''}
        onConfirm={() => alarmsStore.set((l) => l.filter((a) => a.id !== deleting?.id))} />
    </div>
  );
}

function AlarmForm({ alarm, onDone }: { alarm: Alarm; onDone: () => void }) {
  const { volume } = useSettings();
  const [draft, setDraft] = useState(alarm);
  const [time, setTime] = useState(formatMinutes(alarm.minutes, false));
  const [error, setError] = useState<string>();
  const patch = (p: Partial<Alarm>) => setDraft((d) => ({ ...d, ...p }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const m = /^(\d{2}):(\d{2})/.exec(time);
    if (!m) return setError('Enter a full time, for example 07:30.');
    const next: Alarm = { ...draft, label: draft.label.trim(), minutes: Number(m[1]) * 60 + Number(m[2]), enabled: true, snoozedUntil: null, id: draft.id || uid() };
    alarmsStore.set((l) => (draft.id ? l.map((a) => (a.id === draft.id ? next : a)) : [...l, next]));
    onDone();
  };
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Time" type="time" value={time} error={error} onChange={(e) => { setTime(e.target.value); setError(undefined); }} />
        <Field label="Label" maxLength={60} placeholder="Wake up" value={draft.label} onChange={(e) => patch({ label: e.target.value })} />
      </div>
      <DayPicker value={draft.days} onChange={(days) => patch({ days })} />
      <div className="grid grid-cols-2 items-end gap-3">
        <div className="flex items-end gap-1">
          <SelectField label="Sound" className="flex-1" value={draft.sound} onChange={(e) => patch({ sound: e.target.value })}>
            {ALARM_SOUNDS.map((s) => <option key={s} value={s}>{title(s)}</option>)}
          </SelectField>
          <IconButton label="Preview sound" onClick={() => playSound(draft.sound, volume)}><Play size={18} aria-hidden /></IconButton>
        </div>
        <SelectField label="Snooze" value={draft.snoozeMin} onChange={(e) => patch({ snoozeMin: Number(e.target.value) })}>
          {[1, 5, 9, 10, 15, 30].map((m) => <option key={m} value={m}>{formatDuration(m * MINUTE)}</option>)}
        </SelectField>
      </div>
      <div className="mt-2 flex justify-end gap-3">
        <Button onClick={onDone}>Cancel</Button>
        <Button look="primary" type="submit">Save alarm</Button>
      </div>
    </form>
  );
}
