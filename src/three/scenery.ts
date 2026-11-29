// The photos and fine detail laid on the range, so it looks like a real
// place up close and not a set of painted boxes:
//
// - Photos (Poly Haven, CC0; see CREDITS.md): weathered timber, board-formed
//   concrete, sandbag hessian, prairie grass, wind-packed snow and old red
//   brick (the Old Brickyard's chimney and kilns). Like the rifle's wood they
//   are stored "evened out" (an average grey with the photo's light and
//   dark in it), so the colour set in Blender still decides the colour: the
//   game multiplies the two. Each photo is also used as a bump picture, so
//   the grain and the grass catch the low sun.
// - The ground: the grass photo tiled every few metres, under a big picture
//   of the land drawn here in code (the club's mown prairie around the
//   range, then fields of stubble, canola, pasture and summerfallow out to
//   the horizon, split by grid roads). The big picture also hides the
//   photo's repeats.
// - Grass tufts: a few thousand small clumps of blades around the firing
//   line and down the edges of the lane, drawn in one go (one InstancedMesh).
//
// Everything waits for a page (the tests run in Node without one) and the
// photos load once, then are shared by every view (disposeModel leaves
// shared pictures be).

import * as THREE from 'three';

/** The photos, by file name in public/assets/textures/. */
export type Photo = 'range-grass' | 'range-timber' | 'range-concrete' | 'range-hessian' | 'range-snow' | 'range-brick';
const PHOTOS: readonly Photo[] = ['range-grass', 'range-timber', 'range-concrete', 'range-hessian', 'range-snow', 'range-brick'];

/**
 * Which photo goes on which Blender material (tools/blender/range.py and
 * winter.py), and
 * how bumpy it looks. The texture positions are made in Blender at one unit
 * a metre, so `tile` is how many metres one copy of the photo covers.
 */
export const SCENERY: Record<string, { photo: Photo; tile: number; bump: number }> = {
  timber: { photo: 'range-timber', tile: 0.6, bump: 0.6 },
  'timber-light': { photo: 'range-timber', tile: 0.6, bump: 0.6 },
  pole: { photo: 'range-timber', tile: 0.6, bump: 0.4 },
  bark: { photo: 'range-timber', tile: 0.8, bump: 0.4 },
  paint: { photo: 'range-timber', tile: 1.2, bump: 0.25 },
  concrete: { photo: 'range-concrete', tile: 2, bump: 0.3 },
  sandbag: { photo: 'range-hessian', tile: 0.12, bump: 0.8 },
  earth: { photo: 'range-grass', tile: 1.25, bump: 0.15 },
  lath: { photo: 'range-timber', tile: 0.6, bump: 0.5 },
  snow: { photo: 'range-snow', tile: 3, bump: 0.15 },
  // The other summer clubs' own pieces (src/data/clubs.ts).
  hay: { photo: 'range-grass', tile: 1, bump: 0.2 },
  clay: { photo: 'range-concrete', tile: 4, bump: 0.35 },
  brick: { photo: 'range-brick', tile: 1, bump: 0.5 },
  elevator: { photo: 'range-timber', tile: 1.2, bump: 0.25 },
  ballast: { photo: 'range-concrete', tile: 0.8, bump: 0.6 },
  tie: { photo: 'range-timber', tile: 0.6, bump: 0.4 },
};

const photos = new Map<Photo, THREE.Texture>();
let loading: Promise<void> | null = null;

/** Loads the photos once. Never fails: without them the range is plain colours. */
export function loadScenery(): Promise<void> {
  if (loading) return loading;
  if (typeof document === 'undefined') return (loading = Promise.resolve());
  const loader = new THREE.TextureLoader();
  const one = (name: Photo): Promise<void> =>
    loader
      .loadAsync(`./assets/textures/${name}.jpg`)
      .then((tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.userData.shared = true;
        photos.set(name, tex);
      })
      .catch(() => undefined);
  loading = Promise.all(PHOTOS.map(one)).then(() => undefined);
  return loading;
}

/** A photo, once loaded (null before, or in the tests). */
export function photo(name: Photo): THREE.Texture | null {
  return photos.get(name) ?? null;
}

/**
 * Lays its photo on a Blender range material, if it has one: the photo
 * times the material's own colour (doubled, since the photo averages mid
 * grey), with the photo's light and dark as bumps. The texture's repeat
 * is shared by every user, so the scale is set on the texture positions
 * instead (`scaleUVs`), once per mesh.
 */
export function dressScenery(mesh: THREE.Mesh, material: THREE.MeshStandardMaterial): void {
  const dress = SCENERY[material.name];
  if (!dress) return;
  const tex = photo(dress.photo);
  const uv = mesh.geometry.getAttribute('uv');
  if (!tex || !uv) return;
  scaleUVs(mesh.geometry, 1 / dress.tile);
  material.map = tex;
  material.bumpMap = tex;
  material.bumpScale = dress.bump;
  material.color.multiplyScalar(2);
  material.needsUpdate = true;
}

