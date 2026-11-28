// The heat string: shots in a row at a set pace until the zero walks off
// the bull, the action jams, or the string's shot limit is reached. Then a
// report card on how long the rifle held.

import { TUNING } from '../data/tuning';
import type { Tier } from '../data';
import { fireString, type StringResult } from './range';
import { suggestPart, type Grade, type Report } from './report';
import type { Rifle } from './rifle';

export type PaceId = 'rapid' | 'steady' | 'slow';

export interface Pace {
  id: PaceId;
  name: string;
  /** Seconds between shots. */
  seconds: number;
  /** Shots held for grades A, B, C and D. Fewer is an F. */
  gradeShots: readonly [number, number, number, number];
}

export const PACES: readonly Pace[] = TUNING.heatString.paces;

/** Why the string stopped. */
export type StopReason = 'walked' | 'jammed' | 'limit';

export interface HeatStringResult {
  pace: Pace;
  /** Every shot fired, including the one that walked off. */
  string: StringResult;
  /** Shots that landed before the zero walked off or the action jammed. */
  held: number;
  stop: StopReason;
}

/** Fires a heat string at a pace and works out where it stopped. */
export function runHeatString(rifle: Rifle, paceId: PaceId, seed: number | string): HeatStringResult {
  const pace = PACES.find((p) => p.id === paceId) ?? PACES[0];
  if (!pace) throw new Error('No paces in the tuning table');
  const { maxShots, walkLimitMm } = TUNING.heatString;
  const full = fireString(rifle, { shots: maxShots, secondsBetween: pace.seconds, seed });

  // The range officer calls it as soon as a shot walks off the bull.
  const offAt = full.shots.findIndex((s) => s.walk > walkLimitMm);
  if (offAt >= 0) {
    const shots = full.shots.slice(0, offAt + 1);
    return {
      pace,
      string: { ...full, shots, jammedAfter: null, heatAfter: (shots[shots.length - 1]?.heat ?? 0) + full.profile.perShot },
      held: offAt,
      stop: 'walked',
    };
  }
  if (full.jammedAfter !== null) return { pace, string: full, held: full.jammedAfter, stop: 'jammed' };
  return { pace, string: full, held: full.shots.length, stop: 'limit' };
}

export function gradeHeatString(held: number, pace: Pace): Grade {
  const [a, b, c, d] = pace.gradeShots;
  if (held >= a) return 'A';
  if (held >= b) return 'B';
  if (held >= c) return 'C';
  if (held >= d) return 'D';
  return 'F';
}

/** The first shot where the zero had started to walk at all (1-based), or null. */
export function firstWalkShot(result: HeatStringResult): number | null {
  const i = result.string.shots.findIndex((s) => s.walk > 0);
  return i >= 0 ? i + 1 : null;
}

export function heatStringReport(result: HeatStringResult, rifle: Rifle, tier: Tier, money: number): Report {
  const grade = gradeHeatString(result.held, result.pace);
  const { held, stop, pace } = result;
  const notes: string[] = [];
  const walkFrom = firstWalkShot(result);

  const headline = {
    walked: `Held ${held} ${held === 1 ? 'shot' : 'shots'} before the zero walked off the bull.`,
    jammed: `Held ${held} ${held === 1 ? 'shot' : 'shots'}, then the action jammed from the heat.`,
    limit: `Held all ${held} shots. Cool as you like.`,
  }[stop];

  notes.push(`${pace.name} pace: a shot every ${pace.seconds} seconds.`);
  if (walkFrom !== null) notes.push(`The zero started to walk at shot ${walkFrom}, as the barrel passed its walk point.`);
  if (stop === 'walked') {
    notes.push('A stiffer barrel walks less; a heavier or fluted one heats up slower and sheds it faster.');
  } else if (stop === 'jammed') {
    notes.push('The heat passed what the action can take. More cooling or toughness raises that line.');
  }

  // Pick the stat that would have helped most: cooling if it walked early or
  // jammed, stiffness if it walked a long way once it started.
  const stat = stop === 'jammed' ? 'cooling' : rifle.stats.cooling <= rifle.stats.stiffness ? 'cooling' : 'stiffness';
  const hint = grade === 'A' ? null : suggestPart(rifle, stat, tier, money);
  return { grade, headline, notes, hint };
}
