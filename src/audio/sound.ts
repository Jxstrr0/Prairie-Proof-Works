// The game's sounds and haptics.
//
// Eight sounds are recorded files in public/assets/audio/ (made with
// ElevenLabs Sound Effects, credited in CREDITS.md; see FILES). Each one
// also has a small recipe below, made in code with the Web Audio API:
// noise through a filter for a shot, a few ringing tones for a steel
// plate, and so on. The recipe plays until the file has loaded, or if it
// can't load. The stamp and the PA chime are recipes only.
//
// Settings, stored on this phone:
//   ppw.volume    0 to 100 (0 is off), default 70
//   ppw.haptics   "1" on, "0" off, default on (only phones that can buzz)
//
// Browsers only allow sound after the player taps something, so the audio
// starts on the first tap anywhere.

export type SoundId = 'shot' | 'paper' | 'steel' | 'whistle' | 'proof' | 'burst' | 'stamp' | 'wind' | 'crowd' | 'chime';

export const SOUND_IDS: readonly SoundId[] = ['shot', 'paper', 'steel', 'whistle', 'proof', 'burst', 'stamp', 'wind', 'crowd', 'chime'];

/** Recorded files that replace a code-made sound (path under public/assets/audio/). */
export const FILES: Partial<Record<SoundId, string>> = {
  shot: 'shot.mp3',
  paper: 'paper.mp3',
  steel: 'steel.mp3',
  whistle: 'whistle.mp3',
  proof: 'proof.mp3',
  burst: 'burst.mp3',
  wind: 'wind.mp3',
  crowd: 'crowd.mp3',
};

const VOLUME_KEY = 'ppw.volume';
const HAPTICS_KEY = 'ppw.haptics';
const DEFAULT_VOLUME = 70;

// ---------- Settings ----------

export function getVolume(): number {
  try {
    const stored = localStorage.getItem(VOLUME_KEY);
    if (stored !== null) {
      const n = Number(stored);
      if (Number.isFinite(n)) return Math.min(100, Math.max(0, Math.round(n)));
    }
  } catch {
    // Blocked storage: use the default.
  }
  return DEFAULT_VOLUME;
}

export function setVolume(value: number): void {
  try {
    localStorage.setItem(VOLUME_KEY, String(Math.min(100, Math.max(0, Math.round(value)))));
  } catch {
    // Private mode: lasts until reload.
  }
  if (master) master.gain.value = gainFor(getVolume());
}

