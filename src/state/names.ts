/** Display names for the customization options, shared by the Studio and the cinematic clock. */
import type { Accent, AlarmSound, Backdrop, ClockFont, ClockMotion, ClockStyle, Module, Soundscape } from './settings';

export const STYLE_NAMES: Record<ClockStyle, string> = { minimal: 'Minimal', neon: 'Neon', luxury: 'Luxury', retro: 'Pixel', modern: 'Modern type', orbit: 'Orbit' };
export const FONT_NAMES: Record<ClockFont, string> = { auto: 'Match the style', space: 'Space Grotesk', inter: 'Inter', outfit: 'Outfit' };
export const MOTION_NAMES: Record<ClockMotion, string> = { slide: 'Slide', fade: 'Fade', none: 'None' };
export const BACKDROP_NAMES: Record<Backdrop, string> = { sky: 'Living sky', aurora: 'Aurora', stars: 'Stars', plain: 'Plain' };
export const ACCENT_NAMES: Record<Accent, string> = { cyan: 'Cyan', violet: 'Violet', blue: 'Blue', mint: 'Mint', amber: 'Amber', rose: 'Rose' };
export const SOUND_NAMES: Record<AlarmSound, string> = { chime: 'Chime', bells: 'Bells', pulse: 'Pulse', digital: 'Digital', sunrise: 'Sunrise' };
export const SOUNDSCAPE_NAMES: Record<Soundscape, string> = { off: 'Silent', rain: 'Rain', ocean: 'Ocean', drone: 'Warm drone' };
export const MODULE_NAMES: Record<Module, string> = { next: 'Next up', weather: 'Weather and daylight', focus: 'Focus today', overlap: 'Overlap with your cities' };
