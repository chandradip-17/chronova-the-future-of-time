import { cityById, cityForZone, type City } from '../core/cities';
import { isValidZone } from '../core/time';
import { createStore, isRecord, reviveList, useStore } from './store';

export interface SavedCity extends City {
  favorite: boolean;
}

export const isCity = (v: unknown): v is City =>
  isRecord(v) && typeof v.id === 'string' && typeof v.name === 'string' && typeof v.country === 'string' &&
  typeof v.lat === 'number' && typeof v.lon === 'number' && typeof v.zone === 'string' && isValidZone(v.zone);

const STARTERS: [string, boolean][] = [
  ['san-francisco', true], ['new-york', true], ['london', true], ['dubai', false], ['singapore', true], ['tokyo', true],
  ['sydney', false],
];

const initial: SavedCity[] = STARTERS.map(([id, favorite]) => ({ ...cityById(id)!, favorite }));

export const citiesStore = createStore<SavedCity[]>(initial, {
  key: 'cities',
  revive: reviveList<SavedCity>((v) => isCity(v) && typeof (v as unknown as SavedCity).favorite === 'boolean'),
});

/** null means "follow this device". */
export const homeStore = createStore<City | null>(null, { key: 'home', revive: (raw) => (isCity(raw) ? raw : null) });

const deviceCity = cityForZone(Intl.DateTimeFormat().resolvedOptions().timeZone);

export const getHome = (): City => homeStore.get() ?? deviceCity;
export const useHome = (): City => useStore(homeStore) ?? deviceCity;
export const useCities = () => useStore(citiesStore);

export function addCity(city: City): boolean {
  if (citiesStore.get().some((c) => c.id === city.id)) return false;
  const { id, name, country, zone, lat, lon } = city;
  citiesStore.set((list) => [...list, { id, name, country, zone, lat, lon, favorite: false }]);
  return true;
}
export const removeCity = (id: string) => citiesStore.set((list) => list.filter((c) => c.id !== id));
export const toggleFavorite = (id: string) =>
  citiesStore.set((list) => list.map((c) => (c.id === id ? { ...c, favorite: !c.favorite } : c)));
