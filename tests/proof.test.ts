// The proof bench: strength, strain, bursts, stamps and the report card.
import { describe, expect, it } from 'vitest';
import { LAYOUTS } from '../src/data';
import { TUNING } from '../src/data/tuning';
import { assembleRifle, starterBuild, type Build } from '../src/sim/rifle';
import { fireProof, gradeProof, loadLabel, maxSafeLoad, proofKey, proofReport, proofStrain } from '../src/sim/proof';
import { drawProofGauge, drawProofStamp } from '../src/ui/proof-gauge';

const p = TUNING.proof;

/** A long-range bolt rifle with the tough parts fitted. */
function toughLongBuild(): Build {
  const s = starterBuild('bolt-medium', 'long');
  return { ...s, parts: { ...s.parts, action: 'action-reinforced', barrel: 'barrel-stainless' } };
}

describe('proof bench', () => {
  it('gives the same answer for the same build and load every time', () => {
    const rifle = assembleRifle(starterBuild('bolt-short', 'mid'));
    expect(fireProof(rifle, 1.3)).toEqual(fireProof(assembleRifle(starterBuild('bolt-short', 'mid')), 1.3));
  });

  it('bursts exactly when the strain reaches the line, and more load means more strain', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    let last = 0;
    for (let load = p.minLoad; load <= p.maxLoad + 1e-9; load += p.step) {
      const r = fireProof(rifle, load);
      expect(r.strain).toBeGreaterThan(last);
      expect(r.burst).toBe(r.strain >= 1);
      last = r.strain;
    }
  });

  it('only stamps a rifle that held at the house standard or more', () => {
    const rifle = assembleRifle(starterBuild('break-open', 'small'));
    expect(fireProof(rifle, 1.2).stamped).toBe(false);
    expect(fireProof(rifle, p.houseStandard).stamped).toBe(true);
    const weak = assembleRifle(starterBuild('bolt-medium', 'long'));
    const burst = fireProof(weak, p.maxLoad);
    expect(burst.burst).toBe(true);
    expect(burst.stamped).toBe(false);
  });

  it('lets every small and mid bore starter earn the stamp', () => {
    for (const layout of LAYOUTS) {
      for (const bore of layout.bores) {
        if (bore === 'long') continue;
        const rifle = assembleRifle(starterBuild(layout.id, bore));
        expect(maxSafeLoad(rifle), `${layout.id}/${bore}`).toBeGreaterThanOrEqual(p.houseStandard);
      }
    }
  });

  it('makes long range builds earn it with tougher parts', () => {
    const starter = assembleRifle(starterBuild('bolt-medium', 'long'));
    const tough = assembleRifle(toughLongBuild());
    expect(maxSafeLoad(starter)).toBeLessThan(p.houseStandard);
    expect(maxSafeLoad(tough)).toBeGreaterThanOrEqual(p.houseStandard);
    expect(proofStrain(tough, 1.2)).toBeLessThan(proofStrain(starter, 1.2));
  });

  it('ties a stamp to the exact build', () => {
    const a = assembleRifle(starterBuild('bolt-medium', 'long'));
    const b = assembleRifle(toughLongBuild());
    expect(proofKey(a)).not.toBe(proofKey(b));
    // Same parts listed in a different order are the same build.
    const reordered: Build = { ...a.build, parts: Object.fromEntries(Object.entries(a.build.parts).reverse()) as Build['parts'] };
    expect(proofKey(assembleRifle(reordered))).toBe(proofKey(a));
  });

  it('grades by the load held, and a burst is an F', () => {
    const rifle = assembleRifle(starterBuild('bolt-short', 'small'));
    expect(gradeProof(fireProof(rifle, 1.5))).toBe('A');
    expect(gradeProof(fireProof(rifle, 1.35))).toBe('B');
    expect(gradeProof(fireProof(rifle, 1.25))).toBe('C');
    expect(gradeProof(fireProof(rifle, 1.1))).toBe('D');
    const weak = assembleRifle(starterBuild('bolt-medium', 'long'));
    expect(gradeProof(fireProof(weak, 1.4))).toBe('F');
  });

  it('writes a burst report that hints at toughness', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'long'));
    const report = proofReport(fireProof(rifle, 1.4), rifle, 1, 5000);
    expect(report.grade).toBe('F');
    expect(report.headline).toContain('Burst');
    expect(report.hint).not.toBeNull();
  });

  it('shows loads the way the slider does', () => {
    expect(loadLabel(1.25)).toBe('×1.25');
    expect(loadLabel(1.3)).toBe('×1.30');
  });
});

describe('proof drawings', () => {
  it('draws the gauge before a shot, after a hold and after a burst', () => {
    for (const strain of [null, 0.4, 0.99, 1, 1.7]) {
      const svg = drawProofGauge(strain);
      expect(svg).toMatch(/^<svg /);
      expect(svg).not.toMatch(/NaN|undefined/);
      expect(svg).toContain('holds');
      expect(svg).toContain('burst');
    }
    expect(drawProofGauge(1.1)).toContain('gauge-needle--burst');
    expect(drawProofGauge(0.8)).not.toContain('gauge-needle--burst');
  });

  it('puts the load on the stamp', () => {
    expect(drawProofStamp(1.3)).toContain('×1.30');
    expect(drawProofStamp(1.3)).toContain('HOUSE PROOF');
  });
});
