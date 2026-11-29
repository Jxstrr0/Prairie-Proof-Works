// Custom orders (data/orders.ts): the board of briefs, taking one, keeping
// track of how its rifle has tested, and handing it over.
//
// One order at a time. Its rifle sits on its own bench (OrderBook.taken's
// build), so your match rifle stays where it is. Test results count only
// for the exact rifle that was tested: change a part and it has to be
// tested again, the same as the house proof.
//
// Everything returns a new Career; nothing here changes the one passed in.

import { BORES, LAYOUTS, PARTS, SLOTS, STATS, type BoreId } from '../data';
import { ORDERS, ORDER_BRIEFS, getBrief, getCustomer, type GradeNeed, type OrderBrief } from '../data/orders';
import { SEASON } from '../data/season';
import type { Career } from './career';
import { starterOwned } from './career';
import { proofKey } from './proof';
import { createStream } from './random';
import type { Grade } from './report';
import { assembleRifle, starterBuild, type Build } from './rifle';

/** The order you're working on. */
export interface TakenOrder {
  briefId: string;
  /** The rifle on the order bench. */
  build: Build;
  /** Index in SEASON of the match it's due before: hand it over before that match is shot. */
  dueBefore: number;
  /** Best grades so far on the rifle with this proof key (an exact build). */
  tested: { key: string; group: Grade | null; heat: Grade | null };
}

export interface OrderBook {
  taken: TakenOrder | null;
  /** Briefs finished or dropped this season: they don't come back until next season. */
  done: string[];
  /** Orders handed over, all career. */
  delivered: number;
  /** The customer whose order just ran out, to tell the player once (null once told). */
  lapsed: string | null;
}

export function newOrderBook(): OrderBook {
  return { taken: null, done: [], delivered: 0, lapsed: null };
}

const GRADES: readonly Grade[] = ['A', 'B', 'C', 'D', 'F'];

/** Whether `got` is `need` or better. */
export function gradeMeets(got: Grade | null, need: GradeNeed): boolean {
  return got !== null && GRADES.indexOf(got) <= GRADES.indexOf(need);
}

/** The better of two grades (null counts as no result). */
function better(a: Grade | null, b: Grade): Grade {
  return a !== null && GRADES.indexOf(a) <= GRADES.indexOf(b) ? a : b;
}

/** The layouts a brief allows that your workshop can build in its bore. */
export function briefLayouts(brief: OrderBrief, tier: number): string[] {
  return LAYOUTS.filter((l) => (!brief.layouts || brief.layouts.includes(l.id)) && l.bores.includes(brief.bore) && l.unlockTier <= tier).map((l) => l.id);
}

function boreOpen(bore: BoreId, tier: number): boolean {
  return (BORES.find((b) => b.id === bore)?.unlockTier ?? 9) <= tier;
}

/** Briefs a customer could bring in now: open at your workshop level and not done this season. */
export function eligibleBriefs(career: Career): OrderBrief[] {
  const book = career.orders;
  return ORDER_BRIEFS.filter(
    (b) => b.tier <= career.tier && boreOpen(b.bore, career.tier) && briefLayouts(b, career.tier).length > 0 && !book.done.includes(b.id) && book.taken?.briefId !== b.id,
  );
}

/**
 * The order board before the next match: a couple of briefs, picked from
 * a seed made of the season and the match, so it stays the same until
 * the match is shot. Empty once the season is over.
 */
export function orderBoard(career: Career): OrderBrief[] {
  if (career.next >= SEASON.length) return [];
  const pool = eligibleBriefs(career);
  const stream = createStream(`orders|${career.season}|${career.next}`, 'board');
  const picked: OrderBrief[] = [];
  while (pool.length > 0 && picked.length < ORDERS.offers) {
    const [brief] = pool.splice(stream.int(0, pool.length - 1), 1);
    if (brief) picked.push(brief);
  }
  return picked;
}

/** Takes an order from the board. Null if you're already working on one or it isn't on the board. */
export function takeOrder(career: Career, briefId: string): Career | null {
  if (career.orders.taken) return null;
  const brief = orderBoard(career).find((b) => b.id === briefId);
  // Start on a layout you own if one will do, otherwise the cheapest.
  const cost = (id: string): number => (career.owned.includes(id) ? 0 : (LAYOUTS.find((l) => l.id === id)?.cost ?? 0));
  const layout = brief ? [...briefLayouts(brief, career.tier)].sort((a, b) => cost(a) - cost(b))[0] : undefined;
  if (!brief || !layout) return null;
  const build = starterBuild(layout, brief.bore);
  const taken: TakenOrder = {
    briefId,
    build,
    dueBefore: Math.min(SEASON.length - 1, career.next + ORDERS.dueMatches - 1),
    tested: { key: proofKey(assembleRifle(build)), group: null, heat: null },
  };
  return { ...career, orders: { ...career.orders, taken, lapsed: null } };
}

/** Puts a new rifle on the order bench (from the Build screen). */
export function setOrderBuild(career: Career, build: Build): Career {
  const taken = career.orders.taken;
  if (!taken) return career;
  return { ...career, orders: { ...career.orders, taken: { ...taken, build } } };
}

/**
 * Notes a range test on the order rifle. Only results for the exact rifle
 * on the order bench count; a different rifle starts a fresh record.
 */
