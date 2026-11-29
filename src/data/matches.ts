// Match types and shooters. All names are on docs/NAMES.md (approved by
// Kelbo). Distances are in metres and targets in mm, game numbers only.
//
// Four ways to score:
//   rings:  ring score on paper cards (higher is better)
//   plates: steel plates knocked down (higher is better)
//   time:   every plate must be hit; misses add penalty seconds (lower is better)
//   points: the mixed finals and the championship. Each stage is scored its
//           own way, then turned into points out of 100 (time against the
//           stage's par), and added up.
//
// Silhouette plates are plain shapes (circles, squares, diamonds), never
// animals or people.

import type { BoreId } from './types';

export type MatchTypeId = 'benchrest' | 'silhouette' | 'long-range' | 'speed-steel' | 'biathlon' | 'lever' | 'mixed' | 'championship';
export type Scoring = 'rings' | 'plates' | 'time' | 'points';
/** How one stage is scored (a mixed match's stages each pick one). */
export type StageScoring = 'rings' | 'plates' | 'time';
export type Posture = 'bench' | 'prone' | 'standing';
export type PlateShape = 'circle' | 'square' | 'diamond';

/** The calls you can make before a stage. */
export type CallId = 'steady' | 'lull' | 'rest' | 'push';

export interface StageSpec {
  name: string;
  shots: number;
  distanceM: number;
  posture: Posture;
  /** Plate size across (mm). Not used on paper. */
  plateMm?: number;
  plateShape?: PlateShape;
  /** Seconds on skis before the stage (biathlon). */
  skiS?: number;
  /** Mixed finals only: this stage's own rules, standing in for the match's. */
  scoring?: StageScoring;
  ringScale?: number;
  secondsBetween?: number;
  splitS?: number;
  missPenaltyS?: number;
  /** Timed stages in the mixed finals: this time or quicker is a full 100 points. */
  parS?: number;
}

export interface MatchType {
  id: MatchTypeId;
  name: string;
  blurb: string;
  scoring: Scoring;
  stages: readonly StageSpec[];
  /** Typical wind (km/h) and how gusty it is, 0 to 1. Each stage gets its own on the day. */
  windKmh: number;
  gust: number;
  /** Seconds between shots in rings and plates matches. */
  secondsBetween: number;
  /** A shooter's base time per shot in timed matches (seconds). */
  splitS: number;
  /** Seconds added per miss in timed matches (biathlon: the penalty loop). */
  missPenaltyS: number;
  /** Below freezing, the weather stat matters (biathlon). */
  cold: boolean;
  /** Calls you can make before each stage. "Steady on" is always there. */
  calls: readonly CallId[];
  /** What a rifle needs to enter. */
  needs: { layouts?: readonly string[]; bores?: readonly BoreId[]; maxWeightKg?: number };
  /** Paper only: the card's rings at this share of the range card's size (benchrest cards are tighter). */
  ringScale?: number;
  /** Score for gold, silver and bronze (time: at or under; others: at or over). */
  medals: readonly [number, number, number];
}

export interface CallInfo {
  id: CallId;
  name: string;
  blurb: string;
}

export const CALLS: readonly CallInfo[] = [
  { id: 'steady', name: 'Steady on', blurb: 'Shoot the stage as it comes.' },
  { id: 'lull', name: 'Hold for a lull', blurb: 'Wait for the wind to drop, then shoot quickly while it lasts. Much less wind, but the barrel heats faster. Two lulls a match.' },
  { id: 'rest', name: 'Rest the barrel', blurb: 'Start the stage stone cold. Two rests a match.' },
  { id: 'push', name: 'Push the pace', blurb: 'Faster splits, but more heat and a shakier hold.' },
];

