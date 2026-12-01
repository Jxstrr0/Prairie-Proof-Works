// Barrel life (data/wear.ts, sim/wear.ts): shots wear the barrel, a worn
// barrel loses accuracy, re-barrelling puts it right, and barrels that
// leave the shop take their wear with them. Saves keep it.

import { describe, expect, it } from 'vitest';
import { PARTS, UNLOCKS } from '../src/data';
import { ORDER_BRIEFS, type OrderBrief } from '../src/data/orders';
import { WEAR } from '../src/data/wear';
import * as C from '../src/sim/career';
import { makePrototype, retireDesign } from '../src/sim/design';
import { deliverOrder, orderNeeds, recordOrderTest } from '../src/sim/orders';
import { assembleRifle, starterBuild, type Build } from '../src/sim/rifle';
import {
  accuracyLoss,
  addWear,
  barrelLife,
  forgetWear,
  matchShots,
  rebarrel,
  rebarrelCost,
  rebarrelHours,
  rebarrelProblem,
  wearBook,
  wearFromMatch,
  wearPoints,
  wearRifleOn,
  wearShare,
  wearState,
  wornRifle,
} from '../src/sim/wear';
import { cleanCareer } from '../src/save/codes';

const heavy: Build = { ...starterBuild('bolt-short', 'mid'), parts: { ...starterBuild('bolt-short', 'mid').parts, barrel: 'barrel-heavy' } };

function shop(): C.Career {
  const c = C.newCareer();
  return { ...c, money: 5000, owned: [...c.owned, 'bolt-short', 'barrel-heavy', 'barrel-stainless'] };
}

describe('wear points', () => {
  it('bigger bores, hot strings and proof loads wear faster', () => {
    expect(wearPoints('group', 10, 'small')).toBeLessThan(wearPoints('group', 10, 'mid'));
    expect(wearPoints('group', 10, 'mid')).toBeLessThan(wearPoints('group', 10, 'long'));
    expect(wearPoints('group', 1, 'mid')).toBeLessThan(wearPoints('heat', 1, 'mid'));
    expect(wearPoints('heat', 1, 'mid')).toBeLessThan(wearPoints('proof', 1, 'mid'));
    expect(wearPoints('match', 0, 'mid')).toBe(0);
  });

  it('every catalogue barrel has a life, and stainless and heavy barrels outlast light ones', () => {
    for (const p of PARTS.filter((x) => x.slot === 'barrel' && !x.design)) expect(WEAR.life[p.id], p.id).toBeGreaterThan(0);
    const c = C.newCareer();
    expect(barrelLife(c, 'barrel-stainless')).toBeGreaterThan(barrelLife(c, 'barrel-standard'));
    expect(barrelLife(c, 'barrel-heavy')).toBeGreaterThan(barrelLife(c, 'barrel-sporter'));
  });

  it('only barrels wear', () => {
    const c = addWear(shop(), 'trigger-match', 50);
    expect(c.barrelWear).toEqual({});
    expect(addWear(shop(), 'barrel-heavy', 12.34).barrelWear['barrel-heavy']).toBe(12.3);
  });

  it('a whole match adds every stage’s shots', () => {
    expect(matchShots('benchrest')).toBe(15);
    const c = wearFromMatch(shop(), assembleRifle(heavy), 'benchrest');
    expect(c.barrelWear['barrel-heavy']).toBe(15);
  });
});

