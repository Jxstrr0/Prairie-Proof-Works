import { describe, expect, it } from 'vitest';
import { fireString } from '../src/sim/range';
import { gradeGroup, groupCentre, groupingReport, holeSize, scoreCard, suggestPart } from '../src/sim/report';
import { assembleRifle, starterBuild } from '../src/sim/rifle';
import { drawTarget } from '../src/ui/target';

describe('scoring the card', () => {
  it('gives 10 in the middle and less further out', () => {
    const s = scoreCard([{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 0, y: -60 }, { x: 200, y: 0 }], 6);
    expect(s.rings).toEqual([10, 8, 3, 0]);
    expect(s.total).toBe(21);
    expect(s.xCount).toBe(1);
  });

  it('counts a hole touching a line as the higher ring', () => {
    // Centre 10 mm out, hole 6 mm across: its edge is 7 mm out, inside the 10 ring (8 mm).
    expect(scoreCard([{ x: 10, y: 0 }], 6).rings).toEqual([10]);
  });

  it('finds the middle of the group', () => {
    expect(groupCentre([{ x: 0, y: 0 }, { x: 4, y: 2 }])).toEqual({ x: 2, y: 1 });
  });

  it('uses bigger holes for bigger bores', () => {
    expect(holeSize(assembleRifle(starterBuild('bolt-long', 'long')))).toBeGreaterThan(
      holeSize(assembleRifle(starterBuild('bolt-short', 'small'))),
    );
  });
});

describe('the report card', () => {
  it('grades tighter groups higher, and gives 10-shot groups more room', () => {
    expect(gradeGroup(8, 5)).toBe('A');
    expect(gradeGroup(30, 5)).toBe('C');
    expect(gradeGroup(80, 5)).toBe('F');
    expect(gradeGroup(55, 5)).toBe('D');
    expect(gradeGroup(14, 10)).toBe('A');
  });

  it('writes a headline and notes, and suggests an affordable part', () => {
    const rifle = assembleRifle(starterBuild('break-open', 'small'));
    const result = fireString(rifle, { shots: 5, secondsBetween: 30, seed: 'report' });
    const report = groupingReport(rifle, result, 0, 2500);
    expect(report.headline.length).toBeGreaterThan(0);
    expect(report.notes[0]).toMatch(/5 shots/);
    expect(report.hint).not.toBeNull();
    expect(report.hint?.part.unlockTier).toBe(0);
  });

  it('only suggests parts that fit the rifle, the workshop and the bank', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    const hint = suggestPart(rifle, 'accuracy', 0, 200);
    expect(hint).not.toBeNull();
    expect(hint!.part.unlockTier).toBe(0);
    expect(hint!.part.cost).toBeLessThanOrEqual(200 + 40); // extra cost over the fitted part fits the budget
    expect(suggestPart(rifle, 'accuracy', 0, 0)).toBeNull();
  });

  it('notices a jam', () => {
    const rifle = assembleRifle(starterBuild('semi-auto', 'mid'));
    const result = fireString(rifle, { shots: 40, secondsBetween: 1, seed: 1 });
    const report = groupingReport(rifle, result, 1, 2500);
    expect(report.notes.join(' ')).toMatch(/jammed/);
  });
});

describe('the target drawing', () => {
  it('draws one hole per shot shown, and no broken numbers', () => {
    const holes = [{ x: 1, y: 2 }, { x: -3, y: 4 }, { x: 5, y: -6 }];
    const svg = drawTarget(holes, 6, 2);
    expect(svg.match(/class="card-hole"/g)).toHaveLength(2);
    expect(svg).not.toMatch(/NaN|undefined/);
    expect(svg).toMatch(/card-group/);
    expect(drawTarget(holes, 6, 3, false)).not.toMatch(/card-group/);
  });
});