/** Multiplies a geometry's texture positions (only ever done to a copy). */
function scaleUVs(geo: THREE.BufferGeometry, k: number): void {
  const src = geo.getAttribute('uv') as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
  const out = new Float32Array(src.count * 2);
  for (let i = 0; i < src.count; i++) {
    out[i * 2] = src.getX(i) * k;
    out[i * 2 + 1] = src.getY(i) * k;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(out, 2));
}

// ---------------------------------------------------------------- the ground

/** How far the ground reaches each way from the bench (m), and how big one grass photo is on it. */
const GROUND_HALF = 800;
const GROUND_TILE = 2.5;

/** The land's colours: around the range, and the fields beyond (or, at Snowfence, all snow). */
export interface Land {
  prairie: string;
  fields: readonly string[];
  road: string;
}

/** A small, steady random number list, so the fields always come out the same. */
function numbers(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lands = new Map<string, THREE.CanvasTexture>();

/**
 * The big picture of the land under the whole ground, 1024 px across 1.6 km
 * (about 1.5 m a pixel), drawn once per set of colours. Its top is
 * downrange. Around the range is the club's own prairie; beyond, a patchwork
 * of fields in strips, split by grid roads, each a little blotchy.
 */
function landMap(land: Land): THREE.CanvasTexture {
  const key = JSON.stringify(land);
  const cached = lands.get(key);
  if (cached) return cached;
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  // Metres (x across, d downrange) to pixels.
  const px = (x: number): number => ((x + GROUND_HALF) / (GROUND_HALF * 2)) * size;
  const py = (d: number): number => ((GROUND_HALF - d) / (GROUND_HALF * 2)) * size;
  const rand = numbers(1847);
  ctx.fillStyle = land.prairie;
  ctx.fillRect(0, 0, size, size);
  // Fields: 200 m blocks, some split into long strips the way they're seeded.
  const block = 200;
  for (let bx = -GROUND_HALF; bx < GROUND_HALF; bx += block) {
    for (let bd = -GROUND_HALF; bd < GROUND_HALF; bd += block) {
      // The club's own land: the range, the clubhouse and the field behind them.
      if (bx >= -200 && bx < 200 && bd >= -200 && bd < 200) continue;
      const strips = rand() < 0.4 ? 3 : 1;
      for (let k = 0; k < strips; k++) {
        ctx.fillStyle = land.fields[Math.floor(rand() * land.fields.length)]!;
        const w = block / strips;
        ctx.fillRect(px(bx + k * w), py(bd + block), (w / (GROUND_HALF * 2)) * size + 0.5, (block / (GROUND_HALF * 2)) * size);
      }
    }
  }
  // Blotches of lighter and darker, so the colour isn't flat and the grass photo's repeats don't line up.
  for (let i = 0; i < 2200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 4 + rand() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = rand() < 0.5;
    g.addColorStop(0, light ? 'rgba(255,248,225,0.10)' : 'rgba(60,45,25,0.10)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Grid roads: one across, out past the power line, and one each side.
  ctx.fillStyle = land.road;
  ctx.fillRect(0, py(366), size, 6);
  ctx.fillRect(px(-206), 0, 5, size);
  ctx.fillRect(px(206), 0, 5, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  lands.set(key, tex);
  return tex;
}

/** How many grass photos fit across the ground. */
const TILES = (GROUND_HALF * 2) / GROUND_TILE;

/**
 * The ground's look: the grass photo tiled small, tinted by the land
 * picture at its own, much bigger scale. Before the photo loads (or
 * without it) it's the plain prairie colour; make it again once the photo
 * has loaded.
 */
export function groundMaterial(land: Land, surface: Photo = 'range-grass'): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  material.name = 'ground';
  const grass = photo(surface);
  if (!grass) {
    material.color.set(land.prairie);
    return material;
  }
  const big = landMap(land);
  material.map = grass;
  material.bumpMap = grass;
  material.bumpScale = surface === 'range-snow' ? 0.15 : 0.12;
  material.color.setScalar(2);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.landMap = { value: big };
    shader.uniforms.tiles = { value: TILES };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float tiles;\nvarying vec2 vLandUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLandUv = uv / tiles;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D landMap;\nvarying vec2 vLandUv;')
      .replace(
        '#include <map_fragment>',
        // The photo, sampled twice at scales that don't line up and blended,
        // so its repeats don't show; then tinted by the land picture.
        `vec4 grassA = texture2D(map, vMapUv);
        vec4 grassB = texture2D(map, vMapUv * 0.37 + vec2(0.31, 0.17));
        diffuseColor *= mix(grassA, grassB, 0.4) * texture2D(landMap, vLandUv);`,
      );
  };
  material.customProgramCacheKey = () => 'scenery-ground';
  return material;
}

/** The ground's shape: 1.6 km square, flat, the bench at its middle, one texture repeat per grass photo. */
export function groundMesh(material: THREE.Material): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(GROUND_HALF * 2, GROUND_HALF * 2);
  const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * TILES, uv.getY(i) * TILES);
  const ground = new THREE.Mesh(geo, material);
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'ground';
  ground.receiveShadow = true;
  return ground;
}

