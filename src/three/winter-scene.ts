// The Snowfence Nordic Centre in 3D: the winter venue for the Snowfence
// Biathlon and the season-ending championship. Shooting mats on a snowy
// firing line, five-plate target boards at 50 m, snow fences, the ski
// trail and penalty loop, the timing hut, a stand, floodlights and spruce
// woods.
//
// The venue itself is modelled in Blender (tools/blender/winter.py, loaded
// by kit.ts as winter.glb). The sky, the flat snow underfoot and the light
// are made here in code. In the dark theme it's an evening race: a dusk
// sky and the floodlights on.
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
import { createStage, readPalette } from './stage';

/** Day (light theme) and evening (dark theme) looks: sky, fog and light. */
const LOOKS = {
  day: { top: '#7f9cbd', horizon: '#e4e9ee', fog: '#dfe5eb', sky: 0xeef3fa, ground: 0xb9c3cf, hemi: 1.9, sun: 0xfff3e2, sunPower: 1.9, lamps: 0 },
  evening: { top: '#1d2a44', horizon: '#c98f7a', fog: '#6d6f80', sky: 0x9fb0d6, ground: 0x4c536a, hemi: 1.1, sun: 0xffc7a0, sunPower: 0.7, lamps: 2.2 },
} as const;

type Look = (typeof LOOKS)[keyof typeof LOOKS];

/** The snow underfoot. Not pure white, so the shading still shows. */
const SNOW = '#eef2f6';

function currentLook(): Look {
  return document.documentElement.dataset.theme === 'dark' ? LOOKS.evening : LOOKS.day;
}

/** The sky: a dome shaded from the horizon colour up to the top colour. */
function sky(look: Look): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 32, 16);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(look.top) },
      horizon: { value: new THREE.Color(look.horizon) },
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
        float t = pow(clamp(vHeight, 0.0, 1.0), 0.45);
        gl_FragColor = vec4(mix(horizon, top, t), 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(geo, material);
  dome.name = 'winter-sky';
  return dome;
}

/** The Blender venue, copied so freeing a scene never touches the loaded file. Lamps glow in the evening. */
function venue(kit: Kit, look: Look): THREE.Group {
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
    });
    group.add(piece);
  }
  return group;
}

/**
 * Adds the winter venue to a scene: sky, fog, light, the snow underfoot,
 * and (once winter.glb has loaded) the Blender venue. `redraw` is called
 * when the venue arrives, so a still view can draw itself again. No rifle,
 * no camera: the caller places those.
 */
export function addWinterBackdrop(scene: THREE.Scene, redraw: () => void): void {
  const look = currentLook();
  scene.fog = new THREE.Fog(new THREE.Color(look.fog), 50, 520);
  scene.add(new THREE.HemisphereLight(look.sky, look.ground, look.hemi));
  // A low winter sun from the left, behind the shooters.
  const sun = new THREE.DirectionalLight(look.sun, look.sunPower);
  sun.position.set(-50, 45, 40);
  scene.add(sun);
  if (look.lamps > 0) {
    // The floodlights: a soft wash over the firing line and the targets.
    const flood = new THREE.DirectionalLight(0xfff1cc, 0.9);
    flood.position.set(0, 14, 10);
    flood.target.position.set(0, 0, -30);
    scene.add(flood, flood.target);
  }
  scene.add(sky(look));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1600, 1600), new THREE.MeshStandardMaterial({ color: new THREE.Color(SNOW), roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.name = 'snow';
  scene.add(ground);

  void loadKit(WINTER).then((kit) => {
    if (!kit) return;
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
  const stage = createStage(container, { aspect: 16 / 10, fov: 44, alpha: false });
  const { scene, camera } = stage;
  addWinterBackdrop(scene, () => {
    if (stage.alive()) stage.render();
  });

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
