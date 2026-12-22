import { useEffect, useState } from 'react';

export type WakeState = 'unsupported' | 'released' | 'held';

/** Keeps the screen on while mounted. The browser drops the lock when the tab is hidden, so it is asked for again on return. */
export function useWakeLock(wanted: boolean): WakeState {
  const supported = 'wakeLock' in navigator;
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (!wanted || !supported) return;
    let lock: WakeLockSentinel | null = null;
    let stopped = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || (lock && !lock.released)) return;
      try {
        const next = await navigator.wakeLock.request('screen');
        if (stopped) return void next.release();
        lock = next;
        setHeld(true);
        next.addEventListener('release', () => setHeld(false));
      } catch {
        setHeld(false); // battery saver or policy
      }
    };
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      stopped = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release();
    };
  }, [wanted, supported]);
  return supported ? (held ? 'held' : 'released') : 'unsupported';
}
