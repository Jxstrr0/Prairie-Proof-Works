// The range sim: where each shot lands, and how the barrel heats up.
//
// How a shot lands:
//   1. The rifle's spread comes from accuracy (a curve from spreadWorst to
//      spreadBest), widened a little if the rifle is floppy (low stiffness).
//   2. As the barrel heats past its "walk start", the zero walks: every shot
//      lands a little further off in one direction (fixed for each rifle),
//      and the spread opens up. Cooling and stiffness push the walk start
//      later; stiffness also shortens the walk.
//   3. Wind pushes shots sideways; small bores drift most.
//   4. A seeded bell-curve wobble scatters each shot around all that.
// The action jams when heat passes the rifle's jam point, set by toughness
// and cooling (fast-cycling actions jam sooner). Nothing here is a plain
// dice roll: a jam is always the heat crossing a line you can see coming.

import { TUNING } from '../data/tuning';
import { createStream, hashString } from './random';
import type { Rifle } from './rifle';

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
/** A stat as 0 to 1. */
const unit = (stat: number): number => Math.min(1, Math.max(0, stat / 100));

/** The heat numbers for one rifle, worked out once. */
export interface HeatProfile {
  /** Heat one shot adds. */
  perShot: number;
  /** Seconds for the heat to halve. */
  halfLifeS: number;
  /** Heat where the zero starts to walk. */
  walkStart: number;
  /** How far the zero walks per heat point past the start (mm). */
  walkMmPerPoint: number;
  /** Heat where the action jams. */
  jamAt: number;
  /** Which way the zero walks: a unit direction, mostly upward. */
  walkDir: { x: number; y: number };
}

export function heatProfile(rifle: Rifle): HeatProfile {
  const h = TUNING.heat;
  const { cooling, stiffness, toughness } = rifle.stats;
  const coolStiff = (unit(cooling) + unit(stiffness)) / 2;
  const jamBase = lerp(h.jamWorst, h.jamBest, unit(toughness) * 0.6 + unit(cooling) * 0.4);

  // The walk direction belongs to the rifle, not the test: the same build
  // always walks the same way. Up, and up to 60° to either side.
  const angle = (createStream(hashString(JSON.stringify(rifle.build)), 'walk-dir').next() - 0.5) * (Math.PI * 2) / 3;

  return {
    // More cooling (heavier, fluted barrels) means each shot heats it less.
    perShot: h.perShot * rifle.bore.heatPerShot * lerp(h.perShotWorst, h.perShotBest, unit(cooling)),
    halfLifeS: lerp(h.halfLifeWorstS, h.halfLifeBestS, unit(cooling)),
    walkStart: lerp(h.walkStartWorst, h.walkStartBest, coolStiff),
    walkMmPerPoint: h.walkMmPerPoint * (1 - h.stiffWalkCut * unit(stiffness)),
    jamAt: jamBase * (1 - h.fastCycleJamCut * unit(rifle.layout.cycle)),
    walkDir: { x: Math.sin(angle), y: Math.cos(angle) },
  };
}

/** Heat left after resting the barrel for some seconds. */
export function coolFor(heat: number, seconds: number, profile: HeatProfile): number {
  if (seconds <= 0) return heat;
  return heat * Math.pow(0.5, seconds / profile.halfLifeS);
}

/** How much wider the spread gets at −30 (1 = no worse), from the weather stat. */
export function coldFactor(rifle: Rifle): number {
  return 1 + TUNING.lanes.coldSpread * (1 - unit(rifle.stats.weather));
}

/** Shot spread (one standard deviation, mm) for a cold barrel. */
export function coldSpread(rifle: Rifle): number {
  const g = TUNING.group;
  const acc = Math.pow(unit(rifle.stats.accuracy), 1 / g.curve);
  const spread = lerp(g.spreadWorst, g.spreadBest, acc);
  return spread * (1 + g.floppyExtra * (1 - unit(rifle.stats.stiffness)));
}

export interface Shot {
  /** 1 for the first shot. */
  n: number;
  /** Where it landed, in mm from the aim point. Right and up are positive. */
  x: number;
  y: number;
  /** Barrel heat as the shot was fired. */
  heat: number;
  /** How far the zero had walked by then (mm). */
  walk: number;
}

export interface StringOptions {
  /** How many shots to try. */
  shots: number;
  /** Seconds between shots. */
  secondsBetween: number;
  /** The run's seed: the same seed gives the same holes. */
  seed: number | string;
  /** Heat already in the barrel at the start (0 = cold). */
  startHeat?: number;
  /** Shooting at −30 (the cold chamber): the spread grows unless the weather stat is high. */
  cold?: boolean;
  /** Steady wind across the lane, km/h (positive pushes shots right). */
  windKmh?: number;
  /** How gusty the wind is, 0 (steady) to 1 (wild). */
  gust?: number;
}

export interface StringResult {
  shots: Shot[];
  /** The shot after which the action jammed, or null if it never did. */
  jammedAfter: number | null;
  /** Heat in the barrel after the last shot. */
  heatAfter: number;
  /** Group size: the widest gap between any two shot centres (mm). */
  group: number;
  profile: HeatProfile;
}

/** The widest centre-to-centre gap between any two shots (mm). 0 for fewer than two. */
export function groupSize(shots: readonly { x: number; y: number }[]): number {
  let widest = 0;
  for (let i = 0; i < shots.length; i++) {
    for (let j = i + 1; j < shots.length; j++) {
      const a = shots[i];
      const b = shots[j];
      if (!a || !b) continue;
      widest = Math.max(widest, Math.hypot(a.x - b.x, a.y - b.y));
    }
  }
  return widest;
}

/** Fires a string of shots and reports where each landed. */
export function fireString(rifle: Rifle, options: StringOptions): StringResult {
  const profile = heatProfile(rifle);
  const g = TUNING.group;
  const rng = createStream(options.seed, 'string');
  const scatter = rng.fork('scatter');
  const gusts = rng.fork('gusts');
  const spread0 = coldSpread(rifle) * (options.cold ? coldFactor(rifle) : 1);
  const windKmh = options.windKmh ?? 0;
  const gust = options.gust ?? 0;

  let heat = options.startHeat ?? 0;
  let jammedAfter: number | null = null;
  const shots: Shot[] = [];

  for (let n = 1; n <= options.shots; n++) {
    if (n > 1) heat = coolFor(heat, options.secondsBetween, profile);

    const over = Math.max(0, heat - profile.walkStart);
    const walk = over * profile.walkMmPerPoint;
    const spread = spread0 * (1 + g.heatSpreadPerPoint * over);
    const wind = windKmh * (1 + gust * gusts.normal()) * g.windMmPerKmh * rifle.bore.windDrift;

    shots.push({
      n,
      x: profile.walkDir.x * walk + wind + spread * scatter.normal(),
      y: profile.walkDir.y * walk + spread * scatter.normal(),
      heat,
      walk,
    });

    heat += profile.perShot;
    if (heat >= profile.jamAt && n < options.shots) {
      jammedAfter = n;
      break;
    }
  }

  return { shots, jammedAfter, heatAfter: heat, group: groupSize(shots), profile };
}
