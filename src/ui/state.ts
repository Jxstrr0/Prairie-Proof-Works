// What the player has right now: the workshop level, the money in the
// bank, and the rifle on the bench. Until saves arrive (PR 13), only the
// rifle on the bench is remembered, under the `ppw.draft` key, and a new
// visit always starts in the garage with the starting money.

import { BORES, LAYOUTS, PARTS, SLOTS, STARTING_MONEY, type Tier } from '../data';
import { starterBuild, type Build } from '../sim/rifle';

const DRAFT_KEY = 'ppw.draft';

export interface Workshop {
  tier: Tier;
  money: number;
}

const workshop: Workshop = { tier: 0, money: STARTING_MONEY };

export function getWorkshop(): Readonly<Workshop> {
  return workshop;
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

export function saveDraft(build: Build): void {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(build));
  } catch {
    // Private mode or full storage: the build still works until reload.
  }
}

/**
 * House proof stamps earned this visit, one per exact build (see proofKey).
 * Changing any part means proving the rifle again. Saves (PR 13) will keep
 * these between visits.
 */
const stamps = new Map<string, number>();

/** The load this exact build was proved at, or null if it has no stamp. */
export function stampFor(key: string): number | null {
  return stamps.get(key) ?? null;
}

/** Records a stamp, keeping the heaviest load the build has held. */
export function addStamp(key: string, load: number): void {
  stamps.set(key, Math.max(load, stamps.get(key) ?? 0));
}
