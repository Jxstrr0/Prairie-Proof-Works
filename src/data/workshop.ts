// The workshop levels, from the one-bay garage to the machine shop. Parts,
// layouts and bores with a higher unlockTier wait until you build that
// level. Costs get tuned in PR 12, when upgrades become buyable.

import type { WorkshopTier } from './types';

export const WORKSHOP: readonly WorkshopTier[] = [
  { tier: 0, name: 'Garage bay', blurb: 'One bay, one bench and a 50 m paper lane.', cost: 0 },
  { tier: 1, name: 'Heat chamber', blurb: 'Long strings of shots without cooking the bench.', cost: 1500 },
  { tier: 2, name: 'Proof bench', blurb: 'A wall to hide behind and a remote trigger for proof shots.', cost: 3000 },
  { tier: 3, name: 'Cold chamber', blurb: 'Test at −30 for the winter biathlon.', cost: 4500 },
  { tier: 4, name: 'Long-range lease', blurb: 'A lane at Windrow Range, wind and all.', cost: 6000 },
  { tier: 5, name: 'Machine shop', blurb: 'Make your own barrels.', cost: 9000 },
];

/** Money in the bank on day one of a new career, in $. */
export const STARTING_MONEY = 2500;
