/** Canvas drawing for the globe and flat map. Every dot is lit by the real sun. */
import { LAND_ROWS } from '../assets/land';
import { altitudeFrom, subsolarPoint } from '../core/solar';

const RAD = Math.PI / 180;

/** lat, lon, then the unit vector, for each land dot. */
const DOTS: Float32Array = (() => {
  const out: number[] = [];
  for (const [lat, n, runs] of LAND_ROWS) {
    let i = 0;
    let land = false;
    for (const run of runs) {
      if (land) {
        for (let k = i; k < i + run; k++) {
          const lon = -180 + ((k + 0.5) * 360) / n;
          const c = Math.cos(lat * RAD);
          out.push(lat, lon, c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD));
        }
      }
      i += run;
      land = !land;
    }
  }
  return new Float32Array(out);
})();
const STRIDE = 5;
const COUNT = DOTS.length / STRIDE;

const RAMPS = {
  // night, dusk, low sun, high sun
  dark: [[58, 78, 128], [139, 92, 246], [255, 176, 92], [255, 236, 200]],
  light: [[104, 122, 164], [124, 82, 214], [196, 104, 20], [22, 92, 138]],
} as const;
const BUCKETS = 24;

function rampColor(t: number, dark: boolean): string {
  const ramp = RAMPS[dark ? 'dark' : 'light'];
  // t runs 0..1 over sun altitude -14..+20 degrees
  const x = t * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  const c = ramp[i]!.map((v, k) => Math.round(v + (ramp[i + 1]![k]! - v) * (x - i)));
  return `rgb(${c.join(' ')})`;
}
const PALETTES = {
  dark: Array.from({ length: BUCKETS }, (_, i) => rampColor(i / (BUCKETS - 1), true)),
  light: Array.from({ length: BUCKETS }, (_, i) => rampColor(i / (BUCKETS - 1), false)),
};
const bucketOf = (altitude: number) => Math.max(0, Math.min(BUCKETS - 1, Math.round(((altitude + 14) / 34) * (BUCKETS - 1))));

export interface Marker {
  lat: number;
  lon: number;
  label: string;
  home?: boolean;
}

export interface GlobeView {
  ts: number;
  lat: number;
  lon: number;
  cx: number;
  cy: number;
  radius: number;
  dark: boolean;
  markers: Marker[];
  /** Markers below this line are hidden, because panels cover that part. */
  floor: number;
  accent: string;
  font: string;
}

const vector = (lat: number, lon: number): [number, number, number] => {
  const c = Math.cos(lat * RAD);
  return [c * Math.cos(lon * RAD), c * Math.sin(lon * RAD), Math.sin(lat * RAD)];
};
const dot = (a: readonly number[], x: number, y: number, z: number) => a[0]! * x + a[1]! * y + a[2]! * z;