export const MATCH_TYPES: readonly MatchType[] = [
  {
    id: 'benchrest',
    name: 'Benchrest',
    blurb: 'Tiny groups from the bench at 100 m. Three cards of five, rings and X count.',
    scoring: 'rings',
    stages: [
      { name: 'Card 1', shots: 5, distanceM: 100, posture: 'bench' },
      { name: 'Card 2', shots: 5, distanceM: 100, posture: 'bench' },
      { name: 'Card 3', shots: 5, distanceM: 100, posture: 'bench' },
    ],
    windKmh: 8,
    gust: 0.35,
    secondsBetween: 30,
    splitS: 0,
    missPenaltyS: 0,
    cold: false,
    calls: ['lull', 'rest'],
    needs: {},
    ringScale: 0.5,
    medals: [148, 140, 125],
  },
  {
    id: 'silhouette',
    name: 'Steel silhouettes',
    blurb: 'Standing, four banks of five plates further out each time. Count the plates that fall.',
    scoring: 'plates',
    stages: [
      { name: 'Circles at 100 m', shots: 5, distanceM: 100, posture: 'standing', plateMm: 150, plateShape: 'circle' },
      { name: 'Squares at 150 m', shots: 5, distanceM: 150, posture: 'standing', plateMm: 180, plateShape: 'square' },
      { name: 'Diamonds at 200 m', shots: 5, distanceM: 200, posture: 'standing', plateMm: 200, plateShape: 'diamond' },
      { name: 'Circles at 250 m', shots: 5, distanceM: 250, posture: 'standing', plateMm: 220, plateShape: 'circle' },
    ],
    windKmh: 12,
    gust: 0.4,
    secondsBetween: 20,
    splitS: 0,
    missPenaltyS: 0,
    cold: false,
    calls: ['lull', 'rest'],
    needs: {},
    medals: [18, 15, 12],
  },
  {
    id: 'long-range',
    name: 'Long range',
    blurb: 'Prone at 300, 500 and 700 m. The wind is the match: read it, or wait it out.',
    scoring: 'rings',
    stages: [
      { name: '300 m', shots: 5, distanceM: 300, posture: 'prone' },
      { name: '500 m', shots: 5, distanceM: 500, posture: 'prone' },
      { name: '700 m', shots: 5, distanceM: 700, posture: 'prone' },
    ],
    windKmh: 16,
    gust: 0.45,
    secondsBetween: 40,
    splitS: 0,
    missPenaltyS: 0,
    cold: false,
    calls: ['lull', 'rest'],
    needs: { bores: ['mid', 'long'] },
    medals: [140, 128, 118],
  },
  {
    id: 'speed-steel',
    name: 'Speed steel',
    blurb: 'Five strings of five plates against the clock. Misses cost seconds and the barrel runs hot.',
    scoring: 'time',
    stages: [
      { name: 'String 1', shots: 5, distanceM: 25, posture: 'standing', plateMm: 60, plateShape: 'square' },
      { name: 'String 2', shots: 5, distanceM: 30, posture: 'standing', plateMm: 60, plateShape: 'circle' },
      { name: 'String 3', shots: 5, distanceM: 35, posture: 'standing', plateMm: 60, plateShape: 'diamond' },
      { name: 'String 4', shots: 5, distanceM: 40, posture: 'standing', plateMm: 60, plateShape: 'circle' },
      { name: 'String 5', shots: 5, distanceM: 45, posture: 'standing', plateMm: 60, plateShape: 'square' },
    ],
    windKmh: 4,
    gust: 0.3,
    secondsBetween: 0,
    splitS: 1.3,
    missPenaltyS: 3,
    cold: false,
    calls: ['rest', 'push'],
    needs: {},
    medals: [30, 38, 48],
  },
  {
    id: 'biathlon',
    name: 'Biathlon',
    blurb: 'Ski a loop, shoot five targets, repeat four times in the cold. Every miss is a penalty loop.',
    scoring: 'time',
    stages: [
      { name: 'Prone 1', shots: 5, distanceM: 50, posture: 'prone', plateMm: 60, plateShape: 'circle', skiS: 150 },
      { name: 'Standing 1', shots: 5, distanceM: 50, posture: 'standing', plateMm: 115, plateShape: 'circle', skiS: 150 },
      { name: 'Prone 2', shots: 5, distanceM: 50, posture: 'prone', plateMm: 60, plateShape: 'circle', skiS: 150 },
      { name: 'Standing 2', shots: 5, distanceM: 50, posture: 'standing', plateMm: 115, plateShape: 'circle', skiS: 150 },
    ],
    windKmh: 7,
    gust: 0.4,
    secondsBetween: 0,
    splitS: 4,
    missPenaltyS: 25,
    cold: true,
    calls: ['push'],
    needs: { bores: ['small'], maxWeightKg: 5.5 },
    medals: [700, 760, 820],
  },
  {
    id: 'lever',
    name: 'Lever match',
    blurb: 'Cowboy-style and fast: four stages of six plates up close. Lever actions only.',
    scoring: 'time',
    stages: [
      { name: 'Stage 1', shots: 6, distanceM: 20, posture: 'standing', plateMm: 50, plateShape: 'square' },
      { name: 'Stage 2', shots: 6, distanceM: 25, posture: 'standing', plateMm: 50, plateShape: 'circle' },
      { name: 'Stage 3', shots: 6, distanceM: 30, posture: 'standing', plateMm: 50, plateShape: 'diamond' },
      { name: 'Stage 4', shots: 6, distanceM: 35, posture: 'standing', plateMm: 50, plateShape: 'square' },
    ],
    windKmh: 4,
    gust: 0.3,
    secondsBetween: 0,
    splitS: 1.6,
    missPenaltyS: 5,
    cold: false,
    calls: ['rest', 'push'],
    needs: { layouts: ['lever'] },
    medals: [36, 42, 50],
  },
  {
    id: 'mixed',
    name: 'Mixed finals',
    blurb: 'A stage of each summer match: a benchrest card, silhouettes, long range and a speed-steel string. Points out of 100 a stage.',
    scoring: 'points',
    stages: [
      { name: 'Benchrest card', shots: 5, distanceM: 100, posture: 'bench', scoring: 'rings', ringScale: 0.5, secondsBetween: 30 },
      { name: 'Diamonds at 200 m', shots: 5, distanceM: 200, posture: 'standing', plateMm: 200, plateShape: 'diamond', scoring: 'plates', secondsBetween: 20 },
      { name: 'Long range, 500 m', shots: 5, distanceM: 500, posture: 'prone', scoring: 'rings', secondsBetween: 40 },
      { name: 'Speed-steel string', shots: 5, distanceM: 35, posture: 'standing', plateMm: 60, plateShape: 'circle', scoring: 'time', splitS: 1.3, missPenaltyS: 3, parS: 5 },
    ],
    windKmh: 10,
    gust: 0.4,
    secondsBetween: 30,
    splitS: 1.3,
    missPenaltyS: 3,
    cold: false,
    calls: ['lull', 'rest', 'push'],
    needs: {},
    medals: [320, 295, 265],
  },
  {
    id: 'championship',
    name: 'Championship',
    blurb: 'The season’s last word: one stage of each kind, in the cold, under the lights. A benchrest card, silhouettes, long range, a speed-steel string, then ski a loop and shoot. Points out of 100 a stage.',
    scoring: 'points',
    stages: [
      { name: 'Benchrest card', shots: 5, distanceM: 100, posture: 'bench', scoring: 'rings', ringScale: 0.5, secondsBetween: 30 },
      { name: 'Squares at 150 m', shots: 5, distanceM: 150, posture: 'standing', plateMm: 180, plateShape: 'square', scoring: 'plates', secondsBetween: 20 },
      { name: 'Long range, 300 m', shots: 5, distanceM: 300, posture: 'prone', scoring: 'rings', secondsBetween: 40 },
      { name: 'Speed-steel string', shots: 5, distanceM: 35, posture: 'standing', plateMm: 60, plateShape: 'circle', scoring: 'time', splitS: 1.3, missPenaltyS: 3, parS: 5 },
      // Ski the loop, then five prone at the biathlon targets. Par is a clean stage with a light rifle.
      { name: 'Ski and shoot', shots: 5, distanceM: 50, posture: 'prone', plateMm: 60, plateShape: 'circle', skiS: 150, scoring: 'time', splitS: 4, missPenaltyS: 25, parS: 172 },
    ],
    windKmh: 8,
    gust: 0.4,
    secondsBetween: 30,
    splitS: 1.3,
    missPenaltyS: 3,
    // It's February: every stage is shot in the cold, so the weather stat counts all match long.
    cold: true,
    calls: ['lull', 'rest', 'push'],
    needs: {},
    medals: [420, 385, 335],
  },
];

