import { AlarmClock, CalendarClock, Cloud, CloudFog, CloudLightning, CloudRain, CloudSnow, MoonStar, Sun, Timer } from 'lucide-react';
import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from 'react';
import { nextRing } from '../core/alarms';
import { dailyTotals, streak } from '../core/insights';
import { bestWindows, explain, scanDay, verdict } from '../core/meeting';
import { sunTimes } from '../core/solar';
import { formatCountdown, formatDate, formatDuration, formatTime, HOUR, MINUTE } from '../core/time';
import { remainingAt } from '../core/timer';
import { toParticipant } from '../core/assistant';
import { go } from '../hooks/useRoute';
import { fetchWeather, type Weather } from '../services/weather';
import { useNow } from '../state/clock';
import { alarmsStore, eventsStore, sessionsStore, timerStore } from '../state/data';
import { useCities, useHome } from '../state/places';
import { useSettings, type Module } from '../state/settings';
import { useStore } from '../state/store';
import { Button, Panel } from './ui';

function Row({ icon, title, detail, value }: { icon: ReactNode; title: string; detail: string; value: string }) {
  return (
    <li className="flex items-center gap-4 py-3">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-raised text-accent">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{title}</span>
        <span className="block truncate text-sm text-muted">{detail}</span>
      </span>
      <span className="tabular shrink-0 text-sm font-semibold">{value}</span>
    </li>
  );
}

function NextUp() {
  const now = useNow();
  const { zone } = useHome();
  const { hour12 } = useSettings();
  const alarms = useStore(alarmsStore);
  const events = useStore(eventsStore);
  const timer = useStore(timerStore);
  const minute = Math.floor(now / MINUTE);
  const alarm = useMemo(() => {
    const at = minute * MINUTE;
    return alarms
      .map((a) => ({ a, at: nextRing(a, at, zone) }))
      .filter((x): x is { a: (typeof alarms)[number]; at: number } => x.at !== null)
      .sort((x, y) => x.at - y.at)[0];
  }, [alarms, zone, minute]);
  const event = events.filter((e) => e.end > now).sort((a, b) => a.start - b.start)[0];
  const active = timer.status === 'running' || timer.status === 'paused';
  const empty = !alarm && !event && !active;
  return (
    <Panel title="Next up">
      {empty ? (
        <div className="grid justify-items-start gap-4">
          <p className="text-muted">Nothing is scheduled. Events, alarms and running timers appear here with the time left.</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => go('/plan')}>Add an event</Button>
            <Button onClick={() => go('/time')}>Set an alarm</Button>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {active && <Row icon={<Timer size={20} aria-hidden />} title={timer.phases[timer.index]!.label} detail={timer.title || 'Timer'} value={formatCountdown(remainingAt(timer, now))} />}
          {event && <Row icon={<CalendarClock size={20} aria-hidden />} title={event.title} detail={`${formatTime(event.start, zone, hour12)}, ${formatDate(event.start, zone, 'medium')}`} value={event.start <= now ? 'Now' : `In ${formatDuration(event.start - now)}`} />}
          {alarm && <Row icon={<AlarmClock size={20} aria-hidden />} title={alarm.a.label || 'Alarm'} detail={`${formatTime(alarm.at, zone, hour12)}, ${formatDate(alarm.at, zone, 'medium')}`} value={`In ${formatDuration(alarm.at - now)}`} />}
        </ul>
      )}
    </Panel>
  );
}

const WEATHER_ICONS = { clear: Sun, cloud: Cloud, fog: CloudFog, rain: CloudRain, snow: CloudSnow, storm: CloudLightning };

