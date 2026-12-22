/**
 * Solar position from the NOAA low-precision equations. Good to about a minute
 * for sunrise and sunset at mid latitudes, and needs no network.
 */
import { atMinutes, DAY, HOUR, MINUTE } from './time.js';

const RAD = Math.PI / 180;
/** Centre of the sun at apparent sunrise: refraction plus the solar radius. */
const HORIZON = -0.833;

export interface SubsolarPoint {
  lat: number;
  lon: number;
}

const wrap180 = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** The place on Earth where the sun is directly overhead at `ts`. */
export function subsolarPoint(ts: number): SubsolarPoint {
  const days = ts / DAY + 2440587.5 - 2451545; // days since J2000
  const g = (357.529 + 0.98560028 * days) * RAD;
  const q = 280.459 + 0.98564736 * days;
  const L = (q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const e = (23.439 - 0.00000036 * days) * RAD;
  const rightAscension = Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L)) / RAD;
  const equationOfTime = wrap180(q - rightAscension) * 4; // minutes
  const utcMinutes = (((ts % DAY) + DAY) % DAY) / MINUTE;
  return {
    lat: Math.asin(Math.sin(e) * Math.sin(L)) / RAD,
    lon: wrap180(-(utcMinutes + equationOfTime - 720) / 4),
  };
}

/** Degrees of the sun above the horizon, given a precomputed subsolar point. */
export function altitudeFrom(sun: SubsolarPoint, lat: number, lon: number): number {
  const a =
    Math.sin(lat * RAD) * Math.sin(sun.lat * RAD) +
    Math.cos(lat * RAD) * Math.cos(sun.lat * RAD) * Math.cos((lon - sun.lon) * RAD);
  return Math.asin(Math.max(-1, Math.min(1, a))) / RAD;
}

export function solarAltitude(ts: number, lat: number, lon: number): number {
  return altitudeFrom(subsolarPoint(ts), lat, lon);
}

export type DayPhase = 'day' | 'twilight' | 'night';

export function phaseFromAltitude(altitude: number): DayPhase {
  if (altitude >= HORIZON) return 'day';
  return altitude >= -6 ? 'twilight' : 'night';
}

export interface SunTimes {
  kind: 'normal' | 'polar-day' | 'polar-night';
  sunrise: number | null;
  sunset: number | null;
  solarNoon: number;
  daylightMs: number;
}

/** Sunrise and sunset for the local calendar day containing `ts`. */
export function sunTimes(ts: number, lat: number, lon: number, zone: string): SunTimes {
  const localNoon = atMinutes(ts, zone, 720);
  let solarNoon = localNoon;
  for (let i = 0; i < 2; i++) {
    solarNoon -= (wrap180(lon - subsolarPoint(solarNoon).lon) / 15) * HOUR;
  }
  const crossing = (direction: -1 | 1): number | 'above' | 'below' => {
    let t = solarNoon;
    for (let i = 0; i < 3; i++) {
      const declination = subsolarPoint(t).lat * RAD;
      const cosH =
        (Math.sin(HORIZON * RAD) - Math.sin(lat * RAD) * Math.sin(declination)) /
        (Math.cos(lat * RAD) * Math.cos(declination));
      if (cosH > 1) return 'below';
      if (cosH < -1) return 'above';
      t = solarNoon + (direction * (Math.acos(cosH) / RAD) * HOUR) / 15;
    }
    return t;
  };
  const sunrise = crossing(-1);
  const sunset = crossing(1);
  if (typeof sunrise !== 'number' || typeof sunset !== 'number') {
    const above = sunrise === 'above' || sunset === 'above';
    return {
      kind: above ? 'polar-day' : 'polar-night',
      sunrise: null,
      sunset: null,
      solarNoon,
      daylightMs: above ? DAY : 0,
    };
  }
  return { kind: 'normal', sunrise, sunset, solarNoon, daylightMs: sunset - sunrise };
}

/** The next sunrise or sunset after `ts`, or null during polar day or night. */
export function nextSunEvent(
  ts: number, lat: number, lon: number, zone: string,
): { type: 'sunrise' | 'sunset'; at: number } | null {
  for (const shift of [-1, 0, 1, 2]) {
    const s = sunTimes(ts + shift * DAY, lat, lon, zone);
    if (s.sunrise !== null && s.sunrise > ts) return { type: 'sunrise', at: s.sunrise };
    if (s.sunset !== null && s.sunset > ts) return { type: 'sunset', at: s.sunset };
  }
  return null;
}
