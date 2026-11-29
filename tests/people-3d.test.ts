// Match day's people (src/three/people.ts), from the Blender file
// public/assets/models/people.glb, built in plain Node with no screen.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { SHOOTERS } from '../src/data/matches';
import { CROWD, RO_LOOK, SHOOTER_LOOKS } from '../src/data/looks';
import { parseKit, type Kit } from '../src/three/kit';
import { createMatchProps, crowdLook, type StageView } from '../src/three/match-props';
import { buildGear, buildPerson, PERSON_MATERIALS } from '../src/three/people';

async function readKit(): Promise<Kit> {
  const buf = readFileSync(new URL('../public/assets/models/people.glb', import.meta.url));
  return parseKit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

const view = (over: Partial<StageView> = {}): StageView => ({
  posture: 'bench', scoring: 'plates', plateShape: 'circle', shots: 5, plateMm: 150,
  distanceM: 100, windKmh: 12, ringScale: 1, holeMm: 6, ...over,
});

const BODIES = ['stand', 'crossed', 'pockets', 'cup', 'cheer', 'seated', 'ro', 'bench', 'prone', 'standing'];
const GEAR = ['camp-chair', 'cooler', 'canopy', 'spotting-scope'];
const HEADS = ['head', 'hair-short', 'hair-crop', 'hair-long', 'hair-pony', 'hair-bun', 'hair-fringe', 'hat-cap', 'hat-toque', 'hat-bucket', 'muffs', 'glasses'];

function meshCount(root: THREE.Object3D): number {
  let n = 0;
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) n++;
  });
  return n;
}

function broken(root: THREE.Object3D): boolean {
  let bad = false;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const pos = (o.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) bad = true;
  });
  return bad;
}

describe('match day people from Blender', () => {
  it('has every body, head piece and bit of gear the game asks for, each body with a place for its head', async () => {
    const kit = await readKit();
    const missing = [...BODIES.map((b) => `body-${b}`), 'ro-arm', ...HEADS, ...GEAR].filter((n) => !kit.has(n));
    expect(missing).toEqual([]);
    for (const b of BODIES) expect(kit.get(`body-${b}`)?.getObjectByName(`body-${b}-head`), b).toBeDefined();
  });

  it('uses only material names the game knows how to dress', async () => {
    const kit = await readKit();
    const known = new Set<string>(PERSON_MATERIALS);
    const unknown = new Set<string>();
    for (const [name, piece] of kit) {
      if (GEAR.includes(name)) continue;
      piece.traverse((o) => {
        if (o instanceof THREE.Mesh && !known.has((o.material as THREE.Material).name)) unknown.add((o.material as THREE.Material).name);
      });
    }
    expect([...unknown]).toEqual([]);
  });

  it('builds a person in a handful of meshes (cheap on a phone), standing about 1.75 m tall', async () => {
    const kit = await readKit();
    const rand = (() => {
      let s = 7;
      return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
    })();
    for (const b of BODIES) {
      const person = buildPerson(kit, `body-${b}`, b === 'ro' ? RO_LOOK : crowdLook(rand, false));
      expect(person, b).not.toBeNull();
      expect(broken(person!), b).toBe(false);
      expect(meshCount(person!), b).toBeLessThanOrEqual(6);
      if (b === 'stand') {
        const size = new THREE.Box3().setFromObject(person!).getSize(new THREE.Vector3());
        expect(size.y).toBeGreaterThan(1.6);
        expect(size.y).toBeLessThan(1.9);
      }
    }
    for (const g of GEAR) expect(buildGear(kit, g), g).not.toBeNull();
  });

  it('has a look for every shooter you can hire, in the shop’s yellow cap and eyes and ears', () => {
    for (const s of SHOOTERS) {
      const look = SHOOTER_LOOKS[s.id];
      expect(look, s.id).toBeDefined();
      expect(look!.hatColour.toLowerCase()).toBe('#ffc629');
      expect(look!.muffs && look!.glasses, s.id).toBe(true);
    }
    expect(RO_LOOK.muffs && RO_LOOK.glasses).toBe(true);
  });

  it('swaps the stand-ins for the Blender people: Marg, the crowd, the chairs and the scope', async () => {
    const kit = await readKit();
    for (const winter of [false, true]) {
      const props = createMatchProps(view(), { winter, shooter: 'priya' });
      props.setPeople(kit);
      const root = props.root;
      expect(root.getObjectByName('body-ro')).toBeDefined();
      expect(root.getObjectByName('body-bench')).toBeDefined();
      expect(root.getObjectByName('spotting-scope')).toBeDefined();
      // Everyone in the crowd, and a chair for each one sitting down.
      let seated = 0;
      let chairs = 0;
      root.traverse((o) => {
        if (o.name === 'body-seated') seated++;
        if (o.name === 'camp-chair') chairs++;
      });
      expect(seated).toBe(CROWD.filter((c) => c.pose === 'seated').length);
      expect(chairs).toBe(seated);
      // No shade canopy in the snow.
      expect(Boolean(root.getObjectByName('canopy'))).toBe(!winter);
      // A new position puts the shooter in that pose.
      props.setStage(view({ posture: 'prone' }));
      expect(root.getObjectByName('body-prone')).toBeDefined();
      expect(root.getObjectByName('body-bench')).toBeUndefined();
      // Cheering and calls still run, and nothing breaks.
      props.call('hot');
      props.cheer();
      for (let i = 0; i < 40; i++) props.update(0.05);
      expect(broken(root)).toBe(false);
      props.dispose();
    }
  });
});
