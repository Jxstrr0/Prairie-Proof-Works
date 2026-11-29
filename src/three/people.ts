// The people on match day, from the Blender file people.glb
// (tools/blender/people.py): bodies in each pose, and the heads, hair,
// hats, ear muffs and shooting glasses that go on them.
//
// A person is put together here from a pose and a look (skin, hair, hat,
// shirt, trousers and so on, from src/data/looks.ts). Their clothes get a
// fabric photo: heathered cotton for shirts, jackets and vests, denim
// twill for jeans (Poly Haven, CC0; see CREDITS.md), or checks drawn in
// code for a flannel shirt.
//
// Kept light for phones: each person's pieces are joined into a few
// meshes (one per kind of surface: plain, shiny, cotton, denim, flannel,
// lens), with the colours painted on the points, so a crowd of fifteen
// costs about forty draws, not hundreds. The materials and fabric photos
// are shared by everyone.
//
// No clock and nothing that needs a page here, so the tests build people
// in Node (they just get no fabric photos).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { PersonLook } from '../data/looks';
import { copyPiece, type Kit } from './kit';

export type { BodyPose, HairStyle, HatStyle, PersonLook } from '../data/looks';

/** Every material name the Blender file uses for people (a test checks the file against it). */
export const PERSON_MATERIALS = [
  'skin', 'lip', 'eye', 'brow', 'hair', 'shirt', 'sleeve', 'belt', 'pants', 'boots', 'sole',
  'vest', 'stripe', 'jacket', 'pad', 'cap', 'pom', 'muffs', 'muffpad', 'lens', 'frame',
  'cup', 'clipboard', 'paper',
] as const;
export type PersonMaterial = (typeof PERSON_MATERIALS)[number];

/** The kinds of surface a person is made of: one mesh each. */
type Surface = 'plain' | 'shiny' | 'cotton' | 'denim' | 'plaid' | 'lens';

/** How big one fabric photo is on a body (m): about life size. */
const CLOTH_TILE: Record<'cotton' | 'denim' | 'plaid', number> = { cotton: 0.28, denim: 0.27, plaid: 0.3 };

// ---------- Fabric photos ----------

const cloths = new Map<'cotton' | 'denim', THREE.Texture>();
let clothLoad: Promise<void> | null = null;

/** Loads the two fabric photos once. Never fails: without them, clothes are plain colour. */
export function loadCloth(): Promise<void> {
  if (clothLoad) return clothLoad;
  if (typeof document === 'undefined') return (clothLoad = Promise.resolve());
  const loader = new THREE.TextureLoader();
  const one = (kind: 'cotton' | 'denim'): Promise<void> =>
    loader
      .loadAsync(`./assets/textures/cloth-${kind}.jpg`)
      .then((tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        tex.userData.shared = true;
        cloths.set(kind, tex);
        // Materials made before the photo arrived pick it up now.
        for (const [key, m] of materials) {
          if (key.startsWith(kind)) {
            m.map = tex;
            m.color.setScalar(2);
            m.needsUpdate = true;
          }
        }
      })
      .catch(() => undefined);
  clothLoad = Promise.all([one('cotton'), one('denim')]).then(() => undefined);
  return clothLoad;
}

/** A flannel shirt's checks, drawn once per colour set. White points underneath, so these are the colours. */
const plaids = new Map<string, THREE.Texture>();
function plaidMap(base: string, a: string, b: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const key = `${base}|${a}|${b}`;
  const cached = plaids.get(key);
  if (cached) return cached;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  // Wide bands both ways, half see-through so they darken where they cross,
  // then thin lines of the third colour.
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = a;
  for (const at of [0, 128]) {
    ctx.fillRect(at, 0, 56, size);
    ctx.fillRect(0, at, size, 56);
  }
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = b;
  for (const at of [86, 214]) {
    ctx.fillRect(at, 0, 6, size);
    ctx.fillRect(0, at, size, 6);
  }
  // A fine diagonal weave over it all, so it reads as cloth.
  ctx.globalAlpha = 0.09;
  ctx.fillStyle = '#000';
  for (let i = -size; i < size; i += 4) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + size, size);
    ctx.lineTo(i + size + 1.5, size);
    ctx.lineTo(i + 1.5, 0);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  plaids.set(key, tex);
  return tex;
}

// ---------- Shared materials ----------

const materials = new Map<string, THREE.MeshStandardMaterial>();

