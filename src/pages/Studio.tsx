import { ArrowDown, ArrowUp, Check, Download, RotateCcw, Upload, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent, type ReactNode } from 'react';
import { CityPicker } from '../components/CityPicker';
import { ClockFace } from '../components/ClockFace';
import { Button, ConfirmDialog, IconButton, PageHeader, Panel, Segmented, SelectField, Slider, Switch } from '../components/ui';
import { formatDate } from '../core/time';
import { playSound, playSoundscape } from '../services/audio';
import { useNow } from '../state/clock';
import { ACCENT_NAMES, BACKDROP_NAMES, FONT_NAMES, MODULE_NAMES, MOTION_NAMES, SOUND_NAMES, SOUNDSCAPE_NAMES, STYLE_NAMES } from '../state/names';
import { notice } from '../state/notices';
import { homeStore, useHome } from '../state/places';
import {
  ACCENTS, ALARM_SOUNDS, BACKDROPS, CLOCK_FONTS, CLOCK_MOTIONS, CLOCK_STYLES, MODULES, SOUNDSCAPES, updateSettings, useSettings,
  type Module, type Settings,
} from '../state/settings';
import { exportEverything, resetEverything, restoreBackup, useStore } from '../state/store';

const options = <T extends string>(values: readonly T[], names: Record<T, string>) => values.map((value) => ({ value, label: names[value] }));

function Row({ label, children }: { label: string; children: ReactNode }) {
  return <div><p aria-hidden className="mb-2 text-sm font-medium">{label}</p>{children}</div>;
}

function Preview({ s }: { s: Settings }) {
  const now = useNow('second');
  const home = useHome();
  const tall = s.clockStyle === 'orbit' || s.clockStyle === 'modern';
  return (
    <section aria-label="Live preview" className="relative grid min-h-64 place-items-center overflow-clip rounded-3xl border border-line px-4 py-10 text-center [container-type:inline-size]" style={{ background: 'linear-gradient(var(--sky-top), var(--sky-mid) 46%, var(--sky-low))' }}>
      <div>
        <ClockFace ts={now} zone={home.zone} style={s.clockStyle} font={s.clockFont} animation={s.clockMotion} hour12={s.hour12} seconds={s.showSeconds} millis={s.showMillis} size={`calc(${tall ? 'min(26cqw, 7rem)' : 'min(17cqw, 7rem)'} * ${s.clockSize / 100})`} />
        {s.showDate && <p className="mt-4 font-display text-lg font-medium">{formatDate(now, home.zone)}</p>}
      </div>
    </section>
  );
}

