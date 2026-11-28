import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../src/data';
import { createStream, hashString } from '../src/sim/random';
import { assembleRifle, buildProblems, dollars, refitBuild, starterBuild, type Build } from '../src/sim/rifle';
import { coldFactor, coldSpread, coolFor, fireString, groupSize, heatProfile } from '../src/sim/range';
import { PACES, gradeHeatString, heatStringReport, runHeatString } from '../src/sim/heat-string';

/** A well-built mid-bore bolt rifle with match parts. */
function matchBuild(): Build {
  return {
    layout: 'bolt-medium',
    bore: 'mid',
    parts: {
      barrel: 'barrel-heavy',
      action: 'action-match',
      trigger: 'trigger-two-stage',
      stock: 'stock-thumbhole',
      bedding: 'bedding-full',
      sights: 'sights-target-scope',
      muzzle: 'muzzle-match-crown',
      finish: 'finish-oiled',
      support: 'support-bipod',
    },
  };
}

/** Average group over many seeds, to compare rifles fairly. */
function meanGroup(build: Build, shots = 5, seeds = 200): number {
  const rifle = assembleRifle(build);
  let total = 0;
  for (let s = 0; s < seeds; s++) total += fireString(rifle, { shots, secondsBetween: 60, seed: s }).group;
  return total / seeds;
}

describe('random streams', () => {
  it('give the same numbers for the same seed and name', () => {
    const a = createStream(42, 'group');
    const b = createStream(42, 'group');
    for (let i = 0; i < 20; i++) expect(a.next()).toBe(b.next());
  });

  it('give different numbers for different names', () => {
    expect(createStream(42, 'group').next()).not.toBe(createStream(42, 'wind').next());
  });

  it('stay between 0 and 1, and spread out evenly', () => {
    const r = createStream('test');
    let sum = 0;
    for (let i = 0; i < 5000; i++) {
      const v = r.next();
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
      sum += v;
    }
    expect(sum / 5000).toBeCloseTo(0.5, 1);
  });

  it('make bell-curve numbers centred on 0 with a spread of about 1', () => {
    const r = createStream(7, 'normal');
    const values = Array.from({ length: 5000 }, () => r.normal());
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length);
    expect(Math.abs(mean)).toBeLessThan(0.05);
    expect(sd).toBeGreaterThan(0.95);
    expect(sd).toBeLessThan(1.05);
  });

  it('hash text the same way every time', () => {
    expect(hashString('Prairie Proof Works')).toBe(hashString('Prairie Proof Works'));
  });
});

