import { useEffect, useSyncExternalStore } from 'react';
import { solarAltitude } from '../core/solar';
import { skyColors } from '../core/sky';
import { useDisplayNow } from '../state/clock';
import { useHome } from '../state/places';
import { useSettings } from '../state/settings';

const media = (query: string) => ({
  subscribe: (l: () => void) => {
    const m = window.matchMedia(query);
    m.addEventListener('change', l);
    return () => m.removeEventListener('change', l);
  },
  read: () => window.matchMedia(query).matches,
});
const light = media('(prefers-color-scheme: light)');
const reduced = media('(prefers-reduced-motion: reduce)');

export const useReducedMotion = () => useSyncExternalStore(reduced.subscribe, reduced.read);

export function useDark(): boolean {
  const { theme } = useSettings();
  const systemLight = useSyncExternalStore(light.subscribe, light.read);
  return theme === 'dark' || (theme === 'system' && !systemLight);
}

/** Writes theme, accent and live sky colours to the document root. */
export function useApplyTheme() {
  const { accent, backdrop } = useSettings();
  const dark = useDark();
  const home = useHome();
  const now = useDisplayNow('minute');
  const altitude = backdrop === 'sky' ? solarAltitude(now, home.lat, home.lon) : -30;

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = dark ? 'dark' : 'light';
    root.dataset.accent = accent;
    const [top, mid, low] = skyColors(altitude, dark);
    root.style.setProperty('--sky-top', top);
    root.style.setProperty('--sky-mid', mid);
    root.style.setProperty('--sky-low', low);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#080b14' : '#eaf0f8');
  }, [dark, accent, altitude]);
}
