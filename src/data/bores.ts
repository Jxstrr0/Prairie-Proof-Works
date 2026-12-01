// Bore classes. Made-up classes, not real cartridges: a smaller bore is
// cheap, cool and gentle but the wind pushes it around; a bigger one is
// the opposite.

import type { BoreClass } from './types';

export const BORES: readonly BoreClass[] = [
  {
    id: 'small',
    name: 'Small bore',
    blurb: 'Cheap to shoot, slow to heat, easy on the barrel. The wind loves it.',
    weightLimitKg: 6.5,
    heatPerShot: 0.5,
    stress: 0.55,
    windDrift: 1.6,
    kick: 0.2,
    shotCost: 0.25,
    unlockTier: 0,
  },
  {
    id: 'mid',
    name: 'Mid bore',
    blurb: 'The all-rounder. Fair on heat, fair in the wind.',
    weightLimitKg: 8,
    heatPerShot: 1,
    stress: 0.8,
    windDrift: 1,
    kick: 0.55,
    shotCost: 1,
    unlockTier: 0,
  },
  {
    id: 'long',
    name: 'Long range',
    blurb: 'Holds its line in the wind, but runs hot and works the barrel hard.',
    weightLimitKg: 10,
    heatPerShot: 1.7,
    stress: 1,
    proofNote: 'Long range strains a barrel hardest of the three bores, so the same build bursts sooner here. On a new build, fire one shot at ×1.00 first and read the gauge.',
    windDrift: 0.65,
    kick: 0.9,
    shotCost: 2.5,
    unlockTier: 1,
  },
];
