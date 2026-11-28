// Seeded random numbers. The sim never uses Math.random(): every random
// thing comes from a stream made from a seed, so the same seed always
// plays out the same way (good for testing, replays and fair matches).
//
// Each part of the sim takes its own named stream ("group", "wind", ...),
// so adding a new random thing in one place doesn't shift the others.

/** Turns any text into a 32-bit number (FNV-1a hash). */
export function hashString(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

export interface Stream {
  /** A number from 0 (included) to 1 (not included). */
  next(): number;
  /** A number from min to max. */
  range(min: number, max: number): number;
  /** A whole number from min to max, both included. */
  int(min: number, max: number): number;
  /** A bell-curve number: mostly near 0, about two-thirds between -1 and 1. */
  normal(): number;
  /** A new stream branched off this one by name. Doesn't move this stream. */
  fork(name: string): Stream;
}

/**
 * Makes a stream. `seed` is the run's seed; `name` says which part of the
 * sim it's for. Uses the mulberry32 generator: small, fast, good enough
 * for a game.
 */
export function createStream(seed: number | string, name = 'root'): Stream {
  const seedNumber = typeof seed === 'number' ? seed >>> 0 : hashString(seed);
  const start = hashString(`${seedNumber}:${name}`);
  let state = start;
  // A spare bell-curve number: normal() makes them in pairs.
  let spare: number | null = null;

  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    range: (min, max) => min + (max - min) * next(),
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    normal: () => {
      if (spare !== null) {
        const value = spare;
        spare = null;
        return value;
      }
      // Box–Muller: two even numbers in, two bell-curve numbers out.
      const u = 1 - next(); // never 0, so the log is safe
      const v = next();
      const r = Math.sqrt(-2 * Math.log(u));
      spare = r * Math.sin(2 * Math.PI * v);
      return r * Math.cos(2 * Math.PI * v);
    },
    fork: (child) => createStream(start, child),
  };
}
