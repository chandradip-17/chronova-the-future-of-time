import { useMemo } from 'react';
import { ClockFace } from '../components/ClockFace';
import { HorizonGlobe } from '../components/Earth';
import { MODULE_VIEWS } from '../components/HomeModules';
import { TimeScrubber } from '../components/TimeScrubber';
import { nextSunEvent } from '../core/solar';
import { dayShift, formatDate, formatDuration, formatTime, WEEKDAYS, weekday } from '../core/time';
import type { City } from '../core/cities';
import { travelStore, useDisplayNow } from '../state/clock';
import { useCities, useHome } from '../state/places';
import { useSettings } from '../state/settings';
import { useStore } from '../state/store';
import { cx } from '../components/ui';

const join = (names: string[]) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** One line that turns the reading into something you would otherwise have to work out. */
function contextLine(now: number, home: City, cities: City[]): string {
  const parts: string[] = [];
  if (!home.approximate) {
    const sun = nextSunEvent(now, home.lat, home.lon, home.zone);
    if (sun) parts.push(`${sun.type === 'sunrise' ? 'Sunrise' : 'Sunset'} in ${formatDuration(sun.at - now)}.`);
  }
  const ahead = cities.filter((c) => dayShift(now, c.zone, home.zone) === 'Tomorrow');
  const behind = cities.filter((c) => dayShift(now, c.zone, home.zone) === 'Yesterday');
  if (ahead.length) parts.push(`It is already ${WEEKDAYS[weekday(now, ahead[0]!.zone)]} in ${join(ahead.slice(0, 3).map((c) => c.name))}.`);
  else if (behind.length) parts.push(`It is still ${WEEKDAYS[weekday(now, behind[0]!.zone)]} in ${join(behind.slice(0, 3).map((c) => c.name))}.`);
  return parts.join(' ');
}

export function Home() {
  const s = useSettings();
  const now = useDisplayNow('second');
  const minute = Math.floor(now / 60_000) * 60_000;
  const travelling = useStore(travelStore) !== 0;
  const home = useHome();
  const saved = useCities();
  const cities = useMemo(() => {
    const favorites = saved.filter((c) => c.favorite && c.id !== home.id);
    return (favorites.length ? favorites : saved.filter((c) => c.id !== home.id)).slice(0, 5);
  }, [saved, home]);
  const context = useMemo(() => contextLine(minute, home, cities), [minute, home, cities]);
  const factor = s.clockSize / 100;
  const tall = s.clockStyle === 'orbit' || s.clockStyle === 'modern';
  const size = tall
    ? `calc(clamp(6.4rem, min(23vw, 20svh), 13rem) * ${factor})`
    : `calc(clamp(3.6rem, min(${s.showSeconds ? 18 : 22}vw, 24svh), 14.5rem) * ${factor})`;

  return (
    <>
      <section aria-label="Current time" className="relative -mt-[4.75rem] flex min-h-[max(44rem,100svh)] flex-col overflow-clip pt-[4.75rem]">
        <HorizonGlobe ts={minute} home={home} cities={cities} className="absolute inset-0" cap={tall ? 0.36 : 0.44} />
        <div aria-hidden className="stage pointer-events-none absolute inset-x-0 bottom-0 h-[38%]" />
        <div className="relative mx-auto flex w-full max-w-7xl flex-1 flex-col items-center px-4 pt-[clamp(1.25rem,3.6svh,4rem)] text-center sm:px-6">
          <h1 className="text-base font-medium tracking-normal text-on-sky sm:text-lg">
            {travelling ? 'Previewing the time in ' : ''}{home.name}{home.approximate ? '' : `, ${home.country}`}
          </h1>
          <div className="mt-3">
            <ClockFace ts={now} zone={home.zone} style={s.clockStyle} font={s.clockFont} animation={travelling ? 'none' : s.clockMotion} hour12={s.hour12} seconds={s.showSeconds} millis={s.showMillis} size={size} />
          </div>
          {s.showDate && <p className="mt-4 font-display text-lg font-medium sm:text-2xl">{formatDate(now, home.zone)}</p>}
          {context && <p className="mt-1.5 max-w-xl text-balance text-on-sky">{context}</p>}
        </div>
        <div className="relative mx-auto w-full max-w-7xl px-3 pb-24 sm:px-6 md:pb-6">
          <TimeScrubber />
          {cities.length > 0 && (
            <ul aria-label="Favorite cities" className="mt-3 grid auto-cols-[minmax(7.5rem,1fr)] grid-flow-col gap-x-2 overflow-x-auto px-1">
              {cities.map((c) => {
                const shift = dayShift(now, c.zone, home.zone);
                return (
                  <li key={c.id} className="px-2 py-1.5">
                    <span className="block truncate text-sm text-on-sky">{c.name}</span>
                    <span className="tabular block font-display text-xl font-semibold sm:text-2xl">{formatTime(now, c.zone, s.hour12)}</span>
                    <span className={cx('block text-xs text-on-sky', !shift && 'invisible')}>{shift || 'Today'}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
      {s.modules.length > 0 && (
        <section aria-label="Your day" className="relative bg-bg px-4 pb-32 pt-8 sm:px-6 md:pb-16">
          <div className="mx-auto grid max-w-7xl gap-4 md:grid-cols-2">
            {s.modules.map((m) => {
              const View = MODULE_VIEWS[m];
              return <View key={m} />;
            })}
          </div>
        </section>
      )}
    </>
  );
}
