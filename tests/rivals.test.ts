// The points race: rival rifles, placing, points and Builder of the Year.
import { describe, expect, it } from 'vitest';
import { LAYOUTS, PARTS, type Tier } from '../src/data';
import { MATCH_TYPES, RIVAL_SHOOTERS, SHOOTERS, getShooter } from '../src/data/matches';
import { PLAYER_ID, RACE, RIVALS } from '../src/data/rivals';
import { SEASON, type SeasonMatch } from '../src/data/season';
import { finishMatch, hireShooter, newCareer, payEntry, seasonStandings, skipMatch, startNextSeason } from '../src/sim/career';
import { matchProblems } from '../src/sim/match';
import { assembleRifle, buildProblems } from '../src/sim/rifle';
import { ordinal, placeEntries, playRival, pointsFor, rivalBudget, rivalBuild, rivalTier, standings, type Entry } from '../src/sim/rivals';

const match = (id: string): SeasonMatch => {
  const m = SEASON.find((x) => x.id === id);
  if (!m) throw new Error(id);
  return m;
};

describe('rival shops', () => {
  it('are four shops with their own shooters, who can’t be hired', () => {
    expect(RIVALS).toHaveLength(4);
    for (const r of RIVALS) {
      expect(getShooter(r.shooterId).name).toBeTruthy();
      expect(SHOOTERS.some((s) => s.id === r.shooterId)).toBe(false);
    }
    expect(new Set(RIVAL_SHOOTERS.map((s) => s.id)).size).toBe(RIVALS.length);
  });

  it('always bring a legal rifle that the match allows, at every workshop level', () => {
    for (const r of RIVALS) {
      for (const type of MATCH_TYPES) {
        for (const tier of [0, 1, 2, 3, 4, 5] as Tier[]) {
          const build = rivalBuild(r, type.id, tier, 2500, `t-${tier}`);
          expect(buildProblems(build, tier), `${r.id} ${type.id} t${tier}`).toEqual([]);
          // Rivals are always proved (their stamp is taken as read).
          expect(matchProblems(type.id, assembleRifle(build), true), `${r.id} ${type.id} t${tier}`).toEqual([]);
        }
      }
    }
  });

  it('stay within budget when they can, and only use parts their workshop has', () => {
    for (const r of RIVALS) {
      const build = rivalBuild(r, 'benchrest', 1, 2000, 'b');
      const rifle = assembleRifle(build);
      const cheapest = assembleRifle({ ...build, parts: Object.fromEntries(Object.keys(build.parts).map((slot) => [slot, PARTS.filter((p) => p.slot === slot).sort((a, b) => a.cost - b.cost)[0]?.id ?? ''])) as typeof build.parts });
      expect(rifle.cost <= 2000 || rifle.cost === cheapest.cost).toBe(true);
      expect(LAYOUTS.find((l) => l.id === build.layout)?.unlockTier ?? 9).toBeLessThanOrEqual(1);
      for (const id of Object.values(build.parts)) expect(PARTS.find((p) => p.id === id)?.unlockTier ?? 9).toBeLessThanOrEqual(1);
    }
  });

  it('get tougher through the season and from one season to the next', () => {
    for (const r of RIVALS) {
      expect(rivalTier(r, 1, 10)).toBeGreaterThan(rivalTier(r, 1, 0));
      expect(rivalTier(r, 2, 0)).toBeGreaterThan(rivalTier(r, 1, 0));
      expect(rivalBudget(r, 1, 10)).toBeGreaterThan(rivalBudget(r, 1, 0));
      expect(rivalTier(r, 9, 10)).toBe(5);
    }
  });

  it('shoot the same score from the same season and match', () => {
    const r = RIVALS[0];
    if (!r) throw new Error('no rivals');
    const m = match('thaw-opener');
    expect(playRival(r, m, 1, 0)).toEqual(playRival(r, m, 1, 0));
  });

  it('don’t sweep the opener: a starter-level shop can place', () => {
    // The opener is the first thing a new player enters; at least one rival
    // should finish without gold so a modest first rifle can earn points.
    const m = match('thaw-opener');
    const entries = RIVALS.map((r) => playRival(r, m, 1, 0));
    expect(entries.some((e) => e.medal !== 'gold')).toBe(true);
  });
});

describe('placing and points', () => {
  const e = (builderId: string, total: number): Entry => ({ builderId, total, display: String(total), medal: null });

  it('places by score, shares a place on a tie, and gives points by place', () => {
    const placed = placeEntries([e('a', 140), e('b', 145), e('c', 140), e('d', 120)], match('thaw-opener'));
    expect(placed.map((p) => [p.builderId, p.place])).toEqual([['b', 1], ['a', 2], ['c', 2], ['d', 4]]);
    expect(placed.map((p) => p.points)).toEqual([RACE.points[0], RACE.points[1], RACE.points[1], RACE.points[3]]);
  });

  it('puts the quickest first in timed matches', () => {
    const placed = placeEntries([e('slow', 40), e('fast', 28)], match('seeding-break-sprint'));
    expect(placed[0]?.builderId).toBe('fast');
  });

  it('counts the finals double', () => {
    expect(pointsFor(1, RACE.finalsId)).toBe((RACE.points[0] ?? 0) * RACE.finalsMultiplier);
    expect(pointsFor(1, 'thaw-opener')).toBe(RACE.points[0]);
    expect(pointsFor(9, 'thaw-opener')).toBe(0);
  });

  it('sorts the standings by points, then golds', () => {
    const table = standings([
      [{ builderId: 'gustafson', place: 1, points: 10, display: '', medal: 'gold', total: 0 }],
      [{ builderId: PLAYER_ID, place: 1, points: 10, display: '', medal: 'silver', total: 0 }],
      [{ builderId: 'hailstone', place: 2, points: 3, display: '', medal: null, total: 0 }],
    ]);
    expect(table.map((r) => r.builderId).slice(0, 3)).toEqual(['gustafson', PLAYER_ID, 'hailstone']);
    expect(table).toHaveLength(5);
  });

  it('writes places as 1st, 2nd, 3rd, 4th, 11th', () => {
    expect([1, 2, 3, 4, 11, 12, 21].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '21st']);
  });
});

describe('the race in a career', () => {
  it('places you against the four rivals, or leaves you out when you skip', () => {
    const c = hireShooter(newCareer(), 'jo');
    const paid = payEntry(c);
    if (!paid) throw new Error('could not pay');
    const after = finishMatch(paid, { medal: null, display: '100 of 150', total: 100 });
    expect(after.results[0]?.placings).toHaveLength(5);
    expect(after.results[0]?.placings.some((p) => p.builderId === PLAYER_ID)).toBe(true);
    const skipped = skipMatch(after);
    expect(skipped.results[1]?.placings).toHaveLength(4);
    expect(skipped.results[1]?.placings.some((p) => p.builderId === PLAYER_ID)).toBe(false);
  });

  it('crowns a Builder of the Year and remembers it next season', () => {
    let c = newCareer();
    for (let i = 0; i < SEASON.length; i++) c = skipMatch(c);
    const table = seasonStandings(c);
    expect(table[0]?.points).toBeGreaterThan(0);
    const next = startNextSeason(c);
    expect(next.pastSeasons).toHaveLength(1);
    expect(next.pastSeasons[0]?.winnerId).toBe(table[0]?.builderId);
    expect(next.pastSeasons[0]?.yourPoints).toBe(0);
    expect(seasonStandings(next).every((row) => row.points === 0)).toBe(true);
  });
});