function surfaceMaterial(surface: Surface, plaidKey = ''): THREE.MeshStandardMaterial {
  const key = surface === 'plaid' ? `plaid|${plaidKey}` : surface;
  let m = materials.get(key);
  if (m) return m;
  m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  if (surface === 'shiny') m.roughness = 0.35;
  if (surface === 'lens') {
    // Yellow shooting glasses: see-through, glossy.
    m.transparent = true;
    m.opacity = 0.55;
    m.roughness = 0.1;
    m.side = THREE.DoubleSide;
    m.depthWrite = false;
  }
  if (surface === 'cotton' || surface === 'denim') {
    const photo = cloths.get(surface);
    // The photos are an even grey (half brightness) with the weave in it,
    // so doubling brings the colour back to the look's own.
    if (photo) {
      m.map = photo;
      m.color.setScalar(2);
    }
    m.roughness = surface === 'denim' ? 0.92 : 0.88;
    // Vests are a single skin of cloth: show its inside too.
    m.side = THREE.DoubleSide;
  }
  if (surface === 'plaid') {
    const [base, a, b] = plaidKey.split('|') as [string, string, string];
    m.map = plaidMap(base, a, b);
    m.side = THREE.DoubleSide;
  }
  m.userData.shared = true;
  materials.set(key, m);
  return m;
}

