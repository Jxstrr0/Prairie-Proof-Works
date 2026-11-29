// The rifle as an x-ray: its outside drawn as a faint glowing outline you
// can see through, and the parts inside drawn solid, each part slot in its
// own colour. Tap or pick a slot and it lights up in the target yellow.
//
// The outside comes from the normal rifle (rifle-model.ts), re-dressed:
// every piece knows its slot (`userData.slot`) and what it's made of
// (`userData.mat`). Polished steel (the bolt, the trigger blade) and lens
// glass stay solid, since they're the moving and seeing parts. The rest of
// the inside (the bore and its rifling, the springs, the trigger housing,
// the bedding, the scope's inner tube and crosshairs) is made here in code
// from simple shapes, in the same "drawing units" as the rifle:
//   x: along the barrel, muzzle at +x; y: up (the bore's centre line is 0);
//   z: across. The action starts at x = 110.
//
// No DOM here, so the tests can build every rifle's x-ray in plain Node.

import * as THREE from 'three';
import type { BoreId, SlotId } from '../data';
import { lookBuild } from '../sim/design';
import type { Build } from '../sim/rifle';
import { ACTION_LENGTH, BARREL } from '../ui/rifle-drawing';
import type { Kit } from './kit';
import { buildRifleModel, DEFAULT_PALETTE, SCOPE_START } from './rifle-model';

/** The x-ray's colours, as CSS colour strings (from theme.css, `--xray-*`). */
export interface XrayLook {
  /** The outline of metal pieces. */
  ghostMetal: string;
  /** The outline of the stock. */
  ghostWood: string;
  /** The picked part. */
  hi: string;
  /** The solid inside parts, one colour per slot. */
  slots: Record<SlotId, string>;
}

export const DEFAULT_XRAY_LOOK: XrayLook = {
  ghostMetal: '#b9c6ff',
  ghostWood: '#ff9f80',
  hi: '#ffc629',
  slots: {
    barrel: '#ff7c5f',
    action: '#a9b8cf',
    trigger: '#5fa8ff',
    stock: '#ff9f80',
    bedding: '#c9a0ff',
    sights: '#62d9c7',
    muzzle: '#ff9a3d',
    finish: '#b9c6ff',
    support: '#e8b98a',
  },
};

export interface XrayModel {
  /** The whole x-ray, in metres, centred like the rifle. */
  root: THREE.Group;
  /** The group in drawing units (anchors are in its numbers). */
  inner: THREE.Group;
  /** Where each slot's label points, in drawing units. Missing for a slot with nothing to show. */
  anchors: Partial<Record<SlotId, THREE.Vector3>>;
  /** The butt and the muzzle, in drawing units: the rifle's line on screen. */
  ends: [THREE.Vector3, THREE.Vector3];
  /** Every mesh a tap can land on, each with `userData.slot`, and `userData.solid` for inside parts. */
  pickable: THREE.Mesh[];
  /** Lights up one slot (or none). */
  select(slot: SlotId | null): void;
  dispose(): void;
}

/** Which slots light up when one is picked: the finish is the coat on all the metal. */
export function litSlots(slot: SlotId | null): Set<SlotId> {
  if (!slot) return new Set();
  if (slot === 'finish') return new Set<SlotId>(['finish', 'action', 'barrel', 'muzzle']);
  return new Set([slot]);
}

// ---------------------------------------------------------------- materials

const GHOST_VERTEX = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

// Faint face-on, bright at the edges (where you look along the surface),
// like the outline of a bone on an x-ray. Added on top of what's behind.
const GHOST_FRAGMENT = /* glsl */ `
  uniform vec3 colour;
  uniform float strength;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    float edge = 1.0 - abs(dot(normalize(vNormal), normalize(vView)));
    float glow = 0.018 + 0.38 * pow(edge, 3.0);
    gl_FragColor = vec4(colour * glow * strength, 1.0);
    #include <colorspace_fragment>
  }
`;

