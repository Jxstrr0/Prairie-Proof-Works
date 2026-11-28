// Match day in 3D: the shooter, flags, crowd and targets (match-props.ts)
// built and moved in plain Node, with no screen. Plus the rule that keeps
// Lite mode 3D-free.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { MATCH_TYPES, type Posture } from '../src/data/matches';
import { startMatch, playStage } from '../src/sim/match';
import { assembleRifle, starterBuild } from '../src/sim/rifle';
import { createMatchProps, plateSize, targetZ, type ShotView, type StageView } from '../src/three/match-props';
import { buildRifleModel } from '../src/three/rifle-model';
import { shotView, stageView } from '../src/ui/match';
import { describeStage } from '../src/ui/match-view';

const view = (over: Partial<StageView> = {}): StageView => ({
  posture: 'standing',
  scoring: 'plates',
  plateShape: 'circle',
  shots: 5,
  plateMm: 150,
  distanceM: 100,
  windKmh: 12,
  ringScale: 1,
  holeMm: 6,
  ...over,
});

function hasBrokenNumbers(root: THREE.Object3D): boolean {
  let broken = false;
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const pos = (obj.geometry as THREE.BufferGeometry).getAttribute('position');
    for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) broken = true;
    if (!obj.matrixWorld.elements.every(Number.isFinite)) broken = true;
  });
  return broken;
}

const plates = (root: THREE.Object3D): THREE.Object3D[] => {
  const found: THREE.Object3D[] = [];
  root.traverse((o) => {
    if (/^plate-\d+$/.test(o.name)) found.push(o);
  });
  return found.sort((a, b) => Number(a.name.slice(6)) - Number(b.name.slice(6)));
};

const hit: ShotView = { fired: true, hit: true, x: 3, y: -2 };
const miss: ShotView = { fired: true, hit: false, x: 120, y: 40 };

describe('match day in 3D', () => {
  it('builds every position and every kind of target with no broken numbers', () => {
    const postures: Posture[] = ['bench', 'prone', 'standing'];
    for (const posture of postures) {
      for (const scoring of ['rings', 'plates', 'time'] as const) {
        for (const plateShape of ['circle', 'square', 'diamond'] as const) {
          const props = createMatchProps(view({ posture, scoring, plateShape }));
          props.setRifle(buildRifleModel(starterBuild('bolt-medium', 'mid')), 0.94);
          props.update(0.5);
          expect(hasBrokenNumbers(props.root), `${posture} ${scoring} ${plateShape}`).toBe(false);
          props.dispose();
        }
      }
    }
  });

  it('brings its own bench to the snowy Snowfence venue, which has none', () => {
    const props = createMatchProps(view({ posture: 'bench', scoring: 'rings' }), { winter: true });
    expect(props.root.getObjectByName('winter-bench')).toBeDefined();
    expect(createMatchProps(view()).root.getObjectByName('winter-bench')).toBeUndefined();
  });

  it('puts one plate up for each shot on steel, and none on paper', () => {
    const props = createMatchProps(view({ shots: 5 }));
    expect(plates(props.root)).toHaveLength(5);
    props.setStage(view({ scoring: 'rings' }));
    expect(plates(props.root)).toHaveLength(0);
    props.setStage(view({ scoring: 'time', shots: 6 }));
    expect(plates(props.root)).toHaveLength(6);
  });

  it('knocks a hit plate flat, leaves a missed one standing, then stops moving', () => {
    const props = createMatchProps(view());
    props.fire(0, hit);
    props.fire(1, miss);
    expect(props.update(0.05)).toBe(true);
    for (let i = 0; i < 60; i++) props.update(0.05);
    const [first, second] = plates(props.root);
    expect(first?.rotation.x).toBeLessThan(-1.3);
    expect(second?.rotation.x).toBe(0);
    // Nothing left moving: the scene can stop drawing.
    expect(props.update(0.05)).toBe(false);
  });

  it('swings a hit plate on a timed stage, and it settles back', () => {
    const props = createMatchProps(view({ scoring: 'time' }));
    props.fire(0, hit);
    let widest = 0;
    for (let i = 0; i < 80; i++) {
      props.update(0.05);
      widest = Math.max(widest, Math.abs(plates(props.root)[0]?.rotation.x ?? 0));
    }
    expect(widest).toBeGreaterThan(0.2);
    expect(Math.abs(plates(props.root)[0]?.rotation.x ?? 1)).toBeLessThan(0.05);
  });

  it('shows results straight away with no movement (reduce motion)', () => {
    const props = createMatchProps(view());
    props.settle([hit, miss, hit, { fired: false, hit: false, x: 0, y: 0 }, miss]);
    const down = plates(props.root).map((p) => p.rotation.x < -1.3);
    expect(down).toEqual([true, false, true, false, false]);
    expect(props.update(0)).toBe(false);
  });

  it('keeps targets in front of the paper berm, and plates big enough to see', () => {
    for (const type of MATCH_TYPES) {
      for (const spec of type.stages) {
        const z = targetZ(spec.distanceM);
        expect(z, spec.name).toBeLessThan(-20);
        expect(z, spec.name).toBeGreaterThan(-54);
        if (spec.plateMm) expect(plateSize(spec.plateMm)).toBeGreaterThanOrEqual(0.6);
      }
    }
    // Further is further.
    expect(targetZ(700)).toBeLessThan(targetZ(100));
  });

  it('gets a stage view for every stage of every match type, matching the sim', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    for (const type of MATCH_TYPES) {
      let state = startMatch(type.id, rifle, 'jo', `t-${type.id}`);
      type.stages.forEach((spec, i) => {
        const v = stageView(state);
        expect(v, `${type.id} ${i}`).not.toBeNull();
        expect(v?.shots).toBe(spec.shots);
        expect(v?.posture).toBe(spec.posture);
        expect(describeStage(v!, 'Jo')).toContain(`${spec.distanceM} m`);
        state = playStage(state, 'steady');
        const stage = state.stages[i]!;
        const shots = stage.shots.map((_, k) => shotView(stage, k));
        expect(shots.filter((s) => s.hit).length).toBe(stage.shots.filter((s) => s.score > 0).length);
      });
      expect(stageView(state)).toBeNull();
    }
  });
});

describe('Lite mode stays 3D-free', () => {
  it('no screen file loads three.js or the 3D code up front', () => {
    const dir = new URL('../src/ui/', import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const text = readFileSync(new URL(file, dir), 'utf8');
      // "import type" is gone by the time the game runs; anything else would load the 3D.
      const eager = text.split('\n').filter((line) => /^\s*import\s+(?!type\b).*from\s+['"](three|\.\.\/three\/)/.test(line));
      expect(eager, file).toEqual([]);
    }
  });

  it('match day only loads its 3D after checking Lite mode', () => {
    const text = readFileSync(new URL('../src/ui/match-view.ts', import.meta.url), 'utf8');
    const lite = text.indexOf('isLite()');
    const load = text.indexOf("import('../three/match-scene')");
    expect(lite).toBeGreaterThan(-1);
    expect(load).toBeGreaterThan(lite);
  });
});
