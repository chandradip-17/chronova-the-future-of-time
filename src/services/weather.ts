/** Open-Meteo needs no API key, so there is nothing to configure or leak. */
import type { City } from '../core/cities';
import { isValidZone, MINUTE } from '../core/time';

export interface Weather {
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  description: string;
  kind: 'clear' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';
  isDay: boolean;
  fetchedAt: number;
}

const CODES: [number[], Weather['kind'], string][] = [
  [[0], 'clear', 'Clear sky'], [[1], 'clear', 'Mostly clear'], [[2], 'cloud', 'Partly cloudy'], [[3], 'cloud', 'Overcast'],
  [[45, 48], 'fog', 'Fog'], [[51, 53, 55], 'rain', 'Drizzle'], [[56, 57, 66, 67], 'rain', 'Freezing rain'],
  [[61, 63], 'rain', 'Rain'], [[65], 'rain', 'Heavy rain'], [[71, 73, 77], 'snow', 'Snow'], [[75], 'snow', 'Heavy snow'],
  [[80, 81, 82], 'rain', 'Rain showers'], [[85, 86], 'snow', 'Snow showers'], [[95, 96, 99], 'storm', 'Thunderstorm'],
];

const cache = new Map<string, Weather>();
const FRESH = 10 * MINUTE;

async function getJson(url: URL, signal: AbortSignal): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) });
  if (!res.ok) throw new Error(`Weather service answered ${res.status}`);
  return res.json();
}

export async function fetchWeather(city: City, signal: AbortSignal): Promise<Weather> {
  const cached = cache.get(city.id);
  if (cached && Date.now() - cached.fetchedAt < FRESH) return cached;
  const url = new URL('https://api.open-meteo.com/v1/forecast');
  url.search = new URLSearchParams({
    latitude: city.lat.toFixed(2), longitude: city.lon.toFixed(2),
    current: 'temperature_2m,apparent_temperature,relative_humidity_2m,wind_speed_10m,weather_code,is_day',
  }).toString();
  const { current: c } = (await getJson(url, signal)) as { current?: Record<string, number> };
  if (!c || typeof c.temperature_2m !== 'number') throw new Error('Weather service sent an unexpected answer');
  const match = CODES.find(([codes]) => codes.includes(c.weather_code!));
  const weather: Weather = {
    temperatureC: c.temperature_2m,
    feelsLikeC: c.apparent_temperature ?? c.temperature_2m,
    humidity: c.relative_humidity_2m ?? 0,
    windKmh: c.wind_speed_10m ?? 0,
    kind: match?.[1] ?? 'cloud',
    description: match?.[2] ?? 'Unclassified conditions',
    isDay: c.is_day === 1,
    fetchedAt: Date.now(),
  };
  cache.set(city.id, weather);
  return weather;
}

/** Worldwide place search for anything outside the bundled list. */
export async function searchWorldwide(query: string, signal: AbortSignal): Promise<City[]> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search');
  url.search = new URLSearchParams({ name: query, count: '8', language: 'en', format: 'json' }).toString();
  const { results = [] } = (await getJson(url, signal)) as { results?: Record<string, unknown>[] };
  return results
    .filter((r) => typeof r.timezone === 'string' && isValidZone(r.timezone))
    .map((r) => ({
      id: `geo-${String(r.id)}`, name: String(r.name), country: [r.admin1, r.country].filter(Boolean).join(', '),
      zone: r.timezone as string, lat: Number(r.latitude), lon: Number(r.longitude),
    }));
}
