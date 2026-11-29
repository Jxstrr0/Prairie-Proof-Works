// The rifle in 3D. Two ways to build it, both following the flat drawing
// in src/ui/rifle-drawing.ts part for part, so they always agree:
//
// - From the parts kit modelled in Blender (tools/blender/rifle_parts.py,
//   loaded by kit.ts): the normal way once the file has loaded.
// - From simple shapes made here in code (an extruded stock outline, a box
//   or round action, a tapered barrel, a lathe-turned scope, rods and
//   tubes): the backup, shown while the kit loads or if it can't.
//
// Measurements are in "drawing units" (the flat drawing's numbers), then
// the whole model is scaled to about 1.2 m long.
//   x: along the barrel, muzzle at +x
//   y: up (the barrel's centre line is y = 0)
//   z: across (the rifle's width)
//
// No DOM here: colours come in as a Palette, so the tests can build every
// rifle in plain Node.

import * as THREE from 'three';
import { ACTION_LENGTH, BARREL } from '../ui/rifle-drawing';
import type { Build } from '../sim/rifle';
import type { SlotId } from '../data';
import { lookBuild } from '../sim/design';
import { copyPiece, type Kit } from './kit';
import {
  CARBON_CELL,
  CARBON_CELLS,
  carbonWeave,
  checkering,
  detailUV,
  laminate,
  LAMINATE_LAYER,
  stippling,
  WOOD_TILE,
  woodMap,
  type Wood,
} from './surfaces';

/** The drawing's barrel centre line (in its own y-down numbers). */
const AXIS = 50;
/** Drawing units to metres: about 1.2 m from butt to muzzle. */
export const UNIT_M = 0.0035;

/** Colours for the model, as CSS colour strings (from theme.css). */
export interface Palette {
  wood: string;
  walnut: string;
  /** The light sheets of a laminated stock (the dark ones are walnut). */
  laminate: string;
  synthetic: string;
  /** Carbon fibre, as the theme sees it; the weave picture adds the pattern. */
  carbon: string;
  metal: string;
  satin: string;
  ceramic: string;
  strap: string;
  rest: string;
  paster: string;
}

/** The light theme's colours, for tests and as a fallback. */
export const DEFAULT_PALETTE: Palette = {
  wood: '#a8743f',
  walnut: '#6e4529',
  laminate: '#9a6a3c',
  synthetic: '#4b4d4a',
  carbon: '#1f2023',
  metal: '#2a2b2d',
  satin: '#b9bcbd',
  ceramic: '#59606a',
  strap: '#8a5a2b',
  rest: '#8d8a80',
  paster: '#ffc629',
};

/** Every material name the Blender kit may use (tools/blender/rifle_parts.py mats()); each gets its own finish here. */
export const MATERIAL_NAMES = [
  'wood',
  'walnut',
  'laminate',
  'synthetic',
  'carbon',
  'metal',
  'dark',
  'bright',
  'stainless',
  'strap',
  'rest',
  'paster',
  'rubber',
  'glass',
  'marks',
  'spacer',
] as const;
type MatName = (typeof MATERIAL_NAMES)[number];
type Mats = Record<MatName, THREE.Material>;

/** How each metal finish looks: its colour, how rough, how metallic, and how much clear lacquer on top. */
interface Finish {
  colour: string;
  rough: number;
  metal: number;
  coat: number;
}

function finishLook(palette: Palette, finish: string): Finish {
  switch (finish) {
    case 'finish-satin':
      return { colour: palette.satin, rough: 0.34, metal: 1, coat: 0 };
    case 'finish-ceramic':
      // A sprayed coating: flatter, hardly any shine.
      return { colour: palette.ceramic, rough: 0.62, metal: 0.25, coat: 0.08 };
    case 'finish-oiled':
      return { colour: palette.metal, rough: 0.24, metal: 0.85, coat: 0.7 };
    default:
      // Blued (and the sponsor's rifle, which is blued under its paster).
      return { colour: palette.metal, rough: 0.3, metal: 0.85, coat: 0.35 };
  }
}

/**
 * The wood: the theme's colour times the wood photo (once it has loaded),
 * under a coat of clear lacquer, with the stock's checkering as a bump
 * picture. Before the photo loads (and in the tests) it uses the small
 * grain picture drawn in code.
 */
function woodMaterial(colour: string, kind: Wood, stockId: string, gloss: number): THREE.MeshPhysicalMaterial {
  const photo = woodMap(kind);
  const mat = new THREE.MeshPhysicalMaterial({
    // The photo is stored evened out at half brightness, so twice the colour gives the colour.
    color: new THREE.Color(colour).multiplyScalar(photo ? 2 : 1),
    roughness: 0.55,
    clearcoat: gloss,
    clearcoatRoughness: 0.16,
  });
  const map = photo ?? woodGrain();
  if (map) mat.map = map;
  const bump = stockId ? checkering(stockId) : null;
  if (bump) {
    bump.channel = 1; // the bump picture uses the second set of texture positions (detailUVs)
    mat.normalMap = bump;
    mat.normalScale.set(0.9, 0.9);
  }
  return mat;
}