export interface Shooter {
  id: string;
  name: string;
  bestAt: MatchTypeId;
  line: string;
}

export const SHOOTERS: readonly Shooter[] = [
  { id: 'jo', name: 'Jo Kowalchuk', bestAt: 'benchrest', line: 'Calm, patient, never rushes a shot.' },
  { id: 'dev', name: 'Dev Sandhu', bestAt: 'speed-steel', line: 'Fast hands, likes a hot barrel a little too much.' },
  { id: 'annika', name: 'Annika Brekke', bestAt: 'biathlon', line: 'Skis hard, shoots cold, doesn’t mind −30.' },
  { id: 'ray', name: 'Ray Lafleur', bestAt: 'long-range', line: 'Reads wind off the grass like a book.' },
  { id: 'hank', name: 'Hank Petrenko', bestAt: 'lever', line: 'Old hand at the cowboy-style match, tells long stories.' },
  { id: 'priya', name: 'Priya Bains', bestAt: 'silhouette', line: 'Methodical; counts every plate out loud.' },
];

/**
 * The second shooter: hired later in a career for a signing fee. With two
 * on the books you pick who goes on the line for each match, so the right
 * specialist can shoot it. Both stay on from season to season.
 */
export const SECOND_SHOOTER = {
  /** Paid once, to hire them. */
  signingFee: 500,
  /** Opens from this season on... */
  fromSeason: 2,
  /** ...or sooner, with this many medals this season. */
  medals: 3,
} as const;

export function getMatchType(id: MatchTypeId): MatchType {
  const t = MATCH_TYPES.find((m) => m.id === id);
  if (!t) throw new Error(`Unknown match type: ${id}`);
  return t;
}

/**
 * The rival shops' shooters (docs/NAMES.md). You can't hire them; they
 * shoot for the four rival builders in the points race (see rivals.ts).
 */
export const RIVAL_SHOOTERS: readonly Shooter[] = [
  { id: 'colby', name: 'Colby Wiens', bestAt: 'long-range', line: 'Quiet, patient, shoots the old master’s heavy rifles.' },
  { id: 'danica', name: 'Danica Moreau', bestAt: 'speed-steel', line: 'Quick on the plates, never waits for a barrel to cool.' },
  { id: 'max', name: 'Max Okonkwo', bestAt: 'benchrest', line: 'Matching shirt, matching case, very tidy groups.' },
  { id: 'tilly', name: 'Tilly Ferris', bestAt: 'silhouette', line: 'Will try any rifle once, and usually twice.' },
];

export function getShooter(id: string): Shooter {
  const s = SHOOTERS.find((x) => x.id === id) ?? RIVAL_SHOOTERS.find((x) => x.id === id);
  if (!s) throw new Error(`Unknown shooter: ${id}`);
  return s;
}
