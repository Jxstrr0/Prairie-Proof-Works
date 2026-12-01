// Custom orders: customers who walk into the shop with a brief for a rifle
// of their own. Take one order at a time, build it on the order bench,
// prove it on the range, and hand it over for the pay.
//
// The rifle leaves with its parts, so any part you fit to it goes out of
// your stock (the plain starter parts stay: the shop keeps a box of
// those). Your profit is the pay less what the parts cost you.
//
// Customers are from docs/NAMES.md. Every brief needs the house proof; the
// rest is in the brief. Grades are the range test grades (A best, D
// worst): the grouping test counts on the paper lane only, and the heat
// string at any pace.
//
// tests/orders.test.ts builds a rifle for every brief to check it can be
// done with the parts open at its workshop level, and that it pays.

import type { BoreId, Stats, Tier } from './types';

export interface Customer {
  id: string;
  name: string;
  /** Who they are, in a line. */
  blurb: string;
}

export const CUSTOMERS: readonly Customer[] = [
  { id: 'lorna', name: 'Lorna Fedoruk', blurb: 'Retired benchrest shooter. Wants one last tack-driver.' },
  { id: 'marty', name: 'Marty Oyelaran', blurb: 'New to the sport, small budget, wants something that just works.' },
  { id: 'wes', name: 'Wes Dumont', blurb: 'Runs the junior lever shoot. Light rifles, gentle kick.' },
  { id: 'bev', name: 'Bev Strand', blurb: 'Long-range shooter. Picky about wind and weight.' },
  { id: 'tomas', name: 'Tomas Varga', blurb: 'Biathlete from the Snowfence trails. Light and cold-proof.' },
  { id: 'dot', name: 'Dot Haugen', blurb: 'Likes odd layouts and fine finishes. Pays well for pretty.' },
  // The two clubs only come to a shop with a name (reputation stars).
  { id: 'windrow-team', name: 'Windrow Long Range Team', blurb: 'A club team from Windrow Range. Big orders, high standards.' },
  { id: 'rail-spur-club', name: 'Rail Spur Cowboy Club', blurb: 'The lever-match regulars from Rail Spur Rifle Club. Fast, tough and fun.' },
];

/** A grade a test has to reach, or better. */
export type GradeNeed = 'A' | 'B' | 'C' | 'D';

export interface OrderBrief {
  id: string;
  customer: string;
  /** What they say at the counter. */
  ask: string;
  bore: BoreId;
  /** Only these action layouts will do. Leave out for any. */
  layouts?: readonly string[];
  /** Grouping test grade on the paper lane, or better. */
  group?: GradeNeed;
  /** Heat string grade, any pace, or better. */
  heat?: GradeNeed;
  /** The finished rifle must weigh this much or less, in kg. */
  maxWeightKg?: number;
  /** The finished rifle's stats must reach these. */
  minStats?: Partial<Stats>;
  /** One of these parts must be on it (a fussy customer). */
  wantsPart?: readonly string[];
  /** What they pay on hand-over, in $. */
  pay: number;
  /** Offered once your workshop is at this level, so the parts it needs are open. */
  tier: Tier;
  /** Offered once the shop has this many reputation stars (0 to 5). Leave out for 0. */
  stars?: number;
}

