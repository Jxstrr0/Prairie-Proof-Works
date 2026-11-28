// The 3D rifle is built from simple shapes. These checks build every rifle
// in plain Node (no screen needed) and look for broken numbers.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LAYOUTS, PARTS } from '../src/data';
import { starterBuild, type Build } from '../src/sim/rifle';
import { buildRifleModel, disposeModel } from '../src/three/rifle-model';

/** True if any vertex of the model is not a real number. */
function hasBrokenNumbers(root: THREE.Object3D): boolean {
  let broken = false;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const pos = (obj.geometry as THREE.BufferGeometry).getAttribute('position');
      for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) broken = true;
    }
  });
  return broken;
}

function size(model: THREE.Object3D): THREE.Vector3 {
  return new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());
}

function meshes(model: THREE.Object3D): number {
  let n = 0;
  model.traverse((o) => {
    if (o instanceof THREE.Mesh) n += 1;
  });
  return n;
}

describe('3D rifle', () => {
  it('builds every layout with no broken numbers, about 1.2 m long', () => {
    for (const layout of LAYOUTS) {
      const model = buildRifleModel(starterBuild(layout.id, layout.bores[0] ?? 'small'));
      expect(hasBrokenNumbers(model), layout.id).toBe(false);
      const s = size(model);
      expect(s.x, layout.id).toBeGreaterThan(1);
      expect(s.x, layout.id).toBeLessThan(1.5);
      disposeModel(model);
    }
  });

  it('builds every part option with no broken numbers', () => {
    for (const part of PARTS) {
      const layout = part.layouts?.[0] ?? 'bolt-medium';
      const base = starterBuild(layout, layout === 'straight-pull' ? 'small' : 'mid');
      const build: Build = { ...base, parts: { ...base.parts, [part.slot]: part.id } };
      const model = buildRifleModel(build);
      expect(hasBrokenNumbers(model), part.id).toBe(false);
      disposeModel(model);
    }
  });

  it('shows the parts: a scope and a bipod add pieces, a long bolt is longer', () => {
    const base = starterBuild('bolt-medium', 'mid');
    const plain = buildRifleModel(base);
    const kitted = buildRifleModel({ ...base, parts: { ...base.parts, sights: 'sights-target-scope', support: 'support-bipod' } });
    expect(meshes(kitted)).toBeGreaterThan(meshes(plain));
    const short = size(buildRifleModel(starterBuild('bolt-short', 'mid'))).x;
    const long = size(buildRifleModel(starterBuild('bolt-long', 'long'))).x;
    expect(long).toBeGreaterThan(short);
  });

  it('turns about its middle', () => {
    const box = new THREE.Box3().setFromObject(buildRifleModel(starterBuild('lever', 'small')));
    expect(Math.abs(box.min.x + box.max.x)).toBeLessThan(0.01);
  });
});