/** People's materials are shared, so freeing a person leaves them be. */
export function disposePerson(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

// ---------- Putting a person together ----------

const tint = (hex: string, k: number): string => '#' + new THREE.Color(hex).multiplyScalar(k).getHexString();

/** What colour and surface each Blender material becomes for this look. */
function paint(name: string, look: PersonLook): { colour: string; surface: Surface } {
  const shirtSurface: Surface = look.plaid ? 'plaid' : 'cotton';
  switch (name as PersonMaterial) {
    case 'skin':
      return { colour: look.skin, surface: 'plain' };
    case 'lip':
      return { colour: tint(look.skin, 0.78), surface: 'plain' };
    case 'eye':
      return { colour: '#1d1712', surface: 'shiny' };
    case 'brow':
    case 'hair':
      return { colour: look.hair, surface: 'plain' };
    case 'shirt':
      return { colour: look.plaid ? '#ffffff' : look.shirt, surface: shirtSurface };
    case 'sleeve':
      if (!look.longSleeves) return { colour: look.skin, surface: 'plain' };
      return { colour: look.plaid ? '#ffffff' : look.shirt, surface: shirtSurface };
    case 'belt':
      return { colour: '#3a2a1c', surface: 'shiny' };
    case 'pants':
      return { colour: look.pants, surface: look.denim ? 'denim' : 'cotton' };
    case 'boots':
      return { colour: look.boots, surface: 'plain' };
    case 'sole':
      return { colour: '#262320', surface: 'plain' };
    case 'vest':
      return { colour: look.vest ?? '#e0702c', surface: 'cotton' };
    case 'stripe':
      return { colour: '#eeeeea', surface: 'shiny' };
    case 'jacket':
      return { colour: look.jacket ?? '#c9b48a', surface: 'cotton' };
    case 'pad':
      return { colour: '#6b4a2e', surface: 'plain' };
    case 'cap':
      return { colour: look.hatColour, surface: look.hat === 'toque' ? 'cotton' : 'plain' };
    case 'pom':
      return { colour: look.pom ?? '#f2efe6', surface: 'cotton' };
    case 'muffs':
      return { colour: '#2b2d30', surface: 'shiny' };
    case 'muffpad':
      return { colour: '#151617', surface: 'plain' };
    case 'lens':
      return { colour: '#ffcf3a', surface: 'lens' };
    case 'frame':
      return { colour: '#1f2022', surface: 'shiny' };
    case 'cup':
      return { colour: '#f2efe6', surface: 'shiny' };
    case 'clipboard':
      return { colour: '#8a6a44', surface: 'plain' };
    case 'paper':
      return { colour: '#f4f1e8', surface: 'plain' };
    default:
      return { colour: '#888888', surface: 'plain' };
  }
}

/**
 * Gives a geometry fabric coordinates: each face takes the photo from the
 * side it faces most (front, side or top), at life size.
 */
function clothUvs(geo: THREE.BufferGeometry, tile: number): void {
  const pos = geo.getAttribute('position');
  const nor = geo.getAttribute('normal');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const x = pos.getX(i) / tile;
    const y = pos.getY(i) / tile;
    const z = pos.getZ(i) / tile;
    if (nx >= ny && nx >= nz) uv.set([z, y], i * 2);
    else if (nz >= ny) uv.set([x, y], i * 2);
    else uv.set([x, z], i * 2);
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Paints one colour on every point of a geometry. */
function colourPoints(geo: THREE.BufferGeometry, colour: string): void {
  const c = new THREE.Color(colour);
  const n = geo.getAttribute('position').count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

/** The head pieces this look wears. */
function headPieces(look: PersonLook): string[] {
  const out = ['head'];
  // A hat sits on short hair; long styles still show below it.
  out.push(`hair-${look.hairStyle}`);
  if (look.hat !== 'none') out.push(`hat-${look.hat}`);
  if (look.muffs) out.push('muffs');
  if (look.glasses) out.push('glasses');
  return out;
}

/** Where a body's head goes (the empty "<body>-head" in the Blender file). */
function headAnchor(kit: Kit, body: string): THREE.Matrix4 {
  const node = kit.get(body)?.getObjectByName(`${body}-head`);
  return node ? node.matrixWorld.clone() : new THREE.Matrix4().makeTranslation(0, 1.63, 0);
}

/**
 * Builds a person: the named body piece (for example "body-stand" or
 * "ro-arm"), dressed in a look, with their head on if the body has one.
 * Each kind of surface is one mesh. Null if the kit has no such body.
 */
export function buildPerson(kit: Kit, body: string, look: PersonLook): THREE.Group | null {
  const parts = copyPiece(kit, body);
  if (!parts.length) return null;
  const node = kit.get(body);
  // A piece with its own origin (Marg's arm, at her shoulder) is built around it.
  const origin = node ? new THREE.Matrix4().copy(node.matrixWorld).invert() : new THREE.Matrix4();
  for (const m of parts) m.geometry.applyMatrix4(origin);
  if (body.startsWith('body-')) {
    const anchor = headAnchor(kit, body).premultiply(origin);
    for (const piece of headPieces(look)) {
      for (const m of copyPiece(kit, piece)) {
        m.geometry.applyMatrix4(anchor);
        parts.push(m);
      }
    }
  }
  // Sort every piece by surface, paint its colour on, and join each pile.
  const piles = new Map<string, { surface: Surface; plaidKey: string; geos: THREE.BufferGeometry[] }>();
  const plaidKey = look.plaid ? `${look.shirt}|${look.plaid[0]}|${look.plaid[1]}` : '';
  for (const m of parts) {
    const { colour, surface } = paint((m.material as THREE.Material).name, look);
    const geo = m.geometry;
    for (const name of Object.keys(geo.attributes)) if (name !== 'position' && name !== 'normal') geo.deleteAttribute(name);
    if (!geo.getAttribute('normal')) geo.computeVertexNormals();
    colourPoints(geo, colour);
    clothUvs(geo, surface === 'plaid' || surface === 'cotton' || surface === 'denim' ? CLOTH_TILE[surface] : 1);
    const key = surface === 'plaid' ? `plaid|${plaidKey}` : surface;
    let pile = piles.get(key);
    if (!pile) piles.set(key, (pile = { surface, plaidKey, geos: [] }));
    pile.geos.push(geo);
  }
  const group = new THREE.Group();
  group.name = body;
  for (const pile of piles.values()) {
    const geos = pile.geos;
    const joined = mergeGeometries(geos, false);
    geos.forEach((g) => g.dispose());
    if (!joined) continue;
    const mesh = new THREE.Mesh(joined, surfaceMaterial(pile.surface, pile.plaidKey));
    mesh.castShadow = pile.surface !== 'lens';
    mesh.receiveShadow = pile.surface !== 'lens';
    // Lenses draw after everything else, over the eyes.
    if (pile.surface === 'lens') mesh.renderOrder = 2;
    group.add(mesh);
  }
  return group;
}

/**
 * A piece of the crowd's gear (camp chair, cooler, canopy, spotting scope)
 * in its Blender colours, as one mesh per material.
 */
export function buildGear(kit: Kit, name: string): THREE.Group | null {
  const parts = copyPiece(kit, name);
  if (!parts.length) return null;
  const group = new THREE.Group();
  group.name = name;
  for (const m of parts) {
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
  }
  return group;
}
