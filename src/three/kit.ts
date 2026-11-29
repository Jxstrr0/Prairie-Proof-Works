// Loads the models made in Blender (tools/blender/): the rifle parts kit,
// the range, the other clubs' landmarks, the winter venue and match day's
// people. Each is one .glb file in public/assets/models/, squeezed small
// with meshopt compression. They load once and are shared by every
// 3D view after that.
//
// If a file can't load (no signal on the very first visit, say), the
// promise gives null and the views carry on with the shapes built in code.

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { loadCloth } from './people';
import { loadScenery } from './scenery';
import { loadSurfaces } from './surfaces';

/** A loaded file's top-level pieces, by name (for example "stock-walnut"). */
export type Kit = Map<string, THREE.Object3D>;

export const RIFLE_PARTS = 'rifle-parts.glb';
export const RANGE = 'range.glb';
export const WINTER = 'winter.glb';
export const PEOPLE = 'people.glb';

/** Reads a .glb file that's already in memory. */
export function parseKit(data: ArrayBuffer): Promise<Kit> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return new Promise((resolve, reject) => {
    loader.parse(
      data,
      '',
      (gltf) => {
        const kit: Kit = new Map();
        gltf.scene.updateMatrixWorld(true);
        for (const child of gltf.scene.children) kit.set(child.name, child);
        resolve(kit);
      },
      reject,
    );
  });
}

const loads = new Map<string, Promise<Kit | null>>();

/** Loads a model file once; later calls share the same answer. */
export function loadKit(file: string): Promise<Kit | null> {
  let load = loads.get(file);
  if (!load) {
    // Relative to the page, like every other link in the game.
    load = fetch(`./assets/models/${file}`)
      .then((r) => {
        if (!r.ok) throw new Error(`${file}: ${r.status}`);
        return r.arrayBuffer();
      })
      .then(parseKit)
      // The rifle's wood photos come with its parts, so a rifle is drawn once, finished.
      .then((kit) => (file === RIFLE_PARTS ? loadSurfaces().then(() => kit) : kit))
      // The same for the people's fabric photos.
      .then((kit) => (file === PEOPLE ? loadCloth().then(() => kit) : kit))
      // And the venues' timber, concrete, hessian, grass and snow photos.
      // (and the other clubs' own pieces, club-*.glb, use the same photos).
      .then((kit) => (file === RANGE || file === WINTER || file.startsWith('club-') ? loadScenery().then(() => kit) : kit))
      .catch(() => null);
    loads.set(file, load);
  }
  return load;
}

/**
 * Copies one named piece out of a kit as plain meshes, with its position
 * baked into the shape and the numbers unpacked to ordinary floats, so the
 * caller can move, stretch and later free it without touching the kit.
 * Each mesh keeps its Blender material's name in `material.name`.
 */
export function copyPiece(kit: Kit, name: string): THREE.Mesh[] {
  const src = kit.get(name);
  if (!src) return [];
  const out: THREE.Mesh[] = [];
  src.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const geo = unpack(obj.geometry as THREE.BufferGeometry);
    geo.applyMatrix4(obj.matrixWorld);
    out.push(new THREE.Mesh(geo, obj.material as THREE.Material));
  });
  return out;
}

/** A copy of a geometry with plain float numbers (the file stores them packed). */
function unpack(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  if (src.index) geo.setIndex(src.index.clone());
  for (const name of ['position', 'normal', 'uv', 'color']) {
    const attr = src.getAttribute(name) as THREE.BufferAttribute | THREE.InterleavedBufferAttribute | undefined;
    if (!attr) continue;
    const size = name === 'color' ? Math.min(attr.itemSize, 3) : attr.itemSize;
    const arr = new Float32Array(attr.count * size);
    const getters = [attr.getX, attr.getY, attr.getZ, attr.getW];
    for (let i = 0; i < attr.count; i++) {
      for (let k = 0; k < size; k++) arr[i * size + k] = getters[k]!.call(attr, i);
    }
    geo.setAttribute(name, new THREE.BufferAttribute(arr, size));
  }
  return geo;
}
