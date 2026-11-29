// Your own parts line: design numbers, prototypes, looks, saves, and that
// no design is simply better than the catalogue's best at everything.

import { describe, expect, it } from 'vitest';
import { LAYOUTS, PARTS, STAT_IDS, partFits, type PartOption } from '../src/data';
import { DESIGN, DESIGN_SLOTS } from '../src/data/design';
import { SEASON } from '../src/data/season';
import { RIVALS } from '../src/data/rivals';
import * as C from '../src/sim/career';
import {
  blankDesign,
  designLook,
  designNumbers,
  isProven,
  lookBuild,
  makePrototype,
  prototypeCost,
  prototypeProblem,
  provenChecklist,
  recordDesignMatch,
  recordDesignTest,
  retireDesign,
  type Design,
} from '../src/sim/design';
import { rivalBuild } from '../src/sim/rivals';
import { assembleRifle, starterBuild } from '../src/sim/rifle';
import { cleanCareer, decodeSave, encodeSave } from '../src/save/codes';

/** Every design a player could make in a slot. */
function everyDesign(slot: 'barrel' | 'stock'): Pick<Design, 'slot' | 'material' | 'sliders'>[] {
  const t = DESIGN_SLOTS.find((x) => x.slot === slot);
  if (!t) return [];
  let all: Record<string, number>[] = [{}];
  for (const s of t.sliders) {
    const next: Record<string, number>[] = [];
    for (const partial of all) for (let n = s.min; n <= s.max; n++) next.push({ ...partial, [s.id]: n });
    all = next;
  }
  return t.materials.flatMap((m) => all.map((sliders) => ({ slot, material: m.id, sliders })));
}

/** Whether a is at least as good as b at every stat and no heavier. */
function dominates(a: { stats: PartOption['stats']; weightKg: number }, b: PartOption): boolean {
  return STAT_IDS.every((id) => (a.stats[id] ?? 0) >= (b.stats[id] ?? 0)) && a.weightKg <= b.weightKg;
}

const machineShop = (): C.Career => ({ ...C.newCareer(), tier: 5, money: 9000 });

describe('design numbers', () => {
  it('a blank design is the base plus the first material, and sliders stay in range', () => {
    const blank = designNumbers(blankDesign('barrel'));
    expect(blank).toEqual({ stats: { accuracy: 4, stiffness: 4, cooling: 4, toughness: 3 }, weightKg: 1.8, cost: 400 });
    const wild = designNumbers({ slot: 'barrel', material: 'steel', sliders: { contour: 99, length: -99, lapping: 99 } });
    const edge = designNumbers({ slot: 'barrel', material: 'steel', sliders: { contour: 5, length: -5, lapping: 5 } });
    expect(wild).toEqual(edge);
  });

  it('heavier is stiffer and slower to handle; lapping buys accuracy with money', () => {
    const light = designNumbers({ slot: 'barrel', material: 'steel', sliders: { contour: -5 } });
    const heavy = designNumbers({ slot: 'barrel', material: 'steel', sliders: { contour: 5 } });
    expect(heavy.stats.stiffness ?? 0).toBeGreaterThan(light.stats.stiffness ?? 0);
    expect(heavy.stats.handling ?? 0).toBeLessThan(light.stats.handling ?? 0);
    expect(heavy.weightKg).toBeGreaterThan(light.weightKg);
    const lapped = designNumbers({ slot: 'barrel', material: 'steel', sliders: { lapping: 5 } });
    expect(lapped.stats.accuracy).toBe(9);
    expect(lapped.cost).toBe(800);
  });

  it('no design is simply better than every catalogue part in its slot at everything', () => {
    for (const t of DESIGN_SLOTS) {
      const catalogue = PARTS.filter((p) => p.slot === t.slot && !p.design);
      const best = catalogue.filter((p) => p.unlockTier >= 3);
      for (const d of everyDesign(t.slot)) {
        const n = designNumbers(d);
        for (const part of best) expect(dominates(n, part), `${JSON.stringify(d)} beats ${part.id}`).toBe(false);
      }
    }
  });

  it('the best accuracy a design can reach is a little over the shop-made barrel, at a price', () => {
    const shopMade = PARTS.find((p) => p.id === 'barrel-shop-made') as PartOption;
    const designs = everyDesign('barrel').map(designNumbers);
    const top = Math.max(...designs.map((n) => n.stats.accuracy ?? 0));
    expect(top).toBeGreaterThanOrEqual(shopMade.stats.accuracy ?? 0);
    expect(top).toBeLessThanOrEqual((shopMade.stats.accuracy ?? 0) + 2);
    const topCost = Math.min(...designs.filter((n) => n.stats.accuracy === top).map((n) => n.cost));
    expect(topCost).toBeGreaterThan(shopMade.cost);
  });
});

