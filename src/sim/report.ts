// Scoring a target card and writing the report card after a grouping test:
// a grade, what went right or wrong, and a hint at which part to change.
// All plain words; nothing here touches the screen.

import { PARTS, SLOTS, STATS, partFits, type PartOption, type SlotId, type StatId, type Tier } from '../data';
import { TUNING } from '../data/tuning';
import type { Rifle } from './rifle';
import type { Shot, StringResult } from './range';

export interface CardScore {
  /** Ring score for each shot, 10 (centre) down to 0 (off the card). */
  rings: number[];
  total: number;
  /** Shots inside the X ring, the tie-breaker. */
  xCount: number;
}

/** Hole size on the card (mm across) for each bore class. */
export function holeSize(rifle: Rifle): number {
  return TUNING.card.holeMm[rifle.bore.id];
}

/**
 * Scores shots on the target card. A hole touching a ring line counts the
 * higher ring, as at a real match.
 */
export function scoreCard(shots: readonly Pick<Shot, 'x' | 'y'>[], holeMm: number): CardScore {
  const { ringMm, xRingMm } = TUNING.card;
  const rings = shots.map((s) => {
    const edge = Math.max(0, Math.hypot(s.x, s.y) - holeMm / 2);
    const ring = 10 - Math.floor(edge / ringMm);
    return Math.max(0, Math.min(10, ring));
  });
  const xCount = shots.filter((s) => Math.hypot(s.x, s.y) - holeMm / 2 <= xRingMm).length;
  return { rings, total: rings.reduce((a, b) => a + b, 0), xCount };
}

/** The middle of the group: the average of all shot positions. */
export function groupCentre(shots: readonly Pick<Shot, 'x' | 'y'>[]): { x: number; y: number } {
  if (shots.length === 0) return { x: 0, y: 0 };
  const x = shots.reduce((s, p) => s + p.x, 0) / shots.length;
  const y = shots.reduce((s, p) => s + p.y, 0) / shots.length;
  return { x, y };
}

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface Hint {
  slot: SlotId;
  part: PartOption;
  /** The line on the report card, e.g. "Try a heavy match barrel: +8 accuracy." */
  text: string;
}

export interface Report {
  grade: Grade;
  /** One line at the top. */
  headline: string;
  /** Pencil notes: what happened and why. */
  notes: string[];
  /** A part to try next, if one would help and is open to you. */
  hint: Hint | null;
}

/** Grade a group by its size, scaled so a 10-shot group isn't judged like a 5-shot one. */
export function gradeGroup(groupMm: number, shots: number): Grade {
  const scale = shots >= 10 ? TUNING.report.tenShotScale : 1;
  const [a, b, c, d] = TUNING.report.gradeMm.map((mm) => mm * scale) as [number, number, number, number];
  if (groupMm <= a) return 'A';
  if (groupMm <= b) return 'B';
  if (groupMm <= c) return 'C';
  if (groupMm <= d) return 'D';
  return 'F';
}

/** Which slots help each stat most, in the order the hint looks at them. */
const SLOTS_FOR: Record<StatId, SlotId[]> = {
  accuracy: ['barrel', 'sights', 'trigger', 'bedding', 'action', 'support', 'muzzle', 'stock'],
  stiffness: ['bedding', 'barrel', 'stock', 'action'],
  cooling: ['barrel', 'bedding', 'finish'],
  toughness: ['action', 'barrel', 'finish'],
  handling: ['trigger', 'stock', 'muzzle', 'support', 'action'],
  weather: ['finish', 'stock', 'action', 'trigger'],
};

/**
 * Finds the open part that would raise a stat the most for its cost: it
 * must fit the rifle, be unlocked, be affordable, and beat what's fitted.
 */
export function suggestPart(rifle: Rifle, stat: StatId, tier: Tier, money: number): Hint | null {
  let best: { part: PartOption; gain: number; score: number } | null = null;
  for (const slot of SLOTS_FOR[stat]) {
    const fitted = PARTS.find((p) => p.id === rifle.build.parts[slot]);
    const now = fitted?.stats[stat] ?? 0;
    for (const part of PARTS) {
      // Hints name catalogue parts only, never one of your own designs.
      if (part.slot !== slot || part.id === fitted?.id || part.design) continue;
      if (!partFits(part, rifle.layout.id, rifle.bore.id, tier)) continue;
      const extra = part.cost - (fitted?.cost ?? 0);
      if (extra > money) continue;
      // Too heavy for the class? Then it's no help.
      if (rifle.weightKg - (fitted?.weightKg ?? 0) + part.weightKg > rifle.bore.weightLimitKg) continue;
      const gain = (part.stats[stat] ?? 0) - now;
      if (gain <= 0) continue;
      const score = gain / Math.max(50, extra);
      if (!best || score > best.score) best = { part, gain, score };
    }
  }
  if (!best) return null;
  const statName = STATS.find((s) => s.id === stat)?.name.toLowerCase() ?? stat;
  const slotName = SLOTS.find((s) => s.id === best.part.slot)?.name.toLowerCase() ?? best.part.slot;
  return {
    slot: best.part.slot,
    part: best.part,
    text: `Try the ${best.part.name.toLowerCase()} in the ${slotName} slot: +${best.gain} ${statName}.`,
  };
}

/** Writes the report card for a grouping test. */
export function groupingReport(rifle: Rifle, result: StringResult, tier: Tier, money: number): Report {
  const shots = result.shots.length;
  const grade = gradeGroup(result.group, shots);
  const notes: string[] = [];
  const t = TUNING.report;

  const headline = {
    A: 'Tight. That group would win a benchrest match.',
    B: 'A good group. A little more and it’s a winner.',
    C: 'Fair. Fine for steel, not for benchrest.',
    D: 'Loose. The holes are wandering.',
    F: 'Wide open. Something needs fixing.',
  }[grade];

  notes.push(`${shots} shots, ${result.group.toFixed(1)} mm from the two widest holes.`);

  const lastWalk = result.shots[result.shots.length - 1]?.walk ?? 0;
  const { stats } = rifle;
  let weakest: StatId = 'accuracy';

  if (result.jammedAfter !== null) {
    notes.push(`The action jammed after shot ${result.jammedAfter}: the barrel got too hot.`);
    weakest = 'cooling';
  } else if (lastWalk > t.walkNoteMm) {
    notes.push(`The zero walked ${lastWalk.toFixed(1)} mm as the barrel warmed. Rest it longer, or fit a barrel that holds heat better.`);
    weakest = stats.cooling <= stats.stiffness ? 'cooling' : 'stiffness';
  } else if (stats.stiffness < t.lowStat && stats.stiffness < stats.accuracy) {
    notes.push('The rifle flexes as it fires, which spreads the shots. A stiffer barrel, stock or bedding will help.');
    weakest = 'stiffness';
  } else if (stats.accuracy < t.lowStat) {
    notes.push('The parts just aren’t precise enough yet. Barrel and sights matter most.');
    weakest = 'accuracy';
  } else {
    notes.push('The rifle held steady all string. To go tighter, chase accuracy.');
  }

  const hint = grade === 'A' && weakest === 'accuracy' ? null : suggestPart(rifle, weakest, tier, money);
  if (!hint && grade !== 'A') notes.push('Nothing you can buy right now would help much. A bigger workshop opens better parts.');

  return { grade, headline, notes, hint };
}
