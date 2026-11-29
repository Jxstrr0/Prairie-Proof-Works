// The workshop levels, from the one-bay garage to the machine shop. Parts,
// layouts and bores with a higher unlockTier wait until you build that
// level, and each level also makes a range test quicker, cheaper or new
// (its `perk`). Upgrades are bought on the Shop screen.

import type { WorkshopTier } from './types';

export const WORKSHOP: readonly WorkshopTier[] = [
  { tier: 0, name: 'Garage bay', blurb: 'One bay, one bench and a 50 m paper lane.', cost: 0, perk: 'Grouping tests on the paper lane. Heat strings outside, waiting for the barrel to cool. Proof shots at the club’s bench.' },
  { tier: 1, name: 'Heat chamber', blurb: 'Long strings of shots without cooking the bench.', cost: 700, perk: 'Heat strings take 1 h instead of 3 h.' },
  { tier: 2, name: 'Proof bench', blurb: 'A wall to hide behind and a remote trigger for proof shots.', cost: 1200, perk: 'Proof shots at home: 1 h and $40, instead of 3 h and $90 at the club.' },
  { tier: 3, name: 'Cold chamber', blurb: 'Test at −30 for the winter biathlon.', cost: 1800, perk: 'A cold lane for the grouping test, to see how the rifle shoots at −30.' },
  { tier: 4, name: 'Long-range lease', blurb: 'A lane at Windrow Range, wind and all.', cost: 2400, perk: 'A windy lane for the grouping test, to see how far the wind pushes your shots.' },
  { tier: 5, name: 'Machine shop', blurb: 'Make your own barrels, and design your own parts.', cost: 3600, perk: 'Shop-made barrels, your own parts line (design barrels and stocks), and a burst barrel is remade for half price.' },
];

/** The workshop level that brings each perk (see the perk lines above). */
export const UNLOCKS = {
  heatChamber: 1,
  proofBench: 2,
  coldLane: 3,
  windLane: 4,
  machineShop: 5,
} as const;

/** Money in the bank on day one of a new career, in $. */
export const STARTING_MONEY = 2500;
