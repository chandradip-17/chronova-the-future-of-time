import { useCallback } from 'react';
import type { City } from '../core/cities';
import { formatTime } from '../core/time';
import { useCanvas } from '../hooks/useCanvas';
import { useDark, useReducedMotion } from '../hooks/useTheme';
import { drawGlobe, drawMap } from '../services/earth';
import { useSettings } from '../state/settings';
import { cx } from './ui';

const accentNow = () => getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#00e5ff';
const LABEL_FONT = '600 13px "Inter Variable", system-ui, sans-serif';

/** The curve of the Earth rising from the bottom edge, home near the top of it. */
export function HorizonGlobe({ ts, home, cities, className, cap = 0.42, spin = false, labels = true }: {
  ts: number; home: City; cities: City[]; className?: string;
  /** Visible height of the globe as a share of the canvas. */
  cap?: number; spin?: boolean; labels?: boolean;
}) {
  const dark = useDark();
  const { hour12, accent } = useSettings();
  const still = useReducedMotion();
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number, time: number) => {
      const portrait = w < h * 0.8;
      const radius = portrait ? Math.max(w * 0.92, h * 0.4) : Math.max(w * 0.56, h * 0.7);
      // Markers below `floor` would sit behind the timeline panel.
      const top = h * (1 - (portrait && labels ? Math.max(cap, 0.6) : cap));
      // Tilt the globe so home always sits just below the visible edge.
      const tilt = (Math.asin(1 - Math.min(0.5, 64 / radius)) * 180) / Math.PI;
      const markers = labels
        ? [home, ...cities.filter((c) => c.id !== home.id)].map((c) => ({
            lat: c.lat, lon: c.lon, home: c.id === home.id, label: `${c.name} ${formatTime(ts, c.zone, hour12)}`,
          }))
        : [];
      drawGlobe(ctx, w, h, {
        ts, dark, markers, radius, lat: home.lat - tilt, lon: home.lon + (spin && !still ? (time / 1000) * 1.2 : 0),
        cx: w / 2, cy: top + radius, floor: h - (w < 640 ? 365 : 290), accent: accentNow(), font: LABEL_FONT,
      });
    },
    // `accent` is read from the document, so it only needs to trigger a redraw.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ts, home, cities, dark, hour12, accent, cap, spin, still, labels],
  );
  const ref = useCanvas(draw, spin && !still);
  return <canvas ref={ref} aria-hidden className={cx('pointer-events-none size-full', className)} />;
}

export function MapCanvas({ ts, className }: { ts: number; className?: string }) {
  const dark = useDark();
  const minute = Math.floor(ts / 60_000);
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D, w: number, h: number) => drawMap(ctx, w, h, minute * 60_000, dark),
    [minute, dark],
  );
  return <canvas ref={useCanvas(draw)} aria-hidden className={cx('size-full', className)} />;
}

/** Stars with fixed positions, so they never jump between renders. */
export function Stars() {
  const draw = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 420; i++) {
      const x = random() * w;
      const y = random() * h;
      const m = random();
      ctx.fillStyle = m > 0.92 ? `rgb(255 214 160 / ${0.5 + m * 0.5})` : `rgb(214 228 255 / ${0.15 + m * 0.6})`;
      ctx.beginPath();
      ctx.arc(x, y, m > 0.96 ? 1.7 : 0.5 + m * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }, []);
  return <canvas ref={useCanvas(draw)} aria-hidden className="absolute inset-0 size-full" />;
}

export function Backdrop() {
  const { backdrop } = useSettings();
  const dark = useDark();
  return (
    <div aria-hidden className={cx('sky', backdrop === 'aurora' && 'sky-aurora')}>
      {backdrop === 'stars' && dark && <Stars />}
    </div>
  );
}
