// Match day. Your shooter takes the rifle through a match, stage by
// stage. Before each stage you make a call (steady on, hold for a lull,
// rest the barrel, push the pace); the sim decides the rest from the
// rifle, the shooter, the call and the day's seeded wind.
//
// Every shot is worked out as if on a 50 m card: targets further out are
// bigger in the same proportion, so a miss is a miss at any distance. On
// top of the rifle's own shot (from the range sim, with its heat and
// walk) come the shooter's hold wobble and the wind they didn't read.
//
// The state is a plain object: playStage returns a new one, so a match can
// be replayed exactly from the same seed and calls.

import { getMatchType, getShooter, type CallId, type MatchType, type MatchTypeId, type StageScoring, type StageSpec } from '../data/matches';
import { TUNING } from '../data/tuning';
import type { StatId, Tier } from '../data';
import { LEVELS } from '../data/growth';
import { NO_FORM, formSkill, traitEffect, type Form } from './form';
import { coolFor, fireString, heatProfile } from './range';
import { createStream } from './random';
import { holeSize, scoreCard, suggestPart, type Hint } from './report';
import type { Rifle } from './rifle';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const unit = (stat: number): number => Math.min(1, Math.max(0, stat / 100));

export interface MatchShot {
  x: number;
  y: number;
  /** Rings (paper) or 1/0 for a plate down or missed. A shot never fired (jam, lull) scores 0. */
  score: number;
  fired: boolean;
}

/** One stage's rules: its own if it has them (mixed finals), else the match's. */
export interface StageRules {
  scoring: StageScoring;
  ringScale: number;
  secondsBetween: number;
  splitS: number;
  missPenaltyS: number;
}

export function stageRules(type: MatchType, spec: StageSpec): StageRules {
  return {
    scoring: spec.scoring ?? (type.scoring === 'points' ? 'rings' : type.scoring),
    ringScale: spec.ringScale ?? type.ringScale ?? 1,
    secondsBetween: spec.secondsBetween ?? type.secondsBetween,
    splitS: spec.splitS ?? type.splitS,
    missPenaltyS: spec.missPenaltyS ?? type.missPenaltyS,
  };
}

export interface StageResult {
  index: number;
  spec: StageSpec;
  rules: StageRules;
  /** The stage as points out of 100 (used to add up the mixed finals). */
  outOf100: number;
  call: CallId;
  /** The wind on this stage (km/h) after any lull. */
  windKmh: number;
  shots: MatchShot[];
  /** Rings or plates for this stage. */
  points: number;
  /** Seconds for this stage (timed matches; includes skiing and penalties). */
  timeS: number;
  misses: number;
  jammed: boolean;
  /** What the range officer and the announcer said, in order. */
  lines: string[];
}

export interface MatchState {
  typeId: MatchTypeId;
  shooterId: string;
  seed: string;
  rifle: Rifle;
  /** Barrel heat going into the next stage. */
  heat: number;
  restsLeft: number;
  /** Lulls left to hold for (TUNING.match.lullsPerMatch). */
  lullsLeft: number;
  stages: StageResult[];
  /** The shooter's levels and traits for this match (sim/form.ts). Older saves have none. */
  form?: Form;
}

export interface Forecast {
  windKmh: number;
  gust: number;
  /** "light", "fresh", "strong" */
  word: string;
}

/** Starts a match. `form` is the shooter's growth (levels and traits); leave it out for a shooter with none. */
export function startMatch(typeId: MatchTypeId, rifle: Rifle, shooterId: string, seed: string, form: Form = NO_FORM): MatchState {
  return { typeId, shooterId, seed, rifle, heat: 0, restsLeft: TUNING.match.restsPerMatch, lullsLeft: TUNING.match.lullsPerMatch, stages: [], form };
}

export function matchType(state: MatchState): MatchType {
  return getMatchType(state.typeId);
}

export function isFinished(state: MatchState): boolean {
  return state.stages.length >= matchType(state).stages.length;
}

/** The wind for the next stage, so you can make your call knowing it. */
export function forecast(state: MatchState, index = state.stages.length): Forecast {
  const type = matchType(state);
  const [lo, hi] = TUNING.match.windRange;
  const windKmh = Math.round(type.windKmh * lerp(lo, hi, createStream(state.seed, `wind-${index}`).next()));
  const word = windKmh < 8 ? 'light' : windKmh < 16 ? 'fresh' : 'strong';
  return { windKmh, gust: type.gust, word };
}