function ghostMaterial(colour: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { colour: { value: new THREE.Color(colour) }, strength: { value: 1 } },
    vertexShader: GHOST_VERTEX,
    fragmentShader: GHOST_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
}

function solidMaterial(colour: string): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colour),
    roughness: 0.5,
    metalness: 0,
    emissive: new THREE.Color(colour).multiplyScalar(0.3),
  });
}

/** See-through but coloured: the trigger housing, the bedding and the barrel's floating gap. */
function clearMaterial(colour: string, opacity: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: new THREE.Color(colour),
    emissive: new THREE.Color(colour).multiplyScalar(0.35),
    roughness: 0.5,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
}

function lineMaterial(colour: string): THREE.LineBasicMaterial {
  return new THREE.LineBasicMaterial({
    color: new THREE.Color(colour),
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

// ---------------------------------------------------------------- shapes (drawing units)

/** A round piece along the bore line, from x0 to x1. */
function along(x0: number, x1: number, r0: number, r1: number, mat: THREE.Material, y = 0, segments = 16): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(r1, r0, x1 - x0, segments);
  geo.rotateZ(-Math.PI / 2); // the top now points at the muzzle (+x)
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) / 2, y, 0);
  return mesh;
}

/** A path through space given as a function of how far along it is (0 to 1), for a tube to follow. */
class PathCurve extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly at: (t: number, target: THREE.Vector3) => THREE.Vector3) {
    super();
  }
  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    return this.at(t, target);
  }
}

/** A coil: `turns` loops of wire round a line from a to b. */
function spring(a: THREE.Vector3, b: THREE.Vector3, radius: number, turns: number, wire: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const curve = new PathCurve((t, target) => {
    const angle = t * turns * Math.PI * 2;
    return target.set(Math.cos(angle) * radius, t * len, Math.sin(angle) * radius);
  });
  const geo = new THREE.TubeGeometry(curve, Math.max(24, Math.round(turns * 14)), wire, 5, false);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** The rifling: a thin spiral just inside the bore, from x0 to x1. */
function rifling(x0: number, x1: number, radius: number, start: number, mat: THREE.Material): THREE.Mesh {
  const twist = 0.11; // radians per drawing unit: a few slow turns down the barrel
  const curve = new PathCurve((t, target) => {
    const x = x0 + t * (x1 - x0);
    const angle = start + (x - x0) * twist;
    return target.set(x, Math.cos(angle) * radius, Math.sin(angle) * radius);
  });
  const segments = Math.round((x1 - x0) * twist * 6);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, segments, Math.max(0.16, radius * 0.16), 4, false), mat);
}

function boxAt(cx: number, cy: number, w: number, h: number, d: number, mat: THREE.Material, cz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(cx, cy, cz);
  return mesh;
}

/** A thin disc facing along the barrel: a lens. */
function lens(x: number, y: number, radius: number, mat: THREE.Material): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(radius, radius, 0.5, 24);
  geo.rotateZ(Math.PI / 2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, 0);
  return mesh;
}

// ---------------------------------------------------------------- the scopes

/** Each scope's length and tube radius, as modelled (tools/blender/rifle_parts.py). Scopes sit 20 up. */
const SCOPES: Record<string, { length: number; tube: number }> = {
  'sights-low-scope': { length: 108, tube: 4 },
  'sights-target-scope': { length: 172, tube: 4.5 },
  'sights-long-scope': { length: 134, tube: 5.5 },
  'sights-benchrest-scope': { length: 190, tube: 4 },
};
const SCOPE_UP = 20;

/** How wide the bore looks for each bore class (a game picture, not a size). */
const BORE_RADIUS: Record<BoreId, number> = { small: 0.85, mid: 1.15, long: 1.45 };

/** The layouts with a bolt you pull back (the kit models the bolt in polished steel). */
const BOLT_LAYOUTS = new Set(['bolt-short', 'bolt-medium', 'bolt-long', 'straight-pull', 'benchrest-special']);

