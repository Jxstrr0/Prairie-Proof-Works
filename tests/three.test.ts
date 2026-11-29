// The 3D rifle, built from simple code shapes and from the Blender parts
// kit. These checks build every rifle in plain Node (no screen needed) and
// look for broken numbers.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LAYOUTS, PARTS } from '../src/data';
import { SEASON, WINTER_VENUE } from '../src/data/season';
import { starterBuild, type Build } from '../src/sim/rifle';
import { CLUBS, clubFor } from '../src/data/clubs';
import { parseKit, type Kit } from '../src/three/kit';
import { buildRifleModel, disposeModel, MATERIAL_NAMES } from '../src/three/rifle-model';
import { PANELS } from '../src/three/surfaces';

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

// ---- The models made in Blender (tools/blender/) ----
// The game loads these .glb files; here they're read straight from disk.

async function readKit(file: string): Promise<Kit> {
  const buf = readFileSync(new URL(`../public/assets/models/${file}`, import.meta.url));
  return parseKit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

describe('3D rifle from the Blender parts kit', () => {
  it('has a piece for every layout and every part you can see', async () => {
    const kit = await readKit('rifle-parts.glb');
    const missing: string[] = [];
    for (const layout of LAYOUTS) if (!kit.has(`layout-${layout.id}`)) missing.push(layout.id);
    for (const part of PARTS) {
      if (['stock', 'barrel', 'muzzle', 'support'].includes(part.slot)) {
        if (part.id !== 'muzzle-plain' && part.id !== 'support-none' && !kit.has(part.id)) missing.push(part.id);
      }
      if (part.slot === 'sights') {
        const names = part.id.endsWith('scope') ? [part.id, `${part.id}-ring`] : [`${part.id}-front`, `${part.id}-rear`];
        for (const n of names) if (!kit.has(n)) missing.push(n);
      }
    }
    expect(missing).toEqual([]);
  });

  it('builds every layout and part from the kit, about 1.2 m long, turning about its middle', async () => {
    const kit = await readKit('rifle-parts.glb');
    const builds: Build[] = LAYOUTS.map((l) => starterBuild(l.id, l.bores[0] ?? 'small'));
    for (const part of PARTS) {
      const layout = part.layouts?.[0] ?? 'bolt-medium';
      const base = starterBuild(layout, layout === 'straight-pull' ? 'small' : 'mid');
      builds.push({ ...base, parts: { ...base.parts, [part.slot]: part.id } });
    }
    for (const build of builds) {
      const model = buildRifleModel(build, undefined, kit);
      const what = `${build.layout} ${Object.values(build.parts).join(' ')}`;
      expect(model.userData.fromKit, what).toBe(true);
      expect(hasBrokenNumbers(model), what).toBe(false);
      const box = new THREE.Box3().setFromObject(model);
      const s = box.getSize(new THREE.Vector3());
      expect(s.x, what).toBeGreaterThan(1);
      expect(s.x, what).toBeLessThan(1.5);
      expect(Math.abs(box.min.x + box.max.x), what).toBeLessThan(0.01);
      disposeModel(model);
    }
  });

  it('uses only material names the game knows how to finish', async () => {
    const kit = await readKit('rifle-parts.glb');
    const known = new Set(MATERIAL_NAMES);
    const unknown = new Set<string>();
    for (const piece of kit.values()) {
      piece.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const name = (o.material as THREE.Material).name;
          if (!known.has(name as never)) unknown.add(name);
        }
      });
    }
    expect([...unknown]).toEqual([]);
  });

  it('gives wooden stocks two sets of texture positions: wood grain and checkering', async () => {
    const kit = await readKit('rifle-parts.glb');
    const model = buildRifleModel(starterBuild('bolt-medium', 'mid'), undefined, kit);
    let wooden = 0;
    model.traverse((o) => {
      if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshPhysicalMaterial && o.material.clearcoat > 0 && o.material.metalness === 0) {
        wooden += 1;
        expect(o.geometry.getAttribute('uv')).toBeDefined();
        expect(o.geometry.getAttribute('uv1')).toBeDefined();
      }
    });
    expect(wooden).toBeGreaterThan(0);
  });

  it('maps the laminated stock and the carbon barrel, and the weave meets itself round the barrel', async () => {
    const kit = await readKit('rifle-parts.glb');
    const build = starterBuild('bolt-medium', 'mid');
    build.parts = { ...build.parts, stock: 'stock-laminated-target', barrel: 'barrel-carbon', sights: 'sights-benchrest-scope' };
    const model = buildRifleModel(build, undefined, kit);
    expect(model.userData.fromKit).toBe(true);
    const found = new Set<string>();
    model.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const name = (o.material as THREE.Material).name;
      if (name !== 'laminate' && name !== 'carbon') return;
      found.add(name);
      const uv = o.geometry.getAttribute('uv');
      expect(uv).toBeDefined();
      if (name === 'carbon') {
        // No triangle stretches the weave right round the barrel (the seam is mended).
        for (let i = 0; i < uv.count; i += 3) {
          const vs = [uv.getY(i), uv.getY(i + 1), uv.getY(i + 2)];
          expect(Math.max(...vs) - Math.min(...vs)).toBeLessThan(1);
        }
      }
    });
    expect([...found].sort()).toEqual(['carbon', 'laminate']);
  });

  it('stretches the stock to fit: a long bolt is longer than a short one', async () => {
    const kit = await readKit('rifle-parts.glb');
    const short = size(buildRifleModel(starterBuild('bolt-short', 'mid'), undefined, kit)).x;
    const long = size(buildRifleModel(starterBuild('bolt-long', 'long'), undefined, kit)).x;
    expect(long).toBeGreaterThan(short);
  });

  it('never changes the loaded kit (each rifle gets its own copy)', async () => {
    const kit = await readKit('rifle-parts.glb');
    const before = new THREE.Box3().setFromObject(kit.get('stock-hardwood')!).getSize(new THREE.Vector3());
    disposeModel(buildRifleModel(starterBuild('bolt-short', 'mid'), undefined, kit));
    const after = new THREE.Box3().setFromObject(kit.get('stock-hardwood')!).getSize(new THREE.Vector3());
    expect(after.x).toBeCloseTo(before.x, 6);
  });
});

