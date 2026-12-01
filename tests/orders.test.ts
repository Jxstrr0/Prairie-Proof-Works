// Custom orders: the board, taking, testing, handing over, lapsing, saves,
// and a check that every brief can really be built with the parts open at
// its workshop level, and pays more than the parts cost.

import { describe, expect, it } from 'vitest';
import { BORES, PARTS, SLOTS, STAT_IDS, getLayout, getPart, partFits, type Tier } from '../src/data';
import { CUSTOMERS, ORDER_BRIEFS, type OrderBrief } from '../src/data/orders';
import { SEASON } from '../src/data/season';
import * as C from '../src/sim/career';
import { gradeHeatString, runHeatString, PACES } from '../src/sim/heat-string';
import {
  deliverOrder,
  dropOrder,
  eligibleBriefs,
  gradeMeets,
  orderBoard,
  orderNeeds,
  partsLeaving,
  recordOrderTest,
  setOrderBuild,
  takeOrder,
  briefLayouts,
  orderStars,
  pointsToNextStar,
} from '../src/sim/orders';
import { maxSafeLoad } from '../src/sim/proof';
import { TUNING } from '../src/data/tuning';
import { fireString } from '../src/sim/range';
import { gradeGroup } from '../src/sim/report';
import { assembleRifle, starterBuild, type Build } from '../src/sim/rifle';
import { cleanCareer, decodeSave, encodeSave } from '../src/save/codes';
import { readFileSync, writeFileSync } from 'node:fs';

const GRADE_INDEX = { A: 0, B: 1, C: 2, D: 3, F: 4 } as const;

/** How often (0 to 1) a 5-shot paper group from this rifle meets the grade. */
function groupOdds(build: Build, need: keyof typeof GRADE_INDEX): number {
  const rifle = assembleRifle(build);
  let hits = 0;
  const tries = 8;
  for (let i = 0; i < tries; i++) {
    const r = fireString(rifle, { shots: 5, secondsBetween: TUNING.report.groupingSecondsBetween, seed: `odds-${i}` });
    if (GRADE_INDEX[gradeGroup(r.group, 5)] <= GRADE_INDEX[need]) hits += 1;
  }
  return hits / tries;
}

/** How close the average 5-shot group gets to the grade's size: 1 at or under it. Smooth, so the solver can climb it. */
function groupCloseness(build: Build, need: keyof typeof GRADE_INDEX): number {
  const rifle = assembleRifle(build);
  let total = 0;
  for (let i = 0; i < 8; i++) total += fireString(rifle, { shots: 5, secondsBetween: TUNING.report.groupingSecondsBetween, seed: `odds-${i}` }).group;
  const target = (TUNING.report.gradeMm as readonly number[])[GRADE_INDEX[need]] ?? 66;
  return Math.min(1, target / (total / 8));
}

/** How often the best pace's heat string meets the grade. */
function heatOdds(build: Build, need: keyof typeof GRADE_INDEX): number {
  const rifle = assembleRifle(build);
  let best = 0;
  for (const pace of PACES) {
    let hits = 0;
    for (let i = 0; i < 4; i++) {
      const r = runHeatString(rifle, pace.id, `heat-odds-${i}`);
      if (GRADE_INDEX[gradeHeatString(r.held, pace)] <= GRADE_INDEX[need]) hits += 1;
    }
    best = Math.max(best, hits / 4);
  }
  return best;
}

/** What the parts leaving with the order rifle cost. */
function leavingCost(build: Build): number {
  return partsLeaving(build).reduce((a, id) => a + (PARTS.some((p) => p.id === id) ? getPart(id).cost : getLayout(id).cost), 0);
}

