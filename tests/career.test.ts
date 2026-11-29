// The career: buying parts, shop time, entry fees, purses and the season.
import { describe, expect, it } from 'vitest';
import { LAYOUTS, PARTS, STARTING_MONEY, UNLOCKS, WORKSHOP } from '../src/data';
import { SEASON, SHOP } from '../src/data/season';
import {
  buildUpgrade,
  buyBuild,
  nextUpgrade,
  proofFee,
  testHours,
  costToBuy,
  finishMatch,
  hireShooter,
  newCareer,
  nextMatch,
  payEntry,
  purseFor,
  scrapPart,
  seasonDay,
  seasonOver,
  shopDaysBetween,
  shopTimeLabel,
  skipMatch,
  spendOnTest,
  startNextSeason,
  starterOwned,
  toBuy,
} from '../src/sim/career';
import { buildProblems, starterBuild } from '../src/sim/rifle';

describe('career', () => {
  it('starts with the money, the starter rifle owned, shop days and no shooter', () => {
    const c = newCareer();
    expect(c.money).toBe(STARTING_MONEY);
    expect(c.shooterId).toBeNull();
    expect(c.shopHours).toBe(SHOP.daysBeforeOpener * SHOP.hoursPerDay);
    expect(nextMatch(c)?.id).toBe('thaw-opener');
    // The first rifle a player sees costs nothing more to build.
    expect(costToBuy(starterBuild('break-open', 'small'), starterOwned())).toBe(0);
  });

  it('buys only what you don’t own, and won’t overspend', () => {
    const c = newCareer();
    const build = starterBuild('bolt-short', 'mid');
    const list = toBuy(build, c.owned);
    expect(list.some((p) => p.id === 'bolt-short')).toBe(true);
    const bought = buyBuild(c, build);
    expect(bought).not.toBeNull();
    if (!bought) return;
    expect(bought.money).toBe(c.money - costToBuy(build, c.owned));
    expect(costToBuy(build, bought.owned)).toBe(0);
    // Owned parts don't count against the money any more.
    expect(buildProblems(build, 0, 0, bought.owned)).toEqual([]);
    // Buying again is free.
    expect(buyBuild(bought, build)?.money).toBe(bought.money);
    // Not enough money: nothing happens.
    expect(buyBuild({ ...c, money: 0 }, build)).toBeNull();
    // The original career is never changed.
    expect(c.money).toBe(STARTING_MONEY);
  });

  it('scraps a burst barrel so it must be bought again', () => {
    const c = newCareer();
    const build = starterBuild('break-open', 'small');
    const barrel = build.parts.barrel;
    const scrapped = scrapPart(c, barrel);
    expect(scrapped.owned).not.toContain(barrel);
    const price = PARTS.find((p) => p.id === barrel)?.cost ?? 0;
    expect(costToBuy(build, scrapped.owned)).toBe(price);
  });

  it('spends shop time and fees on tests, and refuses when either runs out', () => {
    const c = newCareer();
    const after = spendOnTest(c, 2, 30);
    expect(after?.shopHours).toBe(c.shopHours - 2);
    expect(after?.money).toBe(c.money - 30);
    expect(spendOnTest({ ...c, shopHours: 1 }, 2, 0)).toBeNull();
    expect(spendOnTest({ ...c, money: 10 }, 1, 30)).toBeNull();
  });

  it('lists the season in date order: the winter biathlon, then the championship last', () => {
    const days = SEASON.map(seasonDay);
    expect([...days].sort((a, b) => a - b)).toEqual(days);
    expect(SEASON[SEASON.length - 2]?.type).toBe('biathlon');
    expect(SEASON[SEASON.length - 1]?.type).toBe('championship');
    // Only the championship is by invitation.
    expect(SEASON.filter((m) => m.invite).map((m) => m.id)).toEqual([SEASON[SEASON.length - 1]?.id]);
    expect(new Set(SEASON.map((m) => m.id)).size).toBe(SEASON.length);
    for (const m of SEASON) expect(m.purse).toBeGreaterThan(m.fee * 4);
  });

  it('gives about a shop day per week between matches, within limits', () => {
    for (let i = 1; i < SEASON.length; i++) {
      const a = SEASON[i - 1];
      const b = SEASON[i];
      if (!a || !b) continue;
      const days = shopDaysBetween(a, b);
      expect(days).toBeGreaterThanOrEqual(SHOP.minDays);
      expect(days).toBeLessThanOrEqual(SHOP.maxDays);
    }
    // Longest Day (19 Jun) to Saddle Up (26 Jun) is one week: one day.
    const ld = SEASON.find((m) => m.id === 'longest-day');
    const su = SEASON.find((m) => m.id === 'saddle-up');
    if (ld && su) expect(shopDaysBetween(ld, su)).toBe(1);
  });

  it('pays entry, pays out the purse, and moves on to the next match', () => {
    let c = hireShooter(newCareer(), 'jo');
    const opener = nextMatch(c);
    if (!opener) throw new Error('no opener');
    const paid = payEntry(c);
    expect(paid?.money).toBe(c.money - opener.fee);
    if (!paid) return;
    c = finishMatch(paid, { medal: 'silver', display: '140 of 150', total: 140 });
    expect(c.money).toBe(paid.money + purseFor(opener, 'silver'));
    expect(purseFor(opener, 'gold')).toBe(opener.purse);
    expect(purseFor(opener, null)).toBe(0);
    expect(c.next).toBe(1);
    expect(c.results[0]).toMatchObject({ matchId: opener.id, medal: 'silver', fee: opener.fee, skipped: false });
    const second = SEASON[1];
    if (second) expect(c.shopHours).toBe(shopDaysBetween(opener, second) * SHOP.hoursPerDay);
    expect(payEntry({ ...c, money: 0 })).toBeNull();
  });

  it('skips a match for free (repair jobs pay a little), ends the season, and starts the next one', () => {
    let c = newCareer();
    for (let i = 0; i < SEASON.length; i++) c = skipMatch(c);
    expect(seasonOver(c)).toBe(true);
    expect(nextMatch(c)).toBeNull();
    expect(c.money).toBe(STARTING_MONEY + SEASON.length * SHOP.repairPay);
    expect(c.results.every((r) => r.skipped && r.fee === 0 && r.jobPay === SHOP.repairPay)).toBe(true);
    // Skipping past the end changes nothing.
    expect(skipMatch(c)).toBe(c);
    const next = startNextSeason(c);
    expect(next.season).toBe(2);
    expect(next.next).toBe(0);
    expect(next.results).toEqual([]);
    expect(next.owned).toEqual(c.owned);
  });

  it('can afford a first rifle that enters the opener, its proof shot and the fee', () => {
    // A bolt-action mid bore: the cheapest route to most summer matches.
    const c = newCareer();
    const build = starterBuild('bolt-short', 'mid');
    const bought = buyBuild(c, build);
    expect(bought).not.toBeNull();
    if (!bought) return;
    const proved = spendOnTest(bought, testHours('proof', bought.tier), proofFee(bought.tier));
    expect(proved).not.toBeNull();
    expect(proved && payEntry(proved)).not.toBeNull();
    expect(LAYOUTS.find((l) => l.id === 'bolt-short')).toBeDefined();
  });

  it('labels shop time in days and hours', () => {
    expect(shopTimeLabel(0)).toBe('no shop time');
    expect(shopTimeLabel(6)).toBe('6 h');
    expect(shopTimeLabel(8)).toBe('1 day');
    expect(shopTimeLabel(21)).toBe('2 days 5 h');
  });

  it('builds workshop upgrades in order, if there’s the money', () => {
    const c = newCareer();
    expect(c.tier).toBe(0);
    expect(nextUpgrade(c)?.tier).toBe(1);
    const up = buildUpgrade(c);
    expect(up?.tier).toBe(1);
    expect(up?.money).toBe(c.money - (WORKSHOP[1]?.cost ?? 0));
    expect(buildUpgrade({ ...c, money: 0 })).toBeNull();
    const top = { ...c, tier: 5 as const, money: 99999 };
    expect(nextUpgrade(top)).toBeNull();
    expect(buildUpgrade(top)).toBeNull();
    // Each level costs more than the last.
    for (let i = 2; i < WORKSHOP.length; i++) expect(WORKSHOP[i]?.cost ?? 0).toBeGreaterThan(WORKSHOP[i - 1]?.cost ?? 0);
  });

  it('makes heat strings and proof shots quicker and cheaper with the right upgrade', () => {
    expect(testHours('heat', 0)).toBeGreaterThan(testHours('heat', UNLOCKS.heatChamber));
    expect(testHours('proof', UNLOCKS.heatChamber)).toBeGreaterThan(testHours('proof', UNLOCKS.proofBench));
    expect(proofFee(0)).toBeGreaterThan(proofFee(UNLOCKS.proofBench));
    expect(testHours('grouping', 0)).toBe(testHours('grouping', 5));
  });

  it('remakes a burst barrel for half price with the machine shop', () => {
    const build = starterBuild('break-open', 'small');
    const barrel = build.parts.barrel;
    const price = PARTS.find((p) => p.id === barrel)?.cost ?? 0;
    const shop = { ...newCareer(), tier: UNLOCKS.machineShop };
    const after = scrapPart(shop, barrel);
    expect(after.owned).toContain(barrel);
    expect(after.money).toBe(shop.money - Math.round(price * SHOP.remakeShare));
    // No money for the remake: it's scrapped as usual.
    expect(scrapPart({ ...shop, money: 0 }, barrel).owned).not.toContain(barrel);
  });
});
