// The Grid Road Series: the season's matches, in order, from docs/NAMES.md
// (approved by Kelbo). Ten summer matches from April to October, then the
// winter biathlon in January. Fees and purses in $.
//
// Then the Hoarfrost Championship in February closes the season. It's by
// invitation: only the top builders in the Series points race shoot it.
// It doesn't count for points; it has its own trophies (TROPHIES below).
//
// A purse is what gold pays; silver and bronze pay a share of it.

import type { MatchTypeId } from './matches';

export interface SeasonMatch {
  id: string;
  name: string;
  type: MatchTypeId;
  range: string;
  /** Month (1 to 12) and day. February's championship closes the season. */
  month: number;
  day: number;
  fee: number;
  purse: number;
  /** By invitation: only this many of the top builders in the points race shoot it, and it scores no points. */
  invite?: number;
  /** A big day: Skip asks first, so a stray tap can't throw it away (PPW playtest #50, 1 Dec 2026). */
  askToSkip?: boolean;
}

/** The winter venue: the biathlon and the championship are shot here. It has its own 3D venue (src/three/winter-scene.ts). */
export const WINTER_VENUE = 'Snowfence Nordic Centre';

export const SEASON: readonly SeasonMatch[] = [
  { id: 'thaw-opener', name: 'Thaw Opener', type: 'benchrest', range: 'Sightline Gun Club', month: 4, day: 17, fee: 60, purse: 460 },
  { id: 'mud-season-steel', name: 'Mud Season Steel', type: 'silhouette', range: 'Old Brickyard Range', month: 5, day: 8, fee: 70, purse: 520 },
  { id: 'seeding-break-sprint', name: 'Seeding Break Sprint', type: 'speed-steel', range: 'Old Brickyard Range', month: 5, day: 29, fee: 70, purse: 520 },
  { id: 'longest-day', name: 'Longest Day Long Range', type: 'long-range', range: 'Windrow Range', month: 6, day: 19, fee: 120, purse: 920 },
  { id: 'saddle-up', name: 'Saddle Up Lever Shoot', type: 'lever', range: 'Rail Spur Rifle Club', month: 6, day: 26, fee: 60, purse: 460 },
  { id: 'dog-days', name: 'Dog Days Benchrest', type: 'benchrest', range: 'Sightline Gun Club', month: 7, day: 17, fee: 90, purse: 690 },
  { id: 'heat-wave-steel', name: 'Heat Wave Steel', type: 'silhouette', range: 'Old Brickyard Range', month: 7, day: 31, fee: 90, purse: 690 },
  { id: 'swather-sprint', name: 'Swather Sprint', type: 'speed-steel', range: 'Rail Spur Rifle Club', month: 8, day: 21, fee: 90, purse: 690 },
  { id: 'crosswind-classic', name: 'Crosswind Classic', type: 'long-range', range: 'Windrow Range', month: 9, day: 18, fee: 150, purse: 1150 },
  { id: 'first-frost-finals', name: 'First Frost Finals', type: 'mixed', range: 'Sightline Gun Club', month: 10, day: 16, fee: 200, purse: 1720, askToSkip: true },
  { id: 'snowfence-biathlon', name: 'Snowfence Biathlon', type: 'biathlon', range: WINTER_VENUE, month: 1, day: 22, fee: 120, purse: 1040 },
  { id: 'hoarfrost-championship', name: 'Hoarfrost Championship', type: 'championship', range: WINTER_VENUE, month: 2, day: 26, fee: 150, purse: 2300, invite: 3 },
];

export type TrophyId = 'cup' | 'plate' | 'cold-barrel';

export interface Trophy {
  id: TrophyId;
  name: string;
  /** What it's for, in a line. */
  blurb: string;
}

/** The championship's trophies (docs/NAMES.md). */
export const TROPHIES: readonly Trophy[] = [
  { id: 'cup', name: 'The Hoarfrost Cup', blurb: 'Won the Hoarfrost Championship.' },
  { id: 'plate', name: 'Finalist’s Plate', blurb: 'Shot the Hoarfrost Championship and finished on the podium behind the winner.' },
  { id: 'cold-barrel', name: 'Cold Barrel Award', blurb: 'Not one miss on the championship’s ski-and-shoot stage.' },
];

export function getTrophy(id: TrophyId): Trophy {
  const t = TROPHIES.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown trophy: ${id}`);
  return t;
}

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const;

/** Shop time and money on the way to a match. */
export const SHOP = {
  /** Working hours in a shop day. */
  hoursPerDay: 8,
  /** Shop days before the first match, and the most and fewest between two matches (one a week, roughly). */
  daysBeforeOpener: 4,
  minDays: 1,
  maxDays: 4,
  /** Hours each range test takes in your own workshop. */
  testHours: { grouping: 1, heat: 1, proof: 1 },
  /** Hours they take before you have the heat chamber or proof bench (outside, or at the club). */
  awayHours: { heat: 3, proof: 3 },
  /** One proof shot on your own bench, and at the club's, in $. */
  proofFee: 40,
  clubProofFee: 90,
  /** With the machine shop, a burst barrel is remade for this share of its price. */
  remakeShare: 0.5,
  /** Skipping a match, the shop takes repair jobs at the counter instead: this pays, in $. Enough to get back on the line after a skip or two, never as good as a medal. */
  repairPay: 150,
  /** Silver and bronze pay this share of the purse. */
  medalShare: { gold: 1, silver: 0.6, bronze: 0.35 },
} as const;
