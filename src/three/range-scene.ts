// The Range screen's 3D scene: the rifle on the shooting bench under the
// firing-line roof, the proof wall beside it, paper targets at 50 m, steel
// plates (plain circles, squares and diamonds) further out, and the berm,
// all under a big prairie sky.
//
// The range itself (shelter, bench, proof wall, frames, steel, berms,
// flags, the clubhouse, and the farmland and shelterbelts beyond) is
// modelled in Blender (tools/blender/range.py, loaded by kit.ts), with
// photos of timber, concrete, hessian and grass laid on it (scenery.ts).
// Until it loads, or if it can't, simple code-made boxes stand in. The sky
// and clouds (sky.ts), the ground with its fields, the grass tufts and the
// target cards (drawn on a small canvas) are always made in code.
//
// In the light theme it's a summer afternoon; in the dark theme, a summer
// evening with the sun going down beyond the steel.
//
// The same range stands in for all four summer clubs: Sightline (the home
// club, and the Range screen) as it is, and the others with their own
// landmarks and colours (src/data/clubs.ts).
//
// The scene is still: it draws once, and again only when the rifle or the
// screen size changes, so it costs nothing while you read. That also
// makes the sun's shadows cheap: they're worked out once per drawing.

import * as THREE from 'three';
import type { Build } from '../sim/rifle';
import { CLUBS, type Club, type ClubId } from '../data/clubs';
import { loadKit, RANGE, RIFLE_PARTS, type Kit } from './kit';
import { buildRifleModel, disposeModel } from './rifle-model';
import { dressScenery, grassTufts, groundMaterial, groundMesh, type Land } from './scenery';
import { cloudLayer, skyDome, skyEnvironment, type SkyLook } from './sky';
import { createStage, readPalette } from './stage';

/** A summer afternoon (light theme) and a summer evening (dark theme): sky, haze, light. */
interface RangeLook {
  sky: SkyLook;
  fog: string;
  /** Fog starts and ends (m): the haze over the far fields. */
  fogNear: number;
  fogFar: number;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunPower: number;
  /** How strongly shiny things reflect the sky. */
  reflect: number;
  exposure: number;
}

const LOOKS: Record<'day' | 'evening', RangeLook> = {
  day: {
    sky: {
      top: '#3f6ca4',
      middle: '#86a8cc',
      horizon: '#e4e2d6',
      sun: [-0.62, 0.62, 0.35],
      glow: '#fff1d2',
      cloudLight: '#ffffff',
      cloudShade: '#aab6c8',
    },
    fog: '#d9dbd2',
    fogNear: 40,
    fogFar: 620,
    hemiSky: '#dfe9f5',
    hemiGround: '#8c7650',
    hemi: 1.15,
    sun: '#fff0d8',
    sunPower: 2.3,
    reflect: 0.6,
    exposure: 0.95,
  },
  evening: {
    sky: {
      top: '#243063',
      middle: '#7a6b98',
      horizon: '#f3a76c',
      // Low in the west, ahead and to the left: long shadows back towards the bench.
      sun: [-0.62, 0.1, -0.78],
      glow: '#ffb36b',
      cloudLight: '#ffcf9e',
      cloudShade: '#8a6f8f',
    },
    fog: '#c99a83',
    fogNear: 35,
    fogFar: 560,
    hemiSky: '#bcaab4',
    hemiGround: '#6e5440',
    hemi: 1.25,
    sun: '#ffb47a',
    sunPower: 2.4,
    reflect: 0.7,
    exposure: 1.1,
  },
};

function currentLook(): RangeLook {
  return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark' ? LOOKS.evening : LOOKS.day;
}

/** The land around the range: the club's prairie and the fields beyond. */
const LAND: Land = {
  prairie: '#c2a86f',
  fields: ['#d6c07f', '#cdb36e', '#e2c13f', '#958c52', '#9c7c57', '#bba35d', '#d9c58a'],
  road: '#cdbf9f',
};

/** The grass tufts' own shades. */
const GRASS = ['#a99258', '#bca76a', '#8f8a52', '#c8b276', '#9c8a55'];

const GROUND = '#c8ad74';
const LANE = '#d9c48e';
const BERM = '#a68a62';
const CONCRETE = '#a9a59b';
const TIMBER = '#7b5a3a';
const ROOF = '#5b5f63';
const STEEL = '#e9e6dc';

