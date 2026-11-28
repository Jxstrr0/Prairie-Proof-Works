// The points race: four rival shops (docs/NAMES.md, approved by Kelbo)
// field a rifle and a shooter in every Grid Road Series match. Points go
// by finishing place; the top builder at season's end is Builder of the
// Year. No sabotage, just standings.
//
// Each shop picks parts its own way (its `style`), and its workshop grows
// through the season, so the rivals get tougher as the year goes on.
//
// The ids are the shops' first names; they stay the same so old saves keep
// their standings. Only the `shop` name shows in the game.

import type { MatchTypeId } from './matches';
import type { BoreId, StatId, Tier } from './types';

export type RivalStyle = 'master' | 'cheap' | 'money' | 'upstart';

export interface Rival {
  id: string;
  shop: string;
  builder: string;
  /** Their shooter's id in RIVAL_SHOOTERS (matches.ts). */
  shooterId: string;
  style: RivalStyle;
  blurb: string;
  /** Their workshop level at the season opener; it grows from there. */
  startTier: Tier;
  /** What they'll spend on a rifle at the season opener, in $; it grows from there. */
  startBudget: number;
  /** Stats they like more than most (on top of what each match wants). */
  likes: Partial<Record<StatId, number>>;
  /** How much they mind the price: 0 never, 1 a lot. */
  thrift: number;
  /** How wild their part picks are: 0 always the "best", 1 anything goes. */
  wildness: number;
}

export const RIVALS: readonly Rival[] = [
  {
    id: 'gustafson',
    shop: 'Fieldstone Rifleworks',
    builder: 'Ingrid Gustafson',
    shooterId: 'colby',
    style: 'master',
    blurb: 'The old master. Heavy, stiff, accurate rifles; slow to change.',
    startTier: 0,
    startBudget: 2800,
    likes: { stiffness: 1, accuracy: 0.5 },
    thrift: 0.2,
    wildness: 0,
  },
  {
    id: 'fencepost',
    shop: 'Baling Wire Rifle Co.',
    builder: 'Lyle Trask',
    shooterId: 'danica',
    style: 'cheap',
    blurb: 'Cheap and cheerful. Light builds that run hot.',
    startTier: 0,
    startBudget: 1800,
    likes: { handling: 1 },
    thrift: 1,
    wildness: 0,
  },
  {
    id: 'hailstone',
    shop: 'Brass Rail Match Rifles',
    builder: 'Corinne Lalonde',
    shooterId: 'max',
    style: 'money',
    blurb: 'The money shop. Best parts, big entry list, a bit flashy.',
    startTier: 1,
    startBudget: 3200,
    likes: { accuracy: 0.5 },
    thrift: 0,
    wildness: 0,
  },
  {
    id: 'quarterline',
    shop: 'Breaker Bar Custom',
    builder: 'Bo Nakamura',
    shooterId: 'tilly',
    style: 'upstart',
    blurb: 'The young upstart. Tries wild ideas, wins or breaks.',
    startTier: 0,
    startBudget: 2400,
    likes: {},
    thrift: 0.3,
    wildness: 0.8,
  },
];

/** Your shop's id and name in the standings. */
export const PLAYER_ID = 'you';
export const PLAYER_SHOP = 'Prairie Proof Works';

export const RACE = {
  /** Points for 1st to 5th. */
  points: [10, 7, 5, 3, 1],
  /** The First Frost Finals count double. */
  finalsMultiplier: 2,
  finalsId: 'first-frost-finals',
  /** A rival's workshop grows one level every this many matches (and one per season). */
  matchesPerTier: 4,
  /** A rival's rifle budget grows this much per match, and this much per season, in $. */
  budgetPerMatch: 100,
  budgetPerSeason: 600,
  /** Part picking: every stat counts a little even if the match doesn't care. */
  baseWant: 0.1,
  /** Part picking: $ per point of score a thrifty shop gives up. */
  dollarsPerPoint: 40,
  /** Part picking: how far a wild shop's taste can swing (score points). */
  wildSwing: 16,
};

/** What each kind of match wants from a rifle: weights on each stat when a rival picks parts. */
export const MATCH_WANTS: Record<MatchTypeId, Partial<Record<StatId, number>>> = {
  benchrest: { accuracy: 3, stiffness: 1.5, cooling: 0.5 },
  silhouette: { accuracy: 2, handling: 1.5, stiffness: 0.5 },
  'long-range': { accuracy: 3, stiffness: 1, weather: 0.5, cooling: 0.5 },
  'speed-steel': { handling: 3, accuracy: 1, cooling: 0.5 },
  biathlon: { handling: 2, accuracy: 1.5, weather: 2 },
  lever: { handling: 2.5, accuracy: 1.5 },
  mixed: { accuracy: 2, handling: 1.5, stiffness: 1, cooling: 0.5 },
  championship: { accuracy: 2, handling: 1.5, weather: 1.5, stiffness: 0.5, cooling: 0.5 },
};

/**
 * The layout and bore a rival takes to each kind of match, best first; they
 * use the first one their workshop has unlocked and the match allows.
 */
export const MATCH_RIFLES: Record<MatchTypeId, readonly [string, BoreId][]> = {
  benchrest: [['benchrest-special', 'mid'], ['falling-block', 'mid'], ['bolt-short', 'mid']],
  silhouette: [['bolt-short', 'mid'], ['falling-block', 'mid']],
  'long-range': [['bolt-long', 'long'], ['bolt-medium', 'long'], ['bolt-medium', 'mid']],
  'speed-steel': [['semi-auto', 'small'], ['pump', 'small']],
  biathlon: [['straight-pull', 'small'], ['bolt-short', 'small']],
  lever: [['lever', 'small']],
  mixed: [['bolt-short', 'mid'], ['falling-block', 'mid']],
  championship: [['bolt-short', 'mid'], ['falling-block', 'mid']],
};
