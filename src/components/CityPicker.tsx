import { Loader2, Search } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { searchCities, type City } from '../core/cities';
import { formatOffset, formatTime, offsetMinutes } from '../core/time';
import { searchWorldwide } from '../services/weather';
import { useNow } from '../state/clock';
import { useSettings } from '../state/settings';
import { cx } from './ui';

/** Combobox: instant offline results first, then worldwide results when online. */
export function CityPicker({ label, placeholder = 'Search any city, country or airport code', onPick, exclude = [] }: {
  label: string; placeholder?: string; onPick: (city: City) => void; exclude?: string[];
}) {
  const id = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [remote, setRemote] = useState<{ query: string; cities: City[]; failed?: boolean } | null>(null);
  const now = useNow('minute');
  const { hour12 } = useSettings();
  const q = query.trim();

  const local = searchCities(q);
  const fresh = remote?.query === q ? remote : null;
  const seen = new Set(local.map((c) => c.name.toLowerCase() + c.zone));
  const results = [...local, ...(fresh?.cities ?? []).filter((c) => !seen.has(c.name.toLowerCase() + c.zone))].slice(0, 9);
  const searching = q.length >= 3 && !fresh;

  useEffect(() => {
    if (q.length < 3) return;
    const controller = new AbortController();
    const handle = setTimeout(() => {
      searchWorldwide(q, controller.signal).then(
        (cities) => setRemote({ query: q, cities }),
        () => !controller.signal.aborted && setRemote({ query: q, cities: [], failed: true }),
      );
    }, 350);
    return () => {
      clearTimeout(handle);
      controller.abort();
    };
  }, [q]);

  const pick = (city: City | undefined) => {
    if (!city || exclude.includes(city.id)) return;
    onPick(city);
    setQuery('');
    setActive(0);
  };
  const open = q.length > 0;

  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      <div className="relative">
        <Search size={18} aria-hidden className="pointer-events-none absolute left-3 top-3 text-muted" />
        <input
          id={id} role="combobox" aria-expanded={open} aria-controls={`${id}-list`} aria-autocomplete="list" autoComplete="off"
          aria-activedescendant={open && results[active] ? `${id}-${active}` : undefined}
          className="min-h-11 w-full rounded-xl border border-control bg-raised pl-10 pr-10 text-base placeholder:text-muted sm:text-sm"
          placeholder={placeholder} value={query}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(results.length - 1, a + 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(0, a - 1)); }
            if (e.key === 'Enter' && open) { e.preventDefault(); pick(results[active]); }
            if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setQuery(''); }
          }}
        />
        {searching && <Loader2 size={18} aria-hidden className="absolute right-3 top-3 animate-spin text-muted" />}
      </div>
      <ul id={`${id}-list`} role="listbox" aria-label={`${label} results`} className={cx('mt-2 grid max-h-80 gap-1 overflow-y-auto', !open && 'hidden')}>
        {results.map((c, i) => {
          const added = exclude.includes(c.id);
          return (
            <li
              key={c.id} id={`${id}-${i}`} role="option" aria-selected={i === active} aria-disabled={added}
              onPointerMove={() => setActive(i)} onClick={() => pick(c)}
              className={cx('flex cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2', i === active && 'bg-raised-hover', added && 'cursor-default')}
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block truncate text-sm text-muted">{c.country}</span>
              </span>
              <span className="tabular shrink-0 text-right text-sm">
                <span className="block">{added ? 'Added' : formatTime(now, c.zone, hour12)}</span>
                <span className="block text-muted">{formatOffset(offsetMinutes(now, c.zone))}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p role="status" className={cx('mt-1 text-sm text-muted', !open && 'sr-only')}>
        {!open ? '' : searching ? 'Searching worldwide…'
          : fresh?.failed ? `Worldwide search is unreachable, showing ${results.length} from the built-in list.`
          : results.length ? `${results.length} places found.` : q.length < 3 ? 'Keep typing to search worldwide.' : 'No place matches that name.'}
      </p>
    </div>
  );
}
