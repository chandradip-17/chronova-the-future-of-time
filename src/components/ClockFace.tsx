import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, type CSSProperties } from 'react';
import { clockText, formatDate, wallTime } from '../core/time';
import { useReducedMotion } from '../hooks/useTheme';
import { travelStore } from '../state/clock';
import type { ClockFont, ClockMotion, ClockStyle } from '../state/settings';
import { useStore } from '../state/store';
import { cx } from './ui';

const FONTS: Record<ClockFont, string | undefined> = {
  auto: undefined, space: 'var(--font-display)', inter: 'var(--font-body)', outfit: 'var(--font-outfit)',
};

export interface ClockFaceProps {
  ts: number;
  zone: string;
  style: ClockStyle;
  font?: ClockFont;
  animation?: ClockMotion;
  hour12: boolean;
  seconds: boolean;
  millis?: boolean;
  /** Leaves out AM or PM, which is unreadable in small previews. */
  hidePeriod?: boolean;
  /** CSS font-size of the digits. */
  size: string;
}

function Digits({ value, animation, className }: { value: string; animation: ClockMotion; className?: string }) {
  return (
    <span className={className}>
      {[...value].map((ch, i) => (
        <span className="digit" key={value.length - i}>
          {animation === 'none' ? <span>{ch}</span> : (
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span
                key={ch}
                initial={animation === 'slide' ? { y: '-0.28em', opacity: 0 } : { opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                exit={animation === 'slide' ? { y: '0.28em', opacity: 0 } : { opacity: 0 }}
                transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
              >
                {ch}
              </motion.span>
            </AnimatePresence>
          )}
        </span>
      ))}
    </span>
  );
}

/** Written straight to the DOM each frame, so React does not render 60 times a second. */
function Millis() {
  const ref = useRef<HTMLSpanElement>(null);
  const travel = useStore(travelStore);
  useEffect(() => {
    let frame = 0;
    const paint = () => {
      if (ref.current) ref.current.textContent = String((((Date.now() + travel) % 1000) + 1000) % 1000).padStart(3, '0');
      frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [travel]);
  return <span ref={ref} className="tabular inline-block w-[1.9em] text-left" />;
}

export function ClockFace({ ts, zone, style, font = 'auto', animation = 'slide', hour12, seconds, millis, hidePeriod, size }: ClockFaceProps) {
  const reduced = useReducedMotion();
  const motionKind = reduced ? 'none' : animation;
  const full = clockText(ts, zone, hour12);
  const t = hidePeriod ? { ...full, period: '' } : full;
  const spoken = `${t.hour}:${t.minute}${t.period && ` ${t.period}`}, ${formatDate(ts, zone)}`;
  const vars = { fontSize: size, '--clock-font': FONTS[font] } as CSSProperties;
  const digits = (value: string, className?: string) => <Digits value={value} animation={motionKind} className={className} />;

  let face;
  if (style === 'modern') {
    face = (
      <span className="face-modern inline-grid text-left leading-[0.84]" style={{ fontSize: '1.02em' }}>
        <span className="flex items-end">
          {digits(t.hour.padStart(2, hour12 ? '\u2007' : '0'))}
          {t.period && <span className="mb-[0.5em] ml-[0.5em] text-[0.2em] font-semibold tracking-normal">{t.period}</span>}
        </span>
        <span className="flex items-end">
          {digits(t.minute, 'thin')}
          {seconds && (
            <span className="mb-[0.32em] ml-[0.4em] text-[0.24em] font-semibold tracking-normal text-accent">
              {digits(t.second)}{millis && <span className="ml-[0.3em] text-[0.7em]"><Millis /></span>}
            </span>
          )}
        </span>
      </span>
    );
  } else if (style === 'orbit') {
    face = <Orbit ts={ts} zone={zone} seconds={seconds} millis={millis} hour={t.hour} minute={t.minute} second={t.second} period={t.period} />;
  } else {
    face = (
      <span className={cx(`face-${style}`, 'inline-flex items-baseline')}>
        {digits(t.hour)}
        <span className="colon">:</span>
        {digits(t.minute)}
        {seconds && (
          <span className="flex items-baseline text-[0.42em] opacity-90">
            <span className="colon">:</span>{digits(t.second)}
          </span>
        )}
        {(t.period || millis) && (
          <span className="ml-[0.6em] inline-grid gap-[0.35em] self-center text-left text-[0.15em] leading-none tracking-normal">
            {t.period && <span>{t.period}</span>}
            {millis && <Millis />}
          </span>
        )}
      </span>
    );
  }

  return (
    <time dateTime={new Date(ts).toISOString()} className="clock block" style={vars} data-testid="clock">
      <span className="sr-only">{spoken}</span>
      <span aria-hidden>{face}</span>
    </time>
  );
}

/** Digital reading inside analog rings: hour, minute and second as arcs. */
function Orbit({ ts, zone, seconds, millis, hour, minute, second, period }: {
  ts: number; zone: string; seconds: boolean; millis?: boolean; hour: string; minute: string; second: string; period: string;
}) {
  const w = wallTime(ts, zone);
  const hourTurn = ((w.hour % 12) + w.minute / 60) / 12;
  const minuteTurn = (w.minute + w.second / 60) / 60;
  const ring = (r: number, turn: number, color: string, width: number) => {
    const length = 2 * Math.PI * r;
    return (
      <>
        <circle cx="100" cy="100" r={r} fill="none" stroke="var(--line)" strokeWidth={width} />
        <circle cx="100" cy="100" r={r} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round"
          strokeDasharray={`${turn * length} ${length}`} transform="rotate(-90 100 100)" />
      </>
    );
  };
  return (
    <span className="relative inline-grid size-[1.95em] place-items-center">
      <svg viewBox="0 0 200 200" className="absolute inset-0 size-full">
        {Array.from({ length: 60 }, (_, i) => (
          <line key={i} x1="100" y1="3" x2="100" y2={i % 5 ? 6 : 10} stroke="currentColor" strokeWidth={i % 5 ? 0.7 : 1.6}
            opacity={i % 5 ? 0.45 : 0.9} transform={`rotate(${i * 6} 100 100)`} />
        ))}
        {ring(84, minuteTurn, 'var(--accent)', 3.5)}
        {ring(76, hourTurn, 'var(--day)', 3.5)}
        {seconds && <circle cx="100" cy="16" r="4.2" fill="currentColor" transform={`rotate(${w.second * 6} 100 100)`} />}
      </svg>
      <span className="grid justify-items-center text-[0.4em]" style={{ fontFamily: 'var(--clock-font, var(--font-display))' }}>
        <span className="font-medium">{hour}:{minute}</span>
        <span className="mt-[0.5em] flex gap-[0.5em] text-[0.36em]">
          {seconds && <span className="tabular">{second}</span>}
          {millis && <Millis />}
          {period && <span>{period}</span>}
        </span>
      </span>
    </span>
  );
}