/**
 * A laminated stock: thin sheets of light wood and walnut glued up and
 * shaped, under a thick lacquer. The layer picture carries the colours,
 * so the material itself is white.
 */
function laminateMaterial(palette: Palette, stockId: string): THREE.MeshPhysicalMaterial {
  const map = laminate(palette.laminate, palette.walnut);
  const mat = new THREE.MeshPhysicalMaterial({
    color: map ? 0xffffff : new THREE.Color(palette.laminate),
    roughness: 0.5,
    clearcoat: 1,
    clearcoatRoughness: 0.1,
  });
  mat.name = 'laminate';
  if (map) mat.map = map;
  const bump = stockId ? checkering(stockId) : null;
  if (bump) {
    bump.channel = 1;
    mat.normalMap = bump;
    mat.normalScale.set(0.9, 0.9);
  }
  return mat;
}

/** Carbon fibre under a deep clear coat: the weave shows through the shine. */
function carbonMaterial(colour: string): THREE.MeshPhysicalMaterial {
  const map = carbonWeave();
  const mat = new THREE.MeshPhysicalMaterial({
    // The weave picture is fairly light, so the dark theme colour, brightened, tints it.
    color: new THREE.Color(colour).multiplyScalar(map ? 3 : 1),
    roughness: 0.32,
    metalness: 0.15,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  mat.name = 'carbon';
  if (map) mat.map = map;
  return mat;
}

function materials(palette: Palette, finish: string, stockId = ''): Mats {
  const look = finishLook(palette, finish);
  const std = (colour: string, roughness: number, metalness = 0): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ color: new THREE.Color(colour), roughness, metalness });
  const dark = new THREE.Color(look.colour).multiplyScalar(0.45);
  const synthetic = std(palette.synthetic, 0.78);
  const stipple = stippling();
  if (stipple) {
    synthetic.normalMap = stipple;
    synthetic.normalScale.set(0.6, 0.6);
  }
  return {
    wood: woodMaterial(palette.wood, 'hardwood', stockId, 0.9),
    // Walnut is oiled rather than lacquered: a softer shine.
    walnut: woodMaterial(palette.walnut, 'walnut', stockId, 0.6),
    laminate: laminateMaterial(palette, stockId),
    synthetic,
    carbon: carbonMaterial(palette.carbon),
    metal: new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(look.colour),
      roughness: look.rough,
      metalness: look.metal,
      clearcoat: look.coat,
      clearcoatRoughness: 0.12,
    }),
    dark: new THREE.MeshStandardMaterial({ color: dark, roughness: 0.42, metalness: 0.6 }),
    // Polished steel: the bolt and trigger.
    bright: std('#d6d8da', 0.13, 1),
    stainless: std(palette.satin, 0.26, 1),
    strap: std(palette.strap, 0.9),
    rest: std(palette.rest, 0.85),
    paster: std(palette.paster, 0.9),
    rubber: std('#1c1c1b', 0.85),
    // Lens glass: nearly black, glossy, with the purple-green shimmer of a lens coating.
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x0d1822,
      roughness: 0.03,
      metalness: 0,
      ior: 1.8,
      clearcoat: 1,
      clearcoatRoughness: 0.02,
      iridescence: 1,
      iridescenceIOR: 2.1,
      iridescenceThicknessMinimum: 280,
      iridescenceThicknessMaximum: 760,
      envMapIntensity: 2.2,
    }),
    marks: std('#ecebe4', 0.5),
    spacer: std('#ecebe4', 0.4),
  };
}

let grainTexture: THREE.CanvasTexture | null = null;

/**
 * A pale wood-grain picture, drawn once on a small canvas: streaks that
 * run along the stock. It only darkens, so the theme's wood colour still
 * shows through. Shared by every rifle, so it's never freed (see disposeModel).
 */
function woodGrain(): THREE.CanvasTexture | null {
  if (grainTexture) return grainTexture;
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  // A fixed little number stream, so the grain looks the same every time.
  let seed = 7;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < 256; y++) {
    // Slow waves plus a little noise: light and dark bands of growth rings.
    const wave = Math.sin(y * 0.21) * 0.5 + Math.sin(y * 0.057 + 1.3) * 0.35 + (next() - 0.5) * 0.5;
    const shade = Math.round(222 + wave * 26);
    for (let x = 0; x < 64; x += 8) {
      const v = Math.max(170, Math.min(255, shade + Math.round((next() - 0.5) * 10)));
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(x, y, 8, 1);
    }
  }
  grainTexture = new THREE.CanvasTexture(canvas);
  grainTexture.colorSpace = THREE.SRGBColorSpace;
  grainTexture.wrapS = THREE.RepeatWrapping;
  grainTexture.wrapT = THREE.RepeatWrapping;
  grainTexture.userData.shared = true;
  return grainTexture;
}