export const ORDER_BRIEFS: readonly OrderBrief[] = [
  {
    id: 'marty-first',
    customer: 'marty',
    ask: 'My first proper rifle. Nothing fancy. It just has to hit what I aim at.',
    bore: 'small',
    group: 'D',
    pay: 450,
    tier: 0,
  },
  {
    id: 'marty-steel',
    customer: 'marty',
    ask: 'The steel matches look fun. It has to keep going when it gets warm.',
    bore: 'mid',
    heat: 'C',
    pay: 650,
    tier: 0,
  },
  {
    id: 'wes-junior',
    customer: 'wes',
    ask: 'For the junior lever shoot. Light, easy to hold, kind to small shoulders.',
    bore: 'small',
    layouts: ['lever', 'break-open', 'pump'],
    maxWeightKg: 4.2,
    minStats: { handling: 60 },
    pay: 600,
    tier: 0,
  },
  {
    id: 'lorna-bench',
    customer: 'lorna',
    ask: 'One last tack-driver for the bench. It has to group, and I’ll know if it doesn’t.',
    bore: 'mid',
    layouts: ['falling-block', 'bolt-short', 'bolt-medium', 'benchrest-special'],
    group: 'C',
    pay: 2050,
    tier: 0,
  },
  {
    id: 'tomas-training',
    customer: 'tomas',
    ask: 'For training laps on the trails. Light, and it can’t mind the cold.',
    bore: 'small',
    maxWeightKg: 4.6,
    minStats: { weather: 58 },
    pay: 650,
    tier: 0,
  },
  {
    id: 'dot-walnut',
    customer: 'dot',
    ask: 'Walnut, please. Real wood on a pretty little rifle, and it should shoot straight too.',
    bore: 'small',
    layouts: ['break-open', 'falling-block', 'lever'],
    wantsPart: ['stock-walnut'],
    group: 'C',
    pay: 2100,
    tier: 0,
  },
  {
    id: 'bev-wind',
    customer: 'bev',
    ask: 'A bolt gun that holds its zero in a long string and groups well. Wind I can handle myself.',
    bore: 'mid',
    layouts: ['bolt-short', 'bolt-medium'],
    group: 'C',
    heat: 'C',
    pay: 2100,
    tier: 0,
  },
  {
    id: 'wes-speed',
    customer: 'wes',
    ask: 'Our older juniors want to try speed steel. Quick handling and it can’t quit when it’s hot.',
    bore: 'small',
    layouts: ['lever', 'pump', 'semi-auto'],
    heat: 'C',
    minStats: { handling: 62 },
    pay: 950,
    tier: 1,
  },
  {
    id: 'dot-ceramic',
    customer: 'dot',
    ask: 'A falling block in a ceramic finish. Pale and smooth. Oh, and it must group well.',
    bore: 'mid',
    layouts: ['falling-block'],
    wantsPart: ['finish-ceramic'],
    group: 'B',
    pay: 3850,
    tier: 1,
    stars: 1,
  },
  {
    id: 'bev-long',
    customer: 'bev',
    ask: 'Now the real thing: a long range bolt gun that groups tight. Under the weight limit, with room to spare.',
    bore: 'long',
    layouts: ['bolt-medium', 'bolt-long'],
    group: 'B',
    maxWeightKg: 9.4,
    pay: 3450,
    tier: 1,
    stars: 1,
  },
  {
    id: 'lorna-small',
    customer: 'lorna',
    ask: 'A small bore benchrest special. I want an A. I’ve waited forty years for an A.',
    bore: 'small',
    layouts: ['benchrest-special'],
    group: 'A',
    pay: 4800,
    tier: 2,
    stars: 2,
  },
  {
    id: 'tomas-race',
    customer: 'tomas',
    ask: 'A race rifle for the biathlon. Straight-pull, light, cold-proof, and it has to group.',
    bore: 'small',
    layouts: ['straight-pull'],
    maxWeightKg: 4.2,
    minStats: { weather: 64 },
    group: 'C',
    pay: 3950,
    tier: 3,
    stars: 2,
  },
  {
    id: 'rail-spur-lever',
    customer: 'rail-spur-club',
    ask: 'A lever rifle for the club’s fast stages. Quick in the hands, and it can’t quit when the barrel’s hot.',
    bore: 'mid',
    layouts: ['lever'],
    heat: 'C',
    minStats: { handling: 60 },
    pay: 1600,
    tier: 1,
    stars: 1,
  },
  {
    id: 'rail-spur-match',
    customer: 'rail-spur-club',
    ask: 'Our match rifle for the Saddle Up. Groups well, runs hot all afternoon, and still light enough to swing.',
    bore: 'small',
    layouts: ['lever', 'pump'],
    group: 'C',
    heat: 'B',
    maxWeightKg: 4.8,
    pay: 2800,
    tier: 2,
    stars: 3,
  },
  {
    id: 'windrow-team',
    customer: 'windrow-team',
    ask: 'A team rifle for the long matches. Tight groups, a long string without walking, and light enough to carry out to the mound.',
    bore: 'long',
    layouts: ['bolt-medium', 'bolt-long'],
    group: 'B',
    heat: 'C',
    maxWeightKg: 9.5,
    pay: 3850,
    tier: 2,
    stars: 2,
  },
  {
    id: 'windrow-record',
    customer: 'windrow-team',
    ask: 'We want the range record. Bring us a long range rifle that groups an A, weather and all.',
    bore: 'long',
    group: 'A',
    minStats: { weather: 50 },
    pay: 5600,
    tier: 4,
    stars: 4,
  },
];

export const ORDERS = {
  /** Orders on the board at once, and with three reputation stars or more. */
  offers: 2,
  offersWithName: 3,
  /**
   * Matches feed the counter (Kelbo, 1 Dec 2026, after playtest round 3):
   * after a skipped match one fewer customer comes in (never fewer than
   * one), and after a medal one more, the best-paying brief going.
   */
  skipOffers: -1,
  medalOffers: 1,
  /** Reputation points for 1 to 5 stars. */
  starPoints: [2, 5, 9, 14, 20],
  /** Points for a delivered order, plus one for each grade better than the brief asked (up to bonusSteps). */
  deliverPoints: 1,
  /** Pay on top for each grade better than the brief asked, as a share of the pay, up to bonusSteps grades. */
  bonusShare: 0.1,
  bonusSteps: 2,
  /** Points lost when an order lapses or you drop it. Never below 0. */
  lapsePoints: 2,
  dropPoints: 1,
  /** An order taken before a match is due before the match after it, so two gaps of shop time. */
  dueMatches: 2,
} as const;

export function getCustomer(id: string): Customer {
  const c = CUSTOMERS.find((x) => x.id === id);
  if (!c) throw new Error(`Unknown customer: ${id}`);
  return c;
}

export function getBrief(id: string): OrderBrief | undefined {
  return ORDER_BRIEFS.find((b) => b.id === id);
}
