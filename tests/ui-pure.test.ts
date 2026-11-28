// Checks on the screen code that doesn't need a browser.
import { describe, expect, it } from 'vitest';
import { LAYOUTS, PARTS, SLOTS, getPart } from '../src/data';
import { starterBuild, type Build } from '../src/sim/rifle';
import { statChanges } from '../src/ui/build';
import { describeBuild, drawRifle } from '../src/ui/rifle-drawing';
import { drawHeatTrace } from '../src/ui/heat-trace';
import { assembleRifle } from '../src/sim/rifle';
import { runHeatString } from '../src/sim/heat-string';

describe('rifle drawing', () => {
  it('draws every layout without a broken number', () => {
    for (const layout of LAYOUTS) {
      const svg = drawRifle(starterBuild(layout.id, layout.bores[0] ?? 'small'));
      expect(svg).toMatch(/^<svg /);
      expect(svg).not.toMatch(/NaN|undefined/);
    }
  });

  it('draws every part option without a broken number', () => {
    for (const part of PARTS) {
      const layout = part.layouts?.[0] ?? 'bolt-medium';
      const base = starterBuild(layout, layout === 'straight-pull' ? 'small' : 'mid');
      const build: Build = { ...base, parts: { ...base.parts, [part.slot]: part.id } };
      expect(drawRifle(build), part.id).not.toMatch(/NaN|undefined/);
    }
  });

  it('changes the picture when a part changes', () => {
    const base = starterBuild('bolt-medium', 'mid');
    for (const slot of SLOTS) {
      if (slot.id === 'bedding' || slot.id === 'trigger' || slot.id === 'action') continue; // hidden inside the stock
      const other = PARTS.find((p) => p.slot === slot.id && p.id !== base.parts[slot.id] && !p.layouts);
      if (!other) continue;
      const changed: Build = { ...base, parts: { ...base.parts, [slot.id]: other.id } };
      expect(drawRifle(changed), slot.id).not.toBe(drawRifle(base));
    }
  });

  it('describes the rifle in words for screen readers', () => {
    const base = starterBuild('lever', 'small');
    expect(describeBuild(base)).toMatch(/^Side view of a lever action/);
  });
});

describe('part notes', () => {
  it('list a part’s stat changes in words', () => {
    expect(statChanges(getPart('barrel-heavy'))).toBe('+8 accuracy · +10 stiffness · +8 cooling · +4 toughness · −10 handling');
    expect(statChanges(getPart('action-as-built'))).toBe('No stat changes');
  });
});

describe('heat trace', () => {
  it('draws the shots shown, labels its lines, and has no broken numbers', () => {
    const r = runHeatString(assembleRifle(starterBuild('bolt-medium', 'mid')), 'rapid', 4);
    const svg = drawHeatTrace(r, 3);
    expect(svg.match(/class="trace-dot"/g)).toHaveLength(3);
    expect(svg).toMatch(/walk point/);
    expect(svg).toMatch(/off the bull/);
    expect(svg).not.toMatch(/NaN|undefined|Infinity/);
  });
});