/** A point from the flat drawing (y down) to the model (y up). */
const P = (x: number, y: number, z = 0): THREE.Vector3 => new THREE.Vector3(x, AXIS - y, z);

/** A flat outline from the drawing, given thickness and centred across. */
function extrude(points: [number, number][], depth: number, mat: THREE.Material, holes: THREE.Path[] = []): THREE.Mesh {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, AXIS - y)));
  shape.holes.push(...holes);
  const bevel = Math.min(2, depth / 4);
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: 2 });
  geo.translate(0, 0, -(depth - bevel * 2) / 2);
  return new THREE.Mesh(geo, mat);
}

/** A round rod from a to b. */
function rod(a: THREE.Vector3, b: THREE.Vector3, radius: number, mat: THREE.Material): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const geo = new THREE.CylinderGeometry(radius, radius, dir.length(), 10);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** A box centred on a point from the drawing. */
function box(cx: number, cy: number, w: number, h: number, d: number, mat: THREE.Material, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.copy(P(cx, cy, z));
  return mesh;
}

/** A round piece along the barrel line, from x0 to x1, radius r0 at x0 and r1 at x1. */
function along(x0: number, x1: number, r0: number, r1: number, mat: THREE.Material, y = 0, segments = 20): THREE.Mesh {
  const geo = new THREE.CylinderGeometry(r1, r0, x1 - x0, segments);
  geo.rotateZ(-Math.PI / 2); // the cylinder's top now points at the muzzle (+x)
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set((x0 + x1) / 2, y, 0);
  return mesh;
}

/** A curved tube (levers, guards, slings) through quadratic curves of drawing points. */
function tube(start: THREE.Vector3, segments: [THREE.Vector3, THREE.Vector3][], radius: number, mat: THREE.Material): THREE.Mesh {
  const path = new THREE.CurvePath<THREE.Vector3>();
  let from = start;
  for (const [ctrl, to] of segments) {
    path.add(new THREE.QuadraticBezierCurve3(from, ctrl, to));
    from = to;
  }
  return new THREE.Mesh(new THREE.TubeGeometry(path, 24 * segments.length, radius, 8, false), mat);
}

interface Shape {
  a: number; // action start (x)
  e: number; // action end (x)
}

function stock(id: string, s: Shape, m: Mats): { group: THREE.Group; depth: number } {
  const { a } = s;
  const fore = s.e + 48;
  const g = new THREE.Group();
  const A = AXIS;
  switch (id) {
    case 'stock-benchrest':
      g.add(extrude([[12, A - 6], [a, A - 6], [fore + 20, A - 2], [fore + 20, A + 16], [a + 10, A + 16], [a - 6, A + 26], [28, A + 26], [12, A + 14]], 18, m.wood));
      return { group: g, depth: 18 };
    case 'stock-chassis': {
      const r = 2.2;
      const pts: [[number, number], [number, number]][] = [
        [[14, A - 8], [a, A - 8]],
        [[14, A - 8], [14, A + 20]],
        [[14, A + 20], [46, A + 20]],
        [[46, A + 20], [a - 4, A + 6]],
        [[a, A + 6], [fore + 10, A + 6]],
        [[fore + 10, A + 6], [fore + 10, A - 2]],
        [[a + 14, A + 6], [a + 4, A + 30]],
      ];
      for (const [[x0, y0], [x1, y1]] of pts) {
        for (const z of [-3.5, 3.5]) g.add(rod(P(x0, y0, z), P(x1, y1, z), r, m.metal));
      }
      g.add(box(14, A + 6, 3, 28, 10, m.synthetic)); // butt pad
      return { group: g, depth: 10 };
    }
    case 'stock-biathlon':
      g.add(
        extrude(
          [[10, A - 12], [a - 8, A - 8], [a, A - 4], [fore, A - 2], [fore, A + 8], [a + 30, A + 8], [a + 24, A + 22], [a + 14, A + 8], [a + 4, A + 8], [a - 4, A + 30], [a - 16, A + 30], [a - 18, A + 12], [34, A + 22], [10, A + 22]],
          12,
          m.wood,
        ),
      );
      return { group: g, depth: 12 };
    case 'stock-laminated-target': {
      // Benchrest-like, deep and square, from striped sheets of wood.
      const body = extrude([[12, A - 7], [a, A - 6], [fore + 14, A - 2], [fore + 14, A + 14], [a + 10, A + 14], [a - 6, A + 24], [26, A + 24], [12, A + 14]], 13, m.laminate);
      laminateUVs(body.geometry, null);
      g.add(body);
      return { group: g, depth: 13 };
    }
    case 'stock-adjustable':
      // A sporter body with a raised cheek piece on two posts.
      g.add(extrude([[12, A - 4], [a, A - 4], [fore, A - 2], [fore, A + 6], [a + 6, A + 10], [a - 6, A + 22], [a - 22, A + 22], [a - 30, A + 12], [36, A + 26], [12, A + 26]], 12, m.wood));
      g.add(box(52, A - 10, 44, 5, 9, m.wood));
      for (const x of [40, 64]) g.add(rod(P(x, A - 7), P(x, A - 3), 0.9, m.bright));
      return { group: g, depth: 12 };
    case 'stock-walnut':
      g.add(extrude([[12, A - 6], [a, A - 4], [fore - 16, A - 2], [fore - 16, A + 6], [a + 4, A + 8], [a - 10, A + 10], [34, A + 24], [12, A + 24]], 10, m.walnut));
      return { group: g, depth: 10 };
    default: {
      // Sporter shape, shared by hardwood, synthetic and thumbhole.
      const holes: THREE.Path[] = [];
      if (id === 'stock-thumbhole') {
        const hole = new THREE.Path();
        hole.absellipse(a - 20, AXIS - (A + 8), 7, 5, 0, Math.PI * 2, true, 0);
        holes.push(hole);
      }
      g.add(
        extrude(
          [[12, A - 8], [a, A - 4], [fore, A - 2], [fore, A + 6], [a + 6, A + 10], [a - 6, A + 22], [a - 22, A + 22], [a - 30, A + 12], [36, A + 26], [12, A + 26]],
          12,
          id === 'stock-synthetic' ? m.synthetic : m.wood,
          holes,
        ),
      );
      return { group: g, depth: 12 };
    }
  }
}

