// Match day: stages, calls, scoring, medals and who may enter.
import { describe, expect, it } from 'vitest';
import { MATCH_TYPES, SHOOTERS, getMatchType, type CallId, type MatchTypeId } from '../src/data/matches';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { assembleRifle, starterBuild } from '../src/sim/rifle';
import { availableCalls, forecast, isFinished, matchProblems, matchResult, playStage, startMatch, type MatchState } from '../src/sim/match';

const STARTERS: Record<MatchTypeId, [string, 'small' | 'mid' | 'long']> = {
  benchrest: ['bolt-short', 'mid'],
  silhouette: ['bolt-short', 'mid'],
  'long-range': ['bolt-medium', 'mid'],
  'speed-steel': ['pump', 'mid'],
  biathlon: ['straight-pull', 'small'],
  lever: ['lever', 'small'],
  mixed: ['bolt-short', 'mid'],
  championship: ['bolt-short', 'mid'],
};

function play(id: MatchTypeId, seed: string, call: CallId = 'steady'): MatchState {
  const [layout, bore] = STARTERS[id];
  let state = startMatch(id, assembleRifle(starterBuild(layout, bore)), 'jo', seed);
  while (!isFinished(state)) state = playStage(state, call);
  return state;
}

describe('match day', () => {
  it('plays every match type to the end with a score that makes sense', () => {
    for (const type of MATCH_TYPES) {
      const state = play(type.id, 'm1');
      expect(state.stages).toHaveLength(type.stages.length);
      const result = matchResult(state, 0, 2500);
      expect(Number.isFinite(result.total), type.id).toBe(true);
      expect(result.total, type.id).toBeGreaterThan(0);
      expect(result.display).not.toMatch(/NaN|undefined/);
      if (type.scoring === 'rings') expect(result.total).toBeLessThanOrEqual(type.stages.reduce((a, s) => a + s.shots * 10, 0));
      if (type.scoring === 'plates') expect(result.total).toBeLessThanOrEqual(type.stages.reduce((a, s) => a + s.shots, 0));
    }
  });

  it('replays exactly from the same seed and calls', () => {
    expect(play('long-range', 'same')).toEqual(play('long-range', 'same'));
    expect(play('long-range', 'same')).not.toEqual(play('long-range', 'other'));
  });

  it('gives each stage its own wind, known before the call', () => {
    const state = startMatch('long-range', assembleRifle(starterBuild('bolt-medium', 'mid')), 'ray', 'w');
    const before = forecast(state);
    const after = playStage(state, 'steady');
    expect(after.stages[0]?.windKmh).toBe(before.windKmh);
  });

  it('allows two rests a match, then stops offering them', () => {
    let state = startMatch('speed-steel', assembleRifle(starterBuild('pump', 'mid')), 'dev', 'r');
    expect(availableCalls(state)).toContain('rest');
    state = playStage(state, 'rest');
    state = playStage(state, 'rest');
    expect(availableCalls(state)).not.toContain('rest');
    // Asking anyway shoots it steady.
    state = playStage(state, 'rest');
    expect(state.stages[2]?.call).toBe('steady');
  });

  it('only offers the calls that fit the match', () => {
    const lr = startMatch('long-range', assembleRifle(starterBuild('bolt-medium', 'mid')), 'ray', 'c');
    expect(availableCalls(lr)).toEqual(['steady', 'lull', 'rest']);
    const bi = startMatch('biathlon', assembleRifle(starterBuild('straight-pull', 'small')), 'annika', 'c');
    expect(availableCalls(bi)).toEqual(['steady', 'push']);
  });

  it('cuts the wind when holding for a lull', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    const steady = playStage(startMatch('long-range', rifle, 'jo', 'l'), 'steady');
    const lull = playStage(startMatch('long-range', rifle, 'jo', 'l'), 'lull');
    expect(lull.stages[0]?.windKmh).toBeLessThan(steady.stages[0]?.windKmh ?? 0);
  });

  it('pushing the pace makes a timed stage quicker before misses', () => {
    const rifle = assembleRifle(starterBuild('lever', 'small'));
    const steady = playStage(startMatch('lever', rifle, 'hank', 'p'), 'steady').stages[0];
    const push = playStage(startMatch('lever', rifle, 'hank', 'p'), 'push').stages[0];
    const type = getMatchType('lever');
    const clean = (s: typeof steady): number => (s ? s.timeS - s.misses * type.missPenaltyS : 0);
    expect(clean(push)).toBeLessThan(clean(steady));
  });

  it('a better rifle scores better on average', () => {
    const average = (layout: string, bore: 'small' | 'mid', parts: Record<string, string>): number => {
      const base = starterBuild(layout, bore);
      const rifle = assembleRifle({ ...base, parts: { ...base.parts, ...parts } });
      let sum = 0;
      for (let i = 0; i < 30; i++) {
        let s = startMatch('benchrest', rifle, 'jo', `avg${i}`);
        while (!isFinished(s)) s = playStage(s, 'steady');
        sum += matchResult(s, 0, 0).total;
      }
      return sum / 30;
    };
    const plain = average('bolt-short', 'mid', {});
    const tuned = average('bolt-short', 'mid', { barrel: 'barrel-heavy', trigger: 'trigger-two-stage', bedding: 'bedding-pillar', sights: 'sights-target-scope' });
    expect(tuned).toBeGreaterThan(plain);
  });

  it('hands out medals by the lines in the table', () => {
    const state = play('benchrest', 'medal');
    const r = matchResult(state, 0, 0);
    const [g, s, b] = getMatchType('benchrest').medals;
    const expected = r.total >= g ? 'gold' : r.total >= s ? 'silver' : r.total >= b ? 'bronze' : null;
    expect(r.medal).toBe(expected);
  });
});

describe('who may enter', () => {
  const stamped = true;
  it('needs the house proof stamp', () => {
    expect(matchProblems('benchrest', assembleRifle(starterBuild('bolt-short', 'mid')), false)).toHaveLength(1);
    expect(matchProblems('benchrest', assembleRifle(starterBuild('bolt-short', 'mid')), stamped)).toEqual([]);
  });
  it('keeps the lever match for lever actions and biathlon for light small bores', () => {
    expect(matchProblems('lever', assembleRifle(starterBuild('bolt-short', 'small')), stamped)).toHaveLength(1);
    expect(matchProblems('lever', assembleRifle(starterBuild('lever', 'small')), stamped)).toEqual([]);
    expect(matchProblems('biathlon', assembleRifle(starterBuild('bolt-short', 'mid')), stamped).length).toBeGreaterThan(0);
    expect(matchProblems('biathlon', assembleRifle(starterBuild('straight-pull', 'small')), stamped)).toEqual([]);
    expect(matchProblems('long-range', assembleRifle(starterBuild('bolt-short', 'small')), stamped)).toHaveLength(1);
  });
});

describe('match names', () => {
  it('uses only shooters from the approved names list', () => {
    const names = readFileSync(join(import.meta.dirname, '..', 'docs', 'NAMES.md'), 'utf8');
    for (const s of SHOOTERS) expect(names, s.name).toContain(`**${s.name}**`);
  });
});