// ---------------------------------------------------------------- grass tufts

/** One clump of blades, about 30 cm tall: thin triangles leaning out, dark at the root and pale at the tip. */
function tuftGeometry(): THREE.BufferGeometry {
  const rand = numbers(91);
  const blades = 9;
  const pos: number[] = [];
  const col: number[] = [];
  const norm: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rand() * 0.6;
    const lean = 0.2 + rand() * 0.45;
    const h = 0.1 + rand() * 0.12;
    const w = 0.01 + rand() * 0.01;
    const r0 = rand() * 0.03;
    const bx = Math.cos(a) * r0;
    const bz = Math.sin(a) * r0;
    // Across the blade, at right angles to where it leans.
    const cx = -Math.sin(a) * w;
    const cz = Math.cos(a) * w;
    const tx = bx + Math.cos(a) * lean * h;
    const tz = bz + Math.sin(a) * lean * h;
    pos.push(bx - cx, 0, bz - cz, bx + cx, 0, bz + cz, tx, h, tz);
    // Blades take their light from the sky above, so they shade like the ground.
    for (let k = 0; k < 3; k++) norm.push(Math.cos(a) * 0.3, 0.95, Math.sin(a) * 0.3);
    col.push(0.7, 0.7, 0.68, 0.7, 0.7, 0.68, 1.1, 1.1, 1.05);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(norm, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** Where tufts may grow: x from, x to, z from, z to (three.js: downrange is -z), how many, how big. */
type Patch = readonly [number, number, number, number, number, number];

/**
 * The grass around the range. Kept off the concrete pad, the mown lane's
 * middle and the paths; thickest along the lane's edges and around the
 * shelter, where the mower can't reach.
 */
const PATCHES: readonly Patch[] = [
  [-20, -4.8, -6, 12, 850, 0.9],
  [4.8, 20, -6, 12, 850, 0.9],
  [-4.8, 4.8, 3.4, 12, 350, 0.9],
  [12.4, 15.6, -110, -6, 900, 1],
  [-15.6, -12.4, -110, -6, 900, 1],
  [-13, -9, -45, -3.5, 180, 0.7],
  [9, 13, -45, -3.5, 180, 0.7],
  [-6.5, 6.5, -56, -51.5, 150, 0.9],
];

/** Keeps tufts off things that stand on the ground. */
function bare(x: number, z: number): boolean {
  if (Math.abs(x) < 0.7 && z < -2.6 && z > -46) return true; // the trodden path to the frames
  if (x > 9.5 && x < 19.5 && z > 7 && z < 14.5) return true; // the clubhouse
  if (x > 7 && x < 11 && z > 6 && z < 9.6) return true; // its picnic table
  return false;
}

/**
 * The grass tufts, all in one mesh. `colours` are the grass's own
 * shades, picked per tuft. Seeded, so they grow in the same places every
 * time.
 */
export function grassTufts(colours: readonly string[]): THREE.InstancedMesh {
  const rand = numbers(4207);
  const count = PATCHES.reduce((n, p) => n + p[4], 0);
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: THREE.DoubleSide });
  material.name = 'grass';
  const mesh = new THREE.InstancedMesh(tuftGeometry(), material, count);
  mesh.name = 'grass';
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  const up = new THREE.Vector3(0, 1, 0);
  const shades = colours.map((h) => new THREE.Color(h));
  let i = 0;
  for (const [x0, x1, z0, z1, n, size] of PATCHES) {
    for (let k = 0; k < n; k++) {
      const x = x0 + rand() * (x1 - x0);
      const z = z0 + rand() * (z1 - z0);
      const k2 = size * (0.6 + rand() * 0.8);
      if (bare(x, z)) {
        // Still uses its slot, shrunk to nothing, so the count stays fixed.
        m.makeScale(0, 0, 0);
      } else {
        q.setFromAxisAngle(up, rand() * Math.PI * 2);
        s.set(k2, k2 * (0.7 + rand() * 0.6), k2);
        p.set(x, 0, z);
        m.compose(p, q, s);
      }
      mesh.setMatrixAt(i, m);
      c.copy(shades[Math.floor(rand() * shades.length)]!).multiplyScalar(0.85 + rand() * 0.3);
      mesh.setColorAt(i, c);
      i++;
    }
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  return mesh;
}