export function drawGlobe(ctx: CanvasRenderingContext2D, width: number, height: number, v: GlobeView) {
  const { cx, cy, radius: R, dark } = v;
  ctx.clearRect(0, 0, width, height);

  const forward = vector(v.lat, v.lon);
  const north = vector(v.lat + 90, v.lon);
  const east: [number, number, number] = [-Math.sin(v.lon * RAD), Math.cos(v.lon * RAD), 0];
  const sunPoint = subsolarPoint(v.ts);
  const sun = vector(sunPoint.lat, sunPoint.lon);
  const sx = dot(east, ...sun);
  const sy = dot(north, ...sun);
  const sz = dot(forward, ...sun);

  // Atmosphere, brightest on the sunlit limb.
  const glow = ctx.createRadialGradient(cx + sx * R * 0.12, cy - sy * R * 0.12, R * 0.94, cx + sx * R * 0.08, cy - sy * R * 0.08, R * 1.16);
  const lit = Math.max(0.45, Math.min(1, 0.65 + sy * 0.5 + sz * 0.3));
  glow.addColorStop(0, dark ? `rgb(96 170 255 / ${0.42 * lit})` : `rgb(70 140 210 / ${0.35 * lit})`);
  glow.addColorStop(0.3, dark ? `rgb(70 120 230 / ${0.12 * lit})` : `rgb(90 150 220 / ${0.12 * lit})`);
  glow.addColorStop(1, 'rgb(60 110 220 / 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cx, cy, R * 1.16, 0, Math.PI * 2);
  ctx.fill();

  // Ocean, shaded from the subsolar side.
  const ocean = ctx.createRadialGradient(cx + sx * R, cy - sy * R, 0, cx + sx * R * 0.4, cy - sy * R * 0.4, R * 1.75);
  if (dark) {
    ocean.addColorStop(0, sz > -0.4 ? '#17477a' : '#0d1c38');
    ocean.addColorStop(0.55, '#0b1b38');
    ocean.addColorStop(1, '#060a16');
  } else {
    ocean.addColorStop(0, '#e6f3fc');
    ocean.addColorStop(0.55, '#c4d8ec');
    ocean.addColorStop(1, '#a9b9d6');
  }
  ctx.fillStyle = ocean;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();

  // A thin bright edge keeps the horizon readable at night.
  ctx.strokeStyle = dark ? `rgb(140 200 255 / ${0.35 + 0.45 * lit})` : 'rgb(255 255 255 / 0.9)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Land. Dots are grouped by colour so the canvas state changes only 24 times.
  const groups: number[][] = Array.from({ length: BUCKETS }, () => []);
  const size = Math.max(1.5, R * 0.0092);
  for (let i = 0; i < COUNT; i++) {
    const o = i * STRIDE;
    const x = DOTS[o + 2]!;
    const y = DOTS[o + 3]!;
    const z = DOTS[o + 4]!;
    const depth = dot(forward, x, y, z);
    if (depth <= 0.02) continue;
    const py = cy - dot(north, x, y, z) * R;
    if (py > height + 4 || py < -4) continue;
    const px = cx + dot(east, x, y, z) * R;
    if (px < -4 || px > width + 4) continue;
    const altitude = Math.asin(Math.max(-1, Math.min(1, dot(sun, x, y, z)))) / RAD;
    groups[bucketOf(altitude)]!.push(px, py, size * (0.45 + 0.55 * depth));
  }
  const palette = PALETTES[dark ? 'dark' : 'light'];
  groups.forEach((g, b) => {
    if (!g.length) return;
    ctx.fillStyle = palette[b]!;
    ctx.beginPath();
    for (let i = 0; i < g.length; i += 3) {
      const r = g[i + 2]! / 2;
      ctx.moveTo(g[i]! + r, g[i + 1]!);
      ctx.arc(g[i]!, g[i + 1]!, r, 0, Math.PI * 2);
    }
    ctx.fill();
  });

  // City markers, skipping labels that would collide.
  const boxes: [number, number, number, number][] = [];
  ctx.font = v.font;
  ctx.textBaseline = 'middle';
  for (const m of [...v.markers].sort((a, b) => Number(!!b.home) - Number(!!a.home))) {
    const p = vector(m.lat, m.lon);
    if (dot(forward, ...p) < 0.12) continue;
    const px = cx + dot(east, ...p) * R;
    const py = cy - dot(north, ...p) * R;
    if (px < 8 || px > width - 8 || py > v.floor) continue;
    ctx.fillStyle = m.home ? v.accent : dark ? '#ffffff' : '#0b1220';
    ctx.beginPath();
    ctx.arc(px, py, m.home ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (m.home) {
      ctx.strokeStyle = v.accent;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(px, py, 11, 0, Math.PI * 2);
      ctx.stroke();
    }
    const w = ctx.measureText(m.label).width;
    const left = px + 16 + w > width - 8;
    const lx = left ? px - 16 - w : px + 16;
    const box: [number, number, number, number] = [lx - 6, py - 12, lx + w + 6, py + 12];
    if (boxes.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1])) continue;
    boxes.push(box);
    ctx.fillStyle = dark ? 'rgb(6 10 22 / 0.72)' : 'rgb(255 255 255 / 0.82)';
    ctx.beginPath();
    ctx.roundRect(box[0], box[1], box[2] - box[0], 24, 7);
    ctx.fill();
    ctx.fillStyle = dark ? '#f8fafc' : '#0b1220';
    ctx.fillText(m.label, lx, py + 0.5);
  }
}

