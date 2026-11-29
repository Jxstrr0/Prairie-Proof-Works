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
  },
];

export const ORDERS = {
  /** Orders on the board at once. */
  offers: 2,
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
