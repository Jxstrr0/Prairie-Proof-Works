// Shooter growth: your shooters get better the more they shoot for you.
//
// Two kinds of growth, both earned on match day:
//
//   Skill levels: one track per match type, 0 to 5 stars. Each level
//     needs a number of matches of that type in total (LEVELS.matches),
//     and each one adds a little to the shooter's skill at that type.
//   Traits: small knacks a shooter picks up from what happens on the
//     line (stages shot in strong wind, lulls waited out, jams cleared,
//     medals won, seasons with the shop). Each one helps in one kind of
//     moment. Every shooter has a signature trait that they pick up in
//     half the time.
//
// Rival shooters grow too, a level a season up to RIVAL_GROWTH.maxLevel,
// so the points race stays a race.
//
// All game numbers, tuned by playing; change them here, not in the sim.

import type { MatchTypeId } from './matches';

/** Skill levels per match type. */
export const LEVELS = {
  /** Matches of a type shot in total to reach level 1, 2, 3, 4 and 5. */
  matches: [1, 2, 4, 6, 9],
  /** Skill (0 to 1) added per level. */
  skillPerLevel: 0.04,
  /** No shooter's skill goes over this, whatever their levels and traits. */
  skillCap: 0.97,
} as const;

/** Rival shooters: one level in every match type for each season after the first, up to this. */
export const RIVAL_GROWTH = {
  maxLevel: 3,
} as const;

/**
 * What a shooter's record counts, from each match they shoot for you:
 *   windy:  stages shot in strong wind (the forecast says "strong")
 *   lulls:  stages where they held for a lull
 *   jams:   stages where the rifle jammed and they cleared it
 *   timed:  timed stages (speed steel, lever, biathlon, timed finals stages)
 *   plates: stages on steel plates
 *   cold:   stages in a cold match (biathlon)
 *   medals: medals won
 *   seasons: seasons they shot at least one match in
 */
export type CounterId = 'windy' | 'lulls' | 'jams' | 'timed' | 'plates' | 'cold' | 'medals' | 'seasons';

export type TraitId = 'wind-reader' | 'patient' | 'quick-hands' | 'cold-blooded' | 'jam-drill' | 'plate-counter' | 'big-match' | 'veteran';

export interface Trait {
  id: TraitId;
  name: string;
  /** What it does, in plain words, for the shooter card. */
  blurb: string;
  /** What earns it: this counter reaching this count (half, rounded up, for a signature trait). */
  counter: CounterId;
  count: number;
  /** How it helps, read by the match sim (sim/match.ts). Each is a multiplier, 1 = no change. */
  effect: {
    /** The share of the wind they misjudge. */
    windRead?: number;
    /** The wind left during a lull. */
    lullWind?: number;
    /** The extra wobble from pushing the pace (applied to the part over 1). */
    pushWobble?: number;
    /** Extra spread in the cold, and the pounding heart standing after skiing (the part over 1). */
    cold?: number;
    /** Seconds lost clearing a jam. */
    jamClear?: number;
    /** Hold wobble on steel plates. */
    plateWobble?: number;
    /** Hold wobble in the season finals (the mixed match). */
    finalsWobble?: number;
    /** Skill added at every match type. */
    skill?: number;
  };
}

export const TRAITS: readonly Trait[] = [
  {
    id: 'wind-reader',
    name: 'Reads the wind',
    blurb: 'Misjudges a third less of the wind.',
    counter: 'windy',
    count: 8,
    effect: { windRead: 0.67 },
  },
  {
    id: 'patient',
    name: 'Waits out the gusts',
    blurb: 'Holds for a deeper lull: even less wind left when they shoot.',
    counter: 'lulls',
    count: 6,
    effect: { lullWind: 0.7 },
  },
  {
    id: 'quick-hands',
    name: 'Quick hands',
    blurb: 'Pushing the pace shakes the hold half as much.',
    counter: 'timed',
    count: 12,
    effect: { pushWobble: 0.5 },
  },
  {
    id: 'cold-blooded',
    name: 'Shoots cold',
    blurb: 'The cold and a pounding heart after skiing matter half as much.',
    counter: 'cold',
    count: 8,
    effect: { cold: 0.5 },
  },
  {
    id: 'jam-drill',
    name: 'Jam drill',
    blurb: 'Clears a jam in half the time.',
    counter: 'jams',
    count: 2,
    effect: { jamClear: 0.5 },
  },
  {
    id: 'plate-counter',
    name: 'Counts every plate',
    blurb: 'A steadier hold on steel plates.',
    counter: 'plates',
    count: 12,
    effect: { plateWobble: 0.9 },
  },
  {
    id: 'big-match',
    name: 'Big-match nerve',
    blurb: 'A steadier hold at the season finals and the championship.',
    counter: 'medals',
    count: 6,
    effect: { finalsWobble: 0.85 },
  },
  {
    id: 'veteran',
    name: 'Line veteran',
    blurb: 'A little better at every kind of match.',
    counter: 'seasons',
    count: 3,
    effect: { skill: 0.03 },
  },
];

/** How the shooter card names each counter: "3 of 8 stages in strong wind". */
export const COUNTER_WORDS: Readonly<Record<CounterId, string>> = {
  windy: 'stages in strong wind',
  lulls: 'lulls waited out',
  jams: 'jams cleared',
  timed: 'timed stages',
  plates: 'stages on steel',
  cold: 'stages in the cold',
  medals: 'medals',
  seasons: 'seasons with the shop',
};

/** Each of your shooters' signature trait: the knack they pick up in half the time. */
export const SIGNATURE: Readonly<Record<string, TraitId>> = {
  jo: 'patient',
  dev: 'quick-hands',
  annika: 'cold-blooded',
  ray: 'wind-reader',
  hank: 'jam-drill',
  priya: 'plate-counter',
};

export function getTrait(id: TraitId): Trait {
  const t = TRAITS.find((x) => x.id === id);
  if (!t) throw new Error(`Unknown trait: ${id}`);
  return t;
}

/** The match types a shooter's skill levels are kept for (in the order the shooter card shows them). */
export const LEVEL_TYPES: readonly MatchTypeId[] = ['benchrest', 'silhouette', 'long-range', 'speed-steel', 'lever', 'biathlon', 'mixed', 'championship'];