/** Everything about a build except the range tests. */
function fixedNeedsMet(brief: OrderBrief, build: Build): boolean {
  const rifle = assembleRifle(build);
  if (rifle.weightKg > (BORES.find((b) => b.id === brief.bore)?.weightLimitKg ?? 0)) return false;
  if (brief.maxWeightKg !== undefined && rifle.weightKg > brief.maxWeightKg) return false;
  for (const id of STAT_IDS) if (rifle.stats[id] < (brief.minStats?.[id] ?? 0)) return false;
  if (brief.wantsPart && !SLOTS.some((s) => brief.wantsPart?.includes(build.parts[s.id]))) return false;
  return maxSafeLoad(rifle) >= TUNING.proof.houseStandard;
}

/** A score for the solver: needs met first, then cheaper. */
function score(brief: OrderBrief, build: Build): number {
  const rifle = assembleRifle(build);
  let s = 0;
  const limit = Math.min(brief.maxWeightKg ?? 99, BORES.find((b) => b.id === brief.bore)?.weightLimitKg ?? 99);
  s -= Math.max(0, rifle.weightKg - limit) * 40000;
  for (const id of STAT_IDS) s -= Math.max(0, (brief.minStats?.[id] ?? 0) - rifle.stats[id]) * 6000;
  if (brief.wantsPart && !SLOTS.some((x) => brief.wantsPart?.includes(build.parts[x.id]))) s -= 200000;
  s -= Math.max(0, TUNING.proof.houseStandard - maxSafeLoad(rifle)) * 400000;
  // Good odds first (re-firing a test is allowed), then the cheapest way there.
  if (brief.group) s += Math.min(0.75, groupOdds(build, brief.group)) * 40000 + groupCloseness(build, brief.group) * 40000;
  if (brief.heat) s += Math.min(0.75, heatOdds(build, brief.heat)) * 40000;
  return s - leavingCost(build);
}

/** A decent player's build for a brief: hill-climb one slot at a time from each layout's starter rifle. */
function solve(brief: OrderBrief): Build {
  let best: Build | null = null;
  let bestScore = -Infinity;
  for (const layout of briefLayouts(brief, brief.tier)) {
    let build = starterBuild(layout, brief.bore);
    let current = score(brief, build);
    for (let pass = 0; pass < 3; pass++) {
      for (const slot of SLOTS) {
        for (const part of PARTS.filter((p) => p.slot === slot.id && partFits(p, layout, brief.bore, brief.tier as Tier))) {
          const next = { ...build, parts: { ...build.parts, [slot.id]: part.id } };
          const sc = score(brief, next);
          if (sc > current) {
            build = next;
            current = sc;
          }
        }
      }
    }
    if (current > bestScore) {
      best = build;
      bestScore = current;
    }
  }
  if (!best) throw new Error(`No layout for ${brief.id}`);
  return best;
}

