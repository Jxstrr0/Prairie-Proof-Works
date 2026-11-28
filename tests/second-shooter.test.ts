// The second shooter: when one can be hired, the signing fee, and who
// goes on the line for each match.
import { describe, expect, it } from 'vitest';
import { SECOND_SHOOTER } from '../src/data/matches';
import {
  bestShooterFor,
  hireSecondShooter,
  hireShooter,
  newCareer,
  secondShooterOpen,
  startNextSeason,
  yourShooters,
  type Career,
  type SeasonResult,
} from '../src/sim/career';

/** A medal result, enough for counting medals this season. */
function medal(matchId: string): SeasonResult {
  return { matchId, medal: 'gold', display: '', fee: 0, purse: 0, sponsorPay: 0, skipped: false, placings: [] };
}

function withJo(money = 5000): Career {
  return { ...hireShooter(newCareer(), 'jo'), money };
}

describe('second shooter', () => {
  it('is closed in the first season until enough medals are won', () => {
    const career = withJo();
    expect(secondShooterOpen(career)).toBe(false);
    expect(hireSecondShooter(career, 'ray')).toBeNull();
    const medals = Array.from({ length: SECOND_SHOOTER.medals }, (_, i) => medal(`m${i}`));
    expect(secondShooterOpen({ ...career, results: medals })).toBe(true);
  });

  it('opens from the second season', () => {
    const career = startNextSeason(withJo());
    expect(career.season).toBe(SECOND_SHOOTER.fromSeason);
    expect(secondShooterOpen(career)).toBe(true);
  });

  it('charges the signing fee once, and refuses a repeat, a double or a stranger', () => {
    const career = { ...withJo(), season: 2 };
    const hired = hireSecondShooter(career, 'ray');
    expect(hired?.secondShooterId).toBe('ray');
    expect(hired?.money).toBe(career.money - SECOND_SHOOTER.signingFee);
    expect(hired && hireSecondShooter(hired, 'dev')).toBeNull();
    expect(hireSecondShooter(career, 'jo')).toBeNull();
    expect(hireSecondShooter(career, 'nobody')).toBeNull();
    expect(hireSecondShooter({ ...career, money: SECOND_SHOOTER.signingFee - 1 }, 'ray')).toBeNull();
  });

  it('sends the specialist to their own match, and the first shooter otherwise', () => {
    const career = hireSecondShooter({ ...withJo(), season: 2 }, 'ray');
    if (!career) throw new Error('hire failed');
    expect(yourShooters(career).map((s) => s.id)).toEqual(['jo', 'ray']);
    expect(bestShooterFor(career, 'long-range')).toBe('ray');
    expect(bestShooterFor(career, 'benchrest')).toBe('jo');
    expect(bestShooterFor(career, 'lever')).toBe('jo');
  });

  it('keeps both shooters into the next season, and swaps them if the second is picked first', () => {
    const career = hireSecondShooter({ ...withJo(), season: 2 }, 'ray');
    if (!career) throw new Error('hire failed');
    const next = startNextSeason(career);
    expect(next.secondShooterId).toBe('ray');
    const swapped = hireShooter(next, 'ray');
    expect(swapped.shooterId).toBe('ray');
    expect(swapped.secondShooterId).toBe('jo');
  });
});