const A = 110; // where every action starts

// ---------------------------------------------------------------- the whole x-ray

/** A mesh's bounding box in the numbers of a group it sits in (no matter how deep). */
function boxIn(top: THREE.Object3D, mesh: THREE.Mesh): THREE.Box3 {
  const m = new THREE.Matrix4();
  for (let o: THREE.Object3D | null = mesh; o && o !== top; o = o.parent) {
    o.updateMatrix();
    m.premultiply(o.matrix);
  }
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.clone().applyMatrix4(m);
}

/**
 * Splits a mesh's triangles in two by where their middles are: those that
 * pass `keep` stay, the rest come back as a new geometry (or null if none).
 * The kit models the bolt and the trigger blade as one polished-steel
 * piece; this parts them so each can light up with its own slot.
 */
function splitMesh(mesh: THREE.Mesh, keep: (centre: THREE.Vector3) => boolean): THREE.BufferGeometry | null {
  const geo = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
  const pos = geo.getAttribute('position');
  const kept: number[] = [];
  const moved: number[] = [];
  const c = new THREE.Vector3();
  for (let t = 0; t < pos.count; t += 3) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(new THREE.Vector3(pos.getX(t + k), pos.getY(t + k), pos.getZ(t + k)));
    c.multiplyScalar(1 / 3);
    (keep(c) ? kept : moved).push(t);
  }
  if (moved.length === 0) {
    geo.dispose();
    return null;
  }
  const pick = (tris: number[]): THREE.BufferGeometry => {
    const out = new THREE.BufferGeometry();
    for (const name of Object.keys(geo.attributes)) {
      const attr = geo.getAttribute(name);
      const arr = new Float32Array(tris.length * 3 * attr.itemSize);
      let o = 0;
      for (const t of tris) {
        for (let k = 0; k < 3; k++) for (let i = 0; i < attr.itemSize; i++) arr[o++] = attr.getComponent(t + k, i);
      }
      out.setAttribute(name, new THREE.BufferAttribute(arr, attr.itemSize));
    }
    return out;
  };
  const rest = pick(moved);
  mesh.geometry.dispose();
  mesh.geometry = pick(kept);
  geo.dispose();
  return rest;
}

/**
 * Builds a rifle's x-ray. Pass the Blender parts kit once it has loaded;
 * without it the outline comes from the code shapes, like the turntable's.
 */
