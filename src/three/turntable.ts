// The Build screen's turntable: the rifle slowly turning in 3D. Drag
// sideways (or use the arrow keys) to turn it yourself; it carries on
// turning a few seconds after you let go. With "reduce motion" on, it
// stays still until you turn it.

import * as THREE from 'three';
import type { Build } from '../sim/rifle';
import { loadKit, RIFLE_PARTS, type Kit } from './kit';
import { buildRifleModel, disposeModel } from './rifle-model';
import { createStage, readPalette, reducedMotion } from './stage';

/** Radians per second while it turns on its own. */
const SPIN = 0.45;
/** How long (ms) after a drag before it turns on its own again. */
const RESUME_MS = 3000;

export interface Turntable {
  /** Shows a different build (keeps the current angle). */
  show(build: Build): void;
}

export function mountTurntable(container: HTMLElement, build: Build): Turntable {
  const stage = createStage(container, { aspect: 2.1, fov: 32, alpha: true, reflections: true });
  const { scene, camera, canvas } = stage;
  camera.position.set(0, 0.28, 1.3);
  camera.lookAt(0, -0.02, 0);

  scene.add(new THREE.HemisphereLight(0xfff4dc, 0x5e5040, 1.8));
  const sun = new THREE.DirectionalLight(0xffffff, 2.4);
  sun.position.set(1.5, 2.5, 2.5);
  scene.add(sun);
  const rim = new THREE.DirectionalLight(0xffe2b0, 0.9);
  rim.position.set(-2, 1, -2);
  scene.add(rim);

  // The rifle sits on a pivot, tipped a touch towards the viewer.
  const pivot = new THREE.Group();
  pivot.rotation.x = 0.08;
  scene.add(pivot);
  let model: THREE.Group | null = null;
  let angle = 0.35;
  let current = build;
  // The Blender parts kit: code shapes show until it arrives, then it takes over.
  let kit: Kit | null = null;

  const show = (b: Build): void => {
    current = b;
    if (model) {
      pivot.remove(model);
      disposeModel(model);
    }
    model = buildRifleModel(b, readPalette(), kit);
    pivot.add(model);
    pivot.rotation.y = angle;
    stage.render();
  };

  // ---- Turning it ----
  const still = reducedMotion();
  let spinning = !still;
  let resumeTimer = 0;
  const holdStill = (): void => {
    spinning = false;
    window.clearTimeout(resumeTimer);
    if (!still) resumeTimer = window.setTimeout(() => {
      spinning = true;
      loop();
    }, RESUME_MS);
  };
  const turnBy = (radians: number): void => {
    angle += radians;
    pivot.rotation.y = angle;
    stage.render();
  };

  let dragX: number | null = null;
  canvas.addEventListener('pointerdown', (e) => {
    dragX = e.clientX;
    canvas.setPointerCapture(e.pointerId);
    holdStill();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (dragX === null) return;
    turnBy((e.clientX - dragX) * 0.012);
    dragX = e.clientX;
  });
  const endDrag = (): void => {
    dragX = null;
    holdStill();
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  container.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    turnBy(e.key === 'ArrowLeft' ? -0.2 : 0.2);
    holdStill();
  });

  // ---- The animation loop: only while it's spinning and on screen ----
  let onScreen = true;
  let running = false;
  let last = 0;
  const frame = (now: number): void => {
    if (!stage.alive()) {
      stage.dispose();
      running = false;
      return;
    }
    if (!spinning || !onScreen) {
      running = false;
      return;
    }
    const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
    last = now;
    turnBy(SPIN * dt);
    requestAnimationFrame(frame);
  };
  const loop = (): void => {
    if (running || !spinning) return;
    running = true;
    last = 0;
    requestAnimationFrame(frame);
  };
  const seen = new IntersectionObserver((entries) => {
    onScreen = entries.some((x) => x.isIntersecting);
    if (!stage.alive()) {
      seen.disconnect();
      return;
    }
    if (onScreen) loop();
  });
  seen.observe(canvas);

  show(build);
  loop();
  void loadKit(RIFLE_PARTS).then((k) => {
    if (!k || !stage.alive()) return;
    kit = k;
    show(current);
  });
  return { show };
}
