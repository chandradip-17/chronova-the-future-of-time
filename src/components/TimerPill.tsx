import { formatCountdown } from '../core/time';
import { remainingAt } from '../core/timer';
import { useRoute } from '../hooks/useRoute';
import { useNow } from '../state/clock';
import { timerStore } from '../state/data';
import { useStore } from '../state/store';

/** The running timer, visible from every page. */
export function TimerPill() {
  const timer = useStore(timerStore);
  const route = useRoute();
  useNow();
  if (timer.status === 'idle' || timer.status === 'done' || route === '/time' || route === '/focus') return null;
  const phase = timer.phases[timer.index]!;
  const kind = phase.kind === 'focus' || phase.kind === 'break' ? '#/focus' : '#/time?tab=timer';
  return (
    <a href={kind} className="flex min-h-11 items-center gap-2 rounded-xl border border-line bg-raised px-3 text-sm hover:bg-raised-hover">
      <span className="max-w-28 truncate text-muted max-xl:sr-only">{timer.status === 'paused' ? 'Paused' : phase.label}</span>
      <span className="tabular font-semibold">{formatCountdown(remainingAt(timer, Date.now()))}</span>
    </a>
  );
}
