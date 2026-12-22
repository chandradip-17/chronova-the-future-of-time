import { useSyncExternalStore } from 'react';

export interface Store<T> {
  get(): T;
  set(next: T | ((current: T) => T)): void;
  reset(): void;
  subscribe(listener: () => void): () => void;
}

const PREFIX = 'chronova:';
const persisted = new Map<string, Store<unknown>>();

/**
 * A small external store. With a `key` it survives reloads and stays in step
 * across tabs. `revive` receives untrusted JSON and must return a valid value.
 */
export function createStore<T>(initial: T, options?: { key: string; revive: (raw: unknown, initial: T) => T }): Store<T> {
  const listeners = new Set<() => void>();
  const storageKey = options && PREFIX + options.key;

  const read = (json: string | null): T => {
    if (!options || json === null) return initial;
    try {
      return options.revive(JSON.parse(json), initial);
    } catch {
      return initial;
    }
  };
  const load = () => {
    try {
      return read(storageKey ? localStorage.getItem(storageKey) : null);
    } catch {
      return initial; // storage blocked: run in memory
    }
  };

  let value = load();
  const emit = () => listeners.forEach((l) => l());

  const store: Store<T> = {
    get: () => value,
    set(next) {
      const resolved = typeof next === 'function' ? (next as (c: T) => T)(value) : next;
      if (Object.is(resolved, value)) return;
      value = resolved;
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(value));
        } catch {
          // Quota or privacy mode: the session keeps working, only persistence is lost.
        }
      }
      emit();
    },
    reset: () => store.set(initial),
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };

  if (storageKey) {
    persisted.set(options.key, store as Store<unknown>);
    window.addEventListener('storage', (e) => {
      if (e.key !== storageKey && e.key !== null) return;
      value = e.key === null ? initial : read(e.newValue);
      emit();
    });
  }
  return store;
}

export function useStore<T>(store: Store<T>): T;
export function useStore<T, S>(store: Store<T>, select: (value: T) => S): S;
export function useStore<T, S>(store: Store<T>, select?: (value: T) => S): T | S {
  return useSyncExternalStore(store.subscribe, () => (select ? select(store.get()) : store.get()));
}

export function resetEverything() {
  for (const store of persisted.values()) store.reset();
}

export function exportEverything(): Record<string, unknown> {
  return Object.fromEntries([...persisted].map(([key, store]) => [key, store.get()]));
}

/** Writes a backup to storage. The page must reload so every store validates it on the way in. */
export function restoreBackup(raw: unknown): number {
  const data = isRecord(raw) && isRecord(raw.data) ? raw.data : {};
  const keys = [...persisted.keys()].filter((k) => k in data);
  for (const k of keys) localStorage.setItem(PREFIX + k, JSON.stringify(data[k]));
  return keys.length;
}

/* ---------- revival helpers ---------- */

export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Keeps stored fields whose type still matches the default, and fills in the rest. */
export function reviveObject<T extends object>(raw: unknown, initial: T): T {
  if (!isRecord(raw)) return initial;
  const out = { ...initial } as Record<string, unknown>;
  for (const [key, fallback] of Object.entries(initial)) {
    const v = raw[key];
    if (typeof v === typeof fallback && Array.isArray(v) === Array.isArray(fallback) && v !== null) out[key] = v;
  }
  return out as T;
}

export const reviveList = <T,>(valid: (v: Record<string, unknown>) => boolean) => (raw: unknown, initial: T[]): T[] =>
  Array.isArray(raw) ? (raw.filter((v) => isRecord(v) && valid(v)) as T[]) : initial;

export const uid = () => crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