function action(layoutId: string, s: Shape, m: Mats): THREE.Group {
  const { a, e } = s;
  const g = new THREE.Group();
  const round = layoutId.startsWith('bolt') || layoutId === 'straight-pull';
  g.add(round ? along(a, e, 7, 7, m.metal) : box((a + e) / 2, AXIS, e - a, 14, 12, m.metal));
  // Trigger blade and guard, under the front of the grip on every rifle.
  g.add(rod(P(a + 10, AXIS + 7), P(a + 8, AXIS + 18), 0.9, m.metal));
  g.add(tube(P(a + 2, AXIS + 7), [[P(a + 12, AXIS + 23), P(a + 24, AXIS + 7)]], 1.1, m.metal));

  switch (layoutId) {
    case 'bolt-short':
    case 'bolt-medium':
    case 'bolt-long': {
      const end = P(e - 6, AXIS + 10, 12);
      g.add(rod(P(e - 14, AXIS, 6), end, 1.4, m.metal));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(3.5, 12, 10), m.metal);
      knob.position.copy(end);
      g.add(knob);
      break;
    }
    case 'straight-pull': {
      g.add(rod(P(e - 12, AXIS - 2, 7), P(e - 22, AXIS - 2, 9), 1.4, m.metal));
      const knob = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10), m.metal);
      knob.position.copy(P(e - 23, AXIS - 2, 9));
      g.add(knob);
      break;
    }
    case 'lever':
      g.add(tube(P(a + 4, AXIS + 7), [[P(a + 2, AXIS + 21), P(a + 14, AXIS + 23)], [P(a + 30, AXIS + 25), P(a + 34, AXIS + 7)]], 1.6, m.metal));
      break;
    case 'falling-block':
      g.add(tube(P(a + 6, AXIS + 7), [[P(a + 10, AXIS + 21), P(a + 40, AXIS + 21)]], 1.6, m.metal));
      break;
    case 'break-open': {
      const hinge = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 14, 16), m.metal);
      hinge.rotation.x = Math.PI / 2;
      hinge.position.copy(P(e - 4, AXIS + 6));
      g.add(hinge);
      break;
    }
    case 'pump':
      g.add(box(e + 52, AXIS + 8, 44, 10, 14, m.synthetic));
      break;
    case 'semi-auto':
      g.add(box(a + 38, AXIS + 15, 16, 18, 8, m.metal));
      break;
    case 'benchrest-special':
      g.add(box((a + e) / 2, AXIS, e - a + 4, 18, 16, m.metal));
      break;
  }
  return g;
}

function barrel(id: string, s: Shape, m: Mats): { group: THREE.Group; muzzleX: number; muzzleR: number } {
  const b = BARREL[id] ?? { length: 155, thick: 6, taper: 0.8 };
  const x0 = s.e;
  const x1 = x0 + b.length;
  const r0 = b.thick / 2;
  const r1 = (b.thick * b.taper) / 2;
  const g = new THREE.Group();
  g.add(along(x0, x1, r0, r1, m.metal));
  if (id === 'barrel-fluted') {
    // Four dark flutes along the middle of the barrel.
    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2 + Math.PI / 4;
      const r = (r0 + r1) / 2;
      const flute = box((x0 + 20 + x1 - 30) / 2, AXIS, x1 - x0 - 50, 0.8, 0.8, m.dark);
      flute.position.y = Math.sin(angle) * r;
      flute.position.z = Math.cos(angle) * r;
      g.add(flute);
    }
  }
  if (id === 'barrel-carbon') {
    // Carbon fibre wound over the liner, from just past the breech to near the muzzle.
    const at = (x: number): number => r0 + ((r1 - r0) * (x - x0)) / b.length;
    const sleeve = along(x0 + 15, x1 - 9, at(x0 + 15) + 0.75, at(x1 - 9) + 0.75, m.carbon, 0, 32);
    sleeve.geometry = carbonUVs(sleeve.geometry);
    g.add(sleeve);
  }
  if (id === 'barrel-shop-made') {
    // The shop's own mark: a yellow band near the breech.
    g.add(along(x0 + 10, x0 + 22, r0 + 0.4, r0 + 0.4, m.paster));
  }
  return { group: g, muzzleX: x1, muzzleR: r1 };
}

