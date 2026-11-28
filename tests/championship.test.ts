// The championship: invitation from the points race, no points, its own trophies.
import { describe, expect, it } from 'vitest';
import { PLAYER_ID } from '../src/data/rivals';
import { SEASON, TROPHIES } from '../src/data/season';
import {
  championship,
  championshipField,
  finishMatch,
  hireShooter,
  invited,
  newCareer,
  payEntry,
  seasonStandings,
  skipMatch,
  trophiesFor,
  type Career,
} from '../src/sim/career';
import { cleanSki, isFinished, playStage, startMatch } from '../src/sim/match';
import { assembleRifle, starterBuild } from '../src/sim/rifle';
import type { Placing } from '../src/sim/rivals';

const champ = championship()!;
const champIndex = SEASON.findIndex((m) => m.id === champ.id);

/** A career at the championship: you won every Series match (or skipped them all). */
function atChampionship(win: boolean): Career {
  let c: Career = { ...hireShooter(newCareer(), 'jo'), money: 1_000_000 };
  while (c.next < champIndex) {
    if (win) {
      const paid = payEntry(c)!;
      // A score nobody can beat: the most rings, plates or points, or no time at all.
      const timed = ['speed-steel', 'biathlon', 'lever'].includes(SEASON[c.next]!.type);
      c = finishMatch(paid, { medal: 'gold', display: 'test', total: timed ? 0 : 9999 });
    } else {
      c = skipMatch(c);
    }
  }
  return c;
}

const placing = (builderId: string, place: number): Placing => ({ builderId, place, points: 0, display: '', medal: null, total: 0 });

describe('the championship', () => {
  it('closes the season, at the winter venue, by invitation', () => {
    expect(SEASON[SEASON.length - 1]).toBe(champ);
    expect(champ.range).toBe('Snowfence Nordic Centre');
    expect(champ.invite).toBe(3);
  });

  it('invites the top three of the points race', () => {
    const winner = atChampionship(true);
    expect(championshipField(winner)).toHaveLength(3);
    expect(championshipField(winner)[0]).toBe(PLAYER_ID);
    expect(invited(winner)).toBe(true);

    const idle = atChampionship(false);
    expect(championshipField(idle)).not.toContain(PLAYER_ID);
    expect(invited(idle)).toBe(false);
    expect(payEntry(idle)).toBeNull();
  });

  it('scores no points and leaves the Builder of the Year race alone', () => {
    const c = atChampionship(true);
    const before = seasonStandings(c);
    const after = finishMatch(payEntry(c)!, { medal: null, display: '1 of 500 points', total: 1 });
    expect(seasonStandings(after)).toEqual(before);
    const record = after.results[after.results.length - 1]!;
    expect(record.placings).toHaveLength(3);
    expect(record.placings.every((p) => p.points === 0)).toBe(true);
  });

  it('is shot by the three invited rivals when you aren’t in it', () => {
    const c = atChampionship(false);
    const after = skipMatch(c);
    const record = after.results[after.results.length - 1]!;
    expect(record.display).toBe('Not invited');
    expect(record.placings.map((p) => p.builderId).sort()).toEqual(championshipField(c).sort());
    expect(after.trophies).toEqual([]);
  });

  it('hands out the cup, the plates and the Cold Barrel Award', () => {
    expect(trophiesFor([placing(PLAYER_ID, 1), placing('a', 2)], false)).toEqual(['cup']);
    expect(trophiesFor([placing('a', 1), placing(PLAYER_ID, 2)], true)).toEqual(['plate', 'cold-barrel']);
    expect(trophiesFor([placing('a', 1), placing(PLAYER_ID, 3)], false)).toEqual(['plate']);
    expect(trophiesFor([placing('a', 1)], true)).toEqual([]);
    for (const t of TROPHIES) expect(t.name).toBeTruthy();
  });

  it('puts the trophies in the cabinet with the season and the shooter', () => {
    const c = atChampionship(true);
    const after = finishMatch(payEntry(c)!, { medal: 'gold', display: '500 of 500 points', total: 500 }, 'jo', true);
    expect(after.trophies).toEqual([
      { id: 'cup', season: 1, shooterId: 'jo' },
      { id: 'cold-barrel', season: 1, shooterId: 'jo' },
    ]);
    expect(after.next).toBe(SEASON.length);
  });

  it('plays all five stages, in the cold, and knows a clean ski stage', () => {
    let state = startMatch('championship', assembleRifle(starterBuild('bolt-short', 'mid')), 'annika', 'c1');
    while (!isFinished(state)) state = playStage(state, 'steady');
    expect(state.stages).toHaveLength(5);
    const ski = state.stages[4]!;
    expect(ski.spec.skiS).toBeGreaterThan(0);
    expect(cleanSki(state)).toBe(ski.misses === 0 && !ski.jammed);
    expect(cleanSki({ ...state, stages: [] })).toBe(false);
  });
});
