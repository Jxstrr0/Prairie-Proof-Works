// "Look closer": the rifle on its own, big, in a photo studio, to turn
// round and zoom right in on (the checkering, the bolt, the turret marks).
// Drag to turn it, pinch (or scroll) to zoom towards where you point, and
// slide with two fingers (or right-drag). Arrow keys turn it, + and - zoom.
//
// It only draws when something moves, so it costs nothing while you look.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { Build } from '../sim/rifle';
import { loadKit, RIFLE_PARTS, type Kit } from './kit';
import { buildRifleModel, DEFAULT_PALETTE, disposeModel } from './rifle-model';
import { createStage, reducedMotion } from './stage';

export interface Inspect {
  dispose(): void;
}

/** The studio's backdrop: a soft grey sweep, lighter in the middle. Fixed colours: it's a photo, the same in both themes. */
function backdrop(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, '#2b2830');
  g.addColorStop(0.55, '#57535a');
  g.addColorStop(1, '#3a363d');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountInspect(container: HTMLElement, build: Build): Inspect {
  const aspect = Math.max(0.5, Math.min(2.4, container.clientWidth / Math.max(1, container.clientHeight)));
  const stage = createStage(container, { aspect, fov: 30, alpha: false, studio: true, shadows: true });
  const { scene, camera, canvas } = stage;
  const sky = backdrop();
  if (sky) scene.background = sky;

  // Light: a soft key from above front, a fill from the left, and a rim behind.
  scene.add(new THREE.HemisphereLight(0xfff6e8, 0x3a3530, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(0.6, 2.2, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  const box = key.shadow.camera;
  box.left = -0.9;
  box.right = 0.9;
  box.top = 0.5;
  box.bottom = -0.5;
  box.near = 0.5;
  box.far = 4;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 1.2);
  rim.position.set(-1.5, 0.8, -1.8);
  scene.add(rim);

  // A floor that only shows the rifle's shadow.
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.ShadowMaterial({ opacity: 0.35 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  const still = reducedMotion();
  camera.position.set(0.12, 0.22, 1.35);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 0, 0);
  controls.enableDamping = !still;
  controls.dampingFactor = 0.12;
  controls.minDistance = 0.1;
  controls.maxDistance = 4;
  controls.zoomToCursor = true;
  controls.update();

  // ---- Drawing: only while something moves ----
  let running = false;
  const frame = (): void => {
    if (!stage.alive()) {
      running = false;
      return;
    }
    const moving = controls.update();
    stage.render();
    if (moving) requestAnimationFrame(frame);
    else running = false;
  };
  const wake = (): void => {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  };
  controls.addEventListener('change', wake);

  // ---- Keys: arrows turn it, + and - zoom ----
  const onKey = (e: KeyboardEvent): void => {
    const offset = camera.position.clone().sub(controls.target);
    const turn = (angle: number): void => {
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
    };
    if (e.key === 'ArrowLeft') turn(-0.2);
    else if (e.key === 'ArrowRight') turn(0.2);
    else if (e.key === '+' || e.key === '=') offset.multiplyScalar(0.85);
    else if (e.key === '-' || e.key === '_') offset.multiplyScalar(1 / 0.85);
    else return;
    e.preventDefault();
    const len = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length()));
    camera.position.copy(controls.target).add(offset.setLength(len));
    controls.update();
    wake();
  };
  container.addEventListener('keydown', onKey);

  // ---- The rifle ----
  let model: THREE.Group | null = null;
  let first = true;
  const show = (kit: Kit | null): void => {
    if (model) {
      scene.remove(model);
      disposeModel(model);
    }
    // The light theme's colours always: the studio is a photo, the same in both themes.
    model = buildRifleModel(build, DEFAULT_PALETTE, kit);
    model.traverse((o) => {
      if (o instanceof THREE.Mesh) o.castShadow = true;
    });
    // On a tall phone screen the rifle lies corner to corner, muzzle up, like a magazine photo.
    if (aspect < 1) model.rotation.z = Math.atan(1 / aspect) * 0.62;
    scene.add(model);
    // The floor sits a hand's width under the lowest point (a bipod's feet, or the butt).
    const bounds = new THREE.Box3().setFromObject(model);
    floor.position.y = bounds.min.y - 0.06;
    if (first) {
      // Start far enough back to see it all.
      first = false;
      const size = bounds.getSize(new THREE.Vector3());
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const dist = Math.max(size.x / 2 / (tan * camera.aspect), size.y / 2 / tan) * 1.1 + size.z * 0.3;
      camera.position.copy(new THREE.Vector3(0.09, 0.16, 1).setLength(Math.min(controls.maxDistance, dist)));
      controls.update();
    }
    stage.render();
  };
  show(null);
  void loadKit(RIFLE_PARTS).then((kit) => {
    if (kit && stage.alive()) show(kit);
  });

  return {
    dispose: () => {
      container.removeEventListener('keydown', onKey);
      controls.dispose();
      stage.dispose();
      sky?.dispose();
    },
  };
}