function muzzle(id: string, x: number, h: number, m: Mats): THREE.Object3D | null {
  switch (id) {
    case 'muzzle-brake': {
      const g = new THREE.Group();
      g.add(along(x, x + 14, h + 1.5, h + 1.5, m.metal));
      g.add(along(x + 3.5, x + 5, h + 1.7, h + 1.7, m.dark));
      g.add(along(x + 8.5, x + 10, h + 1.7, h + 1.7, m.dark));
      return g;
    }
    case 'muzzle-tuner':
      return along(x - 4, x + 12, h + 3, h + 3, m.metal);
    case 'muzzle-snow-cap':
      return along(x, x + 5, h + 1, h + 1, m.paster);
    case 'muzzle-match-crown':
      return along(x - 1, x, h + 0.4, h + 0.4, m.dark);
    default:
      return null;
  }
}

function sights(id: string, s: Shape, muzzleX: number, m: Mats): THREE.Group {
  const { a, e } = s;
  const g = new THREE.Group();
  const post = (x: number, yTop: number, yBottom: number): void => {
    g.add(box(x, (yTop + yBottom) / 2, 2, yBottom - yTop, 2.5, m.metal));
  };
  const scope = (x0: number, x1: number, tube: number, bell: number): void => {
    const len = x1 - x0;
    const profile = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(bell, 0),
      new THREE.Vector2(tube, 14),
      new THREE.Vector2(tube, len - 18),
      new THREE.Vector2(bell, len),
      new THREE.Vector2(0, len),
    ];
    const geo = new THREE.LatheGeometry(profile, 20);
    geo.rotateZ(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, m.metal);
    mesh.position.set(x0, 20, 0);
    g.add(mesh);
    // The two rings that hold it on the action.
    g.add(rod(P(a + 14, AXIS - 7), P(a + 14, AXIS - 16), 2, m.metal));
    g.add(rod(P(e - 10, AXIS - 7), P(e - 10, AXIS - 16), 2, m.metal));
  };
  switch (id) {
    case 'sights-iron':
      post(muzzleX - 8, AXIS - 10, AXIS - 3);
      post(e + 18, AXIS - 10, AXIS - 4);
      break;
    case 'sights-aperture':
    case 'sights-biathlon': {
      post(a + 8, AXIS - 15, AXIS - 7);
      post(muzzleX - (id === 'sights-biathlon' ? 10 : 8), AXIS - 11, AXIS - 3);
      if (id === 'sights-aperture') {
        for (const [x, y, r] of [[a + 8, AXIS - 17, 3.5], [muzzleX - 8, AXIS - 13, 3]] as const) {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.9, 8, 20), m.metal);
          ring.rotation.y = Math.PI / 2; // you look through it along the barrel
          ring.position.copy(P(x, y));
          g.add(ring);
        }
      } else {
        g.add(box(a + 8, AXIS - 18.5, 12, 9, 10, m.metal));
        g.add(box(muzzleX - 10, AXIS - 14, 16, 8, 8, m.metal));
      }
      break;
    }
    case 'sights-low-scope':
      scope(a + 2, e + 36, 4, 6);
      break;
    case 'sights-target-scope':
      scope(a - 8, e + 90, 4.5, 8);
      break;
    case 'sights-long-scope':
      scope(a - 4, e + 60, 5.5, 9);
      g.add(box(a + 38, AXIS - 30, 8, 6, 8, m.metal)); // the turret
      break;
    case 'sights-benchrest-scope':
      scope(a - 12, e + 104, 4, 7.5);
      g.add(box(a + 40, AXIS - 30, 7, 10, 7, m.metal)); // the tall turret
      break;
  }
  return g;
}

function support(id: string, s: Shape, m: Mats, stockDepth: number): THREE.Group {
  const fore = s.e + 36;
  const g = new THREE.Group();
  const side = -(stockDepth / 2 + 1.5); // slings run down the left side
  switch (id) {
    case 'support-bipod':
      for (const z of [-12, 12]) g.add(rod(P(fore, AXIS + 8), P(fore - 4, AXIS + 38, z), 1.2, m.metal));
      break;
    case 'support-front-rest': {
      const rest = extrude([[fore - 16, AXIS + 16], [fore + 16, AXIS + 16], [fore + 22, AXIS + 40], [fore - 22, AXIS + 40]], 24, m.rest);
      g.add(rest);
      break;
    }
    case 'support-carry-sling':
      g.add(tube(P(26, AXIS + 24, side), [[P((26 + fore) / 2, AXIS + 58, side), P(fore, AXIS + 8, side)]], 1.4, m.strap));
      break;
    case 'support-shooting-sling':
      g.add(tube(P(s.a - 10, AXIS + 20, side), [[P((s.a + fore) / 2, AXIS + 44, side), P(fore, AXIS + 8, side)]], 1.4, m.strap));
      break;
    case 'support-harness':
      g.add(tube(P(30, AXIS - 8, side), [[P(60, AXIS - 44, side), P(100, AXIS - 6, side)]], 1.4, m.strap));
      g.add(tube(P(s.e + 10, AXIS - 4, side), [[P(s.e + 40, AXIS - 40, side), P(fore + 20, AXIS - 3, side)]], 1.4, m.strap));
      break;
  }
  return g;
}

