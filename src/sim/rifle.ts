// A rifle build (a layout, a bore class and one part per slot) and the
// finished rifle's numbers: stats, weight and cost. Also says what's wrong
// with a build that can't go on the range yet.

import {
  BORES,
  LAYOUTS,
  PARTS,
  SLOTS,
  STAT_IDS,
  STAT_MAX,
  STAT_MIN,
  partFits,
  type BoreClass,
  type BoreId,
  type Layout,
  type SlotId,
  type Stats,
  type Tier,
} from '../data';
import { TUNING } from '../data/tuning';
import { costToBuy } from './career';

export interface Build {
  layout: string;
  bore: BoreId;
  /** The chosen part id for each slot. */
  parts: Record<SlotId, string>;
}

/** Everything the range and match sims need to know about a finished rifle. */
export interface Rifle {
  build: Build;
  layout: Layout;
  bore: BoreClass;
  /** Finished stats, each 0 to 100. */
  stats: Stats;
  weightKg: number;
  cost: number;
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

/** Money as text, like "$1,250". Fixed formatting, so it's the same on every phone. */
export function dollars(amount: number): string {
  const whole = Math.round(amount);
  const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${whole < 0 ? '−' : ''}$${digits}`;
}

/**
 * Moves a build to another layout or bore, keeping every part that still
 * fits and putting the starter part in any slot that doesn't.
 */
export function refitBuild(build: Build, layoutId: string, bore: BoreId, tier: Tier): Build {
  const parts = { ...starterBuild(layoutId, bore).parts };
  for (const slot of SLOTS) {
    const part = PARTS.find((p) => p.id === build.parts[slot.id]);
    if (part && part.slot === slot.id && partFits(part, layoutId, bore, tier)) parts[slot.id] = part.id;
  }
  return { layout: layoutId, bore, parts };
}

/** A new build on a layout and bore, with the starter part (first option) in every slot. */
export function starterBuild(layoutId: string, bore: BoreId): Build {
  const parts = {} as Record<SlotId, string>;
  for (const slot of SLOTS) {
    const first = PARTS.find((p) => p.slot === slot.id);
    if (!first) throw new Error(`No parts for slot ${slot.id}`);
    parts[slot.id] = first.id;
  }
  return { layout: layoutId, bore, parts };
}

/** Adds up a build's layout and parts into a finished rifle. Throws on an unknown id. */
export function assembleRifle(build: Build): Rifle {
  const layout = LAYOUTS.find((l) => l.id === build.layout);
  const bore = BORES.find((b) => b.id === build.bore);
  if (!layout) throw new Error(`Unknown layout: ${build.layout}`);
  if (!bore) throw new Error(`Unknown bore: ${build.bore}`);

  const totals: Stats = { ...layout.base };
  let weightKg = layout.weightKg;
  let cost = layout.cost;
  for (const slot of SLOTS) {
    const part = PARTS.find((p) => p.id === build.parts[slot.id]);
    if (!part) throw new Error(`Unknown part in ${slot.id}: ${build.parts[slot.id]}`);
    for (const id of STAT_IDS) totals[id] += part.stats[id] ?? 0;
    weightKg += part.weightKg;
    cost += part.cost;
  }
  // Heavier bores kick more, which costs handling.
  totals.handling -= Math.round(bore.kick * TUNING.kickHandling);

  const stats = {} as Stats;
  for (const id of STAT_IDS) stats[id] = clamp(totals[id], STAT_MIN, STAT_MAX);
  return { build, layout, bore, stats, weightKg: Math.round(weightKg * 100) / 100, cost };
}

/**
 * What stops this build from going on the range, in plain words.
 * Empty means it's legal. `tier` is the workshop level; `money`, if given,
 * is what's in the bank to pay for it.
 */
export function buildProblems(build: Build, tier: Tier, money?: number, owned?: readonly string[]): string[] {
  const problems: string[] = [];
  const layout = LAYOUTS.find((l) => l.id === build.layout);
  const bore = BORES.find((b) => b.id === build.bore);
  if (!layout) return [`Unknown layout "${build.layout}".`];
  if (!bore) return [`Unknown bore class "${build.bore}".`];

  if (layout.unlockTier > tier) problems.push(`The ${layout.name} needs a bigger workshop.`);
  if (bore.unlockTier > tier) problems.push(`${bore.name} needs a bigger workshop.`);
  if (!layout.bores.includes(bore.id)) problems.push(`The ${layout.name} doesn't come in ${bore.name}.`);

  for (const slot of SLOTS) {
    const part = PARTS.find((p) => p.id === build.parts[slot.id]);
    if (!part || part.slot !== slot.id) {
      problems.push(`Pick a ${slot.name.toLowerCase()}.`);
      continue;
    }
    if (!partFits(part, layout.id, bore.id, tier)) problems.push(`The ${part.name.toLowerCase()} doesn't fit this rifle.`);
  }

  if (problems.length === 0) {
    const rifle = assembleRifle(build);
    if (rifle.weightKg > bore.weightLimitKg) {
      problems.push(`Too heavy: ${rifle.weightKg} kg, and ${bore.name} allows ${bore.weightLimitKg} kg.`);
    }
    // With a list of what you own, only the new parts count against the money.
    const cost = owned ? costToBuy(build, owned) : rifle.cost;
    if (money !== undefined && cost > money) {
      problems.push(`Over budget: ${owned ? 'the new parts cost' : 'it costs'} ${dollars(cost)} and you have ${dollars(money)}.`);
    }
  }
  return problems;
}
