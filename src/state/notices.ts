import { createStore, isRecord, uid } from './store';

export interface Notice {
  id: string;
  title: string;
  detail?: string;
  tone: 'info' | 'good' | 'warn';
}

export const noticesStore = createStore<Notice[]>([]);

export function notice(title: string, detail?: string, tone: Notice['tone'] = 'info', ttl = 7000) {
  const id = uid();
  noticesStore.set((list) => [...list.slice(-3), { id, title, detail, tone }]);
  if (ttl) setTimeout(() => dismissNotice(id), ttl);
}
export const dismissNotice = (id: string) => noticesStore.set((list) => list.filter((n) => n.id !== id));

/** The alarm on screen right now. Persisted so every open tab shows and can silence it. */
export interface Ringing {
  alarmId: string;
  label: string;
  at: number;
  sound: string;
  snoozeMin: number;
}
export const ringingStore = createStore<Ringing | null>(null, {
  key: 'ringing',
  revive: (raw) => (isRecord(raw) && typeof raw.at === 'number' && Date.now() - raw.at < 10 * 60_000 ? (raw as unknown as Ringing) : null),
});