// ---------------------------------------------------------------- from the Blender kit

/** The top of each action, where a rear aperture sight stands (drawing units up). */
const ACTION_TOP: Record<string, number> = {
  'bolt-short': 9.2,
  'bolt-medium': 9.2,
  'bolt-long': 9.2,
  'straight-pull': 9.2,
  'semi-auto': 9.2,
  'benchrest-special': 11,
};

/** How thick each stock is at the butt, so slings hang just beside it. */
const STOCK_DEPTH: Record<string, number> = { 'stock-walnut': 10, 'stock-chassis': 8, 'stock-laminated-target': 13 };

/** Where each scope starts, from the front of the grip (the kit's x = 0). */
export const SCOPE_START: Record<string, number> = {
  'sights-low-scope': 2,
  'sights-target-scope': -8,
  'sights-long-scope': -4,
  'sights-benchrest-scope': -12,
};

/** Stocks and slings are modelled for a 64-long action; parts ahead of here stretch to fit. */
const STRETCH_FROM = 124;
const NOMINAL_E = 174;

/** The barrel's radius at a point along it (for standing sights on it). */
function barrelRadius(id: string, e: number, x: number): number {
  const b = BARREL[id] ?? { length: 155, thick: 6, taper: 0.8 };
  const r0 = b.thick / 2;
  const r1 = r0 * b.taper;
  const t = Math.min(1, Math.max(0, (x - e - 16) / (b.length - 16)));
  return r0 + (r1 - r0) * t;
}

function kitMaterial(name: string, m: Mats): THREE.Material {
  return (m as Record<string, THREE.Material>)[name] ?? m.metal;
}

/**
 * Side-on texture positions, so wood grain runs along the stock: `uv` for
 * the wood photo (or the stipple on synthetic), and `uv1` for the
 * checkering, from where each point was before the stock stretched.
 */
