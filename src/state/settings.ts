import { createStore, reviveObject, useStore } from './store';

export const CLOCK_STYLES = ['minimal', 'neon', 'luxury', 'retro', 'modern', 'orbit'] as const;
export const CLOCK_FONTS = ['auto', 'space', 'inter', 'outfit'] as const;
export const CLOCK_MOTIONS = ['slide', 'fade', 'none'] as const;
export const BACKDROPS = ['sky', 'aurora', 'stars', 'plain'] as const;
export const ACCENTS = ['cyan', 'violet', 'blue', 'mint', 'amber', 'rose'] as const;
export const ALARM_SOUNDS = ['chime', 'bells', 'pulse', 'digital', 'sunrise'] as const;
export const SOUNDSCAPES = ['off', 'rain', 'ocean', 'drone'] as const;
export const MODULES = ['next', 'weather', 'focus', 'overlap'] as const;

export type ClockStyle = (typeof CLOCK_STYLES)[number];
export type ClockFont = (typeof CLOCK_FONTS)[number];
export type ClockMotion = (typeof CLOCK_MOTIONS)[number];
export type Backdrop = (typeof BACKDROPS)[number];
export type Accent = (typeof ACCENTS)[number];
export type AlarmSound = (typeof ALARM_SOUNDS)[number];
export type Soundscape = (typeof SOUNDSCAPES)[number];
export type Module = (typeof MODULES)[number];

export interface Settings {
  theme: 'dark' | 'light' | 'system';
  accent: Accent;
  clockStyle: ClockStyle;
  clockFont: ClockFont;
  clockMotion: ClockMotion;
  /** Percent of the default size. */
  clockSize: number;
  backdrop: Backdrop;
  hour12: boolean;
  showSeconds: boolean;
  showMillis: boolean;
  showDate: boolean;
  fahrenheit: boolean;
  /** 0-100 */
  volume: number;
  alarmSound: AlarmSound;
  soundscape: Soundscape;
  /** Dashboard modules, in order. */
  modules: Module[];
  focusMin: number;
  breakMin: number;
  autoAdvance: boolean;
  goalMin: number;
  /** Single-key shortcuts in the cinematic clock. */
  shortcuts: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  theme: 'dark',
  accent: 'cyan',
  clockStyle: 'minimal',
  clockFont: 'auto',
  clockMotion: 'slide',
  clockSize: 100,
  backdrop: 'sky',
  hour12: false,
  showSeconds: true,
  showMillis: false,
  showDate: true,
  fahrenheit: false,
  volume: 70,
  alarmSound: 'chime',
  soundscape: 'off',
  modules: ['next', 'overlap', 'weather', 'focus'],
  focusMin: 25,
  breakMin: 5,
  autoAdvance: true,
  goalMin: 120,
  shortcuts: true,
};

const oneOf = <T extends string>(options: readonly T[], v: T, fallback: T) => (options.includes(v) ? v : fallback);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function reviveSettings(raw: unknown, d: Settings): Settings {
  const s = reviveObject(raw, d);
  return {
    ...s,
    theme: oneOf(['dark', 'light', 'system'], s.theme, d.theme),
    accent: oneOf(ACCENTS, s.accent, d.accent),
    clockStyle: oneOf(CLOCK_STYLES, s.clockStyle, d.clockStyle),
    clockFont: oneOf(CLOCK_FONTS, s.clockFont, d.clockFont),
    clockMotion: oneOf(CLOCK_MOTIONS, s.clockMotion, d.clockMotion),
    backdrop: oneOf(BACKDROPS, s.backdrop, d.backdrop),
    alarmSound: oneOf(ALARM_SOUNDS, s.alarmSound, d.alarmSound),
    soundscape: oneOf(SOUNDSCAPES, s.soundscape, d.soundscape),
    clockSize: clamp(s.clockSize, 60, 130),
    volume: clamp(s.volume, 0, 100),
    focusMin: clamp(s.focusMin, 5, 180),
    breakMin: clamp(s.breakMin, 1, 60),
    goalMin: clamp(s.goalMin, 15, 720),
    modules: [...new Set(s.modules)].filter((m) => MODULES.includes(m)),
  };
}

/** 12-hour clocks for people whose locale uses them. */
const prefers12h = () => {
  try {
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
  } catch {
    return false;
  }
};

export const settingsStore = createStore<Settings>(
  { ...DEFAULT_SETTINGS, hour12: prefers12h() },
  { key: 'settings', revive: reviveSettings },
);

export const useSettings = () => useStore(settingsStore);
export const updateSettings = (patch: Partial<Settings>) => settingsStore.set((s) => ({ ...s, ...patch }));