describe('rifle assembly', () => {
  it('builds a legal starter rifle on every layout and bore', () => {
    for (const layout of LAYOUTS) {
      for (const bore of layout.bores) {
        expect(buildProblems(starterBuild(layout.id, bore), 5), `${layout.id}/${bore}`).toEqual([]);
      }
    }
  });

  it('keeps every stat between 0 and 100', () => {
    const rifle = assembleRifle(matchBuild());
    for (const v of Object.values(rifle.stats)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
  });

  it('adds up weight and cost', () => {
    const rifle = assembleRifle(starterBuild('break-open', 'small'));
    expect(rifle.weightKg).toBeGreaterThan(2);
    expect(rifle.cost).toBeGreaterThan(350);
  });

  it('says what is wrong with a bad build', () => {
    expect(buildProblems(starterBuild('benchrest-special', 'mid'), 0).join(' ')).toMatch(/bigger workshop/);
    expect(buildProblems({ ...starterBuild('lever', 'small'), bore: 'long' }, 5).join(' ')).toMatch(/doesn't come in/);
    const heavy: Build = {
      ...starterBuild('benchrest-special', 'small'),
      parts: { ...matchBuild().parts, barrel: 'barrel-bull', stock: 'stock-benchrest' },
    };
    expect(buildProblems(heavy, 5).join(' ')).toMatch(/Too heavy/);
  });
});

describe('shot groups', () => {
  it('land the same way for the same seed', () => {
    const rifle = assembleRifle(matchBuild());
    const a = fireString(rifle, { shots: 5, secondsBetween: 30, seed: 'same' });
    const b = fireString(rifle, { shots: 5, secondsBetween: 30, seed: 'same' });
    expect(a).toEqual(b);
  });

  it('are tighter on a better rifle', () => {
    expect(meanGroup(matchBuild())).toBeLessThan(meanGroup(starterBuild('break-open', 'small')) * 0.6);
  });

  it('get tighter as accuracy rises', () => {
    const low = assembleRifle(starterBuild('pump', 'mid'));
    const high = assembleRifle(matchBuild());
    expect(coldSpread(high)).toBeLessThan(coldSpread(low));
  });

  it('measure the widest gap between two shots', () => {
    expect(groupSize([{ x: 0, y: 0 }, { x: 3, y: 4 }, { x: 1, y: 1 }])).toBe(5);
    expect(groupSize([{ x: 1, y: 1 }])).toBe(0);
  });

  it('drift with the wind, small bores most', () => {
    const drift = (bore: 'small' | 'mid'): number => {
      const rifle = assembleRifle({ ...matchBuild(), layout: 'bolt-short', bore });
      const r = fireString(rifle, { shots: 10, secondsBetween: 60, seed: 1, windKmh: 15 });
      return r.shots.reduce((s, shot) => s + shot.x, 0) / r.shots.length;
    };
    expect(drift('mid')).toBeGreaterThan(5);
    expect(drift('small')).toBeGreaterThan(drift('mid'));
  });
});

describe('barrel heat', () => {
  it('builds up shot by shot and cools with rest', () => {
    const rifle = assembleRifle(matchBuild());
    const p = heatProfile(rifle);
    const r = fireString(rifle, { shots: 5, secondsBetween: 2, seed: 1 });
    const heats = r.shots.map((s) => s.heat);
    for (let i = 1; i < heats.length; i++) expect(heats[i]).toBeGreaterThan(heats[i - 1] ?? 0);
    expect(coolFor(100, p.halfLifeS, p)).toBeCloseTo(50);
    expect(coolFor(100, 0, p)).toBe(100);
  });

  it('walks the zero on a fast string but not a slow one', () => {
    const rifle = assembleRifle(matchBuild());
    const fast = fireString(rifle, { shots: 20, secondsBetween: 3, seed: 2 });
    const slow = fireString(rifle, { shots: 20, secondsBetween: 300, seed: 2 });
    const lastWalk = (r: typeof fast): number => r.shots[r.shots.length - 1]?.walk ?? 0;
    expect(lastWalk(fast)).toBeGreaterThan(2);
    expect(lastWalk(slow)).toBe(0);
  });

  it('walks less on a stiff, cool rifle than a light one', () => {
    const light = heatProfile(assembleRifle(starterBuild('break-open', 'mid')));
    const heavy = heatProfile(assembleRifle(matchBuild()));
    expect(heavy.walkStart).toBeGreaterThan(light.walkStart);
    expect(heavy.walkMmPerPoint).toBeLessThan(light.walkMmPerPoint);
  });

  it('jams a hot semi-auto on a long fast string, and not with rests', () => {
    const rifle = assembleRifle({ ...starterBuild('semi-auto', 'mid') });
    expect(fireString(rifle, { shots: 40, secondsBetween: 1, seed: 3 }).jammedAfter).not.toBeNull();
    expect(fireString(rifle, { shots: 40, secondsBetween: 600, seed: 3 }).jammedAfter).toBeNull();
  });

  it('jams sooner in a fast-cycling action than a slow one', () => {
    const semi = heatProfile(assembleRifle(starterBuild('semi-auto', 'mid')));
    const block = heatProfile(assembleRifle(starterBuild('falling-block', 'mid')));
    expect(semi.jamAt).toBeLessThan(block.jamAt);
  });

  it('walks the same way every time for the same rifle', () => {
    const a = heatProfile(assembleRifle(matchBuild())).walkDir;
    const b = heatProfile(assembleRifle(matchBuild())).walkDir;
    expect(a).toEqual(b);
    expect(a.y).toBeGreaterThan(0.4); // mostly upward
  });
});

describe('budget and refitting', () => {
  it('flags a build that costs more than the bank holds', () => {
    expect(buildProblems(starterBuild('break-open', 'small'), 0, 100).join(' ')).toMatch(/Over budget/);
    expect(buildProblems(starterBuild('break-open', 'small'), 0, 5000)).toEqual([]);
  });

  it('writes money the same way everywhere', () => {
    expect(dollars(1250)).toBe('$1,250');
    expect(dollars(0)).toBe('$0');
    expect(dollars(-40)).toBe('−$40');
  });

  it('keeps parts that still fit when the layout changes', () => {
    const start = starterBuild('straight-pull', 'small');
    const before: Build = { ...start, parts: { ...start.parts, stock: 'stock-biathlon', barrel: 'barrel-heavy' } };
    const after = refitBuild(before, 'bolt-short', 'small', 5);
    expect(after.parts.barrel).toBe('barrel-heavy');
    expect(after.parts.stock).toBe('stock-hardwood'); // the biathlon stock only fits the straight-pull
  });
});

describe('heat string', () => {
  it('stops when the zero walks off the bull', () => {
    const rifle = assembleRifle(starterBuild('break-open', 'mid'));
    const r = runHeatString(rifle, 'rapid', 1);
    expect(r.stop).toBe('walked');
    const last = r.string.shots[r.string.shots.length - 1];
    expect(last?.walk).toBeGreaterThan(3);
    expect(r.held).toBe(r.string.shots.length - 1);
  });

  it('holds longer at a slower pace', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    expect(runHeatString(rifle, 'slow', 1).held).toBeGreaterThan(runHeatString(rifle, 'rapid', 1).held);
  });

  it('holds longer with a heavy barrel', () => {
    const start = starterBuild('bolt-medium', 'mid');
    const heavy: Build = { ...start, parts: { ...start.parts, barrel: 'barrel-heavy' } };
    expect(runHeatString(assembleRifle(heavy), 'rapid', 1).held).toBeGreaterThan(
      runHeatString(assembleRifle(start), 'rapid', 1).held,
    );
  });

  it('grades by shots held at that pace', () => {
    const rapid = PACES.find((p) => p.id === 'rapid')!;
    expect(gradeHeatString(rapid.gradeShots[0], rapid)).toBe('A');
    expect(gradeHeatString(0, rapid)).toBe('F');
  });

  it('writes a report with a cooling or stiffness hint', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    const r = runHeatString(rifle, 'rapid', 1);
    const report = heatStringReport(r, rifle, 0, 2500);
    expect(report.headline).toMatch(/Held \d+ shots?/);
    expect(report.hint).not.toBeNull();
  });
});

describe('the workshop lanes', () => {
  const rifle = assembleRifle(starterBuild('bolt-short', 'mid'));
  const fire = (opts: { cold?: boolean; windKmh?: number }) => fireString(rifle, { shots: 10, secondsBetween: 60, seed: 'lane', ...opts });

  it('opens the group up at −30, less for a weatherproof rifle', () => {
    expect(fire({ cold: true }).group).toBeGreaterThan(fire({}).group);
    const tough = { ...rifle, stats: { ...rifle.stats, weather: 100 } };
    expect(coldFactor(tough)).toBe(1);
    expect(coldFactor(rifle)).toBeGreaterThan(1);
  });

  it('pushes the shots sideways in the wind', () => {
    const still = fire({}).shots.reduce((a, s) => a + s.x, 0);
    const windy = fire({ windKmh: 20 }).shots.reduce((a, s) => a + s.x, 0);
    expect(windy - still).toBeGreaterThan(50);
  });
});
