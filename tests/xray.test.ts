// The X-ray view: every rifle's x-ray builds in plain Node from the
// Blender parts kit, each part slot has something to point at, a pick
// lights up the right parts, and the words cover every slot and part.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { LAYOUTS, PARTS, SLOTS, type SlotId } from '../src/data';
import { XRAY_ORDER, XRAY_PART_SEEING, XRAY_SLOTS } from '../src/data/xray';
import { starterBuild, type Build } from '../src/sim/rifle';
import { parseKit, type Kit } from '../src/three/kit';
import { buildXrayModel, DEFAULT_XRAY_LOOK, litSlots } from '../src/three/xray-model';
import { xrayCardHtml, xrayLabels } from '../src/ui/xray-sheet';

async function readKit(): Promise<Kit> {
  const buf = readFileSync(new URL('../public/assets/models/rifle-parts.glb', import.meta.url));
  return parseKit(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer);
}

/** Every layout's starter, plus each part option on a rifle it fits. */
function everyBuild(): Build[] {
  const builds: Build[] = LAYOUTS.map((l) => starterBuild(l.id, l.bores[0] ?? 'small'));
  for (const part of PARTS) {
    const layout = part.layouts?.[0] ?? 'bolt-medium';
    const base = starterBuild(layout, part.bores?.[0] ?? (layout === 'straight-pull' ? 'small' : 'mid'));
    builds.push({ ...base, parts: { ...base.parts, [part.slot]: part.id } });
  }
  return builds;
}

function insideMeshes(root: THREE.Object3D, slot: SlotId): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && o.userData.slot === slot && o.userData.solid) out.push(o);
  });
  return out;
}

describe('the x-ray', () => {
  it('is quick enough to build on a phone', async () => {
    const kit = await readKit();
    const build: Build = { ...starterBuild('bolt-long', 'long'), parts: { ...starterBuild('bolt-long', 'long').parts, sights: 'sights-benchrest-scope', stock: 'stock-laminated-target' } };
    buildXrayModel(build, kit).dispose(); // warm up
    const t0 = performance.now();
    buildXrayModel(build, kit).dispose();
    const ms = performance.now() - t0;
    console.log(`x-ray build: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(1500);
  });

  it('builds every layout and part with no broken numbers, every label pointing inside the rifle', async () => {
    const kit = await readKit();
    for (const build of everyBuild()) {
      const what = `${build.layout} ${Object.values(build.parts).join(' ')}`;
      const x = buildXrayModel(build, kit);
      const box = new THREE.Box3();
      let broken = false;
      x.root.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          const pos = o.geometry.getAttribute('position');
          for (let i = 0; i < pos.array.length; i++) if (!Number.isFinite(pos.array[i])) broken = true;
        }
      });
      expect(broken, what).toBe(false);
      x.root.updateMatrixWorld(true);
      box.setFromObject(x.root).expandByScalar(0.05);
      for (const [slot, anchor] of Object.entries(x.anchors)) {
        const world = x.inner.localToWorld(anchor.clone());
        expect(box.containsPoint(world), `${what}: ${slot} label points outside the rifle`).toBe(true);
      }
      // Something to point at for every slot, except an empty sling-or-rest slot.
      const missing = SLOTS.map((s) => s.id).filter((s) => !x.anchors[s]);
      expect(missing, what).toEqual(build.parts.support === 'support-none' ? ['support'] : []);
      for (const mesh of x.pickable) expect(SLOTS.some((s) => s.id === mesh.userData.slot), what).toBe(true);
      x.dispose();
    }
  }, 60_000);

  it('shows the parts inside: the bore, the trigger, the scope’s insides, and the bedding you picked', async () => {
    const kit = await readKit();
    const base = starterBuild('bolt-medium', 'mid');
    const scoped: Build = { ...base, parts: { ...base.parts, sights: 'sights-target-scope', bedding: 'bedding-pillar' } };
    const x = buildXrayModel(scoped, kit);
    for (const slot of ['barrel', 'action', 'trigger', 'sights', 'bedding'] as const) {
      expect(insideMeshes(x.root, slot).length, slot).toBeGreaterThan(0);
    }
    // The kit's bolt and trigger blade are one piece; the blade is parted off to the trigger.
    expect(insideMeshes(x.root, 'trigger').some((m) => m.geometry.getAttribute('position').count > 200)).toBe(true);
    x.dispose();

    const plain = buildXrayModel({ ...base, parts: { ...base.parts, bedding: 'bedding-none' } }, kit);
    expect(insideMeshes(plain.root, 'bedding')).toEqual([]);
    plain.dispose();
  });

  it('builds from the code shapes too, before the kit loads', () => {
    const x = buildXrayModel(starterBuild('break-open', 'small'), null);
    expect(Object.keys(x.anchors).length).toBeGreaterThan(6);
    x.dispose();
  });

  it('lights up the picked slot in the target yellow, and the finish lights all the metal', async () => {
    const kit = await readKit();
    const x = buildXrayModel(starterBuild('bolt-short', 'small'), kit);
    const colour = (slot: SlotId): string => (insideMeshes(x.root, slot)[0]!.material as THREE.MeshStandardMaterial).color.getHexString();
    const hi = new THREE.Color(DEFAULT_XRAY_LOOK.hi).getHexString();
    x.select('trigger');
    expect(colour('trigger')).toBe(hi);
    expect(colour('barrel')).not.toBe(hi);
    x.select(null);
    expect(colour('trigger')).not.toBe(hi);
    expect([...litSlots('finish')].sort()).toEqual(['action', 'barrel', 'finish', 'muzzle']);
    x.select('finish');
    expect(colour('barrel')).toBe(hi);
    x.dispose();
  });
});

describe('the x-ray words', () => {
  it('names every slot once, in the label order', () => {
    expect([...XRAY_ORDER].sort()).toEqual(SLOTS.map((s) => s.id).sort());
    for (const slot of XRAY_ORDER) {
      expect(XRAY_SLOTS[slot].label.length).toBeLessThanOrEqual(8);
      expect(XRAY_SLOTS[slot].seeing).toMatch(/\.$/);
    }
  });

  it('only has lines for parts that exist', () => {
    for (const id of Object.keys(XRAY_PART_SEEING)) expect(PARTS.some((p) => p.id === id), id).toBe(true);
  });

  it('says "Scope" for a scope and "Sling" for a strap', () => {
    const base = starterBuild('bolt-medium', 'mid');
    expect(xrayLabels({ ...base, parts: { ...base.parts, sights: 'sights-long-scope' } }).sights).toBe('Scope');
    expect(xrayLabels({ ...base, parts: { ...base.parts, support: 'support-carry-sling' } }).support).toBe('Sling');
    expect(xrayLabels({ ...base, parts: { ...base.parts, support: 'support-bipod' } }).support).toBe('Rest');
  });

  it('fills the card for every part with no broken words', () => {
    for (const build of everyBuild()) {
      for (const slot of XRAY_ORDER) {
        const html = xrayCardHtml(build, slot);
        expect(html).not.toMatch(/undefined|NaN/);
      }
    }
    expect(xrayCardHtml(starterBuild('lever', 'small'), null)).toMatch(/Tap a part/);
  });
});