export function buildXrayModel(build: Build, kit: Kit | null, look: XrayLook = DEFAULT_XRAY_LOOK): XrayModel {
  // Your own designs borrow a catalogue part's shape, inside as well as out.
  build = lookBuild(build);
  const root = buildRifleModel(build, DEFAULT_PALETTE, kit);
  const inner = root.children[0] as THREE.Group;
  const slots = Object.keys(look.slots) as SlotId[];

  // One of each material per slot, so a pick can recolour a whole slot at once.
  const ghost = new Map<SlotId, THREE.ShaderMaterial>();
  const lines = new Map<SlotId, THREE.LineBasicMaterial>();
  const solid = new Map<SlotId, THREE.MeshStandardMaterial>();
  const clear = new Map<SlotId, THREE.MeshStandardMaterial>();
  const ghostColour = (slot: SlotId): string => (slot === 'stock' ? look.ghostWood : look.ghostMetal);
  for (const slot of slots) {
    ghost.set(slot, ghostMaterial(ghostColour(slot)));
    lines.set(slot, lineMaterial(ghostColour(slot)));
    solid.set(slot, solidMaterial(look.slots[slot]));
    clear.set(slot, clearMaterial(look.slots[slot], slot === 'bedding' ? 0.45 : 0.3));
  }

  // ---- Re-dress the rifle's own pieces ----
  const oldMaterials = new Set<THREE.Material>();
  const meshes: THREE.Mesh[] = [];
  inner.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o);
  });
  const isScope = build.parts.sights.endsWith('scope');
  for (const mesh of meshes) {
    const slot = (mesh.userData.slot as SlotId | undefined) ?? 'stock';
    const mat = mesh.userData.mat as string | undefined;
    oldMaterials.add(mesh.material as THREE.Material);
    // The bolt and the trigger blade are one polished piece in the kit: part them.
    if (slot === 'action' && mat === 'bright') {
      const blade = splitMesh(mesh, (c) => c.y > -6.2);
      if (blade) {
        const piece = new THREE.Mesh(blade, solid.get('trigger'));
        piece.userData = { slot: 'trigger', solid: true };
        mesh.parent?.add(piece);
      }
    }
    const inside =
      mat === 'bright' ||
      mat === 'glass' ||
      slot === 'muzzle' ||
      slot === 'support' ||
      slot === 'finish' ||
      (slot === 'sights' && !isScope);
    mesh.userData.solid = inside;
    mesh.castShadow = false;
    if (inside) {
      mesh.material = solid.get(slot)!;
    } else {
      mesh.material = ghost.get(slot)!;
      mesh.renderOrder = 2;
      // Crisp lines along the sharp edges, so the outline reads as a drawing.
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry, 32), lines.get(slot));
      edges.position.copy(mesh.position);
      edges.quaternion.copy(mesh.quaternion);
      edges.scale.copy(mesh.scale);
      edges.renderOrder = 3;
      edges.raycast = () => {}; // lines are never what a tap lands on
      mesh.parent?.add(edges);
    }
  }
  oldMaterials.forEach((m) => {
    const map = (m as THREE.MeshStandardMaterial).map;
    if (map && !map.userData.shared) map.dispose();
    m.dispose();
  });

  // ---- The parts inside, made here ----
  const p = build.parts;
  const length = ACTION_LENGTH[build.layout] ?? 58;
  const e = A + length;
  const b = BARREL[p.barrel] ?? { length: 155, thick: 6, taper: 0.8 };
  const r0 = b.thick / 2;
  const r1 = r0 * b.taper;
  const muzzleX = e + b.length;
  const boreR = Math.min(BORE_RADIUS[build.bore] ?? 1.1, r1 * 0.55);
  const add = (slot: SlotId, mesh: THREE.Mesh, kind: 'solid' | 'clear' = 'solid'): THREE.Mesh => {
    mesh.material = (kind === 'solid' ? solid : clear).get(slot)!;
    mesh.userData = { slot, solid: true };
    if (kind === 'clear') mesh.renderOrder = 1;
    inner.add(mesh);
    return mesh;
  };
  const stockBox = new THREE.Box3();
  for (const mesh of meshes) if (mesh.userData.slot === 'stock') stockBox.union(boxIn(inner, mesh));
  const foreEnd = stockBox.isEmpty() ? e + 48 : stockBox.max.x;

  // Barrel: the bore, a slightly wider chamber at the back, and two spirals of rifling.
  add('barrel', along(e - 3, e + 12, boreR * 1.9, boreR * 1.5, solid.get('barrel')!));
  add('barrel', along(e + 12, muzzleX - 0.6, boreR * 0.72, boreR * 0.72, solid.get('barrel')!));
  for (const start of [0, Math.PI]) add('barrel', rifling(e + 13, muzzleX - 1, boreR, start, solid.get('barrel')!));

  // Action: the bolt is the kit's (polished steel); add its spring in the shroud behind.
  // Other actions get a breech block closing the back of the barrel, and a spring behind it.
  if (BOLT_LAYOUTS.has(build.layout)) {
    add('action', spring(new THREE.Vector3(A - 13, 0, 0), new THREE.Vector3(A - 2, 0, 0), 2.1, 7, 0.32, solid.get('action')!));
  } else {
    add('action', boxAt(e - 8, 0, 12, 8.5, 6, solid.get('action')!));
    add('action', spring(new THREE.Vector3(A + 3, 0, 0), new THREE.Vector3(e - 14, 0, 0), 2, Math.max(5, Math.round(length / 6)), 0.32, solid.get('action')!));
  }

  // Trigger: a see-through housing under the back of the action, springs and a catch inside.
  const housing = add('trigger', boxAt(A + 6, -6.2, 15, 6, 5.2, clear.get('trigger')!), 'clear');
  if (p.trigger === 'trigger-cold') (housing.material as THREE.Material).opacity = 0.5;
  const edgesOf = new THREE.LineSegments(new THREE.EdgesGeometry(housing.geometry), lines.get('trigger'));
  edgesOf.position.copy(housing.position);
  edgesOf.raycast = () => {};
  inner.add(edgesOf);
  add('trigger', boxAt(A + 9.5, -4.4, 4.5, 1.4, 2.2, solid.get('trigger')!)); // the catch the blade lets go
  const coil = (x: number, turns: number, r: number, wire: number, low = -8.6, high = -4.6): void => {
    add('trigger', spring(new THREE.Vector3(x, low, 0), new THREE.Vector3(x, high, 0), r, turns, wire, solid.get('trigger')!));
  };
  switch (p.trigger) {
    case 'trigger-two-stage':
      coil(A + 2, 5, 0.9, 0.22);
      coil(A + 5.5, 4, 0.8, 0.26);
      break;
    case 'trigger-feather':
      coil(A + 3, 10, 0.7, 0.14, -8.8, -3.6);
      break;
    case 'trigger-speed':
      coil(A + 3, 3, 1, 0.34);
      break;
    case 'trigger-adjustable':
      coil(A + 3, 5, 0.9, 0.24);
      add('trigger', along(A - 3.5, A + 2, 0.5, 0.5, solid.get('trigger')!, -7.2, 10)); // the adjusting screw
      break;
    default:
      coil(A + 3, 5, 0.9, 0.26);
  }

  // Bedding: pillars, a moulded bed, and the barrel's floating gap.
  const pillars = p.bedding === 'bedding-pillar' || p.bedding === 'bedding-full-float';
  const bed = p.bedding === 'bedding-full' || p.bedding === 'bedding-full-float';
  const floated = p.bedding === 'bedding-float' || p.bedding === 'bedding-full-float';
  if (pillars) {
    for (const x of [A + 3.5, e - 7]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 5.5, 16));
      pillar.position.set(x, -9.4, 0);
      add('bedding', pillar);
    }
  }
  if (bed) {
    // A half-pipe cradling the underside of the receiver.
    const geo = new THREE.CylinderGeometry(7.6, 7.6, length - 2, 28, 1, true, Math.PI / 2, Math.PI);
    geo.rotateZ(-Math.PI / 2);
    const cradle = new THREE.Mesh(geo);
    cradle.position.set(A + length / 2, 0, 0);
    add('bedding', cradle, 'clear');
  }
  if (floated && foreEnd > e + 6) {
    add('bedding', along(e + 2, foreEnd - 1, r0 + 1.4, r0 + 1.2, clear.get('bedding')!, 0, 24), 'clear');
  }

  // Sights: inside a scope, an inner tube with two lenses, and the crosshairs.
  const scope = SCOPES[p.sights];
  if (scope) {
    const x0 = A + (SCOPE_START[p.sights] ?? 0);
    const t = scope.tube;
    const e0 = x0 + scope.length * 0.32;
    const e1 = x0 + scope.length * 0.62;
    add('sights', along(e0, e1, t * 0.5, t * 0.5, clear.get('sights')!, SCOPE_UP, 20), 'clear');
    add('sights', lens(e0 + 1, SCOPE_UP, t * 0.46, solid.get('sights')!));
    add('sights', lens(e1 - 1, SCOPE_UP, t * 0.46, solid.get('sights')!));
    // The crosshairs, on a ring, just ahead of the eyepiece.
    const rx = x0 + 23;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(t * 0.82, 0.22, 6, 28));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(rx, SCOPE_UP, 0);
    add('sights', ring);
    add('sights', boxAt(rx, SCOPE_UP, 0.3, t * 1.6, 0.18, solid.get('sights')!));
    add('sights', boxAt(rx, SCOPE_UP, 0.3, 0.18, t * 1.6, solid.get('sights')!));
  }

  // Muzzle: with nothing fitted, a bright ring shows where the bore ends.
  if (p.muzzle === 'muzzle-plain') {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(Math.max(boreR * 1.4, r1 * 0.55), 0.28, 6, 24));
    ring.rotation.y = Math.PI / 2;
    ring.position.set(muzzleX - 0.3, 0, 0);
    add('muzzle', ring);
  }

  // ---- Where each label points ----
  const centreOf = (slot: SlotId): THREE.Vector3 | null => {
    const box = new THREE.Box3();
    inner.traverse((o) => {
      if (o instanceof THREE.Mesh && o.userData.slot === slot) box.union(boxIn(inner, o));
    });
    return box.isEmpty() ? null : box.getCenter(new THREE.Vector3());
  };
  const V = (x: number, y: number, z = 0): THREE.Vector3 => new THREE.Vector3(x, y, z);
  const anchors: Partial<Record<SlotId, THREE.Vector3>> = {
    muzzle: V(p.muzzle === 'muzzle-plain' ? muzzleX : muzzleX + 5, 0),
    barrel: V(e + b.length * 0.5, 0),
    action: BOLT_LAYOUTS.has(build.layout) ? V(A + length * 0.5, 0) : V(e - 8, 0),
    trigger: V(A + 6, -7),
    bedding: floated && !bed && !pillars ? V((e + foreEnd) / 2, -r0 - 1.3) : V(A + length * 0.5, -8.5),
    stock: V(40, -4),
    finish: V(e + 26, r0),
  };
  anchors.sights = scope ? V(A + (SCOPE_START[p.sights] ?? 0) + scope.length * 0.5, SCOPE_UP) : V(muzzleX - 8, r1 + 3.5);
  const support = p.support === 'support-none' ? null : centreOf('support');
  if (support) {
    // Slings hang beside the stock; point at the strap's lowest part rather than thin air in the middle.
    anchors.support = p.support === 'support-bipod' || p.support === 'support-front-rest' ? support : V(support.x, support.y - 4, support.z);
  }

  const pickable: THREE.Mesh[] = [];
  inner.traverse((o) => {
    if (o instanceof THREE.Mesh && o.userData.slot) pickable.push(o);
  });

  const select = (slot: SlotId | null): void => {
    const lit = litSlots(slot);
    const anyLit = lit.size > 0;
    for (const s of slots) {
      const on = lit.has(s);
      const g = ghost.get(s)!;
      g.uniforms.colour!.value = new THREE.Color(on ? look.hi : ghostColour(s));
      g.uniforms.strength!.value = on ? 2.4 : anyLit ? 0.5 : 1;
      const l = lines.get(s)!;
      l.color.set(on ? look.hi : ghostColour(s));
      l.opacity = on ? 0.6 : anyLit ? 0.1 : 0.22;
      const colour = new THREE.Color(on ? look.hi : look.slots[s]);
      if (anyLit && !on) colour.multiplyScalar(0.4);
      for (const m of [solid.get(s)!, clear.get(s)!]) {
        m.color.copy(colour);
        m.emissive.copy(colour).multiplyScalar(on ? 0.6 : 0.3);
      }
    }
  };

  return {
    root,
    inner,
    anchors,
    ends: [V(12, 0), V(muzzleX, 0)],
    pickable,
    select,
    dispose: () => {
      const mats = new Set<THREE.Material>();
      root.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof THREE.LineSegments) {
          o.geometry.dispose();
          mats.add(o.material as THREE.Material);
        }
      });
      mats.forEach((m) => m.dispose());
    },
  };
}
