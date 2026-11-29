// Your own parts line: barrels and stocks you design yourself, once the
// machine shop is built. Pick a material, set the sliders, name it, and
// make a prototype. It then sits in the part lists like any other part.
//
// A design's numbers are worked out from this table (sim/design.ts):
// the slot's base, plus the material, plus each slider's steps. Sliders
// trade one stat for another; the "work" sliders (lapping, fitting) buy
// stats with money. Every number is a game number, not a real spec.
//
// Compare with the shop-made barrel (parts.ts): +13 accuracy, +12
// stiffness, +10 cooling, +8 toughness, −6 handling, +4 weather, 2.2 kg,
// $900. A design can beat it at one thing, at a price, but not at all of
// them (tests/design.test.ts checks).

import type { Stats } from './types';

export type DesignSlotId = 'barrel' | 'stock';

export interface DesignMaterial {
  id: string;
  name: string;
  blurb: string;
  stats: Partial<Stats>;
  weightKg: number;
  cost: number;
  /** The ready-made part whose look (drawing and 3D) a design in this material borrows. */
  look: string;
}

export interface DesignSlider {
  id: string;
  name: string;
  /** Words at the two ends of the slider. */
  low: string;
  high: string;
  /** Lowest and highest step; 0 is the middle (or the plain end, for a work slider). */
  min: number;
  max: number;
  /** What each step up adds (a step down takes it away). */
  perStep: Partial<Stats>;
  weightPerStep: number;
  costPerStep: number;
}

export interface DesignSlotTable {
  slot: DesignSlotId;
  /** "barrel", for "your own barrel". */
  noun: string;
  base: { stats: Partial<Stats>; weightKg: number; cost: number };
  materials: readonly DesignMaterial[];
  sliders: readonly DesignSlider[];
}

export const DESIGN_SLOTS: readonly DesignSlotTable[] = [
  {
    slot: 'barrel',
    noun: 'barrel',
    base: { stats: { accuracy: 4, stiffness: 4, cooling: 4, toughness: 3 }, weightKg: 1.8, cost: 400 },
    materials: [
      { id: 'steel', name: 'Steel', blurb: 'The usual. Tough and cheap.', stats: {}, weightKg: 0, cost: 0, look: 'barrel-standard' },
      { id: 'stainless', name: 'Stainless', blurb: 'Shrugs off weather and wear.', stats: { accuracy: 1, toughness: 4, weather: 6 }, weightKg: 0.1, cost: 220, look: 'barrel-stainless' },
      { id: 'carbon', name: 'Carbon-wrapped', blurb: 'Light and quick to cool, but not as tough.', stats: { cooling: 4, handling: 3, toughness: -3 }, weightKg: -0.6, cost: 380, look: 'barrel-carbon' },
    ],
    sliders: [
      { id: 'contour', name: 'Contour', low: 'Light', high: 'Heavy', min: -5, max: 5, perStep: { stiffness: 2, cooling: 1.5, handling: -2.5 }, weightPerStep: 0.25, costPerStep: 20 },
      { id: 'length', name: 'Length', low: 'Short', high: 'Long', min: -5, max: 5, perStep: { accuracy: 0.8, handling: -1.5 }, weightPerStep: 0.08, costPerStep: 10 },
      { id: 'lapping', name: 'Lapping', low: 'Plain', high: 'Hand-lapped', min: 0, max: 5, perStep: { accuracy: 1 }, weightPerStep: 0, costPerStep: 80 },
    ],
  },
  {
    slot: 'stock',
    noun: 'stock',
    base: { stats: { handling: 4 }, weightKg: 1.3, cost: 150 },
    materials: [
      { id: 'hardwood', name: 'Hardwood', blurb: 'Plain, honest wood.', stats: {}, weightKg: 0, cost: 0, look: 'stock-hardwood' },
      { id: 'walnut', name: 'Walnut', blurb: 'Fine grain and a little more feel.', stats: { accuracy: 1, handling: 2 }, weightKg: -0.1, cost: 150, look: 'stock-walnut' },
      { id: 'laminate', name: 'Laminate', blurb: 'Glued layers: stiff and steady in the wet.', stats: { accuracy: 2, stiffness: 6, weather: 4 }, weightKg: 0.5, cost: 250, look: 'stock-laminated-target' },
      { id: 'synthetic', name: 'Synthetic', blurb: 'Doesn’t care about weather at all.', stats: { stiffness: 2, weather: 8 }, weightKg: -0.2, cost: 100, look: 'stock-synthetic' },
    ],
    sliders: [
      { id: 'heft', name: 'Heft', low: 'Light', high: 'Heavy', min: -5, max: 5, perStep: { stiffness: 1.5, accuracy: 0.5, handling: -2 }, weightPerStep: 0.15, costPerStep: 0 },
      { id: 'fit', name: 'Fitting', low: 'Off the shelf', high: 'Fitted to the shooter', min: 0, max: 5, perStep: { handling: 1, accuracy: 0.6 }, weightPerStep: 0, costPerStep: 60 },
    ],
  },
];

export const DESIGN = {
  /** Making a prototype: tooling on top of the part's own price, and shop time. */
  toolingFee: 250,
  prototypeHours: 4,
  /** How many designs your shop can keep in its book. */
  maxDesigns: 6,
  /** Longest name you can give a design. */
  nameLength: 24,
} as const;

/**
 * Selling a proven design to the rival shops (sim/licences.ts). A shop that
 * signs pays a fee up front, then a royalty (a share of the part's price)
 * for every match it fields your design. A licence runs to the end of the
 * season. Your part makes their rifle better, so they're harder to beat.
 */
export const SELLING = {
  /** What a shop pays to sign, plus a little for each medal the design has won (up to medalCap). */
  signingFee: 150,
  feePerMedal: 75,
  medalCap: 4,
  /** Each match a shop fields your design, it pays this share of the part's price. */
  royaltyShare: 0.15,
  /** Most licences out at once, across every design and shop. */
  maxLicences: 4,
} as const;

export function getDesignSlot(slot: DesignSlotId): DesignSlotTable {
  const t = DESIGN_SLOTS.find((x) => x.slot === slot);
  if (!t) throw new Error(`No design table for ${slot}`);
  return t;
}