function WeatherModule() {
  const home = useHome();
  const now = useNow('minute');
  const { hour12, fahrenheit } = useSettings();
  const [result, setResult] = useState<{ city: string; weather?: Weather; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refresh = Math.floor(now / (15 * MINUTE));

  useEffect(() => {
    if (home.approximate) return;
    const controller = new AbortController();
    fetchWeather(home, controller.signal).then(
      (weather) => setResult({ city: home.id, weather }),
      (e: unknown) => !controller.signal.aborted && setResult({ city: home.id, error: e instanceof Error ? e.message : 'Unknown error' }),
    );
    return () => controller.abort();
  }, [home, attempt, refresh]);

  if (home.approximate) {
    return (
      <Panel title="Weather and daylight">
        <p className="mb-4 text-muted">Your device only shares a time zone, not a place. Choose your home city to see its weather, sunrise and sunset.</p>
        <Button onClick={() => go('/studio')}>Choose home city</Button>
      </Panel>
    );
  }
  const current = result?.city === home.id ? result : null;
  const w = current?.weather;
  const sun = sunTimes(now, home.lat, home.lon, home.zone);
  const degrees = (c: number) => `${Math.round(fahrenheit ? c * 1.8 + 32 : c)}°${fahrenheit ? 'F' : 'C'}`;
  const Icon = w ? (w.kind === 'clear' && !w.isDay ? MoonStar : WEATHER_ICONS[w.kind]) : Cloud;
  const progress = sun.kind === 'normal' ? Math.max(0, Math.min(1, (now - sun.sunrise!) / sun.daylightMs)) : 0;

  return (
    <Panel title={`Weather in ${home.name}`}>
      <div className="grid gap-5 sm:grid-cols-2">
        <div aria-live="polite">
          {w ? (
            <>
              <p className="flex items-center gap-3 font-display text-5xl font-semibold tracking-tight"><Icon size={40} aria-hidden className="text-day" />{degrees(w.temperatureC)}</p>
              <p className="mt-2 font-medium">{w.description}</p>
              <p className="text-sm text-muted">Feels like {degrees(w.feelsLikeC)}, humidity {Math.round(w.humidity)}%, wind {Math.round(w.windKmh)} km/h</p>
            </>
          ) : current?.error ? (
            <>
              <p className="font-medium">Weather is unavailable</p>
              <p className="mb-3 text-sm text-muted">The weather service could not be reached. Sun times still work because they are calculated on your device.</p>
              <Button onClick={() => { setResult(null); setAttempt((n) => n + 1); }}>Try again</Button>
            </>
          ) : <p className="text-muted">Loading the current weather…</p>}
        </div>
        <div>
          {sun.kind === 'normal' ? (
            <>
              <svg viewBox="0 0 200 84" className="w-full max-w-64" role="img" aria-label={`Sunrise ${formatTime(sun.sunrise!, home.zone, hour12)}, sunset ${formatTime(sun.sunset!, home.zone, hour12)}`}>
                <SunArc progress={progress} up={now >= sun.sunrise! && now <= sun.sunset!} />
              </svg>
              <dl className="tabular mt-1 flex max-w-64 justify-between text-sm">
                <div><dt className="text-muted">Sunrise</dt><dd className="font-semibold">{formatTime(sun.sunrise!, home.zone, hour12)}</dd></div>
                <div className="text-right"><dt className="text-muted">Sunset</dt><dd className="font-semibold">{formatTime(sun.sunset!, home.zone, hour12)}</dd></div>
              </dl>
              <p className="mt-2 text-sm text-muted">{formatDuration(sun.daylightMs)} of daylight today</p>
            </>
          ) : <p className="text-muted">{sun.kind === 'polar-day' ? 'Midnight sun: the sun does not set today.' : 'Polar night: the sun does not rise today.'}</p>}
        </div>
      </div>
      {w && <p className="mt-4 text-xs text-muted">Updated {formatTime(w.fetchedAt, home.zone, hour12)}. Weather data by <a className="underline underline-offset-2" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>.</p>}
    </Panel>
  );
}

function FocusModule() {
  const now = useNow('minute');
  const { zone } = useHome();
  const { goalMin } = useSettings();
  const sessions = useStore(sessionsStore);
  const today = dailyTotals(sessions, now, zone, 1)[0]!;
  const ms = today.recordedMs + today.estimatedMs;
  const ratio = Math.min(1, ms / (goalMin * MINUTE));
  const days = streak(sessions, now, zone);
  return (
    <Panel title="Focus today" action={<Button onClick={() => go('/focus')}>Open Focus</Button>}>
      <p className="font-display text-5xl font-semibold tracking-tight">{ms < MINUTE ? '0 min' : formatDuration(ms)}</p>
      <p className="mt-2 text-muted">of a {formatDuration(goalMin * MINUTE)} goal{days > 0 ? `, on a ${days} day streak` : ''}</p>
      <div role="progressbar" aria-label="Daily focus goal" aria-valuenow={Math.round(ratio * 100)} aria-valuemin={0} aria-valuemax={100} className="mt-4 h-2.5 overflow-hidden rounded-full bg-raised-hover">
        <div className="h-full origin-left rounded-full bg-accent transition-transform duration-500" style={{ transform: `scaleX(${ratio})` }} />
      </div>
    </Panel>
  );
}

function Overlap() {
  const now = useNow('minute');
  const home = useHome();
  const { hour12 } = useSettings();
  const cities = useCities();
  const from = Math.ceil(now / (30 * MINUTE)) * 30 * MINUTE;
  const best = useMemo(() => {
    const group = [home, ...cities.filter((c) => c.favorite && c.id !== home.id)].slice(0, 5);
    return group.length < 2 ? null : bestWindows(scanDay(from, 30, group.map(toParticipant)), 1)[0]!;
  }, [from, home, cities]);
  return (
    <Panel title="Best time to reach everyone" action={<Button onClick={() => go('/plan?tab=meeting')}>Plan a meeting</Button>}>
      {best ? (
        <>
          <p className="tabular font-display text-5xl font-semibold tracking-tight">{formatTime(best.start, home.zone, hour12)}</p>
          <p className="mt-2 font-medium">{verdict(best.score).label}, in {best.start - now < HOUR / 2 ? 'a few minutes' : formatDuration(best.start - now)}</p>
          <p className="mt-1 text-sm text-muted">{explain(best)}</p>
        </>
      ) : <p className="text-muted">Star a few cities in World and this finds the fairest moment to call them all.</p>}
    </Panel>
  );
}

export const MODULE_VIEWS: Record<Module, ComponentType> = { next: NextUp, weather: WeatherModule, focus: FocusModule, overlap: Overlap };

function SunArc({ progress, up }: { progress: number; up: boolean }) {
  const point = (t: number) => `${(100 - 88 * Math.cos(Math.PI * t)).toFixed(1)} ${(74 - 66 * Math.sin(Math.PI * t)).toFixed(1)}`;
  const path = (to: number) => `M${Array.from({ length: 41 }, (_, i) => point((i / 40) * to)).join('L')}`;
  const [x, y] = point(progress).split(' ');
  return (
    <>
      <path d={path(1)} fill="none" stroke="var(--control-line)" strokeWidth="2.5" />
      {up && <path d={path(progress)} fill="none" stroke="var(--day)" strokeWidth="4" strokeLinecap="round" />}
      <line x1="0" x2="200" y1="74" y2="74" stroke="var(--line)" strokeWidth="1.5" />
      {up && <circle cx={x} cy={y} r="8" fill="var(--day)" />}
    </>
  );
}
