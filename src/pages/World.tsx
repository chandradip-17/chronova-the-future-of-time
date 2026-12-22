import { Moon, Plus, Star, Sun, Sunrise, Trash2 } from 'lucide-react';
import { memo, useMemo, useState } from 'react';
import { CityPicker } from '../components/CityPicker';
import { MapCanvas } from '../components/Earth';
import { TimeScrubber } from '../components/TimeScrubber';
import { Button, cx, Dialog, Empty, IconButton, PageHeader, Panel, Segmented, SelectField } from '../components/ui';
import { phaseFromAltitude, solarAltitude } from '../core/solar';
import { skyColors } from '../core/sky';
import {
  DAY, dayShift, formatDate, formatDifference, formatDuration, formatMinutes, formatOffset, formatTime, MINUTE, nextTransition,
  offsetMinutes, startOfDay,
} from '../core/time';
import type { City } from '../core/cities';
import { MAP_NORTH, MAP_SOUTH, mapX, mapY } from '../services/earth';
import { travelTo, useDisplayNow } from '../state/clock';
import { notice } from '../state/notices';
import { addCity, removeCity, toggleFavorite, useCities, useHome, type SavedCity } from '../state/places';
import { useSettings } from '../state/settings';

type Sort = 'time' | 'name' | 'added';
const PHASES = { day: { icon: Sun, label: 'Day' }, twilight: { icon: Sunrise, label: 'Twilight' }, night: { icon: Moon, label: 'Night' } };

