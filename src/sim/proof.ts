// The proof bench. A proof shot is fired remotely, from behind the wall,
// at a raised load (×1.00 to ×1.60). The rifle's strength comes from its
// toughness, with a small fixed "metal lottery" for each build (the same
// build always has the same strength, so trying again doesn't change it).
//
// Strain = load × the bore's stress ÷ the rifle's strength.
// Under 100% it holds; at 100% or more the barrel bursts.
// Holding at the house standard (×1.25) earns the house proof stamp,
// which matches will ask for.
//
// No dice: whether a shot bursts is fixed by the build and the load.

import { TUNING } from '../data/tuning';
import { getPart, type Tier } from '../data';
import { createStream, hashString } from './random';
import { suggestPart, type Grade, type Report } from './report';
import { dollars, type Rifle } from './rifle';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** The highest load share the rifle can take before bursting, before the bore's stress. */
export function proofStrength(rifle: Rifle): number {
  const p = TUNING.proof;
  const tough = Math.min(1, Math.max(0, rifle.stats.toughness / 100));
  const stiff = Math.min(1, Math.max(0, rifle.stats.stiffness / 100));
  const base = lerp(p.strengthWorst, p.strengthBest, tough * (1 - p.stiffShare) + stiff * p.stiffShare);
  // Each build's metal is a touch stronger or weaker than the next: fixed per build.
  const lottery = createStream(hashString(proofKey(rifle)), 'proof-metal').range(-1, 1) * p.metalSpread;
  return base * (1 + lottery);
}

/** Strain as a share (1 = burst) for a load on this rifle. */
export function proofStrain(rifle: Rifle, load: number): number {
  return (load * rifle.bore.stress) / proofStrength(rifle);
}

export interface ProofResult {
  load: number;
  /** 0 to 1 holds; 1 or more bursts. */
  strain: number;
  burst: boolean;
  /** Held at or above the house standard: it earns the stamp. */
  stamped: boolean;
}

export function fireProof(rifle: Rifle, load: number): ProofResult {
  const strain = proofStrain(rifle, load);
  const burst = strain >= 1;
  return { load, strain, burst, stamped: !burst && load >= TUNING.proof.houseStandard - 1e-9 };
}

/** The heaviest load (to the slider's step) this rifle would hold. */
export function maxSafeLoad(rifle: Rifle): number {
  const { minLoad, maxLoad, step } = TUNING.proof;
  let best = 0;
  for (let load = minLoad; load <= maxLoad + 1e-9; load += step) {
    if (proofStrain(rifle, load) < 1) best = load;
  }
  return Math.round(best * 100) / 100;
}

/** A key for a build, so a stamp belongs to exactly that rifle. Any part change needs a new proof. */
export function proofKey(rifle: Rifle): string {
  const b = rifle.build;
  return `${b.layout}|${b.bore}|${Object.keys(b.parts)
    .sort()
    .map((k) => b.parts[k as keyof typeof b.parts])
    .join(',')}`;
}

/** Shows a load the way the slider does: ×1.25. */
export function loadLabel(load: number): string {
  return `×${load.toFixed(2)}`;
}

export function gradeProof(result: ProofResult): Grade {
  if (result.burst) return 'F';
  const [a, b, c] = TUNING.proof.gradeLoads;
  const load = result.load + 1e-9;
  if (load >= a) return 'A';
  if (load >= b) return 'B';
  if (load >= c) return 'C';
  return 'D';
}

/** Writes the report card for one proof shot. */
export function proofReport(result: ProofResult, rifle: Rifle, tier: Tier, money: number): Report {
  const grade = gradeProof(result);
  const standard = loadLabel(TUNING.proof.houseStandard);
  const strainPct = Math.round(result.strain * 100);
  const notes: string[] = [];
  let headline: string;

  if (result.burst) {
    const barrel = getPart(rifle.build.parts.barrel);
    headline = `Burst at ${loadLabel(result.load)}. The barrel let go behind the wall.`;
    notes.push(`The load asked for ${strainPct}% of what the barrel and action could take.`);
    notes.push(`The barrel is scrap: a new ${barrel.name.toLowerCase()} is ${dollars(barrel.cost)}.`);
    notes.push('Back the load off, or fit tougher parts and try again.');
  } else if (result.stamped) {
    headline = `Held at ${loadLabel(result.load)}. It gets the house proof stamp.`;
    notes.push(`The strain gauge read ${strainPct}% of the burst line.`);
    notes.push(
      // Three bands, so 87% doesn't read "plenty" next to 90% "close" (PPW playtest #67).
      strainPct >= 90
        ? 'That was close to the line. A tougher action or barrel buys more margin.'
        : strainPct >= 75
          ? 'Some margin left, but not a lot. A heavier proof could reach the line.'
          : 'Plenty of margin left. A heavier proof would show how much.',
    );
  } else {
    headline = `Held at ${loadLabel(result.load)}, under the house standard of ${standard}.`;
    notes.push(`The strain gauge read ${strainPct}% of the burst line.`);
    notes.push(`Matches need the stamp: raise the load to ${standard} or more.`);
  }

  // Toughness carries most of a rifle's strength, so the hint chases it.
  const hint = grade === 'A' || (grade === 'D' && !result.burst) ? null : suggestPart(rifle, 'toughness', tier, money);
  return { grade, headline, notes, hint };
}