function StyleChoice({ s }: { s: Settings }) {
  const now = useNow('minute');
  const { zone } = useHome();
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Style</legend>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {CLOCK_STYLES.map((style) => (
          <label key={style} className="relative">
            <input type="radio" name="clock-style" className="peer absolute inset-0 cursor-pointer opacity-0" checked={s.clockStyle === style} onChange={() => updateSettings({ clockStyle: style })} aria-label={STYLE_NAMES[style]} />
            <span className="grid h-28 grid-rows-[1fr_auto] justify-items-center rounded-2xl border border-line p-3 transition-colors duration-150 peer-checked:border-accent peer-checked:bg-raised-hover peer-hover:bg-raised peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">
              <span aria-hidden className="grid place-items-center overflow-clip"><ClockFace ts={now} zone={zone} style={style} animation="none" hour12={s.hour12} hidePeriod seconds={false} size={style === 'orbit' ? '2.1rem' : style === 'modern' ? '1.7rem' : '1.9rem'} /></span>
              <span className="flex items-center gap-1 text-sm">{s.clockStyle === style && <Check size={14} aria-hidden className="text-accent" />}{STYLE_NAMES[style]}</span>
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Accents({ s }: { s: Settings }) {
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-medium">Accent color</legend>
      <div className="flex flex-wrap gap-2">
        {ACCENTS.map((a) => (
          <label key={a} className="relative" title={ACCENT_NAMES[a]}>
            <input type="radio" name="accent" className="peer absolute inset-0 cursor-pointer opacity-0" checked={s.accent === a} onChange={() => updateSettings({ accent: a })} aria-label={ACCENT_NAMES[a]} />
            <span data-swatch={a} className="swatch grid size-11 place-items-center rounded-xl peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent">{s.accent === a && <Check size={20} aria-hidden />}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Sound({ s }: { s: Settings }) {
  const [listening, setListening] = useState(false);
  const stop = useRef(() => {});
  useEffect(() => {
    if (!listening) return;
    return playSoundscape(s.soundscape, s.volume);
  }, [listening, s.soundscape, s.volume]);
  useEffect(() => () => stop.current(), []);
  return (
    <Panel title="Sound">
      <div className="grid gap-5">
        <Slider label="Volume" value={s.volume} min={0} max={100} step={5} format={(v) => (v ? `${v}%` : 'Muted')} onChange={(volume) => updateSettings({ volume })} />
        <div className="flex items-end gap-2">
          <SelectField className="flex-1" label="Default alarm sound" value={s.alarmSound} onChange={(e) => updateSettings({ alarmSound: e.target.value as Settings['alarmSound'] })}>
            {ALARM_SOUNDS.map((v) => <option key={v} value={v}>{SOUND_NAMES[v]}</option>)}
          </SelectField>
          <Button onClick={() => { stop.current(); stop.current = playSound(s.alarmSound, s.volume); }}><Volume2 size={17} aria-hidden />Play</Button>
        </div>
        <div className="flex items-end gap-2">
          <SelectField className="flex-1" label="Soundscape for the cinematic clock" value={s.soundscape} onChange={(e) => updateSettings({ soundscape: e.target.value as Settings['soundscape'] })}>
            {SOUNDSCAPES.map((v) => <option key={v} value={v}>{SOUNDSCAPE_NAMES[v]}</option>)}
          </SelectField>
          <Button aria-pressed={listening} disabled={s.soundscape === 'off'} onClick={() => setListening((v) => !v)}><Volume2 size={17} aria-hidden />{listening && s.soundscape !== 'off' ? 'Stop' : 'Play'}</Button>
        </div>
      </div>
    </Panel>
  );
}

function Dashboard({ s }: { s: Settings }) {
  const ordered: Module[] = [...s.modules, ...MODULES.filter((m) => !s.modules.includes(m))];
  const move = (m: Module, by: number) => {
    const list = [...s.modules];
    const from = list.indexOf(m);
    list.splice(from, 1);
    list.splice(from + by, 0, m);
    updateSettings({ modules: list });
  };
  return (
    <Panel title="Dashboard">
      <p className="mb-3 text-sm text-muted">Choose what appears under the clock, and in which order.</p>
      <ul className="divide-y divide-line">
        {ordered.map((m) => {
          const at = s.modules.indexOf(m);
          return (
            <li key={m} className="flex items-center gap-2 py-1">
              <div className="flex-1"><Switch label={MODULE_NAMES[m]} checked={at >= 0} onChange={(on) => updateSettings({ modules: on ? [...s.modules, m] : s.modules.filter((x) => x !== m) })} /></div>
              <IconButton label={`Move ${MODULE_NAMES[m]} up`} disabled={at <= 0} onClick={() => move(m, -1)}><ArrowUp size={18} aria-hidden /></IconButton>
              <IconButton label={`Move ${MODULE_NAMES[m]} down`} disabled={at < 0 || at === s.modules.length - 1} onClick={() => move(m, 1)}><ArrowDown size={18} aria-hidden /></IconButton>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function HomeCity() {
  const chosen = useStore(homeStore);
  const home = useHome();
  return (
    <Panel title="Home city">
      <p className="mb-4 text-muted">
        <span className="font-semibold text-text">{home.name}</span>{' '}
        {chosen ? 'is set by you.' : home.approximate ? 'stands in for the time zone of this device.' : 'follows the time zone of this device.'} The main clock, alarms, sky and weather use it.
      </p>
      <CityPicker label="Change the home city" onPick={(c) => { homeStore.set(c); notice('Home city changed', `${c.name}, ${c.country}`, 'good'); }} />
      {chosen && <Button className="mt-3" onClick={() => homeStore.set(null)}>Follow this device</Button>}
    </Panel>
  );
}

function Data() {
  const [asking, setAsking] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const save = () => {
    const blob = new Blob([JSON.stringify({ app: 'chronova', version: 1, data: exportEverything() }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'chronova-backup.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
  const load = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    e.target.value = '';
    if (!picked) return;
    try {
      if (!restoreBackup(JSON.parse(await picked.text()))) throw new Error('empty');
      location.reload();
    } catch {
      notice('That file could not be restored', 'Choose a backup that was saved from CHRONOVA.', 'warn');
    }
  };
  return (
    <Panel title="Your data">
      <p className="mb-4 text-muted">Settings, cities, alarms, events, tasks and focus history are stored only in this browser. A backup replaces what is here when you restore it.</p>
      <div className="flex flex-wrap gap-2">
        <Button onClick={save}><Download size={17} aria-hidden />Save a backup</Button>
        <Button onClick={() => file.current?.click()}><Upload size={17} aria-hidden />Restore a backup</Button>
        <input ref={file} type="file" accept="application/json,.json" onChange={(e) => void load(e)} className="hidden" aria-label="Backup file" />
        <Button look="danger" onClick={() => setAsking(true)}><RotateCcw size={17} aria-hidden />Erase everything</Button>
      </div>
      <ConfirmDialog open={asking} onClose={() => setAsking(false)} title="Erase everything?" confirm="Erase everything" body="All settings, cities, alarms, events, tasks, focus history and conversations in this browser will be removed. This cannot be undone." onConfirm={() => { resetEverything(); notice('Everything was reset', undefined, 'good'); }} />
    </Panel>
  );
}

export default function Studio() {
  const s = useSettings();
  const toggles: [keyof Settings, string][] = [['showSeconds', 'Show seconds'], ['showMillis', 'Show milliseconds'], ['showDate', 'Show the date'], ['shortcuts', 'Single-key shortcuts in the cinematic clock']];
  return (
    <>
      <PageHeader title="Studio">Make the clock yours. Every change is applied at once and kept in this browser.</PageHeader>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="grid gap-4 lg:sticky lg:top-24">
          <Preview s={s} />
          <Panel title="Look">
            <div className="grid gap-5">
              <Row label="Theme"><Segmented label="Theme" value={s.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: 'dark', label: 'Dark' }, { value: 'light', label: 'Light' }, { value: 'system', label: 'System' }]} /></Row>
              <Accents s={s} />
              <Row label="Background"><Segmented label="Background" value={s.backdrop} onChange={(backdrop) => updateSettings({ backdrop })} options={options(BACKDROPS, BACKDROP_NAMES)} /></Row>
            </div>
          </Panel>
        </div>
        <div className="grid gap-4">
          <Panel title="Clock">
            <div className="grid gap-5">
              <StyleChoice s={s} />
              <SelectField label="Typeface" value={s.clockFont} onChange={(e) => updateSettings({ clockFont: e.target.value as Settings['clockFont'] })}>
                {CLOCK_FONTS.map((f) => <option key={f} value={f}>{FONT_NAMES[f]}</option>)}
              </SelectField>
              <Slider label="Size" value={s.clockSize} min={60} max={130} step={5} format={(v) => `${v}%`} onChange={(clockSize) => updateSettings({ clockSize })} />
              <Row label="Digit animation"><Segmented label="Digit animation" value={s.clockMotion} onChange={(clockMotion) => updateSettings({ clockMotion })} options={options(CLOCK_MOTIONS, MOTION_NAMES)} /></Row>
              <div className="flex flex-wrap gap-x-8 gap-y-5">
                <Row label="Hours"><Segmented label="Hours" value={s.hour12 ? 12 : 24} onChange={(v) => updateSettings({ hour12: v === 12 })} options={[{ value: 24, label: '24-hour' }, { value: 12, label: '12-hour' }]} /></Row>
                <Row label="Temperature"><Segmented label="Temperature" value={s.fahrenheit ? 'f' : 'c'} onChange={(v) => updateSettings({ fahrenheit: v === 'f' })} options={[{ value: 'c', label: 'Celsius' }, { value: 'f', label: 'Fahrenheit' }]} /></Row>
              </div>
              <div className="divide-y divide-line">{toggles.map(([key, label]) => <Switch key={key} label={label} checked={s[key] as boolean} onChange={(v) => updateSettings({ [key]: v })} />)}</div>
            </div>
          </Panel>
          <Dashboard s={s} />
          <Sound s={s} />
          <HomeCity />
          <Data />
        </div>
      </div>
      <p className="mt-8 text-sm text-on-sky">Weather and place search by Open-Meteo. Map outlines by Natural Earth.</p>
    </>
  );
}