describe('prototypes', () => {
  it('needs the machine shop, the money and the shop time', () => {
    const blank = blankDesign('barrel');
    expect(prototypeProblem(C.newCareer(), blank)).toMatch(/machine shop/);
    expect(prototypeProblem({ ...machineShop(), money: 100 }, blank)).toMatch(/money/);
    expect(prototypeProblem({ ...machineShop(), shopHours: 2 }, blank)).toMatch(/shop time/);
    expect(prototypeProblem(machineShop(), blank)).toBeNull();
  });

  it('makes a part you own, on the part list, that builds into a rifle', () => {
    const career = machineShop();
    const made = makePrototype(career, { slot: 'barrel', material: 'stainless', sliders: { contour: 3, lapping: 2 } }, '  The   Long Shot  ', 'abc');
    if (!made) throw new Error('not made');
    const d = made.designs[0];
    expect(d?.id).toBe('own-abc-1');
    expect(d?.name).toBe('The Long Shot');
    expect(made.owned).toContain('own-abc-1');
    expect(made.money).toBe(career.money - prototypeCost(d as Design));
    expect(made.shopHours).toBe(career.shopHours - DESIGN.prototypeHours);
    const part = PARTS.find((p) => p.id === 'own-abc-1');
    expect(part?.design).toBe(true);
    expect(part?.name).toBe('The Long Shot');
    const build = { ...starterBuild('bolt-medium', 'mid'), parts: { ...starterBuild('bolt-medium', 'mid').parts, barrel: 'own-abc-1' } };
    expect(assembleRifle(build).stats.weather).toBeGreaterThan(assembleRifle(starterBuild('bolt-medium', 'mid')).stats.weather);
    expect(C.toBuy(build, made.owned).some((p) => p.id === 'own-abc-1')).toBe(false);
  });

  it('a blank name gets a numbered default; a full book says no', () => {
    let career = machineShop();
    for (let i = 0; i < DESIGN.maxDesigns; i++) {
      const next = makePrototype({ ...career, shopHours: 40 }, blankDesign('stock'), '', `t${i}`);
      if (!next) throw new Error(`design ${i}`);
      career = next;
    }
    expect(career.designs[0]?.name).toBe('Proof Works stock No. 1');
    expect(career.designs[1]?.name).toBe('Proof Works stock No. 2');
    expect(makePrototype({ ...career, shopHours: 40 }, blankDesign('barrel'), '', 'late')).toBeNull();
  });
});

describe('looks, rivals and saves', () => {
  it('a design borrows a catalogue part’s look that fits the rifle', () => {
    for (const t of DESIGN_SLOTS) {
      for (const layout of LAYOUTS) {
        for (const d of everyDesign(t.slot).filter((_, i) => i % 37 === 0)) {
          const look = designLook(d, layout.id, layout.bores[0] ?? 'small');
          const part = PARTS.find((p) => p.id === look);
          expect(part && !part.design && partFits(part, layout.id, layout.bores[0] ?? 'small', 5), `${look} on ${layout.id}`).toBe(true);
        }
      }
    }
    const made = makePrototype(machineShop(), { slot: 'barrel', material: 'steel', sliders: { contour: 5 } }, 'Fat Boy', 'look');
    const id = made?.designs[0]?.id ?? '';
    const build = { ...starterBuild('bolt-medium', 'mid'), parts: { ...starterBuild('bolt-medium', 'mid').parts, barrel: id } };
    expect(lookBuild(build).parts.barrel).toBe('barrel-bull');
    expect(lookBuild(starterBuild('bolt-medium', 'mid'))).toEqual(starterBuild('bolt-medium', 'mid'));
  });

  it('rival shops never field your designs', () => {
    makePrototype(machineShop(), { slot: 'barrel', material: 'steel', sliders: { lapping: 5, length: 5 } }, 'Secret', 'rival');
    for (const rival of RIVALS) {
      for (const m of SEASON) {
        const b = rivalBuild(rival, m.type, 5, 99999, `test-${rival.id}-${m.id}`);
        expect(Object.values(b.parts).some((id) => id.startsWith('own-'))).toBe(false);
      }
    }
  });

  it('designs and a rifle using one survive a save code; junk designs are dropped', () => {
    const made = makePrototype(machineShop(), { slot: 'stock', material: 'laminate', sliders: { heft: 2, fit: 3 } }, 'Prairie Pride', 'save');
    if (!made) throw new Error('not made');
    const id = made.designs[0]?.id ?? '';
    const build = { ...starterBuild('falling-block', 'small'), parts: { ...starterBuild('falling-block', 'small').parts, stock: id } };
    const back = decodeSave(encodeSave({ v: 1, career: made, build, stamps: [], live: null, savedAt: 1 }));
    expect(back?.career.designs).toEqual(made.designs);
    expect(back?.career.owned).toContain(id);
    expect(back?.build.parts.stock).toBe(id);

    const junk = cleanCareer({ ...C.newCareer(), designs: [{ id: 'barrel-heavy', slot: 'barrel', material: 'steel' }, { id: 'own-x-1', slot: 'nope' }, 'text'] });
    expect(junk?.designs).toEqual([]);
    const old: Record<string, unknown> = { ...C.newCareer() };
    delete old.designs;
    expect(cleanCareer(old)?.designs).toEqual([]);
  });
});