describe('a worn barrel', () => {
  it('loses nothing while fresh, a little once worn, and the most once shot out', () => {
    expect(accuracyLoss(0)).toBe(0);
    expect(accuracyLoss(WEAR.freshShare - 0.01)).toBe(0);
    const mid = accuracyLoss((WEAR.freshShare + WEAR.shotOutShare) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(WEAR.maxLoss);
    expect(accuracyLoss(WEAR.shotOutShare)).toBe(WEAR.maxLoss);
    expect(accuracyLoss(3)).toBe(WEAR.maxLoss);
    expect(wearState(0.2)).toBe('fresh');
    expect(wearState(0.7)).toBe('worn');
    expect(wearState(1)).toBe('shot-out');
  });

  it('costs accuracy only, on the rifle that carries it', () => {
    const fresh = assembleRifle(heavy);
    const c = addWear(shop(), 'barrel-heavy', barrelLife(shop(), 'barrel-heavy'));
    const worn = wornRifle(fresh, c);
    expect(worn.stats.accuracy).toBe(Math.max(0, fresh.stats.accuracy - WEAR.maxLoss));
    expect({ ...worn.stats, accuracy: 0 }).toEqual({ ...fresh.stats, accuracy: 0 });
    // A fresh barrel changes nothing (the same object back).
    expect(wornRifle(fresh, shop())).toBe(fresh);
  });
});

describe('re-barrelling', () => {
  it('fits a fresh copy for money and shop time', () => {
    const c = addWear(shop(), 'barrel-heavy', 500);
    const done = rebarrel(c, 'barrel-heavy');
    expect(done).not.toBeNull();
    expect(done?.barrelWear['barrel-heavy']).toBeUndefined();
    expect(done?.money).toBe(c.money - rebarrelCost(c, 'barrel-heavy'));
    expect(done?.shopHours).toBe(c.shopHours - rebarrelHours(c));
    expect(rebarrelCost(c, 'barrel-heavy')).toBe(Math.round((520 * WEAR.rebarrelShare) / 10) * 10);
  });

  it('is cheaper and quicker with the machine shop', () => {
    const c = addWear(shop(), 'barrel-heavy', 500);
    const machine = { ...c, tier: UNLOCKS.machineShop };
    expect(rebarrelCost(machine, 'barrel-heavy')).toBeLessThan(rebarrelCost(c, 'barrel-heavy'));
    expect(rebarrelHours(machine)).toBeLessThan(rebarrelHours(c));
  });

  it('says why not: not owned, brand new, no time or no money', () => {
    expect(rebarrelProblem(shop(), 'barrel-bull')).toMatch(/Buy/);
    expect(rebarrelProblem(shop(), 'barrel-heavy')).toMatch(/new/);
    const worn = addWear(shop(), 'barrel-heavy', 500);
    expect(rebarrelProblem({ ...worn, shopHours: 0 }, 'barrel-heavy')).toMatch(/shop time/);
    expect(rebarrelProblem({ ...worn, money: 0 }, 'barrel-heavy')).toMatch(/money/);
    expect(rebarrel({ ...worn, money: 0 }, 'barrel-heavy')).toBeNull();
  });
});

describe('barrels that leave the shop', () => {
  it('a burst barrel’s replacement starts fresh', () => {
    const c = addWear(shop(), 'barrel-heavy', 300);
    expect(C.scrapPart(c, 'barrel-heavy').barrelWear['barrel-heavy']).toBeUndefined();
    const machine = { ...c, tier: UNLOCKS.machineShop };
    const remade = C.scrapPart(machine, 'barrel-heavy');
    expect(remade.owned).toContain('barrel-heavy');
    expect(remade.barrelWear['barrel-heavy']).toBeUndefined();
  });

  it('forgetWear drops only the named parts', () => {
    const c = addWear(addWear(shop(), 'barrel-heavy', 100), 'barrel-stainless', 50);
    expect(forgetWear(c, ['barrel-heavy']).barrelWear).toEqual({ 'barrel-stainless': 50 });
  });

  it('customers want a fresh barrel, and the order’s barrel leaves its wear behind', () => {
    const brief = ORDER_BRIEFS.find((b) => b.id === 'marty-first') as OrderBrief;
    const build: Build = { ...starterBuild('bolt-short', 'small'), parts: { ...starterBuild('bolt-short', 'small').parts, barrel: 'barrel-standard' } };
    const base = C.newCareer();
    let career: C.Career = {
      ...base,
      owned: [...base.owned, 'bolt-short', 'barrel-standard'],
      orders: { ...base.orders, taken: { briefId: brief.id, build, dueBefore: 1, tested: { key: '', group: null, heat: null } } },
    };
    career = recordOrderTest(career, 'group', 'C', build);
    const taken = career.orders.taken;
    if (!taken) throw new Error('no order');
    const life = barrelLife(career, 'barrel-standard');
    // Shots on the order bench wear the order rifle's own barrel.
    const shots = (share: number) => Math.round((life * share) / wearPoints('group', 1, 'small'));
    const worn = wearRifleOn(career, 'order', { build }, 'group', shots(0.6));
    const need = orderNeeds(brief, taken, true, wearShare(wearBook(worn, 'order'), 'barrel-standard')).find((n) => n.text === 'A fresh barrel');
    expect(need?.met).toBe(false);
    expect(deliverOrder(worn, true)).toBeNull();
    const slightly = wearRifleOn(career, 'order', { build }, 'group', shots(0.2));
    const done = deliverOrder(addWear(slightly, 'barrel-standard', 30), true);
    expect(done).not.toBeNull();
    expect(done?.barrelWear['barrel-standard']).toBeUndefined();
  });

  it('each rifle wears its own barrel: the order rifle and your match rifle never share wear', () => {
    const brief = ORDER_BRIEFS.find((b) => b.id === 'marty-first') as OrderBrief;
    const build: Build = { ...starterBuild('bolt-short', 'small'), parts: { ...starterBuild('bolt-short', 'small').parts, barrel: 'barrel-standard' } };
    const base = C.newCareer();
    let career: C.Career = {
      ...addWear({ ...base, owned: [...base.owned, 'bolt-short', 'barrel-standard'] }, 'barrel-standard', 40),
      orders: { ...base.orders, taken: { briefId: brief.id, build, dueBefore: 1, tested: { key: '', group: null, heat: null } } },
    };
    // 13 shots on the order rifle: your own barrel doesn't move, the order's does.
    career = wearRifleOn(career, 'order', { build }, 'heat', 13);
    expect(career.barrelWear['barrel-standard']).toBe(40);
    const orderWear = wearBook(career, 'order').barrelWear['barrel-standard'] ?? 0;
    expect(orderWear).toBeGreaterThan(0);
    // A match wears your own rifle, not the order's.
    const after = wearFromMatch(career, { build }, 'benchrest');
    expect(after.barrelWear['barrel-standard']).toBeGreaterThan(40);
    expect(wearBook(after, 'order').barrelWear['barrel-standard']).toBe(orderWear);
    // With no order taken, the order bench reads your own wear.
    const noOrder = { ...after, orders: base.orders };
    expect(wearBook(noOrder, 'order')).toBe(noOrder);
    // A re-barrel on the order bench freshens the order's barrel only.
    const rich = { ...career, money: 5000, shopHours: 40 };
    const fresh = rebarrel(rich, 'barrel-standard', 'order');
    expect(fresh && wearBook(fresh, 'order').barrelWear['barrel-standard']).toBeUndefined();
    expect(fresh?.barrelWear['barrel-standard']).toBe(40);
    // Saves keep the order rifle's wear.
    expect(cleanCareer(JSON.parse(JSON.stringify(career)))?.orders.taken?.wear).toEqual(career.orders.taken?.wear);
  });

  it('a design taken out of the book takes its wear too, and design barrels have a life of their own', () => {
    let c: C.Career = { ...C.newCareer(), money: 9000, shopHours: 40, tier: UNLOCKS.machineShop };
    const heavySteel = makePrototype(c, { slot: 'barrel', material: 'steel', sliders: { contour: 5, length: 0, lapping: 0 } }, 'Heavy one', 'tok');
    if (!heavySteel) throw new Error('no prototype');
    c = heavySteel;
    const id = c.designs[0]?.id ?? '';
    const lightSteel = { ...c.designs[0], id: 'x', sliders: { contour: -5, length: 0, lapping: 0 } };
    expect(barrelLife(c, id)).toBeGreaterThan(barrelLife({ designs: [lightSteel as never] }, 'x'));
    c = addWear(c, id, 40);
    expect(c.barrelWear[id]).toBe(40);
    expect(retireDesign(c, id, [])?.barrelWear[id]).toBeUndefined();
  });
});

describe('saves', () => {
  it('keep each barrel’s wear, and older saves start every barrel fresh', () => {
    const c = addWear(shop(), 'barrel-heavy', 123.4);
    expect(cleanCareer(JSON.parse(JSON.stringify(c)))?.barrelWear).toEqual({ 'barrel-heavy': 123.4 });
    const { barrelWear: _gone, ...old } = c;
    expect(cleanCareer(JSON.parse(JSON.stringify(old)))?.barrelWear).toEqual({});
    expect(cleanCareer({ ...c, barrelWear: { 'not-a-part': 5, 'trigger-match': 9, 'barrel-heavy': -3 } })?.barrelWear).toEqual({});
  });
});