export function recordOrderTest(career: Career, test: 'group' | 'heat', grade: Grade, build: Build): Career {
  const taken = career.orders.taken;
  if (!taken) return career;
  const key = proofKey(assembleRifle(build));
  if (key !== proofKey(assembleRifle(taken.build))) return career;
  const tested = taken.tested.key === key ? taken.tested : { key, group: null, heat: null };
  const next = test === 'group' ? { ...tested, group: better(tested.group, grade) } : { ...tested, heat: better(tested.heat, grade) };
  return { ...career, orders: { ...career.orders, taken: { ...taken, tested: next } } };
}

/** One line of a brief, and whether the rifle on the order bench meets it. */
export interface Need {
  text: string;
  met: boolean;
  /** Where it stands now, in a few words ("Grade C so far", "4.6 kg"). */
  now: string;
}

const listOr = (names: string[]): string => (names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`);

/**
 * The brief as a checklist for the rifle on the order bench. `stamped` is
 * whether that exact rifle has the house proof.
 */
export function orderNeeds(brief: OrderBrief, taken: TakenOrder, stamped: boolean): Need[] {
  const rifle = assembleRifle(taken.build);
  const key = proofKey(rifle);
  const tested = taken.tested.key === key ? taken.tested : { group: null, heat: null };
  const needs: Need[] = [];
  const bore = BORES.find((b) => b.id === brief.bore);
  needs.push({ text: bore?.name ?? brief.bore, met: rifle.bore.id === brief.bore, now: rifle.bore.name });
  if (brief.layouts) {
    const names = brief.layouts.map((id) => LAYOUTS.find((l) => l.id === id)?.name ?? id);
    needs.push({ text: listOr(names), met: brief.layouts.includes(rifle.layout.id), now: rifle.layout.name });
  }
  if (brief.wantsPart) {
    const names = brief.wantsPart.map((id) => PARTS.find((p) => p.id === id)?.name.toLowerCase() ?? id);
    const has = SLOTS.some((s) => brief.wantsPart?.includes(taken.build.parts[s.id]));
    needs.push({ text: `With a ${listOr(names)}`, met: has, now: has ? 'Fitted' : 'Not fitted' });
  }
  if (brief.maxWeightKg !== undefined) {
    needs.push({ text: `${brief.maxWeightKg.toFixed(1)} kg or lighter`, met: rifle.weightKg <= brief.maxWeightKg, now: `${rifle.weightKg.toFixed(1)} kg` });
  }
  for (const stat of STATS) {
    const min = brief.minStats?.[stat.id];
    if (min === undefined) continue;
    needs.push({ text: `${stat.name} ${min} or more`, met: rifle.stats[stat.id] >= min, now: `${rifle.stats[stat.id]}` });
  }
  if (brief.group) {
    needs.push({
      text: `Grouping test grade ${brief.group} or better, on the paper lane`,
      met: gradeMeets(tested.group, brief.group),
      now: tested.group ? `Grade ${tested.group} so far` : 'Not tested yet',
    });
  }
  if (brief.heat) {
    needs.push({
      text: `Heat string grade ${brief.heat} or better`,
      met: gradeMeets(tested.heat, brief.heat),
      now: tested.heat ? `Grade ${tested.heat} so far` : 'Not tested yet',
    });
  }
  needs.push({ text: 'The house proof', met: stamped, now: stamped ? 'Stamped' : 'Not proved yet' });
  return needs;
}

/** The parts and layout that leave with the order rifle: everything on it except the starter stock. */
export function partsLeaving(build: Build): string[] {
  const keep = new Set(starterOwned());
  return [build.layout, ...SLOTS.map((s) => build.parts[s.id])].filter((id) => !keep.has(id));
}

/** Hands the order over and takes the pay. Null if there's no order or the rifle doesn't meet the brief. */
export function deliverOrder(career: Career, stamped: boolean): Career | null {
  const taken = career.orders.taken;
  const brief = taken ? getBrief(taken.briefId) : undefined;
  if (!taken || !brief || !orderNeeds(brief, taken, stamped).every((n) => n.met)) return null;
  const leaving = new Set(partsLeaving(taken.build));
  return {
    ...career,
    money: career.money + brief.pay,
    owned: career.owned.filter((id) => !leaving.has(id)),
    orders: { ...career.orders, taken: null, done: [...career.orders.done, brief.id], delivered: career.orders.delivered + 1 },
  };
}

/** Gives up on the order. Parts you bought for it stay yours. */
export function dropOrder(career: Career): Career {
  const taken = career.orders.taken;
  if (!taken) return career;
  return { ...career, orders: { ...career.orders, taken: null, done: [...career.orders.done, taken.briefId] } };
}

/**
 * After a match: an order whose due date has passed lapses (the customer
 * goes elsewhere). Called by the career when it moves past a match.
 */
export function lapseOrders(career: Career): Career {
  const taken = career.orders.taken;
  if (!taken || career.next <= taken.dueBefore) return career;
  const brief = getBrief(taken.briefId);
  return {
    ...career,
    orders: { ...career.orders, taken: null, done: [...career.orders.done, taken.briefId], lapsed: brief ? getCustomer(brief.customer).name : null },
  };
}

/** "the Mud Season Steel" for a due date. */
export function dueLabel(taken: TakenOrder): string {
  const m = SEASON[taken.dueBefore];
  return m ? `the ${m.name}` : 'the end of the season';
}

/** The customer's first name, for buttons and the bench switch ("Lorna’s rifle"). */
export function firstName(customerId: string): string {
  return getCustomer(customerId).name.split(' ')[0] ?? '';
}
