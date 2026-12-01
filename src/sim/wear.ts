// Barrel life (data/wear.ts): how worn each of your barrels is, what that
// costs in accuracy, and re-barrelling.
//
// You own one of each part, so wear is kept per barrel part id in
// Career.barrelWear, in wear points. A barrel that leaves the shop (burst
// for good, handed over with an order, a design taken out of the book)
// loses its entry, so a new copy starts fresh.
//
// The order bench's rifle keeps its own wear (TakenOrder.wear), so each
// rifle wears its own barrel (playtest, 30 Nov 2026: shooting an order
// rifle wore the match rifle's barrel, and a match wore the order's).
// wearBook picks the right one for a bench.
//
// Pure: no DOM, no clock, no dice. Everything returns a new Career.

import { PARTS, UNLOCKS, type BoreId } from '../data';
import { SHOP } from '../data/season';
import { WEAR, type WearKind } from '../data/wear';
import { getMatchType, type MatchTypeId } from '../data/matches';
import type { Career } from './career';
import { dollars, type Rifle } from './rifle';

export type WearState = 'fresh' | 'worn' | 'shot-out';

/** Wear points a barrel takes before it's shot out. */
export function barrelLife(career: Pick<Career, 'designs'>, partId: string): number {
  const design = career.designs.find((d) => d.id === partId);
  if (design) {
    const base = WEAR.designLife[design.material] ?? WEAR.defaultLife;
    return Math.max(200, base + WEAR.designLifePerContour * (design.sliders.contour ?? 0));
  }
  return WEAR.life[partId] ?? WEAR.defaultLife;
}

/** Wear points from some shots of one kind, in one bore class. */
export function wearPoints(kind: WearKind, shots: number, bore: BoreId): number {
  return Math.max(0, shots) * WEAR.kind[kind] * WEAR.bore[bore];
}

/** How much of a barrel's life is used, 0 (new) upwards; 1 or more is shot out. */
export function wearShare(career: Pick<Career, 'designs' | 'barrelWear'>, partId: string): number {
  return (career.barrelWear[partId] ?? 0) / barrelLife(career, partId);
}

export function wearState(share: number): WearState {
  if (share >= WEAR.shotOutShare) return 'shot-out';
  return share >= WEAR.freshShare ? 'worn' : 'fresh';
}

/** "Fresh", "Worn", "Shot out", for the meter's word. */
export const WEAR_WORD: Record<WearState, string> = { fresh: 'Fresh', worn: 'Worn', 'shot-out': 'Shot out' };

/** Accuracy points a barrel this worn costs: none while fresh, up to WEAR.maxLoss once shot out. */
export function accuracyLoss(share: number): number {
  const span = WEAR.shotOutShare - WEAR.freshShare;
  const t = Math.min(1, Math.max(0, (share - WEAR.freshShare) / span));
  return Math.round(t * WEAR.maxLoss);
}

/** Share of life left, 0 to 100, for the meter. */
export function lifeLeftPercent(share: number): number {
  return Math.max(0, Math.min(100, Math.round((1 - share) * 100)));
}

/**
 * The rifle as it really shoots, with its barrel's wear taken off its
 * accuracy. Use it for the grouping test, the heat string and matches.
 * (The proof bench tests toughness, which wear doesn't touch.)
 */
export function wornRifle(rifle: Rifle, career: Pick<Career, 'designs' | 'barrelWear'>): Rifle {
  const loss = accuracyLoss(wearShare(career, rifle.build.parts.barrel));
  if (loss === 0) return rifle;
  return { ...rifle, stats: { ...rifle.stats, accuracy: Math.max(0, rifle.stats.accuracy - loss) } };
}

/** Adds wear to one barrel (one decimal place is kept). */
export function addWear(career: Career, partId: string, points: number): Career {
  if (points <= 0 || !PARTS.some((p) => p.id === partId && p.slot === 'barrel')) return career;
  const now = (career.barrelWear[partId] ?? 0) + points;
  return { ...career, barrelWear: { ...career.barrelWear, [partId]: Math.round(now * 10) / 10 } };
}

/** Wears the barrel on a rifle for some shots of one kind. */
export function wearRifle(career: Career, rifle: Pick<Rifle, 'build'>, kind: WearKind, shots: number): Career {
  return addWear(career, rifle.build.parts.barrel, wearPoints(kind, shots, rifle.build.bore));
}

