import { Clapperboard, Globe2, Maximize, Minimize, Moon, Palette, Volume2, VolumeX, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ClockFace } from '../components/ClockFace';
import { Backdrop, HorizonGlobe } from '../components/Earth';
import { TimerControls } from '../components/TimerRing';
import { cx, IconButton } from '../components/ui';
import { formatCountdown, formatDate } from '../core/time';
import { remainingAt } from '../core/timer';
import { go } from '../hooks/useRoute';
import { useWakeLock } from '../hooks/useWakeLock';
import { playSoundscape } from '../services/audio';
import { useDisplayNow } from '../state/clock';
import { timerStore } from '../state/data';
import { BACKDROP_NAMES, SOUNDSCAPE_NAMES, STYLE_NAMES } from '../state/names';
import { useHome } from '../state/places';
import { BACKDROPS, CLOCK_STYLES, settingsStore, SOUNDSCAPES, updateSettings, useSettings } from '../state/settings';
import { createStore, reviveObject, useStore } from '../state/store';

const cinemaStore = createStore({ earth: true, ambient: false }, { key: 'cinema', revive: reviveObject });
const NO_CITIES: never[] = [];
const after = <T,>(list: readonly T[], current: T) => list[(list.indexOf(current) + 1) % list.length]!;

const nextStyle = () => updateSettings({ clockStyle: after(CLOCK_STYLES, settingsStore.get().clockStyle) });
const nextBackdrop = () => updateSettings({ backdrop: after(BACKDROPS, settingsStore.get().backdrop) });
const nextSound = () => updateSettings({ soundscape: after(SOUNDSCAPES, settingsStore.get().soundscape) });
const toggleEarth = () => cinemaStore.set((c) => ({ ...c, earth: !c.earth }));
const toggleAmbient = () => cinemaStore.set((c) => ({ ...c, ambient: !c.ambient }));
const toggleFullscreen = () => {
  // Rejected when the browser or an embedding page forbids it; the clock already fills the window.
  void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.())?.catch(() => {});
};
const leave = () => {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
  go('/');
};

/** True after a few seconds without input, so only the clock is left on screen. */
function useIdle(ms: number) {
  const [idle, setIdle] = useState(false);
  useEffect(() => {
    let handle = setTimeout(() => setIdle(true), ms);
    const wake = () => {
      setIdle(false);
      clearTimeout(handle);
      handle = setTimeout(() => setIdle(true), ms);
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'focusin'] as const;
    events.forEach((e) => window.addEventListener(e, wake));
    return () => {
      clearTimeout(handle);
      events.forEach((e) => window.removeEventListener(e, wake));
    };
  }, [ms]);
  return idle;
}

