// The Range screen's 3D scene: the rifle on the shooting bench under the
// firing-line roof, the proof wall beside it, paper targets at 50 m, steel
// plates (plain circles, squares and diamonds) further out, and the berm,
// all under a big prairie sky.
//
// The range itself (shelter, bench, proof wall, frames, steel, berms,
// flags, and the farmland beyond) is modelled in Blender
// (tools/blender/range.py, loaded by kit.ts). Until it loads, or if it
// can't, simple code-made boxes stand in. The sky (a colour gradient on a
// dome), the clouds (squashed balls), the ground and the target cards
// (drawn on a small canvas) are always made here in code.
//
// The scene is still: it draws once, and again only when the rifle or the
// screen size changes, so it costs nothing while you read. That also
// makes the sun's shadows cheap: they're worked out once per drawing.

import * as THREE from 'three';
import type { Build } from '../sim/rifle';
import { loadKit, RANGE, RIFLE_PARTS, type Kit } from './kit';
import { buildRifleModel, disposeModel } from './rifle-model';
import { createStage, readPalette } from './stage';

const SKY_TOP = '#5d86b8';
const SKY_HORIZON = '#efe3c4';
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

/** The sky: a dome shaded from pale haze at the horizon to blue overhead. */
function sky(): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY_TOP) },
      horizon: { value: new THREE.Color(SKY_HORIZON) },
    },
    vertexShader: `
      varying float vHeight;
      void main() {
        vHeight = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 horizon;
      varying float vHeight;
      void main() {
        float t = pow(clamp(vHeight, 0.0, 1.0), 0.35);
        gl_FragColor = vec4(mix(horizon, top, t), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  return new THREE.Mesh(geo, material);
}

/** A few flat-bottomed fair-weather clouds, always in the same places. */
function clouds(): THREE.Group {
  const g = new THREE.Group();
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, emissive: 0xfff8ea, emissiveIntensity: 0.55, fog: false });
  // [x, y, z, size]
  const spots: [number, number, number, number][] = [
    [-160, 90, -420, 30],
    [40, 120, -520, 38],
    [220, 80, -380, 26],
    [-320, 110, -300, 34],
    [330, 140, -560, 44],
  ];
  for (const [x, y, z, s] of spots) {
    for (const [dx, dy, k] of [[0, 0, 1], [s * 0.9, -s * 0.15, 0.75], [-s * 0.85, -s * 0.2, 0.7], [s * 0.3, s * 0.35, 0.65]] as const) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(s * k, 14, 10), white);
      puff.scale.y = 0.55;
      puff.position.set(x + dx, y + dy, z);
      g.add(puff);
    }
  }
  return g;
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
 */
function blenderRange(kit: Kit): { group: THREE.Group; sandbag: THREE.Object3D | null } {
  const group = new THREE.Group();
  group.name = 'range';
  let sandbag: THREE.Object3D | null = null;
  for (const [name, src] of kit) {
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
        obj.material = material.clone();
      }
      const near = new THREE.Box3().setFromObject(obj).distanceToPoint(new THREE.Vector3()) < SHADOW_REACH;
      // The roof would put the whole bench in shade, so it lets the sun through.
      obj.castShadow = near && name !== 'shelter';
      obj.receiveShadow = near || name === 'berms' || name === 'lane';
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
 * shadows around the firing line) and the range itself. Code-made boxes
 * stand in until the Blender range loads; then it swaps in and `redraw`
 * is called. Match day (match-scene.ts) uses this too.
 */
export function addRangeBackdrop(scene: THREE.Scene, redraw: () => void): void {
  scene.fog = new THREE.Fog(new THREE.Color(SKY_HORIZON), 60, 700);

  scene.add(new THREE.HemisphereLight(0xfff6e2, 0x7a6448, 1.9));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.2);
  sun.name = 'sun';
  sun.position.set(-30, 50, 20);
  // Shadows only around the firing line, where you can see them.
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -6;
  sun.shadow.camera.right = 6;
  sun.shadow.camera.top = 6;
  sun.shadow.camera.bottom = -6;
  sun.shadow.camera.near = 30;
  sun.shadow.camera.far = 90;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);

  scene.add(sky());
  scene.add(clouds());

  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), mat(GROUND, 1));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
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
  scene.add(standIn);

  void loadKit(RANGE).then((rangeKit) => {
    if (!rangeKit) return;
    scene.remove(standIn);
    disposeModel(standIn);
    scene.add(blenderRange(rangeKit).group);
    redraw();
  });
}

export function mountRangeScene(container: HTMLElement, build: Build): RangeScene {
  const stage = createStage(container, { aspect: 16 / 10, fov: 42, alpha: false, shadows: true });
  const { scene, camera } = stage;
  let sandbag: THREE.Object3D | null = null;

  // Standing just behind the bench, a little to the right, looking over
  // the rifle downrange.
  camera.position.set(0.6, 1.3, 1.45);
  camera.lookAt(-0.15, 0.92, -6);

  let model: THREE.Group | null = null;
  let current = build;
  let kit: Kit | null = null;
  const show = (b: Build): void => {
    current = b;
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

  addRangeBackdrop(scene, () => {
    if (!stage.alive()) return;
    sandbag = scene.getObjectByName('sandbag-front') ?? null;
    show(current);
  });
  show(build);

  void loadKit(RIFLE_PARTS).then((rifleKit) => {
    if (!rifleKit || !stage.alive()) return;
    kit = rifleKit;
    show(current);
  });
  return { show };
}