export default function World() {
  const now = useDisplayNow('minute');
  const home = useHome();
  const cities = useCities();
  const { hour12 } = useSettings();
  const [sort, setSort] = useState<Sort>('time');
  const [filter, setFilter] = useState('');
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [referenceId, setReferenceId] = useState('home');
  const reference: City = cities.find((c) => c.id === referenceId) ?? home;

  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = cities.filter((c) => !q || `${c.name} ${c.country}`.toLowerCase().includes(q));
    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'time') list.sort((a, b) => offsetMinutes(now, a.zone) - offsetMinutes(now, b.zone));
    return list;
  }, [cities, filter, sort, now]);

  const dayStart = startOfDay(now, reference.zone);
  const progress = Math.min(1, Math.max(0, (now - dayStart) / DAY));
  const pins = home.approximate ? cities : [{ ...home, favorite: true }, ...cities.filter((c) => c.id !== home.id)];

  const select = (id: string) => {
    setSelected(id);
    document.getElementById(`city-${id}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };

  return (
    <>
      <PageHeader title="The whole world at one moment" action={<Button look="primary" onClick={() => setAdding(true)}><Plus size={18} aria-hidden />Add city</Button>}>
        Daylight on this map is calculated for the exact minute shown. Drag the timeline and every city moves together.
      </PageHeader>

      <div className="glass relative overflow-clip rounded-3xl p-2">
        <div className="relative w-full" style={{ aspectRatio: `360 / ${MAP_NORTH - MAP_SOUTH}` }}>
          <MapCanvas ts={now} className="absolute inset-0 rounded-2xl" />
          {pins.map((c) => {
            const x = mapX(c.lon);
            const isHome = c.id === home.id;
            const active = selected === c.id;
            return (
              <button
                key={c.id} type="button" aria-pressed={active} aria-label={`${c.name}, ${formatTime(now, c.zone, hour12)}`}
                onClick={() => select(c.id)}
                className={cx('group absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full hover:z-20 focus-visible:z-20', active ? 'z-20' : 'z-10')}
                style={{ left: `${x * 100}%`, top: `${mapY(c.lat) * 100}%` }}
              >
                <span className={cx('size-2.5 rounded-full ring-2 ring-bg', isHome ? 'bg-accent' : 'bg-text')} />
                <span className={cx(
                  'pointer-events-none absolute top-1/2 -translate-y-1/2 whitespace-nowrap rounded-lg bg-solid px-2 py-0.5 text-xs font-semibold group-hover:block group-focus-visible:block',
                  x > 0.82 ? 'right-6' : 'left-6', active ? 'block ring-1 ring-accent' : isHome || c.favorite ? 'hidden lg:block' : 'hidden',
                )}>
                  {c.name} <span className="tabular font-normal text-muted">{formatTime(now, c.zone, hour12)}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
      <TimeScrubber className="mt-4" />

      <Panel className="mt-4" title="Your cities" action={<span className="text-sm text-muted">Every row shows the same 24 hours</span>}>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-40 flex-1">
            <label htmlFor="city-filter" className="mb-1.5 block text-sm font-medium">Filter</label>
            <input id="city-filter" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="City or country" className="min-h-11 w-full rounded-xl border border-control bg-raised px-3 text-base placeholder:text-muted sm:text-sm" />
          </div>
          <SelectField label="Compare with" className="min-w-44 flex-1 sm:flex-none" value={reference.id === home.id ? 'home' : referenceId} onChange={(e) => setReferenceId(e.target.value)}>
            <option value="home">{home.name} (home)</option>
            {cities.filter((c) => c.id !== home.id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </SelectField>
          <Segmented<Sort> label="Sort by" value={sort} onChange={setSort} options={[{ value: 'time', label: 'West to east' }, { value: 'name', label: 'Name' }, { value: 'added', label: 'Added' }]} />
        </div>
        {shown.length === 0 ? (
          cities.length === 0
            ? <Empty title="No cities yet" action={<Button look="primary" onClick={() => setAdding(true)}>Add a city</Button>}>Add the places you work with, travel to or have family in.</Empty>
            : <Empty title="No match" action={<Button onClick={() => setFilter('')}>Clear the filter</Button>}>None of your cities match “{filter}”.</Empty>
        ) : (
          <ul>
            {shown.map((c) => (
              <CityRow key={c.id} city={c} reference={reference} now={now} dayStart={dayStart} progress={progress} hour12={hour12} selected={selected === c.id} />
            ))}
          </ul>
        )}
      </Panel>

      <Dialog open={adding} onClose={() => setAdding(false)} title="Add a city">
        <CityPicker
          label="City" exclude={cities.map((c) => c.id)}
          onPick={(c) => { addCity(c); setSelected(c.id); setAdding(false); notice(`${c.name} added`, c.country, 'good'); }}
        />
        <p className="mt-4 text-sm text-muted">150 cities work offline. Longer names also search Open-Meteo’s worldwide place list.</p>
      </Dialog>
    </>
  );
}

const DayStrip = memo(function DayStrip({ city, dayStart, hour12 }: { city: City; dayStart: number; hour12: boolean }) {
  const { background, midnight } = useMemo(() => {
    const stops = Array.from({ length: 33 }, (_, i) => {
      const t = dayStart + (i / 32) * DAY;
      return `${skyColors(solarAltitude(t, city.lat, city.lon), true)[1]} ${(i / 0.32).toFixed(1)}%`;
    });
    const next = startOfDay(dayStart, city.zone, 1);
    return { background: `linear-gradient(to right, ${stops.join(',')})`, midnight: (next - dayStart) / DAY };
  }, [city, dayStart]);
  return (
    <div aria-hidden className="absolute inset-0 overflow-hidden rounded-lg border border-line" style={{ background }}>
      {midnight > 0.01 && midnight < 0.99 && (
        <span className="absolute inset-y-0 border-l border-dashed border-white/70 pl-1 text-[0.6875rem] leading-8 text-white/90" style={{ left: `${midnight * 100}%` }} title={formatMinutes(0, hour12)}>
          {midnight < 0.86 && 'New day'}
        </span>
      )}
    </div>
  );
});

function CityRow({ city, reference, now, dayStart, progress, hour12, selected }: {
  city: SavedCity; reference: City; now: number; dayStart: number; progress: number; hour12: boolean; selected: boolean;
}) {
  const phase = PHASES[phaseFromAltitude(solarAltitude(now, city.lat, city.lon))];
  const offset = offsetMinutes(now, city.zone);
  const diff = offset - offsetMinutes(now, reference.zone);
  const shift = dayShift(now, city.zone, reference.zone);
  const day = Math.floor(now / DAY);
  // The search spans a year, so only repeat it when the day changes.
  const change = useMemo(() => nextTransition(day * DAY, city.zone), [city.zone, day]);
  return (
    <li id={`city-${city.id}`} className={cx('grid grid-cols-[auto_minmax(0,1fr)_auto_auto] items-center gap-x-3 gap-y-2 border-t border-line py-3 md:grid-cols-[auto_minmax(0,13rem)_minmax(0,1fr)_8rem_auto]', selected && '-mx-3 rounded-2xl bg-raised px-3')}>
      <IconButton label={`Favorite ${city.name}`} aria-pressed={city.favorite} onClick={() => toggleFavorite(city.id)}>
        <Star size={19} aria-hidden className={city.favorite ? 'fill-day text-day' : 'text-muted'} />
      </IconButton>
      <div className="min-w-0">
        <p className="font-semibold leading-snug">{city.name}</p>
        <p className="text-sm text-muted">{formatOffset(offset)}, {city.id === reference.id ? 'reference' : formatDifference(diff).toLowerCase()}</p>
      </div>
      <div className="relative order-last col-span-full h-8 md:order-none md:col-span-1">
        <DayStrip city={city} dayStart={dayStart} hour12={hour12} />
        <span aria-hidden className="absolute -inset-y-1 w-[3px] -translate-x-1/2 rounded-full bg-accent ring-2 ring-solid" style={{ left: `${progress * 100}%` }} />
      </div>
      <div className="text-right">
        <p className="tabular font-display text-xl font-semibold leading-tight">{formatTime(now, city.zone, hour12)}</p>
        <p className="flex items-center justify-end gap-1.5 text-sm text-muted"><phase.icon size={14} aria-hidden /><span className={cx(shift && 'max-md:sr-only')}>{phase.label}{shift && ','}</span>{shift}</p>
      </div>
      <IconButton label={`Remove ${city.name}`} onClick={() => { removeCity(city.id); notice(`${city.name} removed`); }}><Trash2 size={18} aria-hidden className="text-muted" /></IconButton>
      {change && change.at - now < 60 * DAY && change.at > now && (
        <p className="order-last col-span-full flex flex-wrap items-center gap-x-3 text-sm md:pl-14">
          <span>Clocks go {change.afterMinutes > change.beforeMinutes ? 'forward' : 'back'} {formatDuration((change.afterMinutes - change.beforeMinutes) * MINUTE)} on {formatDate(change.at - 1, city.zone, 'medium')}.</span>
          <button type="button" className="min-h-11 font-semibold text-accent underline underline-offset-4" onClick={() => { travelTo(change.at - 30 * MINUTE); window.scrollTo({ top: 0 }); }}>Preview the change</button>
        </p>
      )}
    </li>
  );
}