export interface RangeScene {
  show(build: Build): void;
}

const mat = (colour: string, roughness = 0.9): THREE.MeshStandardMaterial =>
  new THREE.MeshStandardMaterial({ color: new THREE.Color(colour), roughness, metalness: 0 });

function addBox(parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], material: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
  mesh.position.set(...at);
  parent.add(mesh);
  return mesh;
}

/** A paper target card: black rings on manila, drawn on a small canvas. */
function cardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#efe3c4';
    ctx.fillRect(0, 0, 128, 128);
    const rings = [56, 46, 36, 26, 16, 7];
    rings.forEach((r, i) => {
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.fillStyle = i >= 3 ? '#1b1a17' : '#efe3c4';
      ctx.fill();
      ctx.strokeStyle = i >= 3 ? '#efe3c4' : '#1b1a17';
      ctx.lineWidth = 2;
      ctx.stroke();
    });
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cardMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map: cardTexture(), roughness: 1 });
}

function targets(): THREE.Group {
  const g = new THREE.Group();
  const timber = mat(TIMBER);
  const card = cardMaterial();
  // Paper at 50 m: three frames on posts, side by side.
  for (const x of [-3, 0, 3]) {
    addBox(g, [1.5, 1.5, 0.04], [x, 1.6, -50], card);
    addBox(g, [0.08, 1.6, 0.08], [x - 0.8, 0.8, -50], timber);
    addBox(g, [0.08, 1.6, 0.08], [x + 0.8, 0.8, -50], timber);
  }
  // Steel plates further out: plain shapes only (circle, square, diamond).
  const steel = mat(STEEL, 0.6);
  const plates: [number, number, 'circle' | 'square' | 'diamond'][] = [
    [-8, -110, 'circle'],
    [-2, -115, 'square'],
    [5, -112, 'diamond'],
    [12, -118, 'circle'],
  ];
  for (const [x, z, kind] of plates) {
    let plate: THREE.Mesh;
    if (kind === 'circle') {
      plate = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.05, 24), steel);
      plate.rotation.x = Math.PI / 2;
    } else {
      plate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.05), steel);
      if (kind === 'diamond') plate.rotation.z = Math.PI / 4;
    }
    plate.position.set(x, 1.4, z);
    g.add(plate);
    addBox(g, [0.1, 0.8, 0.1], [x, 0.4, z], timber);
  }
  return g;
}

/** The firing line: a concrete pad, a timber roof on posts, the bench and the proof wall. */
function firingLine(): THREE.Group {
  const g = new THREE.Group();
  const concrete = mat(CONCRETE);
  const timber = mat(TIMBER);
  addBox(g, [8, 0.12, 5], [0, 0.06, 0.6], concrete);
  // Roof on four posts.
  for (const x of [-3.6, 3.6]) {
    for (const z of [-1.6, 2.6]) addBox(g, [0.16, 2.8, 0.16], [x, 1.5, z], timber);
  }
  addBox(g, [8, 0.12, 4.8], [0, 2.95, 0.5], mat(ROOF, 0.7));
  // The shooting bench: a thick top on four legs.
  addBox(g, [1.5, 0.08, 0.8], [0, 0.8, 0], timber);
  for (const x of [-0.65, 0.65]) {
    for (const z of [-0.32, 0.32]) addBox(g, [0.08, 0.76, 0.08], [x, 0.4, z], timber);
  }
  // A sandbag under the fore-end.
  const bag = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10), mat('#b49a6a'));
  bag.scale.set(1.3, 0.55, 1);
  bag.position.set(0, 0.88, -0.32);
  g.add(bag);
  // The proof wall: thick concrete to the right, where the proof bench fires from behind.
  addBox(g, [0.35, 2.4, 2.4], [3.1, 1.32, -0.9], concrete);
  return g;
}

/** How high the barrel sits above the ground: on a sandbag, or higher on a bipod or front rest. */
export function restHeight(b: Build): number {
  if (b.parts.support === 'support-bipod') return 0.99;
  if (b.parts.support === 'support-front-rest') return 0.97;
  return 0.94;
}

