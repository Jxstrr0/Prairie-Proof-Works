// What the player has right now: the career (money, owned parts, shop
// time, the season, the workshop level), the rifle on the bench, house
// proof stamps and a match in progress.
//
// Every change calls the listeners, so the save system (src/save/) can
// write the current slot. The rifle on the bench is also kept under the
// `ppw.draft` key, so it survives a reload even before the first save.

import { BORES, LAYOUTS, PARTS, SLOTS, type Tier } from '../data';
import { newCareer, type Career } from '../sim/career';
import { setOrderBuild } from '../sim/orders';
import { registerDesigns } from '../sim/design';
import type { MatchState } from '../sim/match';
import { starterBuild, type Build } from '../sim/rifle';

const DRAFT_KEY = 'ppw.draft';

/** Fire this on `document` to redraw the current screen from the game state (the shell listens). */
export const RELOAD_EVENT = 'ppw:reload';

export interface Workshop {
  tier: Tier;
  money: number;
}

let career: Career = newCareer();

/** Called after anything here changes (the save system listens). */
const listeners = new Set<() => void>();

export function onStateChange(listener: () => void): void {
  listeners.add(listener);
}

function changed(): void {
  for (const listener of listeners) listener();
}

export function getCareer(): Career {
  return career;
}

export function setCareer(next: Career): void {
  career = next;
  // Your own designs are parts too: keep them on the part list.
  registerDesigns(career.designs);
  changed();
}

/** A match in progress (entry paid, some stages shot), or null. */
export interface LiveMatch {
  matchId: string;
  state: MatchState;
}

let live: LiveMatch | null = null;

export function getLive(): LiveMatch | null {
  return live;
}

export function setLive(next: LiveMatch | null): void {
  live = next;
  changed();
}

/** The workshop level and the money in the bank. */
export function getWorkshop(): Readonly<Workshop> {
  return { tier: career.tier, money: career.money };
}

/** The first rifle a new player sees on the bench. */
export function defaultBuild(): Build {
  return starterBuild('break-open', 'small');
}

/** Checks a saved build still matches the data (ids can change between versions). */
function isValidBuild(value: unknown): value is Build {
  if (!value || typeof value !== 'object') return false;
  const b = value as Partial<Build>;
  if (!LAYOUTS.some((l) => l.id === b.layout)) return false;
  if (!BORES.some((x) => x.id === b.bore)) return false;
  if (!b.parts || typeof b.parts !== 'object') return false;
  const parts = b.parts as Record<string, unknown>;
  return SLOTS.every((slot) => PARTS.some((p) => p.id === parts[slot.id] && p.slot === slot.id));
}

export function loadDraft(): Build {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isValidBuild(parsed)) return parsed;
    }
  } catch {
    // Blocked storage or a broken entry: start fresh.
  }
  return defaultBuild();
}

export function saveDraft(build: Build, quiet = false): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(build));
  } catch {
    // Private mode or full storage: the build still works until reload.
  }
  if (!quiet) changed();
}

// ---------- Which bench: your match rifle, or a custom order ----------
//
// With a custom order taken, the Build and Range screens can switch to the
// order bench. The choice isn't saved: a reload goes back to your own rifle.
// Matches always use your own rifle (loadDraft).

export type BenchId = 'own' | 'order';

let bench: BenchId = 'own';

/** The bench the Build and Range screens show: the order bench only while an order is taken. */
export function getBench(): BenchId {
  return bench === 'order' && career.orders.taken ? 'order' : 'own';
}

export function setBench(next: BenchId): void {
  bench = next;
}

/** The rifle on the bench the Build and Range screens show. */
export function loadBench(): Build {
  const taken = career.orders.taken;
  return getBench() === 'order' && taken ? taken.build : loadDraft();
}

/** Puts a rifle on the bench the Build and Range screens show. */
export function saveBench(build: Build): void {
  if (getBench() === 'order') setCareer(setOrderBuild(career, build));
  else saveDraft(build);
}

/** Checks a build from a save or a build code. */
export function checkBuild(value: unknown): Build | null {
  return isValidBuild(value) ? value : null;
}

/**
 * House proof stamps, one per exact build (see proofKey). Changing any
 * part means proving the rifle again.
 */
const stamps = new Map<string, number>();

/** The load this exact build was proved at, or null if it has no stamp. */
export function stampFor(key: string): number | null {
  return stamps.get(key) ?? null;
}

/** Records a stamp, keeping the heaviest load the build has held. */
export function addStamp(key: string, load: number): void {
  stamps.set(key, Math.max(load, stamps.get(key) ?? 0));
  changed();
}

/** Every stamp, for saving. */
export function allStamps(): [string, number][] {
  return [...stamps.entries()];
}

/** Puts a whole saved game in place (no listeners called: it's already saved). */
export function restoreState(saved: { career: Career; build: Build; stamps: [string, number][]; live: LiveMatch | null }): void {
  career = saved.career;
  registerDesigns(career.designs);
  live = saved.live;
  stamps.clear();
  for (const [key, load] of saved.stamps) stamps.set(key, load);
  saveDraft(saved.build, true);
}