/** Latitudes shown on the flat map. */
export const MAP_NORTH = 82;
export const MAP_SOUTH = -58;
export const mapX = (lon: number) => (lon + 180) / 360;
export const mapY = (lat: number) => (MAP_NORTH - lat) / (MAP_NORTH - MAP_SOUTH);

export function drawMap(ctx: CanvasRenderingContext2D, width: number, height: number, ts: number, dark: boolean) {
  ctx.clearRect(0, 0, width, height);
  const sun = subsolarPoint(ts);

  // Night shade: for each column, the latitude where the sun is on the horizon.
  const declination = Math.abs(sun.lat) < 0.1 ? 0.1 : sun.lat;
  for (const [altitude, alpha] of [[0, 0.34], [-6, 0.26], [-12, 0.2]] as const) {
    ctx.fillStyle = dark ? `rgb(2 4 12 / ${alpha})` : `rgb(40 56 110 / ${alpha * 0.4})`;
    ctx.beginPath();
    const step = Math.max(2, width / 240);
    for (let x = 0; x < width + step; x += step) {
      const lon = (x / width) * 360 - 180;
      // Scan rather than solve, so the twilight bands stay correct near the poles.
      let runStart: number | null = null;
      for (let y = 0; y <= height; y += 4) {
        const lat = MAP_NORTH - (y / height) * (MAP_NORTH - MAP_SOUTH);
        const night = altitudeFrom({ lat: declination, lon: sun.lon }, lat, lon) < altitude;
        if (night && runStart === null) runStart = y;
        if (runStart !== null && (!night || y + 4 > height)) {
          ctx.rect(x, runStart, step, (night ? height : y) - runStart);
          runStart = null;
        }
      }
    }
    ctx.fill();
  }

  const palette = PALETTES[dark ? 'dark' : 'light'];
  const groups: number[][] = Array.from({ length: BUCKETS }, () => []);
  for (let i = 0; i < COUNT; i++) {
    const lat = DOTS[i * STRIDE]!;
    const lon = DOTS[i * STRIDE + 1]!;
    groups[bucketOf(altitudeFrom(sun, lat, lon))]!.push(mapX(lon) * width, mapY(lat) * height);
  }
  const r = Math.max(0.8, width * 0.00165);
  groups.forEach((g, b) => {
    ctx.fillStyle = palette[b]!;
    ctx.beginPath();
    for (let i = 0; i < g.length; i += 2) {
      ctx.moveTo(g[i]! + r, g[i + 1]!);
      ctx.arc(g[i]!, g[i + 1]!, r, 0, Math.PI * 2);
    }
    ctx.fill();
  });

  // The sun, straight overhead.
  const x = mapX(sun.lon) * width;
  const y = mapY(sun.lat) * height;
  const halo = ctx.createRadialGradient(x, y, 0, x, y, width * 0.05);
  halo.addColorStop(0, 'rgb(255 197 107 / 0.55)');
  halo.addColorStop(1, 'rgb(255 197 107 / 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(x - width * 0.05, y - width * 0.05, width * 0.1, width * 0.1);
  ctx.fillStyle = dark ? '#ffc56b' : '#b45f06';
  ctx.beginPath();
  ctx.arc(x, y, Math.max(4, width * 0.006), 0, Math.PI * 2);
  ctx.fill();
}
