// The Snowfence Nordic Centre in 3D: the winter venue for the Snowfence
// Biathlon and the season-ending championship. Shooting mats on a snowy
// firing line, five-plate target boards at 50 m, snow fences, the ski
// trail and penalty loop, the timing hut, a stand, floodlights and spruce
// woods.
//
// The venue itself is modelled in Blender (tools/blender/winter.py, loaded
// by kit.ts as winter.glb), with photos of timber and wind-packed snow laid
// on it (scenery.ts). The sky and clouds (sky.ts), the snow underfoot and
// the light are made in code. In the dark theme it's an evening race: a
// dusk sky and the floodlights on.
//
// Two ways in:
//   addWinterBackdrop(scene, redraw): everything but a rifle, for any view
//     that draws its own things on top (match day). Same axes as the range:
//     the firing line at the origin, downrange is -z, the ground at y = 0.
//     The target boards are one piece named "targets", so a view can hide
//     them and draw its own.
//   mountWinterScene(container, build): the Calendar's venue preview, with
//     your rifle lying on the middle mat. It draws once, like the range.

import * as THREE from 'three';
import type { Build } from '../sim/rifle';
import { loadKit, RIFLE_PARTS, WINTER, type Kit } from './kit';
import { buildRifleModel, disposeModel } from './rifle-model';
import { dressScenery, groundMaterial, groundMesh, type Land } from './scenery';
import { cloudLayer, skyDome, skyEnvironment, type SkyLook } from './sky';
import { createStage, readPalette } from './stage';

/** Day (light theme) and evening (dark theme) looks: sky, fog and light. */
interface WinterLook {
  sky: SkyLook;
  fog: string;
  hemiSky: string;
  hemiGround: string;
  hemi: number;
  sun: string;
  sunPower: number;
  reflect: number;
  exposure: number;
  /** How brightly the floodlights glow (0: off). */
  lamps: number;
}

const LOOKS: Record<'day' | 'evening', WinterLook> = {
  day: {
    sky: {
      top: '#557cb0',
      middle: '#9fb8d6',
      horizon: '#e6ebf0',
      // A low winter sun from the left, behind the shooters.
      sun: [-0.62, 0.42, 0.66],
      glow: '#fff3df',
      cloudLight: '#ffffff',
      cloudShade: '#b7c2d2',
    },
    fog: '#dfe5eb',
    hemiSky: '#e6eef8',
    hemiGround: '#b4bfcc',
    hemi: 1.3,
    sun: '#fff2e0',
    sunPower: 2.2,
    reflect: 0.6,
    exposure: 1.2,
    lamps: 0,
  },
  evening: {
    sky: {
      top: '#141d38',
      middle: '#454a74',
      horizon: '#d48c77',
      // The last of the sun, low on the right beyond the woods.
      sun: [0.7, 0.05, -0.72],
      glow: '#ff9d76',
      cloudLight: '#e9a58e',
      cloudShade: '#4d4a6c',
    },
    fog: '#6d6f80',
    hemiSky: '#8e9cc8',
    hemiGround: '#4c536a',
    hemi: 0.95,
    sun: '#ffb98f',
    sunPower: 0.9,
    reflect: 0.5,
    exposure: 1.05,
    lamps: 2.2,
  },
};

/** The snow underfoot: plain snow all round, a little bluer or whiter in drifts, and the ploughed grid roads. */
const SNOWFIELD: Land = {
  prairie: '#f3f6f9',
  fields: ['#f2f5f8', '#ebf0f5', '#f6f7f9', '#eef2f6'],
  road: '#d9dee5',
};

function currentLook(): WinterLook {
  return document.documentElement.dataset.theme === 'dark' ? LOOKS.evening : LOOKS.day;
}

