// Selling proven designs to the rival shops: who signs, the fee, royalties
// paid when they field it, and that it all survives a save.

import { describe, expect, it } from 'vitest';
import { SELLING } from '../src/data/design';
import { RIVALS } from '../src/data/rivals';
import { SEASON } from '../src/data/season';
import * as C from '../src/sim/career';
import { makePrototype, recordDesignMatch, recordDesignTest, retireDesign, type Design } from '../src/sim/design';
import { interest, licenceProblem, licensedParts, payRoyalties, royaltyPerMatch, sellLicence, signingFee } from '../src/sim/licences';
import { rivalMatchBuild } from '../src/sim/rivals';
import { starterBuild } from '../src/sim/rifle';
import { cleanCareer, decodeSave, encodeSave } from '../src/save/codes';

/** A machine-shop career with one proven design (and one medal on its record). */
function proven(settings: Pick<Design, 'slot' | 'material' | 'sliders'>, token: string): { career: C.Career; design: Design } {
  const made = makePrototype({ ...C.newCareer(), tier: 5, money: 9000 }, settings, '', token);
  const design = made?.designs[0];
  if (!made || !design) throw new Error('not made');
  const plain = starterBuild('bolt-medium', 'mid');
  const build = { ...plain, parts: { ...plain.parts, [design.slot]: design.id } };
  let c = recordDesignTest(made, build, { test: 'proof', stamped: true, burst: false });
  c = recordDesignTest(c, build, { test: 'group', grade: 'B' });
  c = recordDesignMatch(c, build, 'bronze');
  return { career: c, design };
}

// A cheap, stiff, weatherproof stock: the kind of part a rival likes.
const stock = (): ReturnType<typeof proven> => proven({ slot: 'stock', material: 'synthetic', sliders: { heft: 0, fit: 2 } }, 'sell');

describe('selling designs to rival shops', () => {
  it('only proven designs sell, and only to a shop it suits', () => {
    const made = makePrototype({ ...C.newCareer(), tier: 5, money: 9000 }, { slot: 'stock', material: 'synthetic', sliders: {} }, '', 'raw');
    const id = made?.designs[0]?.id ?? '';
    expect(licenceProblem(made as C.Career, id, RIVALS[0]?.id ?? '')).toMatch(/Prove/);
    const { career, design } = stock();
    const keen = RIVALS.filter((r) => interest(career, design.id, r.id) > 0);
    expect(keen.length, 'some shop wants a good synthetic stock').toBeGreaterThan(0);
    for (const r of RIVALS) {
      const problem = licenceProblem(career, design.id, r.id);
      if (interest(career, design.id, r.id) === 0) expect(problem).toMatch(/suit/);
      else expect(problem).toBeNull();
    }
  });

  it('signing pays the fee; the shop then fields it and pays royalties; a retired design stops', () => {
    const { career, design } = stock();
    const rival = RIVALS.find((r) => interest(career, design.id, r.id) > 0);
    if (!rival) throw new Error('nobody keen');
    const signed = sellLicence(career, design.id, rival.id);
    if (!signed) throw new Error('not signed');
    expect(signed.money).toBe(career.money + SELLING.signingFee + SELLING.feePerMedal);
    expect(signingFee(career, design)).toBe(SELLING.signingFee + SELLING.feePerMedal);
    expect(sellLicence(signed, design.id, rival.id)).toBeNull();
    expect(licensedParts(signed)[rival.id]?.map((p) => p.id)).toEqual([design.id]);

    // Skip through the season: royalties come exactly when their build carries the design.
    let c = signed;
    let fielded = 0;
    while (c.next < SEASON.length) {
      const m = SEASON[c.next];
      if (!m) break;
      const uses = !m.invite && Object.values(rivalMatchBuild(rival, m, c.season, c.next, licensedParts(c)[rival.id]).parts).includes(design.id);
      const before = c.money;
      const field = m.invite ? C.championshipField(c) : undefined;
      const expected = uses || (m.invite && field?.includes(rival.id) && Object.values(rivalMatchBuild(rival, m, c.season, c.next, licensedParts(c)[rival.id]).parts).includes(design.id));
      c = C.skipMatch(c);
      const paid = c.results[c.results.length - 1]?.royalties ?? 0;
      expect(paid).toBe(expected ? royaltyPerMatch(design) : 0);
      expect(c.money).toBe(before + paid + (c.results[c.results.length - 1]?.jobPay ?? 0));
      if (paid) fielded++;
    }
    expect(fielded).toBeGreaterThan(0);
    expect(c.licences[0]).toMatchObject({ fielded, earned: fielded * royaltyPerMatch(design) });

    // A new season clears licences.
    expect(C.startNextSeason(c).licences).toEqual([]);
    // Retiring the design ends its licence.
    expect(retireDesign(signed, design.id, [])?.licences).toEqual([]);
  });

  it('one design per slot per shop, and a cap on licences out', () => {
    const { career, design } = stock();
    const keen = RIVALS.filter((r) => interest(career, design.id, r.id) > 0);
    let c = career;
    for (const r of keen) c = sellLicence(c, design.id, r.id) ?? c;
    expect(c.licences.length).toBe(Math.min(keen.length, SELLING.maxLicences));
    const second = makePrototype({ ...c, shopHours: 40 }, { slot: 'stock', material: 'laminate', sliders: {} }, '', 'two');
    const id2 = second?.designs[1]?.id ?? '';
    const withRecord = { ...(second as C.Career), designRecords: { ...c.designRecords, [id2]: c.designRecords[design.id] ?? ({} as never) } };
    const firstShop = c.licences[0]?.rivalId ?? '';
    expect(licenceProblem(withRecord, id2, firstShop)).toMatch(/already have one of your stocks|licences out/);
  });

  it('no licences changes nothing in the points race', () => {
    const c = { ...C.newCareer(), tier: 5 as const };
    const m = SEASON[0];
    if (!m) throw new Error('no match');
    expect(payRoyalties(c, m).total).toBe(0);
    expect(licensedParts(c)).toEqual({});
  });

  it('licences survive a save code; junk ones are dropped', () => {
    const { career, design } = stock();
    const rival = RIVALS.find((r) => interest(career, design.id, r.id) > 0);
    const signed = sellLicence(career, design.id, rival?.id ?? '');
    if (!signed) throw new Error('not signed');
    const back = decodeSave(encodeSave({ v: 1, career: signed, build: starterBuild('break-open', 'small'), stamps: [], live: null, savedAt: 1 }));
    expect(back?.career.licences).toEqual(signed.licences);
    const junk = cleanCareer({ ...signed, licences: [...signed.licences, signed.licences[0], { designId: 'own-ghost-1', rivalId: rival?.id }, { designId: design.id, rivalId: 'nobody' }, 'x'] });
    expect(junk?.licences).toEqual(signed.licences);
    const old: Record<string, unknown> = { ...signed };
    delete old.licences;
    expect(cleanCareer(old)?.licences).toEqual([]);
  });
});
