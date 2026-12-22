import { CalendarSearch, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { solarAltitude } from '../core/solar';
import { skyColors } from '../core/sky';
import { DAY, formatDate, formatDuration, formatMinutes, formatTime, HOUR, MINUTE, wallTime, wallToInstant } from '../core/time';
import { returnToNow, travelStore, useNow } from '../state/clock';
import { useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { Button, cx } from './ui';

const RANGE = 24 * 60; // minutes either side
const STEP = 15;

/** One slider for the whole product: every clock, map and plan follows it. */
export function TimeScrubber({ className }: { className?: string }) {
  const now = useNow('minute');
  const travel = useStore(travelStore);
  const home = useHome();
  const { hour12 } = useSettings();
  const [center, setCenter] = useState(0);

  // A jump from the date field or the assistant can land outside the slider: recentre on it.
  const outside = Math.abs(travel - center) > RANGE * MINUTE;
  const effective = travel === 0 ? 0 : outside ? travel : center;
  if (effective !== center) setCenter(effective);

  const middle = now + effective;
  const displayed = now + travel;
  const hourKey = Math.floor(middle / HOUR);

  const { gradient, ticks } = useMemo(() => {
    const stops = Array.from({ length: 65 }, (_, i) => {
      const t = middle + ((i / 64) * 2 - 1) * DAY;
      return `${skyColors(solarAltitude(t, home.lat, home.lon), true)[1]} ${((i / 64) * 100).toFixed(2)}%`;
    });
    const marks: { left: number; label: string; midnight: boolean }[] = [];
    for (let t = Math.ceil((middle - DAY) / HOUR) * HOUR - HOUR; t <= middle + DAY; t += 15 * MINUTE) {
      const w = wallTime(t, home.zone);
      const left = ((t - middle + DAY) / (2 * DAY)) * 100;
      if (w.minute !== 0 || w.hour % 6 !== 0 || left < 2 || left > 98) continue;
      marks.push({ left, midnight: w.hour === 0, label: w.hour === 0 ? formatDate(t, home.zone, 'medium') : formatMinutes(w.hour * 60, hour12).replace(':00', hour12 ? '' : ':00') });
    }
    return { gradient: `linear-gradient(to right, ${stops.join(', ')})`, ticks: marks };
    // The strip only needs to move when the hour does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hourKey, home, hour12]);

  const value = Math.round((travel - effective) / MINUTE);
  const w = wallTime(displayed, home.zone);
  const dateValue = `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`;
  const label = travel === 0 ? 'Now' : `${formatDuration(travel)} ${travel > 0 ? 'from now' : 'ago'}`;

  return (
    <div className={cx('glass rounded-3xl p-3 px-4 sm:px-5', className)}>
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-sm sm:text-base">
          <span className="font-semibold">{travel === 0 ? <>Drag to travel<span className="max-sm:hidden"> through time</span></> : label}</span>
          {travel !== 0 && <span className="text-muted">{`, ${formatTime(displayed, home.zone, hour12)} on ${formatDate(displayed, home.zone, 'medium')} in ${home.name}`}</span>}
        </p>
        <div className="flex items-center gap-2">
          {travel !== 0 && <Button look="primary" onClick={returnToNow}><RotateCcw size={16} aria-hidden />Return to now</Button>}
          <label className="relative inline-flex min-h-11 items-center gap-2 rounded-xl border border-line bg-raised px-3 text-sm font-semibold hover:bg-raised-hover focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent">
            <CalendarSearch size={16} aria-hidden />
            <span className="sr-only">Jump to a date</span>
            <input
              type="date" className="tabular bg-transparent text-sm outline-none" value={dateValue} min="1975-01-01" max="2099-12-31"
              onChange={(e) => {
                const [year, month, day] = e.target.value.split('-').map(Number);
                if (!year || !month || !day || year < 1975 || year > 2099) return;
                const { ts } = wallToInstant({ year, month, day, hour: w.hour, minute: w.minute }, home.zone);
                travelStore.set(ts - now);
              }}
            />
          </label>
        </div>
      </div>
      <div className="relative">
        <div aria-hidden className="absolute inset-x-0 top-1.5 h-8 overflow-hidden rounded-xl border border-line" style={{ background: gradient }}>
          <span className="absolute inset-y-0 left-1/2 w-px bg-white/70" />
        </div>
        <input
          type="range" className="scrub relative block w-full" aria-label="Travel through time" data-testid="scrubber"
          min={-RANGE} max={RANGE} step={STEP} value={Math.max(-RANGE, Math.min(RANGE, value))}
          aria-valuetext={travel === 0 ? 'Now' : `${label}, ${formatTime(displayed, home.zone, hour12)}`}
          onChange={(e) => {
            const v = Number(e.target.value);
            // Snap to the present so it is easy to come back by hand.
            travelStore.set(effective + (Math.abs(v) < STEP ? 0 : v) * MINUTE);
          }}
        />
      </div>
      <div aria-hidden className="relative mt-1 h-5 text-xs text-muted">
        {/* Labels near an end stay inside the track instead of hanging over the edge. */}
        {ticks.map((t) => (
          <span key={t.left} className={cx('tabular absolute whitespace-nowrap', t.midnight ? 'font-semibold text-text' : 'max-sm:hidden')} style={{ left: `clamp(0px, ${t.left}% - 2.25rem, 100% - 4.5rem)`, width: '4.5rem', textAlign: t.left < 10 ? 'left' : t.left > 90 ? 'right' : 'center' }}>
            {t.label}
          </span>
        ))}
      </div>
    </div>
  );
}