/** Near things cast and catch shadows; far things only catch them, or nothing. */
const SHADOW_REACH = 12;

/**
 * The Blender range, ready to add to the scene: the cards get the painted
 * rings, and the front sandbag is kept apart so it can hide under a bipod.
 * At another club, it leaves out the pieces that club doesn't have, repaints
 * a few, and adds the club's own landmarks (`own`).
 */
function blenderRange(kit: Kit, club: Club, own: Kit | null): { group: THREE.Group; sandbag: THREE.Object3D | null } {
  const group = new THREE.Group();
  group.name = 'range';
  let sandbag: THREE.Object3D | null = null;
  const pieces = [...kit].filter(([name]) => !club.hide.includes(name));
  if (own) pieces.push(...own);
  for (const [name, src] of pieces) {
    const piece = src.clone(true);
    piece.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      // Copies, so freeing this scene never touches the loaded file.
      obj.geometry = obj.geometry.clone();
      const material = obj.material as THREE.MeshStandardMaterial;
      if (material.name === 'card') {
        const card = cardMaterial();
        card.side = THREE.DoubleSide;
        obj.material = card;
        cardUVs(obj);
      } else {
        const copy = material.clone();
        const paint = club.paint[copy.name];
        if (paint) copy.color.set(paint);
        if (name === 'lane') copy.color.multiply(new THREE.Color(club.lane));
        obj.material = copy;
        dressScenery(obj, copy);
      }
      const near = new THREE.Box3().setFromObject(obj).distanceToPoint(new THREE.Vector3()) < SHADOW_REACH;
      // The roof would put the whole bench in shade, so it lets the sun through.
      obj.castShadow = near && name !== 'shelter';
      obj.receiveShadow = near || name === 'berms' || name === 'sideberms' || name === 'lane' || name === 'brickyard-pit';
    });
    if (name === 'sandbag-front') sandbag = piece;
    group.add(piece);
  }
  return { group, sandbag };
}

/** Texture positions for the three target cards (each 1.5 m square), worked out from where they stand. */
function cardUVs(mesh: THREE.Mesh): void {
  const geo = mesh.geometry;
  mesh.updateMatrix();
  geo.applyMatrix4(mesh.matrix);
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  const pos = geo.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    uv[i * 2] = (x - Math.round(x / 3) * 3 + 0.75) / 1.5;
    uv[i * 2 + 1] = (pos.getY(i) - 0.85) / 1.5;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/**
 * Everything around the rifle: the sky, clouds, ground, the sun (with
 * shadows around the firing line), the grass and the range itself.
 * Code-made boxes stand in until the Blender range loads; then it swaps in
 * and `redraw` is called. Match day (match-scene.ts) uses this too, at
 * whichever club the match is (`club`, the home club unless given). Given
 * the renderer, the sky also becomes the reflections, with film-like
 * contrast.
 */
export function addRangeBackdrop(scene: THREE.Scene, redraw: () => void, renderer?: THREE.WebGLRenderer, clubId: ClubId = 'sightline'): void {
  const look = currentLook();
  const club = CLUBS[clubId];
  const land: Land = { ...LAND, ...club.land };
  // Everything goes in one group, so a theme switch can swap the lot (relightRange).
  const backdrop = new THREE.Group();
  backdrop.name = 'backdrop';
  backdrop.userData.look = look;
  backdrop.userData.club = clubId;
  scene.add(backdrop);
  scene.fog = new THREE.Fog(new THREE.Color(look.fog), look.fogNear, look.fogFar);
  if (renderer) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = look.exposure;
    scene.environment?.dispose();
    scene.environment = skyEnvironment(renderer, look.sky, GROUND);
    scene.environmentIntensity = look.reflect;
  }

  backdrop.add(new THREE.HemisphereLight(new THREE.Color(look.hemiSky), new THREE.Color(look.hemiGround), look.hemi));
  const sun = new THREE.DirectionalLight(new THREE.Color(look.sun), look.sunPower);
  sun.name = 'sun';
  sun.position.set(...look.sky.sun).normalize().multiplyScalar(60);
  // Shadows only around the firing line, where you can see them.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 20, far: 110 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  backdrop.add(sun);

  backdrop.add(skyDome(look.sky));
  backdrop.add(cloudLayer(look.sky));

  let ground = groundMesh(groundMaterial(land));
  backdrop.add(ground);
  backdrop.add(grassTufts(GRASS));
  // Code-made stand-ins, until the Blender range arrives.
  const standIn = new THREE.Group();
  standIn.name = 'range-stand-in';
  const lane = new THREE.Mesh(new THREE.PlaneGeometry(26, 130), mat(LANE, 1));
  lane.rotation.x = -Math.PI / 2;
  lane.position.set(0, 0.01, -62);
  lane.receiveShadow = true;
  standIn.add(lane);
  addBox(standIn, [30, 4, 6], [0, 2, -58], mat(BERM));
  addBox(standIn, [60, 9, 10], [0, 4.5, -128], mat(BERM));
  standIn.add(firingLine());
  const plates = targets();
  plates.name = 'targets';
  standIn.add(plates);
  backdrop.add(standIn);

  // The club's own landmarks load alongside; if they can't, it's still a range.
  void Promise.all([loadKit(RANGE), club.file ? loadKit(club.file) : null]).then(([rangeKit, own]) => {
    if (!rangeKit || !backdrop.parent) return;
    backdrop.remove(standIn);
    disposeModel(standIn);
    // The grass photo came with the range: the ground gets it now.
    backdrop.remove(ground);
    disposeModel(ground);
    ground = groundMesh(groundMaterial(land));
    backdrop.add(ground);
    backdrop.add(blenderRange(rangeKit, club, own).group);
    redraw();
  });
}

