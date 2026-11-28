// The six rifle stats, in the order the build screen shows them.

import type { StatId, StatInfo } from './types';

export const STATS: readonly StatInfo[] = [
  { id: 'accuracy', name: 'Accuracy', blurb: 'How tight the group is on paper.' },
  { id: 'stiffness', name: 'Stiffness', blurb: 'How little the rifle flexes, so shots land in the same place.' },
  { id: 'cooling', name: 'Cooling', blurb: 'How long a string of shots runs before the heat walks the zero.' },
  { id: 'toughness', name: 'Toughness', blurb: 'How much proof load it takes before something gives.' },
  { id: 'handling', name: 'Handling', blurb: 'How quick and easy it is to shoot, carry and reload.' },
  { id: 'weather', name: 'Weather', blurb: 'How well it keeps working in cold, wet and dust.' },
];

export const STAT_IDS: readonly StatId[] = STATS.map((s) => s.id);

/** Finished-rifle stats are kept between these. */
export const STAT_MIN = 0;
export const STAT_MAX = 100;