/** The calls open before the next stage. Lulls are for paper and silhouettes, pushing the pace for timed stages. */
export function availableCalls(state: MatchState): CallId[] {
  const type = matchType(state);
  const spec = type.stages[state.stages.length];
  const timed = spec ? stageRules(type, spec).scoring === 'time' : false;
  return [
    'steady',
    ...type.calls.filter((c) => (c === 'rest' ? state.restsLeft > 0 : c === 'push' ? timed : c === 'lull' ? !timed && state.lullsLeft > 0 : true)),
  ];
}

/**
 * How skilled this shooter is at this match type, 0 to 1: their base (higher
 * at the type they're best at), plus what their levels and traits add.
 */
export function shooterSkill(typeId: MatchTypeId, shooterId: string, form?: Form): number {
  const base = getShooter(shooterId).bestAt === typeId ? TUNING.match.skillBest : TUNING.match.skillBase;
  return Math.min(Math.max(base, LEVELS.skillCap), base + formSkill(form));
}

/** A shooter's time per shot on a timed stage, from the stage's base split. */
export function splitTime(baseSplitS: number, rifle: Rifle, call: CallId): number {
  const m = TUNING.match;
  return (
    baseSplitS *
    lerp(m.cycleSplit[0], m.cycleSplit[1], unit(rifle.layout.cycle)) *
    lerp(m.handlingSplit[0], m.handlingSplit[1], unit(rifle.stats.handling)) *
    (call === 'push' ? m.pushSplit : 1)
  );
}

