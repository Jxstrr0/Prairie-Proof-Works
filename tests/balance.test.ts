// The balance pass (1.14): the fixes from play-testing whole seasons with a
// bot, kept here so a later tweak can't quietly undo them.
import { describe, expect, it } from 'vitest';
import { PARTS, WORKSHOP } from '../src/data';
import { SEASON, SHOP } from '../src/data/season';
import { TUNING } from '../src/data/tuning';
import { canEnter, newCareer, payEntry, skipMatch } from '../src/sim/career';
import { availableCalls, isFinished, matchResult, playStage, startMatch, type MatchState } from '../src/sim/match';
import { assembleRifle, starterBuild, type Build } from '../src/sim/rifle';
import { cleanSave } from '../src/save/codes';

describe('balance', () => {
  it('never leaves an empty bank stuck for good: a skip or two pays for the next entry', () => {
    let c = { ...newCareer(), money: 0 };
    expect(canEnter(c)).toBe(false);
    // Skip until the next entry is affordable; it never takes more than two.
    let skips = 0;
    while (!canEnter(c) && skips < 3) {
      c = skipMatch(c);
      skips++;
    }
    expect(skips).toBeLessThanOrEqual(2);
    expect(payEntry(c)).not.toBeNull();
    // Repair jobs never beat a medal at any match.
    for (const m of SEASON) expect(SHOP.repairPay).toBeLessThan(Math.round(m.purse * SHOP.medalShare.bronze) + m.fee);
  });

  it('prices the workshop so a good career can reach the top in a few seasons', () => {
    const total = WORKSHOP.reduce((a, w) => a + w.cost, 0);
    const season = SEASON.reduce((a, m) => a + m.purse, 0);
    // Every upgrade costs less than about two seasons of gold purses.
    expect(total).toBeLessThan(season * 1.0);
    // And each step costs more than the last.
    for (let i = 1; i < WORKSHOP.length; i++) expect(WORKSHOP[i]!.cost).toBeGreaterThan(WORKSHOP[i - 1]!.cost);
  });

  it('gives two lulls a match, then only steady on', () => {
    let s = startMatch('long-range', assembleRifle(starterBuild('bolt-medium', 'mid')), 'ray', 'lulls');
    s = playStage(s, 'lull');
    s = playStage(s, 'lull');
    expect(s.lullsLeft).toBe(0);
    expect(availableCalls(s)).not.toContain('lull');
    // Asking for a third shoots it steady.
    s = playStage(s, 'lull');
    expect(s.stages[2]?.call).toBe('steady');
    expect(TUNING.match.lullsPerMatch).toBe(2);
  });

  it('makes pushing the pace a choice, not a free win', () => {
    // Over many matches, pushing every stage is slower for a shooter who
    // isn't a speed specialist on the biathlon's small plates, and faster for
    // the speed-steel specialist at speed steel.
    const avg = (type: 'biathlon' | 'speed-steel', build: Build, shooter: string, push: boolean): number => {
      let t = 0;
      for (let i = 0; i < 40; i++) {
        let s: MatchState = startMatch(type, assembleRifle(build), shooter, `push-${i}`);
        while (!isFinished(s)) s = playStage(s, push ? 'push' : 'steady');
        t += matchResult(s, 0, 0).total;
      }
      return t / 40;
    };
    const biathlon = starterBuild('straight-pull', 'small');
    biathlon.parts = { ...biathlon.parts, stock: 'stock-synthetic', sights: 'sights-aperture', support: 'support-carry-sling' };
    expect(avg('biathlon', biathlon, 'jo', true)).toBeGreaterThan(avg('biathlon', biathlon, 'jo', false));
    const speed = starterBuild('semi-auto', 'small');
    speed.parts = { ...speed.parts, barrel: 'barrel-standard', trigger: 'trigger-speed', stock: 'stock-synthetic', bedding: 'bedding-pillar' };
    expect(avg('speed-steel', speed, 'dev', true)).toBeLessThan(avg('speed-steel', speed, 'dev', false));
  });

  it('keeps the lull count in a match saved before 1.14', () => {
    const s = startMatch('benchrest', assembleRifle(starterBuild('break-open', 'small')), 'jo', 'old');
    const old = { ...s, lullsLeft: undefined };
    const save = cleanSave({ v: 1, career: { ...newCareer(), shooterId: 'jo' }, build: s.rifle.build, stamps: [], live: { matchId: SEASON[0]!.id, state: old } });
    expect(save?.live?.state.lullsLeft).toBe(TUNING.match.lullsPerMatch);
  });

  it('gives the new target stocks a job: laminated for all-round target work, the biathlon stock for biathlon', () => {
    const laminated = PARTS.find((p) => p.id === 'stock-laminated-target')!;
    const benchrest = PARTS.find((p) => p.id === 'stock-benchrest')!;
    // As accurate as the benchrest stock, much handier, and weatherproof.
    expect(laminated.stats.accuracy ?? 0).toBeGreaterThanOrEqual(benchrest.stats.accuracy ?? 0);
    expect(laminated.stats.handling ?? 0).toBeGreaterThan(benchrest.stats.handling ?? 0);
    const biathlon = PARTS.find((p) => p.id === 'stock-biathlon')!;
    const synthetic = PARTS.find((p) => p.id === 'stock-synthetic')!;
    for (const stat of ['accuracy', 'handling', 'weather'] as const) expect(biathlon.stats[stat] ?? 0).toBeGreaterThanOrEqual(synthetic.stats[stat] ?? 0);
  });
});
