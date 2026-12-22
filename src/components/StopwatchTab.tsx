import { Flag, Pause, Play, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { formatStopwatch } from '../core/time';
import { monotonicNow, stopwatchElapsed, stopwatchStore } from '../state/data';
import { useStore } from '../state/store';
import { Button, Panel } from './ui';

const show = (ms: number) => {
  const { main, fraction } = formatStopwatch(ms);
  return `${main}.${fraction}`;
};

export function StopwatchTab() {
  const s = useStore(stopwatchStore);
  const main = useRef<HTMLSpanElement>(null);
  const fraction = useRef<HTMLSpanElement>(null);
  const started = s.running || s.accumulated > 0;

  useEffect(() => {
    let frame = 0;
    const paint = () => {
      const text = formatStopwatch(stopwatchElapsed(s));
      if (main.current) main.current.textContent = text.main;
      if (fraction.current) fraction.current.textContent = `.${text.fraction}`;
      if (s.running) frame = requestAnimationFrame(paint);
    };
    paint();
    return () => cancelAnimationFrame(frame);
  }, [s]);

  const toggle = () => stopwatchStore.set((c) => (c.running
    ? { ...c, running: false, accumulated: stopwatchElapsed(c) }
    : { ...c, running: true, startedAt: monotonicNow() }));
  const lap = () => stopwatchStore.set((c) => ({ ...c, laps: [...c.laps, stopwatchElapsed(c)] }));

  const laps = s.laps.map((total, i) => ({ number: i + 1, total, ms: total - (s.laps[i - 1] ?? 0) }));
  const times = laps.map((l) => l.ms);
  const best = Math.min(...times);
  const slowest = Math.max(...times);
  const compare = laps.length > 1 && best !== slowest;

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel>
        <div className="grid min-h-72 place-content-center justify-items-center gap-8 py-6">
          <p role="timer" aria-label="Stopwatch" data-testid="stopwatch" className="tabular font-display font-semibold leading-none tracking-tight">
            <span ref={main} className="text-[clamp(3.4rem,15vw,6.5rem)]">00:00</span>
            <span ref={fraction} className="inline-block w-[4ch] text-left text-[clamp(1.6rem,6vw,2.6rem)] text-muted">.000</span>
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Button disabled={!started} onClick={() => stopwatchStore.reset()}><RotateCcw size={18} aria-hidden />Reset</Button>
            <Button look="primary" className="min-w-32" onClick={toggle}>
              {s.running ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}{s.running ? 'Pause' : started ? 'Resume' : 'Start'}
            </Button>
            <Button disabled={!s.running} onClick={lap}><Flag size={18} aria-hidden />Lap</Button>
          </div>
        </div>
      </Panel>
      <Panel title="Laps">
        {laps.length === 0 ? <p className="text-muted">Press Lap while the stopwatch runs. The bars compare each lap with your slowest.</p> : (
          <div className="max-h-96 overflow-y-auto pr-1" tabIndex={0} role="region" aria-label="Lap table">
            <table className="tabular w-full text-sm">
              <thead className="text-left text-muted">
                <tr><th className="pb-2 font-medium">Lap</th><th className="w-1/3 pb-2 font-medium">Compared</th><th className="pb-2 text-right font-medium">Time</th><th className="pb-2 text-right font-medium">Total</th></tr>
              </thead>
              <tbody>
                {[...laps].reverse().map((l) => {
                  const tag = compare && l.ms === best ? 'Best' : compare && l.ms === slowest ? 'Slowest' : '';
                  return (
                    <tr key={l.number} className="border-t border-line">
                      <td className="py-2.5 pr-3">{l.number}{tag && <span className={tag === 'Best' ? 'ml-2 font-semibold text-good' : 'ml-2 font-semibold text-warn'}>{tag}</span>}</td>
                      <td className="pr-3"><span className="block h-2 origin-left rounded-full bg-accent" style={{ transform: `scaleX(${l.ms / slowest})` }} /></td>
                      <td className="text-right font-semibold">{show(l.ms)}</td>
                      <td className="text-right text-muted">{show(l.total)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
