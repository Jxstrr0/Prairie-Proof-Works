// The shapes of the game's data tables. Every number in these tables is a
// game number for balancing, never a real-world specification.

/** The six stats every rifle has. Higher is always better. Each runs 0 to 100 on a finished rifle. */
export type StatId = 'accuracy' | 'stiffness' | 'cooling' | 'toughness' | 'handling' | 'weather';

/** A set of stat values (a layout's base) or changes (what a part adds or takes away). */
export type Stats = Record<StatId, number>;

export type BoreId = 'small' | 'mid' | 'long';

export type SlotId =
  | 'barrel'
  | 'action'
  | 'trigger'
  | 'stock'
  | 'bedding'
  | 'sights'
  | 'muzzle'
  | 'finish'
  | 'support';

/** Workshop level, 0 (the one-bay garage) to 5 (the machine shop). See workshop.ts. */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5;

export interface StatInfo {
  id: StatId;
  name: string;
  /** One plain line on what it does, for the build screen. */
  blurb: string;
}

export interface BoreClass {
  id: BoreId;
  name: string;
  blurb: string;
  /** The heaviest a finished rifle in this class may be, in kg. */
  weightLimitKg: number;
  /** How much heat one shot adds, relative to a mid bore (1.0). */
  heatPerShot: number;
  /** How hard each shot works the barrel and action, 0 to 1. The proof bench tests against this. */
  stress: number;
  /** A word on the proof bench for this bore, if it strains a barrel harder than the others (PPW playtest #42, 1 Dec 2026). */
  proofNote?: string;
  /** How far the wind pushes a shot, relative to a mid bore (1.0). */
  windDrift: number;
  /** How much the rifle kicks, 0 to 1. Hurts handling in fast matches. */
  kick: number;
  /** Range fees per test shot, in $. */
  shotCost: number;
  unlockTier: Tier;
}

export interface Layout {
  id: string;
  name: string;
  blurb: string;
  /** Bore classes this layout can be built in. */
  bores: readonly BoreId[];
  /** The stats of a bare rifle on this layout, before any parts. */
  base: Stats;
  /** Shots before a reload. */
  capacity: number;
  /** How quickly the next shot is ready, 0 (slow) to 100 (fast). */
  cycle: number;
  weightKg: number;
  cost: number;
  unlockTier: Tier;
}

export interface Slot {
  id: SlotId;
  name: string;
  blurb: string;
  /** The made-up company that makes every part in this slot (docs/NAMES.md). */
  maker: string;
}

export interface PartOption {
  id: string;
  slot: SlotId;
  /** Named by what it is, never by a maker. */
  name: string;
  blurb: string;
  /** What the part adds to (or takes from) each stat. Missing stats are 0. */
  stats: Partial<Stats>;
  weightKg: number;
  cost: number;
  unlockTier: Tier;
  /** Only fits these layouts. Leave out to fit all. */
  layouts?: readonly string[];
  /** Only fits these bore classes. Leave out to fit all. */
  bores?: readonly BoreId[];
  /** Your own design (sim/design.ts), not a part from the catalogue. */
  design?: true;
}

export interface WorkshopTier {
  tier: Tier;
  name: string;
  blurb: string;
  /** What it costs to build this upgrade, in $. 0 for the starting garage. */
  cost: number;
  /** What it does for your testing, in one plain line (parts it unlocks are listed separately). */
  perk: string;
}