/** Shoots the next stage with a call and returns the new state. */
export function playStage(state: MatchState, call: CallId): MatchState {
  if (isFinished(state)) return state;
  const m = TUNING.match;
  const type = matchType(state);
  const index = state.stages.length;
  const spec = type.stages[index];
  if (!spec) return state;
  const rifle = state.rifle;
  const rules = stageRules(type, spec);
  const timed = rules.scoring === 'time';
  const usedCall: CallId = availableCalls(state).includes(call) ? call : 'steady';

  // Wind: each 100 m multiplies its push; a lull cuts it.
  const fc = forecast(state, index);
  const form = state.form;
  const windKmh = fc.windKmh * (usedCall === 'lull' ? m.lullWind * traitEffect(form, 'lullWind') : 1);
  const windHere = windKmh * (spec.distanceM / 100) * m.windPer100m;

  const lines: string[] = [];
  const startHeat = usedCall === 'rest' ? 0 : state.heat;
  // Holding for a lull: the wait runs the stage clock down, so the shots
  // come quickly once the wind drops, and the barrel heats faster.
  const split = timed ? splitTime(rules.splitS, rifle, usedCall) : rules.secondsBetween * (usedCall === 'lull' ? m.lullPace : 1);
  const toFire = spec.shots;

  const string = fireString(rifle, {
    shots: toFire,
    secondsBetween: split,
    seed: `${state.seed}|stage-${index}`,
    startHeat,
    windKmh: windHere,
    gust: fc.gust,
  });

  // The shooter's hold and wind reading.
  // Traits (sim/form.ts) shrink some of these: the part over 1 for heart and push.
  const skill = shooterSkill(type.id, state.shooterId, form);
  const posture = spec.posture;
  const coldTrait = traitEffect(form, 'cold');
  let wobble = m.wobbleMm[posture] * (1 - m.skillCut * skill);
  if (posture !== 'bench') wobble *= 1 + m.handlingWobble * (1 - unit(rifle.stats.handling));
  if (spec.skiS && posture === 'standing') wobble *= 1 + (m.heartStanding - 1) * coldTrait;
  if (usedCall === 'push') wobble *= 1 + (m.pushWobble - 1) * traitEffect(form, 'pushWobble');
  if (spec.plateMm) wobble *= traitEffect(form, 'plateWobble');
  // Big-match nerve: the season finals and the championship.
  if (type.id === 'mixed' || type.id === 'championship') wobble *= traitEffect(form, 'finalsWobble');
  const cold = type.cold ? 1 + m.coldSpread * (1 - unit(rifle.stats.weather)) * coldTrait : 1;
  // They hold off for the average wind, and misjudge a share of it.
  const meanDrift = windHere * TUNING.group.windMmPerKmh * rifle.bore.windDrift;
  const misread = meanDrift * m.windReadError * (1 - skill) * traitEffect(form, 'windRead');
  const hold = createStream(`${state.seed}|stage-${index}`, 'shooter');

  const hole = holeSize(rifle);
  const ringScale = rules.ringScale;
  const plateR = spec.plateMm ? (spec.plateMm / 2) * (50 / spec.distanceM) : 0;
  const shots: MatchShot[] = [];
  for (let i = 0; i < spec.shots; i++) {
    const s = string.shots[i];
    if (!s) {
      shots.push({ x: 0, y: 0, score: 0, fired: false });
      continue;
    }
    const x = (s.x - meanDrift) * cold + misread + wobble * hold.normal();
    const y = s.y * cold + wobble * hold.normal();
    let score: number;
    if (rules.scoring === 'rings') score = scoreCard([{ x: x / ringScale, y: y / ringScale }], hole / ringScale).total;
    else score = Math.hypot(x, y) - hole / 2 <= plateR ? 1 : 0;
    shots.push({ x, y, score, fired: true });
  }

  const fired = shots.filter((s) => s.fired).length;
  const jammed = string.jammedAfter !== null;
  const points = shots.reduce((a, s) => a + s.score, 0);
  const misses = spec.shots - points;
  let timeS = 0;
  if (timed) {
    const ski = spec.skiS ? spec.skiS * (1 + m.skiPerKg * Math.max(0, rifle.weightKg - m.skiLightKg)) : 0;
    timeS = ski + fired * split + misses * rules.missPenaltyS + (jammed ? m.jamClearS * traitEffect(form, 'jamClear') : 0);
  }

  // What was said on the line.
  lines.push(usedCall === 'lull' ? 'Waiting on the wind… there’s the lull.' : 'The line is hot. Commence fire.');
  if (jammed) lines.push(`Cease fire! Jam after shot ${string.jammedAfter}. Clear it.`);
  lines.push('Cease fire! The line is safe.');

  // The barrel cools between stages.
  const heatAfter = coolFor(string.heatAfter, m.resetS, heatProfile(rifle));

  const result: StageResult = {
    index,
    spec,
    call: usedCall,
    windKmh: Math.round(windKmh),
    shots,
    points,
    timeS: Math.round(timeS * 10) / 10,
    misses: rules.scoring === 'rings' ? 0 : misses,
    rules,
    outOf100: 0,
    jammed,
    lines,
  };
  result.outOf100 = stagePoints(result);
  return {
    ...state,
    heat: heatAfter,
    restsLeft: state.restsLeft - (usedCall === 'rest' ? 1 : 0),
    lullsLeft: state.lullsLeft - (usedCall === 'lull' ? 1 : 0),
    stages: [...state.stages, result],
  };
}

/** A stage as points out of 100: share of rings or plates, or par time against the time taken. */
export function stagePoints(stage: Pick<StageResult, 'rules' | 'spec' | 'points' | 'timeS'>): number {
  const { rules, spec } = stage;
  if (rules.scoring === 'rings') return Math.round((stage.points / (spec.shots * 10)) * 100);
  if (rules.scoring === 'plates') return Math.round((stage.points / spec.shots) * 100);
  const par = spec.parS ?? spec.shots * rules.splitS;
  return stage.timeS > 0 ? Math.round(Math.min(100, (100 * par) / stage.timeS)) : 0;
}

export type Medal = 'gold' | 'silver' | 'bronze' | null;

export interface MatchResult {
  /** Rings, plates or seconds. */
  total: number;
  /** "142 of 150, 6 X", "17 of 20 plates", "48.2 s" */
  display: string;
  medal: Medal;
  headline: string;
  notes: string[];
  hint: Hint | null;
}