describe('order data', () => {
  it('every brief names a known customer and has a unique id', () => {
    const ids = new Set<string>();
    for (const b of ORDER_BRIEFS) {
      expect(CUSTOMERS.some((c) => c.id === b.customer), b.id).toBe(true);
      expect(ids.has(b.id), b.id).toBe(false);
      ids.add(b.id);
      expect(briefLayouts(b, b.tier).length, `${b.id} has a layout at its level`).toBeGreaterThan(0);
      for (const id of b.wantsPart ?? []) expect(PARTS.some((p) => p.id === id), id).toBe(true);
    }
  });

  it('every customer has a brief; the six walk-ins all bring one to the garage, the clubs want a name first', () => {
    for (const c of CUSTOMERS) {
      const theirs = ORDER_BRIEFS.filter((b) => b.customer === c.id);
      expect(theirs.length, c.id).toBeGreaterThan(0);
      const club = theirs.every((b) => (b.stars ?? 0) > 0);
      if (!club) expect(theirs.some((b) => b.tier === 0 && !b.stars), c.id).toBe(true);
    }
    expect(CUSTOMERS.filter((c) => ORDER_BRIEFS.filter((b) => b.customer === c.id).every((b) => (b.stars ?? 0) > 0)).map((c) => c.id)).toEqual([
      'windrow-team',
      'rail-spur-club',
    ]);
  });

  it('customers are on the approved names list', () => {
    const names = readFileSync('docs/NAMES.md', 'utf8');
    for (const c of CUSTOMERS) expect(names.includes(c.name), c.name).toBe(true);
  });

  // The slow one: a hill-climbing builder makes a rifle for every brief.
  it('every brief can be built at its workshop level and pays at least $150 over the parts', () => {
    const table: string[] = [];
    for (const brief of ORDER_BRIEFS) {
      const build = solve(brief);
      table.push(`${brief.id} pay ${brief.pay} parts ${leavingCost(build)} group ${brief.group ? groupOdds(build, brief.group) : '-'} heat ${brief.heat ? heatOdds(build, brief.heat) : '-'} fixed ${fixedNeedsMet(brief, build)} ${build.layout} ${Object.values(build.parts).join(',')}`);
      if (process.env.ORDERS_TABLE) continue;
      const why = `${brief.id}: ${JSON.stringify(build)}`;
      expect(fixedNeedsMet(brief, build), why).toBe(true);
      if (brief.group) expect(groupOdds(build, brief.group), `${why} group odds`).toBeGreaterThanOrEqual(0.375);
      if (brief.heat) expect(heatOdds(build, brief.heat), `${why} heat odds`).toBeGreaterThanOrEqual(0.5);
      expect(brief.pay - leavingCost(build), `${why} profit`).toBeGreaterThanOrEqual(150);
    }
    if (process.env.ORDERS_TABLE) writeFileSync(process.env.ORDERS_TABLE, table.join('\n'));
  }, 60_000);
});

