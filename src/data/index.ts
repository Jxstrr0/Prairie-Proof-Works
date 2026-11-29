// One place to import every data table from, plus small lookups.

import { BORES } from './bores';
import { LAYOUTS } from './layouts';
import { PARTS } from './parts';
import type { BoreClass, BoreId, Layout, PartOption, SlotId, Tier } from './types';

export * from './types';
export { STATS, STAT_IDS, STAT_MIN, STAT_MAX } from './stats';
export { BORES } from './bores';
export { LAYOUTS } from './layouts';
export { SLOTS, PARTS } from './parts';
export { WORKSHOP, STARTING_MONEY, UNLOCKS } from './workshop';

export function getBore(id: BoreId): BoreClass {
  const bore = BORES.find((b) => b.id === id);
  if (!bore) throw new Error(`Unknown bore: ${id}`);
  return bore;
}

export function getLayout(id: string): Layout {
  const layout = LAYOUTS.find((l) => l.id === id);
  if (!layout) throw new Error(`Unknown layout: ${id}`);
  return layout;
}

export function getPart(id: string): PartOption {
  const part = PARTS.find((p) => p.id === id);
  if (!part) throw new Error(`Unknown part: ${id}`);
  return part;
}

/** Can this part go on this rifle? (Right layout and bore, and the workshop is big enough.) */
export function partFits(part: PartOption, layoutId: string, bore: BoreId, tier: Tier): boolean {
  return (
    part.unlockTier <= tier &&
    (!part.layouts || part.layouts.includes(layoutId)) &&
    (!part.bores || part.bores.includes(bore))
  );
}

/** The options the build screen offers for one slot, in table order. */
export function optionsFor(slot: SlotId, layoutId: string, bore: BoreId, tier: Tier): PartOption[] {
  return PARTS.filter((p) => p.slot === slot && partFits(p, layoutId, bore, tier));
}

/**
 * Your own designs (sim/design.ts) join the part list here, so every
 * lookup finds them. Only adds or replaces: a design's id is never reused
 * for different numbers, so a design left over from another save slot is
 * harmless (nothing in this game refers to it).
 */
export function addDesignParts(list: readonly PartOption[]): void {
  const parts = PARTS as PartOption[];
  for (const part of list) {
    const i = parts.findIndex((p) => p.id === part.id);
    if (i >= 0) parts[i] = part;
    else parts.push(part);
  }
}