/** The Blender venue, copied so freeing a scene never touches the loaded file. Lamps glow in the evening. */
function venue(kit: Kit, look: WinterLook): THREE.Group {
  const group = new THREE.Group();
  group.name = 'winter-venue';
  for (const [name, src] of kit) {
    const piece = src.clone(true);
    piece.name = name;
    piece.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      obj.geometry = obj.geometry.clone();
      const material = (obj.material as THREE.MeshStandardMaterial).clone();
      if (material.name === 'lamp' && look.lamps > 0) {
        material.emissive = new THREE.Color(0xfff1cc);
        material.emissiveIntensity = look.lamps;
      }
      obj.material = material;
      dressScenery(obj, material);
      // The firing line and its rails cast shadows on the snow; everything near catches them.
      const near = new THREE.Box3().setFromObject(obj).distanceToPoint(new THREE.Vector3()) < 14;
      obj.castShadow = near && name !== 'backstop';
      obj.receiveShadow = near || name === 'backstop' || name === 'trail';
    });
    group.add(piece);
  }
  return group;
}

/**
 * Adds the winter venue to a scene: sky, fog, light, the snow underfoot,
 * and (once winter.glb has loaded) the Blender venue. `redraw` is called
 * when the venue arrives, so a still view can draw itself again. No rifle,
 * no camera: the caller places those. Given the renderer, the sky also
 * becomes the reflections, with film-like contrast.
 */
export function addWinterBackdrop(scene: THREE.Scene, redraw: () => void, renderer?: THREE.WebGLRenderer): void {
  const look = currentLook();
  scene.fog = new THREE.Fog(new THREE.Color(look.fog), 40, 520);
  if (renderer) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = look.exposure;
    scene.environment = skyEnvironment(renderer, look.sky, SNOWFIELD.prairie);
    scene.environmentIntensity = look.reflect;
  }
  scene.add(new THREE.HemisphereLight(new THREE.Color(look.hemiSky), new THREE.Color(look.hemiGround), look.hemi));
  const sun = new THREE.DirectionalLight(new THREE.Color(look.sun), look.sunPower);
  sun.name = 'sun';
  sun.position.set(...look.sky.sun).normalize().multiplyScalar(60);
  // Soft shadows around the firing line only.
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 8, bottom: -8, near: 20, far: 110 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 3;
  scene.add(sun);
  if (look.lamps > 0) {
    // The floodlights: a soft wash over the firing line and the targets.
    const flood = new THREE.DirectionalLight(0xfff1cc, 1.1);
    flood.position.set(0, 14, 10);
    flood.target.position.set(0, 0, -30);
    scene.add(flood, flood.target);
  }
  scene.add(skyDome(look.sky));
  scene.add(cloudLayer(look.sky));
  let ground = groundMesh(groundMaterial(SNOWFIELD, 'range-snow'));
  ground.name = 'snow';
  scene.add(ground);

  void loadKit(WINTER).then((kit) => {
    if (!kit) return;
    // The snow photo came with the venue: the ground gets it now.
    scene.remove(ground);
    disposeModel(ground);
    ground = groundMesh(groundMaterial(SNOWFIELD, 'range-snow'));
    ground.name = 'snow';
    scene.add(ground);
    scene.add(venue(kit, look));
    redraw();
  });
}

export interface WinterScene {
  show(build: Build): void;
}

/** The middle mat's top, where the rifle lies (lane 4, at x = 0). */
const MAT_TOP = 0.13;

/** How high the rifle sits above the mat: on its bipod or rest, or lying on the fore-end. */
function lieHeight(b: Build): number {
  if (b.parts.support === 'support-bipod' || b.parts.support === 'support-front-rest') return 0.15;
  return 0.1;
}

export function mountWinterScene(container: HTMLElement, build: Build): WinterScene {
  const stage = createStage(container, { aspect: 16 / 10, fov: 44, alpha: false, shadows: true });
  const { scene, camera } = stage;
  addWinterBackdrop(
    scene,
    () => {
      if (stage.alive()) stage.render();
    },
    stage.renderer,
  );

  // From the top of the stand, behind and to the right of the middle mat:
  // the lanes, the target boards, the fences and the woods beyond.
  camera.position.set(3.2, 3.4, 6.5);
  camera.lookAt(-1.2, 0.2, -22);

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
    // Muzzle downrange, lying on the mat.
    model.rotation.y = Math.PI / 2;
    model.position.set(0, MAT_TOP + lieHeight(b), 0.15);
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh) obj.castShadow = true;
    });
    scene.add(model);
    stage.render();
  };
  show(build);

  void loadKit(RIFLE_PARTS).then((rifleKit) => {
    if (!rifleKit || !stage.alive()) return;
    kit = rifleKit;
    show(current);
  });
  return { show };
}
