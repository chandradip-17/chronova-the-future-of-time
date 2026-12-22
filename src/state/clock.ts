import { useSyncExternalStore } from 'react';
import { MINUTE, SECOND } from '../core/time';
import { createStore, useStore } from './store';

/**
 * One aligned ticker per resolution, shared by every component. It re-reads the
 * system clock on each tick, so throttling can delay a frame but never cause drift.
 */
function createTicker(resolution: number) {
  const listeners = new Set<() => void>();
  let handle: ReturnType<typeof setTimeout> | undefined;
  const emit = () => listeners.forEach((l) => l());
  const schedule = () => {
    handle = setTimeout(() => {
      emit();
      schedule();
    }, resolution - (Date.now() % resolution) + 2);
  };
  const onVisible = () => {
    if (!document.hidden) emit();
  };
  return {
    subscribe(listener: () => void) {
      if (listeners.size === 0) {
        schedule();
        document.addEventListener('visibilitychange', onVisible);
      }
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          clearTimeout(handle);
          document.removeEventListener('visibilitychange', onVisible);
        }
      };
    },
    read: () => Math.floor(Date.now() / resolution) * resolution,
  };
}

const tickers = { second: createTicker(SECOND), minute: createTicker(MINUTE) };

/** Real time, updated on the second or the minute. */
export function useNow(resolution: 'second' | 'minute' = 'second'): number {
  const ticker = tickers[resolution];
  return useSyncExternalStore(ticker.subscribe, ticker.read);
}

/* ---------- time travel ---------- */

/** How far the whole interface is shifted from the present, in milliseconds. */
export const travelStore = createStore(0);
export const travelTo = (ts: number) => travelStore.set(Math.round((ts - Date.now()) / MINUTE) * MINUTE);
export const returnToNow = () => travelStore.set(0);

/** The moment being displayed: now, unless someone is travelling. */
export function useDisplayNow(resolution: 'second' | 'minute' = 'second'): number {
  return useNow(resolution) + useStore(travelStore);
}