describe('the stock checkering', () => {
  it('only lists stocks that exist, inside the drawn area', () => {
    const stocks = new Set(PARTS.filter((p) => p.slot === 'stock').map((p) => p.id));
    for (const [id, panels] of Object.entries(PANELS)) {
      expect(stocks.has(id), id).toBe(true);
      for (const panel of panels) {
        for (const [x, y] of panel) {
          expect(x).toBeGreaterThan(0);
          expect(x).toBeLessThan(256);
          expect(y).toBeGreaterThan(-40);
          expect(y).toBeLessThan(24);
        }
      }
    }
  });
});

describe('the Blender range', () => {
  it('has the pieces the Range screen uses', async () => {
    const kit = await readKit('range.glb');
    for (const name of ['shelter', 'bench', 'sandbag-front', 'proof-wall', 'frames', 'cards', 'steel', 'berms', 'lane', 'flags', 'prairie']) {
      expect(kit.has(name), name).toBe(true);
    }
  });

  it('keeps the firing line where the rifle rests: the bench top is about 0.84 m up', async () => {
    const kit = await readKit('range.glb');
    const bench = new THREE.Box3().setFromObject(kit.get('bench')!);
    expect(bench.max.y).toBeGreaterThan(0.82);
    expect(bench.max.y).toBeLessThan(0.86);
  });
});

describe('the summer clubs', () => {
  it('has a look for every summer range on the calendar, and only the home club has no file of its own', () => {
    for (const m of SEASON.filter((x) => x.range !== WINTER_VENUE)) {
      expect(clubFor(m.range).range, m.range).toBe(m.range);
    }
    for (const club of Object.values(CLUBS)) {
      expect(club.file === null, club.id).toBe(club.id === 'sightline');
    }
    // Anything unknown is shot at the home club.
    expect(clubFor('Nowhere').id).toBe('sightline');
  });

  it('only leaves out range pieces that exist', async () => {
    const kit = await readKit('range.glb');
    for (const club of Object.values(CLUBS)) {
      for (const name of club.hide) expect(kit.has(name), `${club.id}: ${name}`).toBe(true);
    }
  });

  it('loads each club’s own landmarks, none of them on the lane or the firing line', async () => {
    const own: Record<string, string[]> = {
      windrow: ['windrows', 'windsock', 'turbines'],
      brickyard: ['brickyard-pit', 'brickyard-chimney', 'brickyard-kilns', 'brickyard-stacks'],
      railspur: ['railspur-elevator', 'railspur-old-elevator', 'railspur-track', 'railspur-cars', 'railspur-siding', 'railspur-boxcar', 'railspur-stage'],
    };
    for (const club of Object.values(CLUBS)) {
      if (!club.file) continue;
      const kit = await readKit(club.file);
      expect([...kit.keys()].sort(), club.id).toEqual([...own[club.id]!].sort());
      for (const [name, piece] of kit) {
        if (name === 'brickyard-pit') continue; // its floor is the lane, just under the ground
        // Nothing stands in the shooting lanes between the line and 60 m downrange (10 m either side).
        let inLane = false;
        const p = new THREE.Vector3();
        piece.updateMatrixWorld(true);
        piece.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const pos = obj.geometry.getAttribute('position');
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld);
            if (Math.abs(p.x) < 10 && p.z > -60 && p.z < 3 && p.y > 0.05) inLane = true;
          }
        });
        expect(inLane, `${club.id}: ${name}`).toBe(false);
      }
    }
  });
});

describe('the Blender winter venue', () => {
  it('has the pieces the winter scene and match day use', async () => {
    const kit = await readKit('winter.glb');
    for (const name of ['firing-line', 'targets', 'backstop', 'backboard', 'fences', 'trail', 'buildings', 'lights', 'flags', 'woods', 'snowfield']) {
      expect(kit.has(name), name).toBe(true);
    }
  });

  it('keeps the same axes as the range: mats at the origin, target boards 50 m downrange', async () => {
    const kit = await readKit('winter.glb');
    const line = new THREE.Box3().setFromObject(kit.get('firing-line')!);
    expect(line.max.y).toBeLessThan(1.3);
    expect(line.min.z).toBeLessThan(0);
    expect(line.max.z).toBeGreaterThan(0);
    const targets = new THREE.Box3().setFromObject(kit.get('targets')!);
    expect(targets.getCenter(new THREE.Vector3()).z).toBeCloseTo(-50, 0);
    // Seven lanes, 2.5 m apart, the middle one at x = 0.
    expect(targets.min.x).toBeCloseTo(-8.25, 1);
    expect(targets.max.x).toBeCloseTo(8.25, 1);
  });
});
