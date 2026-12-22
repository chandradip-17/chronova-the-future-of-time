/** All sound is synthesised with Web Audio, so there are no files to download. */
import type { AlarmSound, Soundscape } from '../state/settings';

let context: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof AudioContext === 'undefined') return null;
  context ??= new AudioContext();
  if (context.state === 'suspended') void context.resume().catch(() => {});
  return context;
}

/** Browsers only allow sound after a gesture; the first one unlocks it. */
export function unlockAudioOnGesture() {
  const unlock = () => audio();
  window.addEventListener('pointerdown', unlock, { once: true });
  window.addEventListener('keydown', unlock, { once: true });
}

export const audioBlocked = () => context === null || context.state !== 'running';

interface Note {
  at: number;
  freq: number;
  length: number;
  type?: OscillatorType;
  gain?: number;
}

const PATTERNS: Record<AlarmSound, { notes: Note[]; every: number }> = {
  chime: { every: 2.4, notes: [523.25, 659.25, 783.99, 1046.5].map((freq, i) => ({ at: i * 0.22, freq, length: 1.4 })) },
  bells: { every: 2, notes: [0, 1].flatMap((i) => [880, 1318.5, 2217].map((freq, h) => ({ at: i * 0.7, freq, length: 1.2, gain: 1 / (h + 1.5) }))) },
  pulse: { every: 1.6, notes: [0, 0.25, 0.5].map((at) => ({ at, freq: 440, length: 0.18, type: 'triangle' as const })) },
  digital: { every: 1.2, notes: [0, 0.14, 0.28, 0.42].map((at) => ({ at, freq: 1760, length: 0.08, type: 'square' as const, gain: 0.35 })) },
  sunrise: { every: 6, notes: [261.63, 329.63, 392, 493.88, 587.33].map((freq, i) => ({ at: i * 0.9, freq, length: 3, gain: 0.7 })) },
};

function playPattern(ctx: AudioContext, out: AudioNode, notes: Note[]) {
  for (const n of notes) {
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const t = ctx.currentTime + n.at + 0.02;
    osc.type = n.type ?? 'sine';
    osc.frequency.value = n.freq;
    env.gain.setValueAtTime(0, t);
    env.gain.linearRampToValueAtTime(0.3 * (n.gain ?? 1), t + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, t + n.length);
    osc.connect(env).connect(out);
    osc.start(t);
    osc.stop(t + n.length + 0.05);
  }
}

/** Plays a sound once, or repeatedly until the returned function is called. */
export function playSound(name: string, volume: number, repeat = false): () => void {
  const ctx = audio();
  const pattern = PATTERNS[name as AlarmSound] ?? PATTERNS.chime;
  if (!ctx || volume <= 0) return () => {};
  const master = ctx.createGain();
  master.gain.value = volume / 100;
  master.connect(ctx.destination);
  playPattern(ctx, master, pattern.notes);
  const handle = repeat ? setInterval(() => playPattern(ctx, master, pattern.notes), pattern.every * 1000) : undefined;
  return () => {
    clearInterval(handle);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    setTimeout(() => master.disconnect(), 400);
  };
}

function noise(ctx: AudioContext, brown: boolean): AudioBufferSourceNode {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 6, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = brown ? (last + 0.02 * white) / 1.02 : white;
    data[i] = brown ? last * 3.5 : white;
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

/** Starts an endless ambient bed and returns a function that fades it out. */
export function playSoundscape(name: Soundscape, volume: number): () => void {
  const ctx = name === 'off' ? null : audio();
  if (!ctx || volume <= 0) return () => {};
  const master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime((volume / 100) * 0.5, ctx.currentTime + 2);
  master.connect(ctx.destination);
  const sources: (AudioBufferSourceNode | OscillatorNode)[] = [];
  const lfo = (rate: number, depth: number, target: AudioParam) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = rate;
    gain.gain.value = depth;
    osc.connect(gain).connect(target);
    sources.push(osc);
  };
  if (name === 'drone') {
    for (const [i, freq] of [110, 164.81, 220.6, 277.18].entries()) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.value = 0.12;
      lfo(0.05 + i * 0.02, 0.06, gain.gain);
      osc.connect(gain).connect(master);
      sources.push(osc);
    }
  } else {
    const source = noise(ctx, name === 'ocean');
    const filter = ctx.createBiquadFilter();
    const swell = ctx.createGain();
    filter.type = name === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value = name === 'rain' ? 2600 : 520;
    filter.Q.value = 0.4;
    swell.gain.value = name === 'rain' ? 0.35 : 0.7;
    if (name === 'ocean') lfo(0.09, 0.4, swell.gain);
    source.connect(filter).connect(swell).connect(master);
    sources.push(source);
  }
  sources.forEach((s) => s.start());
  return () => {
    master.gain.cancelScheduledValues(ctx.currentTime);
    master.gain.setTargetAtTime(0, ctx.currentTime, 0.3);
    setTimeout(() => {
      sources.forEach((s) => s.stop());
      master.disconnect();
    }, 1500);
  };
}