describe('taking and handing over an order', () => {
  const start = (): C.Career => ({ ...C.newCareer(), money: 5000 });

  it('the board offers two briefs open in the garage, the same until the match is shot', () => {
    const career = start();
    const board = orderBoard(career);
    expect(board).toHaveLength(2);
    for (const b of board) expect(b.tier).toBe(0);
    expect(orderBoard(career).map((b) => b.id)).toEqual(board.map((b) => b.id));
    expect(eligibleBriefs({ ...career, tier: 5 }).length).toBeGreaterThan(eligibleBriefs(career).length);
  });

  it('matches feed the counter: one fewer customer after a skip, one more (the best-paying) after a medal', () => {
    const career = { ...start(), tier: 2 as Tier };
    const usual = orderBoard(career).length;
    const skipped = C.skipMatch(career);
    expect(orderBoard(skipped)).toHaveLength(usual - 1);
    const last = skipped.results[skipped.results.length - 1];
    if (!last) throw new Error('no result');
    const medalled: C.Career = { ...skipped, results: [{ ...last, skipped: false, medal: 'bronze' }] };
    const board = orderBoard(medalled);
    expect(board).toHaveLength(usual + 1);
    // The extra customer is the best-paying brief that wasn't already picked.
    const extra = board[board.length - 1];
    const rest = eligibleBriefs(medalled).filter((b) => !board.slice(0, -1).includes(b));
    expect(extra?.pay).toBe(Math.max(...rest.map((b) => b.pay)));
  });

  it('takes one order at a time, on a starter rifle in the brief’s bore', () => {
    const career = start();
    const brief = orderBoard(career)[0];
    if (!brief) throw new Error('empty board');
    const taken = takeOrder(career, brief.id);
    expect(taken?.orders.taken?.build.bore).toBe(brief.bore);
    expect(taken?.orders.taken?.dueBefore).toBe(1);
    const other = orderBoard(career)[1];
    expect(taken && other ? takeOrder(taken, other.id) : 'none').toBeNull();
    expect(takeOrder(career, 'not-a-brief')).toBeNull();
  });

  it('starts a new order on the cheapest action you own that fits (playtest #58)', () => {
    const base = start();
    const career = { ...base, owned: [...base.owned, 'falling-block'] };
    const board = orderBoard(career);
    expect(board.length).toBeGreaterThan(0);
    for (const brief of board) {
      const ownedFits = briefLayouts(brief, career.tier).filter((id) => career.owned.includes(id));
      if (ownedFits.length === 0) continue;
      const cheapest = ownedFits.reduce((a, b) => (getLayout(b).cost < getLayout(a).cost ? b : a));
      expect(takeOrder(career, brief.id)?.orders.taken?.build.layout).toBe(cheapest);
    }
  });

  it('counts test grades only for the exact rifle on the order bench', () => {
    let career = takeOrder(start(), 'marty-first') ?? (() => {
      // marty-first may not be on this board: take it straight from the data.
      const c = start();
      return { ...c, orders: { ...c.orders, taken: { briefId: 'marty-first', build: starterBuild('break-open', 'small'), dueBefore: 1, tested: { key: '', group: null, heat: null } } } };
    })();
    const build = career.orders.taken?.build;
    if (!build) throw new Error('no order');
    career = recordOrderTest(career, 'group', 'B', build);
    expect(career.orders.taken?.tested.group).toBe('B');
    career = recordOrderTest(career, 'group', 'D', build);
    expect(career.orders.taken?.tested.group).toBe('B');
    // A different rifle (your match rifle, say) doesn't count.
    const other = { ...build, parts: { ...build.parts, trigger: 'trigger-adjustable' } };
    expect(recordOrderTest(career, 'group', 'A', other).orders.taken?.tested.group).toBe('B');
    // Change the order rifle and the old grade no longer counts.
    career = setOrderBuild(career, other);
    const taken = career.orders.taken;
    if (!taken) throw new Error('no order');
    const groupNeed = orderNeeds(ORDER_BRIEFS.find((b) => b.id === 'marty-first') as OrderBrief, taken, false).find((n) => n.text.startsWith('Grouping'));
    expect(groupNeed?.met).toBe(false);
  });

  it('a barrel that burst (no longer owned) fails the fresh-barrel line, whatever its wear', () => {
    const brief = ORDER_BRIEFS.find((b) => b.id === 'marty-first') as OrderBrief;
    const taken = { briefId: brief.id, build: starterBuild('break-open', 'small'), dueBefore: 1, tested: { key: '', group: null, heat: null } };
    const line = (owned: boolean) => orderNeeds(brief, taken, true, 0, owned).find((n) => n.text === 'A fresh barrel');
    expect(line(true)?.met).toBe(true);
    expect(line(false)?.met).toBe(false);
    expect(line(false)?.now).toMatch(/burst/);
  });

  it('hands over only when every need is met: pays, and the parts leave (starter parts stay)', () => {
    const brief = ORDER_BRIEFS.find((b) => b.id === 'marty-first') as OrderBrief;
    const build: Build = { ...starterBuild('bolt-short', 'small'), parts: { ...starterBuild('bolt-short', 'small').parts, barrel: 'barrel-standard' } };
    const base = start();
    let career: C.Career = {
      ...base,
      owned: [...base.owned, 'bolt-short', 'barrel-standard'],
      orders: { ...base.orders, taken: { briefId: brief.id, build, dueBefore: 1, tested: { key: '', group: null, heat: null } } },
    };
    expect(deliverOrder(career, true)).toBeNull();
    career = recordOrderTest(career, 'group', 'C', build);
    expect(deliverOrder(career, false)).toBeNull();
    const done = deliverOrder(career, true);
    // Grade C on a brief that asked for D: one grade better, 10% on top and an extra reputation point.
    expect(done?.money).toBe(career.money + brief.pay + Math.round((brief.pay * 0.1) / 10) * 10);
    expect(done?.orders.rep).toBe(2);
    expect(done?.owned).not.toContain('bolt-short');
    expect(done?.owned).not.toContain('barrel-standard');
    expect(done?.owned).toContain('break-open');
    expect(done?.owned).toContain('barrel-sporter');
    expect(done?.orders.taken).toBeNull();
    expect(done?.orders.delivered).toBe(1);
    expect(done?.orders.done).toContain(brief.id);
    expect(done ? orderBoard(done).some((b) => b.id === brief.id) : true).toBe(false);
  });

  it('dropping keeps the parts; an order lapses once its match is shot; a new season brings briefs back', () => {
    const career = start();
    const brief = orderBoard(career)[0];
    if (!brief) throw new Error('empty board');
    const taken = takeOrder(career, brief.id);
    if (!taken) throw new Error('not taken');
    expect(dropOrder(taken).owned).toEqual(taken.owned);
    expect(dropOrder(taken).orders.done).toContain(brief.id);

    const afterOne = C.skipMatch(taken);
    expect(afterOne.orders.taken?.briefId).toBe(brief.id);
    const afterTwo = C.skipMatch(afterOne);
    expect(afterTwo.orders.taken).toBeNull();
    expect(afterTwo.orders.lapsed).toBeTruthy();

    let season = afterTwo;
    while (!C.seasonOver(season)) season = C.skipMatch(season);
    expect(C.startNextSeason(season).orders.done).toEqual([]);
    expect(SEASON.length).toBeGreaterThan(2);
  });

  it('reputation: stars from points, clubs and bigger briefs once the shop has a name, knocks for lapsing or dropping', () => {
    expect(orderStars(0)).toBe(0);
    expect(orderStars(2)).toBe(1);
    expect(orderStars(9)).toBe(3);
    expect(orderStars(99)).toBe(5);
    expect(pointsToNextStar(3)).toBe(2);
    expect(pointsToNextStar(20)).toBeNull();

    const garage = { ...start(), tier: 5 as Tier };
    const noName = eligibleBriefs(garage);
    expect(noName.some((b) => b.stars)).toBe(false);
    const named = { ...garage, orders: { ...garage.orders, rep: 20 } };
    expect(eligibleBriefs(named).length).toBe(ORDER_BRIEFS.length);
    const board = orderBoard(named);
    expect(board).toHaveLength(3);
    expect(board.some((b) => (b.stars ?? 0) > 0)).toBe(true);

    const taken = takeOrder({ ...named, orders: { ...named.orders, rep: 3 } }, orderBoard({ ...named, orders: { ...named.orders, rep: 3 } })[0]?.id ?? '');
    if (!taken) throw new Error('not taken');
    expect(dropOrder(taken).orders.rep).toBe(2);
    expect(C.skipMatch(C.skipMatch(taken)).orders.rep).toBe(1);
    expect(dropOrder({ ...taken, orders: { ...taken.orders, rep: 0 } }).orders.rep).toBe(0);
  });

  it('gradeMeets reads A as best', () => {
    expect(gradeMeets('A', 'C')).toBe(true);
    expect(gradeMeets('C', 'C')).toBe(true);
    expect(gradeMeets('D', 'C')).toBe(false);
    expect(gradeMeets(null, 'D')).toBe(false);
  });
});

describe('orders in saves', () => {
  it('an order survives a save code, and old saves load with an empty book', () => {
    const base = C.newCareer();
    const taken = takeOrder(base, orderBoard(base)[0]?.id ?? '');
    if (!taken) throw new Error('not taken');
    const data = { v: 1 as const, career: taken, build: starterBuild('break-open', 'small'), stamps: [] as [string, number][], live: null, savedAt: 1 };
    const back = decodeSave(encodeSave(data));
    expect(back?.career.orders.taken?.briefId).toBe(taken.orders.taken?.briefId);
    expect(back?.career.orders.taken?.build).toEqual(taken.orders.taken?.build);

    const old: Record<string, unknown> = { ...C.newCareer() };
    delete old.orders;
    expect(cleanCareer(old)?.orders).toEqual({ taken: null, done: [], delivered: 0, rep: 0, lapsed: null });
    expect(cleanCareer({ ...C.newCareer(), orders: { taken: { briefId: 'nope' }, done: ['nope', 'marty-first'] } })?.orders.done).toEqual(['marty-first']);
  });
});