function surfaceUVs(geo: THREE.BufferGeometry, tile: number, before: Float32Array | null, offset: number): void {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const uv1 = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / tile + offset;
    uv[i * 2 + 1] = (pos.getY(i) + pos.getZ(i) * 0.6) / tile + offset * 0.37;
    const x = before ? before[i * 3]! : pos.getX(i);
    const y = before ? before[i * 3 + 1]! : pos.getY(i);
    const [u, v] = detailUV(x, y);
    uv1[i * 2] = u;
    uv1[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

/**
 * Texture positions for a laminated stock: across the stock (z) picks
 * the sheet, so the flat sides show one sheet and the curves cut through
 * the stripes. A little of the height leans in, because a real stock's
 * sides are never quite parallel to its sheets.
 */
function laminateUVs(geo: THREE.BufferGeometry, before: Float32Array | null): void {
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const uv1 = new Float32Array(pos.count * 2);
  const stack = 16 * LAMINATE_LAYER; // one picture is 16 sheets
  for (let i = 0; i < pos.count; i++) {
    const along = pos.getX(i);
    uv[i * 2] = along / 140;
    uv[i * 2 + 1] = 0.5 + (pos.getZ(i) + pos.getY(i) * 0.2 + Math.sin(along * 0.03) * 1.6) / stack;
    const x = before ? before[i * 3]! : pos.getX(i);
    const y = before ? before[i * 3 + 1]! : pos.getY(i);
    const [u, v] = detailUV(x, y);
    uv1[i * 2] = u;
    uv1[i * 2 + 1] = v;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('uv1', new THREE.BufferAttribute(uv1, 2));
}

/**
 * Texture positions for carbon wrapped round the barrel: along it, and
 * round it. Round the back the angle jumps from one end to the other, so
 * each triangle is unshared and any that straddle the jump are put back
 * together. Returns the new (unshared) geometry.
 */
function carbonUVs(source: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = source.index ? source.toNonIndexed() : source;
  const pos = geo.getAttribute('position');
  const picture = CARBON_CELLS * CARBON_CELL;
  // How many whole pictures fit round the thickest part, so the weave meets itself.
  let r = 0;
  for (let i = 0; i < pos.count; i++) r = Math.max(r, Math.hypot(pos.getY(i), pos.getZ(i)));
  const around = Math.max(1, Math.round((2 * Math.PI * r) / picture));
  // How far round each point is, 0 to 1, starting underneath.
  const turn = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) turn[i] = Math.atan2(pos.getZ(i), -pos.getY(i)) / (2 * Math.PI) + 0.5;
  for (let t = 0; t < pos.count; t += 3) {
    const hi = Math.max(turn[t]!, turn[t + 1]!, turn[t + 2]!);
    const lo = Math.min(turn[t]!, turn[t + 1]!, turn[t + 2]!);
    if (hi - lo < 0.5) continue;
    // This triangle straddles the seam on top: carry its low corners a full turn on.
    for (let k = t; k < t + 3; k++) if (hi - turn[k]! > 0.5) turn[k]! += 1;
  }
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = pos.getX(i) / picture;
    uv[i * 2 + 1] = turn[i]! * around;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}

/** A small number from a part id, so each stock shows its own patch of the wood photo. */
function idOffset(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) % 997;
  return h / 997;
}

interface Place {
  x?: number;
  y?: number;
  z?: number;
  /** Scale across and up (muzzle devices fit the barrel). */
  girth?: number;
  /** Stretch everything ahead of the grip by this much. */
  stretch?: number;
}

function addPiece(parent: THREE.Group, kit: Kit, name: string, m: Mats, at: Place = {}): void {
  for (const mesh of copyPiece(kit, name)) {
    const geo = mesh.geometry;
    const matName = (mesh.material as THREE.Material).name;
    const textured = matName === 'wood' || matName === 'walnut' || matName === 'synthetic' || matName === 'laminate';
    // Where the points were before stretching (the checkering stays put on the grip).
    const before = textured ? Float32Array.from(geo.getAttribute('position').array) : null;
    if (at.stretch && at.stretch !== 1) {
      const pos = geo.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        if (x > STRETCH_FROM) pos.setX(i, STRETCH_FROM + (x - STRETCH_FROM) * at.stretch);
      }
    }
    if (at.girth) geo.scale(1, at.girth, at.girth);
    geo.translate(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    if (matName === 'laminate') laminateUVs(geo, before);
    else if (textured) {
      const tile = matName === 'synthetic' ? 18 : WOOD_TILE[matName === 'walnut' ? 'walnut' : 'hardwood'];
      surfaceUVs(geo, tile, before, idOffset(name));
    }
    // Carbon wraps round the barrel, so it's mapped before the barrel moves into place.
    if (matName === 'carbon') {
      geo.translate(-(at.x ?? 0), -(at.y ?? 0), -(at.z ?? 0));
      mesh.geometry = carbonUVs(geo);
      if (mesh.geometry !== geo) geo.dispose();
      mesh.geometry.translate(at.x ?? 0, at.y ?? 0, at.z ?? 0);
    }
    mesh.material = kitMaterial(matName, m);
    // Kept for the x-ray (src/three/xray-model.ts), which re-dresses each piece by what it's made of.
    mesh.userData.mat = matName;
    parent.add(mesh);
  }
}

/** True if the kit has every piece this build needs. */
function kitHas(kit: Kit, build: Build): boolean {
  const p = build.parts;
  const names = [p.stock, `layout-${build.layout}`, p.barrel];
  if (p.muzzle !== 'muzzle-plain') names.push(p.muzzle);
  if (p.support !== 'support-none') names.push(p.support);
  if (p.sights.endsWith('scope')) names.push(p.sights, `${p.sights}-ring`);
  else names.push(`${p.sights}-front`, `${p.sights}-rear`);
  return names.every((n) => kit.has(n));
}

function kitRifle(build: Build, m: Mats, kit: Kit): THREE.Group {
  const p = build.parts;
  const length = ACTION_LENGTH[build.layout] ?? 58;
  const a = 110;
  const e = a + length;
  const stretch = (e + 48 - STRETCH_FROM) / (NOMINAL_E + 48 - STRETCH_FROM);
  const g = new THREE.Group();
  const mark = slotMarker(g);

  addPiece(g, kit, p.stock, m, { stretch });
  mark('stock');
  addPiece(g, kit, `layout-${build.layout}`, m);
  mark('action');
  addPiece(g, kit, p.barrel, m, { x: e });
  mark('barrel');

  const b = BARREL[p.barrel] ?? { length: 155, thick: 6, taper: 0.8 };
  const muzzleX = e + b.length;
  const muzzleR = (b.thick * b.taper) / 2;
  if (p.muzzle !== 'muzzle-plain') addPiece(g, kit, p.muzzle, m, { x: muzzleX, girth: muzzleR / 3 });
  mark('muzzle');

  if (p.sights.endsWith('scope')) {
    addPiece(g, kit, p.sights, m, { x: a + (SCOPE_START[p.sights] ?? 0) });
    for (const x of [a + 14, e - 10]) addPiece(g, kit, `${p.sights}-ring`, m, { x });
  } else {
    const frontX = muzzleX - (p.sights === 'sights-biathlon' ? 10 : 8);
    addPiece(g, kit, `${p.sights}-front`, m, { x: frontX, y: barrelRadius(p.barrel, e, frontX) - 0.3 });
    if (p.sights === 'sights-iron') addPiece(g, kit, 'sights-iron-rear', m, { x: e + 18, y: barrelRadius(p.barrel, e, e + 18) - 0.3 });
    else addPiece(g, kit, `${p.sights}-rear`, m, { x: a + 8, y: ACTION_TOP[build.layout] ?? 7 });
  }
  mark('sights');

  const fore = e + 36;
  const side = -((STOCK_DEPTH[p.stock] ?? 12) / 2 + 1.5); // slings run down the left side
  switch (p.support) {
    case 'support-bipod':
    case 'support-front-rest':
      addPiece(g, kit, p.support, m, { x: fore });
      break;
    case 'support-carry-sling':
    case 'support-shooting-sling':
    case 'support-harness':
      addPiece(g, kit, p.support, m, { stretch, z: side });
      break;
  }
  mark('support');
  return g;
}

// ---------------------------------------------------------------- the whole rifle

/**
 * Labels pieces with the part slot they belong to (`userData.slot`), so
 * the x-ray can tell the stock from the barrel. Call the returned
 * function after adding each slot's pieces: it labels every mesh added
 * since the last call.
 */
function slotMarker(parent: THREE.Group): (slot: SlotId) => void {
  let done = parent.children.length;
  return (slot) => {
    for (const child of parent.children.slice(done)) {
      child.traverse((o) => {
        o.userData.slot ??= slot;
      });
    }
    done = parent.children.length;
  };
}

function codeRifle(build: Build, m: Mats): { inner: THREE.Group; depth: number } {
  const length = ACTION_LENGTH[build.layout] ?? 58;
  const shape: Shape = { a: 110, e: 110 + length };
  const inner = new THREE.Group();
  const mark = slotMarker(inner);
  const st = stock(build.parts.stock, shape, m);
  inner.add(st.group);
  mark('stock');
  inner.add(action(build.layout, shape, m));
  mark('action');
  const b = barrel(build.parts.barrel, shape, m);
  inner.add(b.group);
  mark('barrel');
  const mz = muzzle(build.parts.muzzle, b.muzzleX, b.muzzleR, m);
  if (mz) inner.add(mz);
  mark('muzzle');
  inner.add(sights(build.parts.sights, shape, b.muzzleX, m));
  mark('sights');
  inner.add(support(build.parts.support, shape, m, st.depth));
  mark('support');
  return { inner, depth: st.depth };
}

/**
 * The whole rifle as a three.js group, scaled to metres and centred: the
 * middle of the rifle sits at x = 0, the barrel's centre line at y = 0.
 * Pass the Blender parts kit once it has loaded; without it (or if it's
 * missing a piece) the rifle is built from code shapes.
 */
export function buildRifleModel(build: Build, palette: Palette = DEFAULT_PALETTE, kit: Kit | null = null): THREE.Group {
  // Your own designs borrow a ready-made part's look.
  build = lookBuild(build);
  const fromKit = kit !== null && kitHas(kit, build);
  // The checkering only lines up with the Blender stocks.
  const m = materials(palette, build.parts.finish, fromKit ? build.parts.stock : '');
  let inner: THREE.Group;
  let depth: number;
  if (fromKit) {
    inner = kitRifle(build, m, kit);
    depth = STOCK_DEPTH[build.parts.stock] ?? 12;
  } else {
    ({ inner, depth } = codeRifle(build, m));
  }
  if (build.parts.finish === 'finish-sponsor' && build.parts.stock !== 'stock-chassis') {
    // The sponsor's paster, glued on both sides of the butt.
    for (const z of [-1, 1]) {
      const paster = box(53, AXIS + 8, 26, 9, 0.6, m.paster, z * (depth / 2 + 0.3));
      paster.rotation.z = (4 * Math.PI) / 180;
      paster.userData.slot = 'finish';
      inner.add(paster);
    }
  }

  // Centre it along its length, so it turns about its middle.
  const bounds = new THREE.Box3().setFromObject(inner);
  inner.position.x = -(bounds.min.x + bounds.max.x) / 2;

  const outer = new THREE.Group();
  outer.name = 'rifle';
  outer.userData.fromKit = fromKit;
  outer.add(inner);
  outer.scale.setScalar(UNIT_M);
  return outer;
}

/** Frees the GPU memory a model used. Call it before throwing a model away. */
export function disposeModel(root: THREE.Object3D): void {
  const mats = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      obj.geometry.dispose();
      const mat = obj.material as THREE.Material | THREE.Material[];
      (Array.isArray(mat) ? mat : [mat]).forEach((x) => mats.add(x));
    }
  });
  mats.forEach((x) => {
    // Free any picture painted on it too (the target cards), but not
    // shared ones (the wood grain), which the next rifle uses again.
    if (x instanceof THREE.MeshStandardMaterial && x.map && !x.map.userData.shared) x.map.dispose();
    x.dispose();
  });
}