export default function Cinema() {
  const s = useSettings();
  const { earth, ambient } = useStore(cinemaStore);
  const now = useDisplayNow('second');
  const minute = Math.floor(now / 60_000) * 60_000;
  const home = useHome();
  const timer = useStore(timerStore);
  const wake = useWakeLock(true);
  const idle = useIdle(3500);
  const [full, setFull] = useState(!!document.fullscreenElement);
  const [said, setSaid] = useState('');
  const main = useRef<HTMLElement>(null);
  const timing = timer.status !== 'idle' && timer.status !== 'done';

  useEffect(() => playSoundscape(s.soundscape, s.volume), [s.soundscape, s.volume]);
  useEffect(() => main.current?.focus({ preventScroll: true }), []);
  useEffect(() => {
    const onChange = () => setFull(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);

  const run = useCallback((action: () => void) => {
    action();
    const c = settingsStore.get();
    setSaid(`${STYLE_NAMES[c.clockStyle]} clock, ${BACKDROP_NAMES[c.backdrop]} background, sound ${SOUNDSCAPE_NAMES[c.soundscape]}`);
  }, []);

  useEffect(() => {
    const keys: Record<string, () => void> = { f: toggleFullscreen, c: nextStyle, b: nextBackdrop, s: nextSound, e: toggleEarth, a: toggleAmbient };
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || document.querySelector('dialog[open]')) return;
      if (e.key === 'Escape') return leave();
      const action = s.shortcuts && keys[e.key.toLowerCase()];
      if (action) run(action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s.shortcuts, run]);

  const seconds = s.showSeconds && !ambient;
  const tall = s.clockStyle === 'orbit' || s.clockStyle === 'modern';
  const size = tall ? 'min(38vw, 29svh)' : `min(${seconds ? 20 : 25}vw, 46svh)`;
  const hint = (name: string, key: string) => (s.shortcuts ? `${name} (${key})` : name);
  const pressed = (on: boolean) => ({ 'aria-pressed': on, className: on ? 'text-accent' : undefined });

  return (
    <main ref={main} tabIndex={-1} className={cx('relative grid h-dvh place-items-center overflow-clip outline-none', idle && 'cursor-none')}>
      <h1 className="sr-only">Cinematic clock</h1>
      <Backdrop />
      {earth && <HorizonGlobe ts={minute} home={home} cities={NO_CITIES} spin labels={false} cap={tall ? 0.16 : 0.3} className="absolute inset-0" />}
      <div className={cx('relative grid justify-items-center px-4 pb-[12svh] text-center transition-opacity duration-1000', ambient && 'drift opacity-60')}>
        <ClockFace ts={now} zone={home.zone} style={s.clockStyle} font={s.clockFont} animation={s.clockMotion} hour12={s.hour12} seconds={seconds} millis={s.showMillis && !ambient} size={size} />
        {s.showDate && <p className="mt-[3svh] font-display text-[clamp(1.1rem,2.6vw,2.4rem)] font-medium">{formatDate(now, home.zone)}</p>}
        {timing && (
          <div className="mt-[4svh] grid justify-items-center gap-3">
            <p className="text-on-sky">
              {timer.title || timer.phases[timer.index]!.label}{' '}
              <span role="timer" className="tabular ml-1 font-display text-2xl font-semibold text-text">{formatCountdown(remainingAt(timer, Date.now()))}</span>
            </p>
            <div className={cx('flex items-center gap-1 transition-opacity duration-300', idle && 'opacity-0')}><TimerControls /></div>
          </div>
        )}
      </div>
      <div className={cx('absolute inset-x-0 bottom-[max(1.25rem,env(safe-area-inset-bottom))] flex justify-center px-3 transition-opacity duration-300', idle && 'opacity-0')}>
        <div role="toolbar" aria-label="Cinematic clock controls" className="glass flex flex-wrap items-center justify-center gap-1 rounded-2xl p-1.5">
          <IconButton label={hint('Next clock style', 'C')} onClick={() => run(nextStyle)}><Clapperboard size={19} aria-hidden /></IconButton>
          <IconButton label={hint('Next background', 'B')} onClick={() => run(nextBackdrop)}><Palette size={19} aria-hidden /></IconButton>
          <IconButton label={hint('Show the Earth', 'E')} onClick={toggleEarth} {...pressed(earth)}><Globe2 size={19} aria-hidden /></IconButton>
          <IconButton label={hint(`Soundscape: ${SOUNDSCAPE_NAMES[s.soundscape]}`, 'S')} onClick={() => run(nextSound)}>{s.soundscape === 'off' ? <VolumeX size={19} aria-hidden /> : <Volume2 size={19} aria-hidden />}</IconButton>
          <IconButton label={hint('Ambient mode', 'A')} onClick={toggleAmbient} {...pressed(ambient)}><Moon size={19} aria-hidden /></IconButton>
          {document.fullscreenEnabled && <IconButton label={hint(full ? 'Leave full screen' : 'Full screen', 'F')} onClick={toggleFullscreen}>{full ? <Minimize size={19} aria-hidden /> : <Maximize size={19} aria-hidden />}</IconButton>}
          <IconButton label="Close the cinematic clock (Escape)" onClick={leave}><X size={20} aria-hidden /></IconButton>
          <p className="px-3 text-sm text-muted max-sm:basis-full max-sm:pb-1 max-sm:text-center">{wake === 'held' ? 'Screen stays on' : 'Your screen may turn off'}</p>
        </div>
      </div>
      <p role="status" className="sr-only">{said}</p>
    </main>
  );
}