/**
 * After a theme switch: if the range was set for the other theme, takes the
 * old scenery out and puts it back in the new light (afternoon or evening).
 * Returns true if it did.
 */
export function relightRange(scene: THREE.Scene, redraw: () => void, renderer: THREE.WebGLRenderer): boolean {
  const old = scene.getObjectByName('backdrop');
  if (!old || old.userData.look === currentLook()) return false;
  scene.remove(old);
  disposeModel(old);
  addRangeBackdrop(scene, redraw, renderer, old.userData.club as ClubId);
  return true;
}

/**
 * The rifle on the bench at a club: the Range screen (the home club), or
 * the Calendar's next-match card (`card`), whose camera stands where that
 * club's landmarks are in the picture.
 */
export function mountRangeScene(container: HTMLElement, build: Build, club: ClubId = 'sightline', card = false): RangeScene {
  const stage = createStage(container, { aspect: 16 / 10, fov: 42, alpha: false, shadows: true });
  const { scene, camera } = stage;
  let sandbag: THREE.Object3D | null = null;

  // Standing just behind the bench, a little to the right, looking over
  // the rifle downrange.
  camera.position.set(0.6, 1.3, 1.45);
  camera.lookAt(-0.15, 0.92, -6);
  if (card) {
    camera.position.set(...CLUBS[club].card.at);
    camera.lookAt(...CLUBS[club].card.look);
  }

  let model: THREE.Group | null = null;
  let current = build;
  let kit: Kit | null = null;
  const redraw = (): void => {
    if (!stage.alive()) return;
    sandbag = scene.getObjectByName('sandbag-front') ?? null;
    show(current);
  };
  const show = (b: Build): void => {
    current = b;
    // A theme switch also brings the afternoon or the evening.
    if (relightRange(scene, redraw, stage.renderer)) sandbag = scene.getObjectByName('sandbag-front') ?? null;
    if (model) {
      scene.remove(model);
      disposeModel(model);
    }
    model = buildRifleModel(b, readPalette(), kit);
    // Muzzle downrange (the model's +x turns to -z), resting on the bench.
    model.rotation.y = Math.PI / 2;
    model.position.set(0, restHeight(b), 0.05);
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.castShadow = true;
    });
    // A bipod or front rest stands on the bench by itself: no sandbag.
    if (sandbag) sandbag.visible = b.parts.support !== 'support-bipod' && b.parts.support !== 'support-front-rest';
    scene.add(model);
    stage.render();
  };

  addRangeBackdrop(scene, redraw, stage.renderer, club);
  show(build);

  void loadKit(RIFLE_PARTS).then((rifleKit) => {
    if (!rifleKit || !stage.alive()) return;
    kit = rifleKit;
    show(current);
  });
  return { show };
}