/** True if this phone can buzz at all. */
export function canBuzz(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export function hapticsOn(): boolean {
  try {
    return localStorage.getItem(HAPTICS_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setHaptics(on: boolean): void {
  try {
    localStorage.setItem(HAPTICS_KEY, on ? '1' : '0');
  } catch {
    // Private mode: lasts until reload.
  }
}

/** A short buzz (ms, or a pattern of buzz/pause), if haptics are on. */
export function buzz(pattern: number | number[]): void {
  if (!hapticsOn() || !canBuzz()) return;
  try {
    navigator.vibrate(pattern);
  } catch {
    // Some browsers refuse without a recent tap; never mind.
  }
}

// ---------- The audio graph ----------

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
const decoded = new Map<SoundId, AudioBuffer>();

/** Volume slider (0 to 100) to gain: a curve, so the low end isn't all "too loud". */
function gainFor(volume: number): number {
  return (volume / 100) ** 2;
}

function audio(): { ctx: AudioContext; out: GainNode } | null {
  if (getVolume() === 0) return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = gainFor(getVolume());
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return master ? { ctx, out: master } : null;
}

/** Starts the audio on the first tap (browsers block sound before one). */
export function initSound(): void {
  const unlock = (): void => {
    if (getVolume() > 0) audio();
    void loadFiles();
  };
  document.addEventListener('pointerdown', unlock, { once: true, capture: true });
  document.addEventListener('keydown', unlock, { once: true, capture: true });
}

async function loadFiles(): Promise<void> {
  const a = audio();
  if (!a) return;
  for (const [id, path] of Object.entries(FILES) as [SoundId, string][]) {
    try {
      const response = await fetch(`./assets/audio/${path}`);
      decoded.set(id, await a.ctx.decodeAudioData(await response.arrayBuffer()));
    } catch {
      // Missing or broken file: the code-made sound plays instead.
    }
  }
}

/** One second of white noise, made once and reused. */
function noiseBuffer(c: AudioContext): AudioBuffer {
  if (noise) return noise;
  noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const data = noise.getChannelData(0);
  // A fixed little generator, so the noise is the same every time.
  let seed = 12345;
  for (let i = 0; i < data.length; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    data[i] = (seed / 0x7fffffff) * 2 - 1;
  }
  return noise;
}

/** A gain node shaped as a quick attack and an exponential fade. */
function envelope(c: AudioContext, start: number, peak: number, attack: number, decay: number): GainNode {
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(peak, start + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, start + attack + decay);
  return g;
}

/** A burst of filtered noise. */
function noiseHit(c: AudioContext, out: AudioNode, o: { at: number; type: BiquadFilterType; freq: number; endFreq?: number; q?: number; peak: number; attack: number; decay: number }): void {
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c);
  src.loop = true;
  const filter = c.createBiquadFilter();
  filter.type = o.type;
  filter.frequency.setValueAtTime(o.freq, o.at);
  if (o.endFreq) filter.frequency.exponentialRampToValueAtTime(o.endFreq, o.at + o.attack + o.decay);
  filter.Q.value = o.q ?? 0.7;
  const env = envelope(c, o.at, o.peak, o.attack, o.decay);
  src.connect(filter).connect(env).connect(out);
  src.start(o.at, Math.random() * 0.5);
  src.stop(o.at + o.attack + o.decay + 0.05);
}

/** A sine tone that fades out. */
function tone(c: AudioContext, out: AudioNode, o: { at: number; freq: number; endFreq?: number; peak: number; attack: number; decay: number; type?: OscillatorType }): OscillatorNode {
  const osc = c.createOscillator();
  osc.type = o.type ?? 'sine';
  osc.frequency.setValueAtTime(o.freq, o.at);
  if (o.endFreq) osc.frequency.exponentialRampToValueAtTime(o.endFreq, o.at + o.attack + o.decay);
  const env = envelope(c, o.at, o.peak, o.attack, o.decay);
  osc.connect(env).connect(out);
  osc.start(o.at);
  osc.stop(o.at + o.attack + o.decay + 0.05);
  return osc;
}

// ---------- The recipes ----------

const RECIPES: Record<SoundId, (c: AudioContext, out: AudioNode, at: number) => void> = {
  // A report across the lane: a sharp crack, a low thump, and the echo off the berm.
  shot: (c, out, at) => {
    noiseHit(c, out, { at, type: 'lowpass', freq: 4000, endFreq: 300, peak: 0.9, attack: 0.002, decay: 0.28 });
    tone(c, out, { at, freq: 90, endFreq: 40, peak: 0.6, attack: 0.003, decay: 0.18 });
    noiseHit(c, out, { at: at + 0.2, type: 'lowpass', freq: 900, endFreq: 200, peak: 0.12, attack: 0.02, decay: 0.4 });
  },
  // A hole punched in the card: a short dry tick.
  paper: (c, out, at) => {
    noiseHit(c, out, { at, type: 'highpass', freq: 2500, peak: 0.25, attack: 0.001, decay: 0.03 });
  },
  // A steel plate rings: a handful of tones that don't line up, fading at different rates.
  steel: (c, out, at) => {
    const f0 = 560 + Math.random() * 120;
    const partials: [number, number, number][] = [
      [1, 0.35, 1.3],
      [2.76, 0.22, 0.9],
      [5.4, 0.12, 0.55],
      [8.93, 0.06, 0.3],
    ];
    for (const [ratio, peak, decay] of partials) tone(c, out, { at, freq: f0 * ratio, peak, attack: 0.002, decay });
    noiseHit(c, out, { at, type: 'bandpass', freq: 3000, q: 2, peak: 0.2, attack: 0.001, decay: 0.05 });
  },
  // The range officer's whistle: one long blast with a trill.
  whistle: (c, out, at) => {
    const osc = tone(c, out, { at, freq: 2900, peak: 0.18, attack: 0.04, decay: 0.85 });
    const trill = c.createOscillator();
    const depth = c.createGain();
    trill.frequency.value = 28;
    depth.gain.value = 90;
    trill.connect(depth).connect(osc.frequency);
    trill.start(at);
    trill.stop(at + 0.95);
  },
  // A proof shot heard from behind the wall: heavier and muffled.
  proof: (c, out, at) => {
    noiseHit(c, out, { at, type: 'lowpass', freq: 900, endFreq: 120, peak: 0.9, attack: 0.004, decay: 0.5 });
    tone(c, out, { at, freq: 70, endFreq: 30, peak: 0.7, attack: 0.004, decay: 0.3 });
  },
  // A burst: the muffled bang, then metal clattering behind the wall.
  burst: (c, out, at) => {
    RECIPES.proof(c, out, at);
    for (let i = 0; i < 4; i++) {
      const t = at + 0.12 + i * (0.07 + Math.random() * 0.08);
      tone(c, out, { at: t, freq: 300 + Math.random() * 500, peak: 0.12, attack: 0.002, decay: 0.25 });
      noiseHit(c, out, { at: t, type: 'bandpass', freq: 1800, q: 3, peak: 0.15, attack: 0.001, decay: 0.06 });
    }
  },
  // The proof stamp coming down on the card.
  stamp: (c, out, at) => {
    tone(c, out, { at, freq: 140, endFreq: 60, peak: 0.5, attack: 0.002, decay: 0.12 });
    noiseHit(c, out, { at, type: 'lowpass', freq: 1500, peak: 0.3, attack: 0.001, decay: 0.06 });
  },
  // A gust of prairie wind.
  wind: (c, out, at) => {
    noiseHit(c, out, { at, type: 'bandpass', freq: 350, endFreq: 700, q: 0.8, peak: 0.22, attack: 1.0, decay: 1.6 });
    noiseHit(c, out, { at: at + 0.4, type: 'bandpass', freq: 900, endFreq: 500, q: 1.5, peak: 0.06, attack: 0.8, decay: 1.2 });
  },
  // The crowd at the line: a swell of voices and scattered clapping.
  crowd: (c, out, at) => {
    for (const freq of [500, 800, 1200, 1700]) {
      noiseHit(c, out, { at, type: 'bandpass', freq, q: 4, peak: 0.07, attack: 0.35, decay: 1.8 });
    }
    for (let i = 0; i < 26; i++) {
      const t = at + 0.1 + Math.random() * 1.8;
      noiseHit(c, out, { at: t, type: 'bandpass', freq: 1400 + Math.random() * 1200, q: 1.2, peak: 0.08 + Math.random() * 0.08, attack: 0.001, decay: 0.03 });
    }
  },
  // The PA chime before Gord speaks: ding-dong.
  chime: (c, out, at) => {
    tone(c, out, { at, freq: 880, peak: 0.18, attack: 0.01, decay: 0.7 });
    tone(c, out, { at: at + 0.35, freq: 698, peak: 0.18, attack: 0.01, decay: 0.9 });
  },
};

/** Plays a sound (after `delay` seconds). Silent when the volume is 0 or audio isn't available. */
export function play(id: SoundId, delay = 0): void {
  try {
    const a = audio();
    if (!a) return;
    const at = a.ctx.currentTime + 0.01 + delay;
    const file = decoded.get(id);
    if (file) {
      const src = a.ctx.createBufferSource();
      src.buffer = file;
      src.connect(a.out);
      src.start(at);
      return;
    }
    RECIPES[id](a.ctx, a.out, at);
  } catch (error) {
    // Sound is a nice extra; never let it break the game. (Shown while developing.)
    if (import.meta.env.DEV) console.warn(`Sound ${id} failed`, error);
  }
}

/** The recipes, for the test that every sound has one. */
export function hasRecipe(id: SoundId): boolean {
  return typeof RECIPES[id] === 'function';
}