/** Which rifle: your own match rifle, or the one on the order bench. */
export type WearOn = 'own' | 'order';

/**
 * The wear to read for one rifle: your own barrels' (Career.barrelWear), or
 * the order rifle's own (from new when the order was taken). With no order
 * taken, the order bench is your own.
 */
export function wearBook(career: Career, on: WearOn): Pick<Career, 'designs' | 'barrelWear'> {
  const taken = career.orders.taken;
  if (on === 'own' || !taken) return career;
  return { designs: career.designs, barrelWear: taken.wear ?? {} };
}

/** Wears the barrel on the rifle on one bench for some shots of one kind. */
export function wearRifleOn(career: Career, on: WearOn, rifle: Pick<Rifle, 'build'>, kind: WearKind, shots: number): Career {
  const taken = career.orders.taken;
  if (on === 'own' || !taken) return wearRifle(career, rifle, kind, shots);
  // The same sum as addWear, kept on the order instead.
  const book = addWear({ ...career, barrelWear: taken.wear ?? {} }, rifle.build.parts.barrel, wearPoints(kind, shots, rifle.build.bore)).barrelWear;
  return { ...career, orders: { ...career.orders, taken: { ...taken, wear: book } } };
}

/** Shots fired in a match of this type (every stage's shots). */
export function matchShots(type: MatchTypeId): number {
  return getMatchType(type).stages.reduce((a, s) => a + s.shots, 0);
}

/** Wears the barrel on the match rifle for a whole match. */
export function wearFromMatch(career: Career, rifle: Pick<Rifle, 'build'>, type: MatchTypeId): Career {
  return wearRifle(career, rifle, 'match', matchShots(type));
}

/** Forgets the wear on parts that have left the shop, so a new copy starts fresh. */
export function forgetWear(career: Career, partIds: readonly string[]): Career {
  const gone = partIds.filter((id) => id in career.barrelWear);
  if (gone.length === 0) return career;
  const barrelWear = { ...career.barrelWear };
  for (const id of gone) delete barrelWear[id];
  return { ...career, barrelWear };
}

/** What re-barrelling costs: a share of the barrel's price, or the machine shop's cheaper share. */
export function rebarrelCost(career: Pick<Career, 'tier'>, partId: string): number {
  const part = PARTS.find((p) => p.id === partId);
  if (!part) return 0;
  const share = career.tier >= UNLOCKS.machineShop ? SHOP.remakeShare : WEAR.rebarrelShare;
  return Math.round((part.cost * share) / 10) * 10;
}

/** Shop hours a re-barrel takes. */
export function rebarrelHours(career: Pick<Career, 'tier'>): number {
  return career.tier >= UNLOCKS.machineShop ? WEAR.machineShopHours : WEAR.rebarrelHours;
}

/** Why this barrel can't be re-barrelled now, or null if it can. */
export function rebarrelProblem(career: Career, partId: string, on: WearOn = 'own'): string | null {
  if (!career.owned.includes(partId)) return 'Buy the barrel first: a new one is fresh anyway.';
  if (!wearBook(career, on).barrelWear[partId]) return 'It’s brand new.';
  if (career.shopHours < rebarrelHours(career)) return `A re-barrel takes ${rebarrelHours(career)} h of shop time.`;
  if (career.money < rebarrelCost(career, partId)) return `Not enough money: it costs ${dollars(rebarrelCost(career, partId))}.`;
  return null;
}

/** Fits a fresh copy of the barrel: its wear goes back to nothing. Null if it can't be done now. */
export function rebarrel(career: Career, partId: string, on: WearOn = 'own'): Career | null {
  if (rebarrelProblem(career, partId, on)) return null;
  const paid = { ...career, money: career.money - rebarrelCost(career, partId), shopHours: career.shopHours - rebarrelHours(career) };
  const taken = paid.orders.taken;
  if (on === 'order' && taken) {
    const wear = { ...(taken.wear ?? {}) };
    delete wear[partId];
    return { ...paid, orders: { ...paid.orders, taken: { ...taken, wear } } };
  }
  return forgetWear(paid, [partId]);
}