describe('track records, proving and retiring', () => {
  const withDesign = (): { career: C.Career; id: string; build: ReturnType<typeof starterBuild> } => {
    const made = makePrototype(machineShop(), { slot: 'barrel', material: 'stainless', sliders: { lapping: 3 } }, 'Record', 'rec');
    if (!made) throw new Error('not made');
    const id = made.designs[0]?.id ?? '';
    const plain = starterBuild('bolt-medium', 'mid');
    return { career: made, id, build: { ...plain, parts: { ...plain.parts, barrel: id } } };
  };

  it('range tests and matches add to the record of designs on the rifle, and only those', () => {
    const { career, id, build } = withDesign();
    expect(recordDesignTest(career, starterBuild('bolt-medium', 'mid'), { test: 'group', grade: 'A' })).toBe(career);
    let c = recordDesignTest(career, build, { test: 'group', grade: 'C' });
    c = recordDesignTest(c, build, { test: 'group', grade: 'B' });
    c = recordDesignTest(c, build, { test: 'group', grade: 'D' });
    expect(c.designRecords[id]?.group).toBe('B');
    c = recordDesignTest(c, build, { test: 'proof', stamped: false, burst: true });
    expect(c.designRecords[id]).toMatchObject({ proved: false, bursts: 1 });
    c = recordDesignTest(c, build, { test: 'proof', stamped: true, burst: false });
    c = recordDesignMatch(c, build, null);
    c = recordDesignMatch(c, build, 'silver');
    expect(c.designRecords[id]).toMatchObject({ proved: true, matches: 2, medals: 1 });
    expect(career.designRecords[id]).toBeUndefined();
  });

  it('proven needs a house proof, a B, and a match', () => {
    const { career, id, build } = withDesign();
    let c = recordDesignTest(career, build, { test: 'proof', stamped: true, burst: false });
    c = recordDesignTest(c, build, { test: 'heat', grade: 'C' });
    c = recordDesignMatch(c, build, null);
    expect(isProven(c.designRecords[id])).toBe(false);
    expect(provenChecklist(c.designRecords[id] ?? ({} as never)).map((x) => x.met)).toEqual([true, false, true]);
    c = recordDesignTest(c, build, { test: 'heat', grade: 'B' });
    expect(isProven(c.designRecords[id])).toBe(true);
    expect(isProven(undefined)).toBe(false);
  });

  it('retiring takes the design, its copy and its record, but not while a bench rifle uses it', () => {
    const { career, id, build } = withDesign();
    const tested = recordDesignTest(career, build, { test: 'group', grade: 'A' });
    expect(retireDesign(tested, id, [build])).toBeNull();
    const gone = retireDesign(tested, id, [starterBuild('bolt-medium', 'mid')]);
    expect(gone?.designs).toEqual([]);
    expect(gone?.owned).not.toContain(id);
    expect(gone?.designRecords[id]).toBeUndefined();
    expect(retireDesign(tested, 'own-nope-9', [])).toBeNull();
    // A taken order's rifle counts as a bench too.
    const taken = { briefId: 'marty-first', build, dueBefore: 1, tested: { key: '', group: null, heat: null } };
    expect(retireDesign({ ...tested, orders: { ...tested.orders, taken } }, id, [])).toBeNull();
  });

  it('records survive a save code; records for unknown designs are dropped', () => {
    const { career, id, build } = withDesign();
    const c = recordDesignMatch(recordDesignTest(career, build, { test: 'heat', grade: 'B' }), build, 'gold');
    const back = decodeSave(encodeSave({ v: 1, career: c, build, stamps: [], live: null, savedAt: 1 }));
    expect(back?.career.designRecords).toEqual(c.designRecords);
    const junk = cleanCareer({ ...c, designRecords: { [id]: { group: 'Z', matches: -4, proved: 'yes' }, 'own-ghost-1': { matches: 3 } } });
    expect(junk?.designRecords).toEqual({ [id]: { group: null, heat: null, proved: false, bursts: 0, matches: 0, medals: 0 } });
  });
});
