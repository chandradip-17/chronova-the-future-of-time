import { Pause, Play, SkipForward, Square } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { formatCountdown } from '../core/time';
import { remainingAt } from '../core/timer';
import { pauseTimer, resumeTimer, skipPhase, stopTimer } from '../services/engine';
import { useNow } from '../state/clock';
import { timerStore } from '../state/data';
import { useStore } from '../state/store';
import { Button, cx, IconButton } from './ui';

const R = 92;
const LENGTH = 2 * Math.PI * R;

/** Circular countdown. The arc is moved per frame, the text once a second. */
export function TimerRing({ idleLabel, idleMs, className, children }: { idleLabel: string; idleMs: number; className?: string; children?: ReactNode }) {
  const timer = useStore(timerStore);
  const arc = useRef<SVGCircleElement>(null);
  useNow();
  const active = timer.status !== 'idle' && timer.status !== 'done';
  const phase = active ? timer.phases[timer.index]! : null;
  const total = phase?.ms ?? idleMs;
  const remaining = active ? remainingAt(timer, Date.now()) : idleMs;
  const resting = phase?.kind === 'break' || phase?.kind === 'rest';

  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const left = active ? remainingAt(timer, Date.now()) / total : 1;
      arc.current?.setAttribute('stroke-dashoffset', String(LENGTH * (1 - left)));
      if (timer.status === 'running') frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [timer, active, total]);

  const text = formatCountdown(remaining);
  return (
    <div className={cx('relative mx-auto grid aspect-square w-full max-w-[25rem] place-items-center', className)}>
      <svg viewBox="0 0 200 200" aria-hidden className="pointer-events-none absolute inset-0 size-full">
        <circle cx="100" cy="100" r={R} fill="none" stroke="var(--raised-hover)" strokeWidth="6" />
        <circle ref={arc} cx="100" cy="100" r={R} fill="none" stroke={resting ? 'var(--good)' : 'var(--accent)'} strokeWidth="6" strokeLinecap="round" strokeDasharray={LENGTH} transform="rotate(-90 100 100)" />
      </svg>
      <div className="relative grid justify-items-center gap-1 text-center">
        <p className="font-medium text-muted">{phase?.label ?? idleLabel}{timer.status === 'paused' && ', paused'}</p>
        <p role="timer" aria-label={`${phase?.label ?? idleLabel}: ${text} left`} data-testid="countdown" className={cx('tabular font-display font-semibold leading-none tracking-tight', text.length > 5 ? 'text-[clamp(2.6rem,11vw,4.4rem)]' : 'text-[clamp(3.6rem,17vw,6rem)]')}>{text}</p>
        {active && timer.title && <p className="max-w-[14rem] truncate text-sm text-muted">{timer.title}</p>}
        <div className="mt-3 flex items-center gap-1">
          {active ? <TimerControls /> : children}
        </div>
      </div>
    </div>
  );
}

export function TimerControls() {
  const timer = useStore(timerStore);
  const running = timer.status === 'running';
  return (
    <>
      <IconButton label="Stop the timer" onClick={stopTimer}><Square size={18} aria-hidden /></IconButton>
      <Button look="primary" className="min-w-28" onClick={running ? pauseTimer : resumeTimer}>
        {running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
        {running ? 'Pause' : timer.status === 'ready' ? 'Start' : 'Resume'}
      </Button>
      <IconButton label="Skip to the next phase" disabled={timer.phases.length < 2} onClick={skipPhase}><SkipForward size={18} aria-hidden /></IconButton>
    </>
  );
}