/** Adds up a finished (or part-finished) match. */
export function matchResult(state: MatchState, tier: Tier, money: number): MatchResult {
  const type = matchType(state);
  const stages = state.stages;
  const maxShots = type.stages.reduce((a, s) => a + s.shots, 0);
  const shooter = getShooter(state.shooterId);
  let total: number;
  let display: string;
  if (type.scoring === 'time') {
    total = Math.round(stages.reduce((a, s) => a + s.timeS, 0) * 10) / 10;
    display = `${total.toFixed(1)} s`;
  } else if (type.scoring === 'plates') {
    total = stages.reduce((a, s) => a + s.points, 0);
    display = `${total} of ${maxShots} plates`;
  } else if (type.scoring === 'points') {
    total = stages.reduce((a, s) => a + s.outOf100, 0);
    display = `${total} of ${type.stages.length * 100} points`;
  } else {
    total = stages.reduce((a, s) => a + s.points, 0);
    const hole = holeSize(state.rifle);
    const k = type.ringScale ?? 1;
    const x = stages.reduce(
      (a, s) => a + scoreCard(s.shots.filter((p) => p.fired).map((p) => ({ x: p.x / k, y: p.y / k })), hole / k).xCount,
      0,
    );
    display = `${total} of ${maxShots * 10}, ${x} X`;
  }

  const [g, s, b] = type.medals;
  const better = (score: number, line: number): boolean => (type.scoring === 'time' ? score <= line : score >= line);
  const medal: Medal = better(total, g) ? 'gold' : better(total, s) ? 'silver' : better(total, b) ? 'bronze' : null;
  // "the lever match", not "the lever match match" (PPW playtest #67).
  const what = type.name.toLowerCase().replace(/ match$/, '');
  const headline = medal
    ? `${shooter.name} takes ${medal} at the ${what} match: ${display}.`
    : `${shooter.name} finishes the ${what} match: ${display}. No medal this time.`;

  const notes: string[] = [];
  const jams = stages.filter((x) => x.jammed);
  if (jams.length) notes.push(`Jammed on ${jams.map((x) => x.spec.name).join(', ')}. More cooling or toughness, or rest the barrel first.`);
  const lulls = stages.filter((x) => x.call === 'lull').length;
  if (lulls) notes.push(`Held for a lull ${lulls === 1 ? 'once' : `${lulls} times`}, then shot quickly while it lasted.`);
  if (type.scoring !== 'rings') {
    const misses = stages.reduce((a, x) => a + x.misses, 0);
    notes.push(misses === 0 ? 'Not one miss. Clean.' : `${misses} ${misses === 1 ? 'miss' : 'misses'}${type.scoring === 'time' ? `, ${misses * type.missPenaltyS} s in penalties` : ''}.`);
  }
  if (type.scoring === 'points') {
    notes.push(stages.map((x) => `${x.spec.name} ${x.outOf100}`).join(' · ') + ' (points out of 100 each).');
  }
  if (shooter.bestAt === type.id) notes.push(`${shooter.name.split(' ')[0]} is at their best in this one.`);

  // Which stat would have helped most.
  let stat: StatId = 'accuracy';
  if (jams.length) stat = 'cooling';
  else if (type.cold) stat = 'weather';
  else if (type.scoring === 'time' || type.stages.some((x) => x.posture === 'standing')) stat = 'handling';
  const hint = medal === 'gold' ? null : suggestPart(state.rifle, stat, tier, money);
  return { total, display, medal, headline, notes, hint };
}

/** True if every ski-and-shoot stage was shot clean: no misses, no jams (the championship's Cold Barrel Award). False with none. */
export function cleanSki(state: MatchState): boolean {
  const ski = state.stages.filter((x) => x.spec.skiS);
  return ski.length > 0 && ski.every((x) => x.misses === 0 && !x.jammed);
}

/** Why this rifle can't enter this match, in plain words. Empty means it can. */
export function matchProblems(typeId: MatchTypeId, rifle: Rifle, stamped: boolean): string[] {
  const type = getMatchType(typeId);
  const problems: string[] = [];
  if (!stamped) problems.push('It needs the house proof stamp first (Range → Proof bench).');
  if (type.needs.layouts && !type.needs.layouts.includes(rifle.layout.id)) problems.push(`${type.name} is for ${type.needs.layouts.join(' or ')} actions only.`);
  if (type.needs.bores && !type.needs.bores.includes(rifle.bore.id)) {
    problems.push(`${type.name} takes ${type.needs.bores.map((b) => (b === 'small' ? 'Small bore' : b === 'mid' ? 'Mid bore' : 'Long range')).join(' or ')} only.`);
  }
  if (type.needs.maxWeightKg && rifle.weightKg > type.needs.maxWeightKg) problems.push(`${type.name} rifles must weigh ${type.needs.maxWeightKg} kg or less (this one is ${rifle.weightKg} kg).`);
  return problems;
}
