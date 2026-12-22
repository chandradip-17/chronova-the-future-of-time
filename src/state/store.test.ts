import { describe, expect, it, vi } from 'vitest';
import { alarmsStore } from './data';
import { DEFAULT_SETTINGS, reviveSettings, settingsStore, updateSettings } from './settings';
import { createStore, exportEverything, resetEverything, restoreBackup, reviveList } from './store';

describe('stores', () => {
  it('persists changes and reads them back', () => {
    const make = () => createStore(1, { key: 'test-number', revive: (raw, d) => (typeof raw === 'number' ? raw : d) });
    make().set(5);
    expect(make().get()).toBe(5);
  });
  it('falls back to the default for broken or foreign data', () => {
    localStorage.setItem('chronova:test-broken', '{oops');
    expect(createStore(7, { key: 'test-broken', revive: (r) => r as number }).get()).toBe(7);
  });
  it('drops only the invalid entries of a list', () => {
    expect(reviveList<{ id: string }>((v) => typeof v.id === 'string')([{ id: 'a' }, null, 4, { id: 2 }], [])).toEqual([{ id: 'a' }]);
  });
  it('follows changes made in another tab', () => {
    const heard = vi.fn();
    const stop = settingsStore.subscribe(heard);
    window.dispatchEvent(new StorageEvent('storage', { key: 'chronova:settings', newValue: JSON.stringify({ accent: 'rose' }) }));
    expect(heard).toHaveBeenCalled();
    expect(settingsStore.get().accent).toBe('rose');
    stop();
  });
  it('keeps working when storage is full', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    updateSettings({ accent: 'mint' });
    expect(settingsStore.get().accent).toBe('mint');
    spy.mockRestore();
  });
});

describe('settings', () => {
  it('clamps numbers and rejects unknown choices', () => {
    const s = reviveSettings({ clockSize: 9000, accent: 'beige', theme: 'light', modules: ['focus', 'focus', 'nope'], volume: 'loud' }, DEFAULT_SETTINGS);
    expect(s).toMatchObject({ clockSize: 130, accent: 'cyan', theme: 'light', modules: ['focus'], volume: 70 });
  });
  it('exports, restores and resets everything', () => {
    updateSettings({ accent: 'amber' });
    const backup = JSON.parse(JSON.stringify({ data: exportEverything() }));
    resetEverything();
    expect(settingsStore.get().accent).toBe('cyan');
    expect(restoreBackup(backup)).toBeGreaterThan(5);
    expect(JSON.parse(localStorage.getItem('chronova:settings')!).accent).toBe('amber');
    expect(restoreBackup({ hello: 1 })).toBe(0);
    expect(restoreBackup(null)).toBe(0);
    alarmsStore.reset();
  });
});
