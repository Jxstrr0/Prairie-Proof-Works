// Barrel life: every shot wears the barrel a little. A fresh barrel shoots
// as well as its stats say; past half its life it starts to lose accuracy,
// and once it's shot out it has lost a lot. Re-barrelling (a fresh copy of
// the same barrel, fitted) puts it right, for money and shop time.
//
// Wear is counted in "wear points": one shot from a mid bore at an easy
// pace is one point. Bigger bores, hot strings and proof loads wear faster.
// Every number here is a game number, not a real barrel life.
// The sim that uses these is src/sim/wear.ts.

import type { BoreId } from './types';

export type WearKind = 'group' | 'heat' | 'proof' | 'match';

export const WEAR = {
  /**
   * Wear points each catalogue barrel takes before it's shot out. Thicker
   * barrels run cooler and last longer; stainless lasts longest (its blurb
   * says it "shrugs off weather and wear"). A barrel not listed takes
   * `defaultLife`. Your own designs work theirs out (designLife below).
   */
  life: {
    'barrel-sporter': 550,
    'barrel-standard': 720,
    'barrel-heavy': 940,
    'barrel-fluted': 880,
    'barrel-bull': 1060,
    'barrel-stainless': 1300,
    'barrel-shop-made': 1170,
    'barrel-carbon': 800,
  } as Record<string, number>,
  defaultLife: 720,

  /** Your own barrel designs: life by material, plus this much per step of the Contour slider (heavier lasts longer). */
  designLife: { steel: 800, stainless: 1170, carbon: 830 } as Record<string, number>,
  designLifePerContour: 40,

  /** Wear points per shot for each bore class: small bores barely wear, long range wears fast. */
  bore: { small: 0.5, mid: 1, long: 1.7 } as Record<BoreId, number>,

  /** Wear for each kind of shooting, per shot: hot strings wear faster, and a proof load is hard on a barrel. */
  kind: { group: 1, heat: 1.5, proof: 6, match: 1 } as Record<WearKind, number>,

  /** Under this share of its life a barrel is fresh and loses nothing. */
  freshShare: 0.5,
  /** At this share and past it, the barrel is shot out. */
  shotOutShare: 1,
  /** Accuracy lost by a shot-out barrel. It grows in a straight line from nothing at freshShare to this at shotOutShare, then stays. */
  maxLoss: 8,

  /** Re-barrelling: this share of the barrel's price (a fresh barrel, fitted), and the shop hours it takes. */
  rebarrelShare: 0.75,
  rebarrelHours: 2,
  /** With the machine shop you turn your own: SHOP.remakeShare of the price, and this many hours. */
  machineShopHours: 1,
} as const;
