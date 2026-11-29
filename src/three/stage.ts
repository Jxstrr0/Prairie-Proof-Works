// What every 3D view shares: a canvas and renderer sized to its box, and
// tidying up. Phones only allow a handful of 3D canvases at once, so when a
// screen is swapped out, its old views are freed the next time a new one
// starts (and whenever a view notices its canvas has left the page).

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { disposeModel } from './rifle-model';

export interface Stage {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  canvas: HTMLCanvasElement;
  /** Draws one frame. */
  render(): void;
  /** Swaps in a custom way to draw a frame (match day adds a spotting-scope picture). */
  setDraw(draw: () => void): void;
  /** True while the canvas is still on the page. */
  alive(): boolean;
  dispose(): void;
}

/** Every stage that hasn't been freed yet. */
const stages = new Set<Stage>();

/** Frees views whose canvas has left the page. */
export function sweepStages(): void {
  for (const stage of stages) if (!stage.alive()) stage.dispose();
}

export interface StageOptions {
  aspect: number;
  fov: number;
  alpha: boolean;
  /** Soft reflections of a plain room, so metal and glass shine (made once, when the view starts). */
  reflections?: boolean;
  /** Shadows from the sun (the range only: it draws once, so they cost little). */
  shadows?: boolean;
  /**
   * A photo studio instead of a plain room: long soft lights that run down
   * the barrel and scope as bright streaks, and film-like contrast. For the
   * views that show off the rifle on its own (the turntable, Look closer).
   */
  studio?: boolean;
}

export function createStage(container: HTMLElement, options: StageOptions): Stage {
  sweepStages();
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: options.alpha, powerPreference: 'low-power' });
  // Phones have very dense screens; twice is plenty and saves battery.
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const canvas = renderer.domElement;
  canvas.className = 'stage-canvas';
  container.replaceChildren(canvas);

  if (options.shadows) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
  }

  const scene = new THREE.Scene();
  let envMap: THREE.Texture | null = null;
  if (options.reflections || options.studio) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = options.studio ? studioRoom() : new RoomEnvironment();
    envMap = pmrem.fromScene(room, options.studio ? 0.015 : 0.04).texture;
    scene.environment = envMap;
    scene.environmentIntensity = options.studio ? 1 : 0.55;
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
    });
    pmrem.dispose();
  }
  if (options.studio) {
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 1.05;
  }
  const camera = new THREE.PerspectiveCamera(options.fov, options.aspect, 0.05, 1200);

  const size = (): void => {
    const width = Math.max(1, Math.round(container.clientWidth));
    const height = Math.max(1, Math.round(width / options.aspect));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  size();

  let disposed = false;
  let draw = (): void => renderer.render(scene, camera);
  const resize = new ResizeObserver(() => {
    if (!stage.alive()) return stage.dispose();
    size();
    stage.render();
  });
  resize.observe(container);

  const stage: Stage = {
    renderer,
    scene,
    camera,
    canvas,
    render: () => {
      if (!disposed) draw();
    },
    setDraw: (fn) => {
      draw = fn;
    },
    alive: () => !disposed && canvas.isConnected,
    dispose: () => {
      if (disposed) return;
      disposed = true;
      resize.disconnect();
      disposeModel(scene);
      envMap?.dispose();
      // A view's own reflections (the range makes them from its sky).
      if (scene.environment && scene.environment !== envMap) scene.environment.dispose();
      renderer.dispose();
      stages.delete(stage);
    },
  };
  stages.add(stage);
  return stage;
}

/**
 * A small photo studio, only ever seen in reflections: a dim grey room with
 * long soft boxes overhead and at each side, a warm key light in front and
 * a cool one behind. Round metal (barrels, scopes) picks them up as the
 * long bright streaks you see in product photos.
 */
function studioRoom(): THREE.Scene {
  const room = new THREE.Scene();
  const walls = new THREE.Mesh(
    new THREE.BoxGeometry(12, 6, 12),
    new THREE.MeshBasicMaterial({ color: 0x3b3936, side: THREE.BackSide }),
  );
  walls.position.y = 2;
  room.add(walls);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: 0x24221f }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -0.98;
  room.add(floor);
  // A glowing panel: w x h, at a spot, facing the middle of the room.
  const panel = (w: number, h: number, x: number, y: number, z: number, colour: number, strength: number): void => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(colour).multiplyScalar(strength), side: THREE.DoubleSide }),
    );
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 0, 0);
    room.add(mesh);
  };
  panel(9, 1.2, 0, 4.9, 0.6, 0xffffff, 7); // the long strip overhead, along the rifle
  panel(8, 1.6, 0, 1.6, 5.8, 0xfff1dc, 4.5); // warm key, in front
  panel(1.4, 4, -5.8, 1.2, 1.5, 0xffffff, 3.5); // the sides
  panel(1.4, 4, 5.8, 1.2, 1.5, 0xffffff, 3.5);
  panel(7, 1.2, 0, 2.2, -5.8, 0xd8e6ff, 3); // cool rim, behind
  return room;
}

/** Reads the model colours from the theme's CSS variables. */
export function readPalette(): import('./rifle-model').Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    wood: v('--wood', '#a8743f'),
    walnut: v('--wood-walnut', '#6e4529'),
    laminate: v('--wood-laminate', '#9a6a3c'),
    synthetic: v('--synthetic', '#4b4d4a'),
    carbon: v('--carbon', '#1f2023'),
    metal: v('--metal', '#2a2b2d'),
    satin: v('--metal-satin', '#b9bcbd'),
    ceramic: v('--metal-ceramic', '#59606a'),
    strap: v('--strap', '#8a5a2b'),
    rest: v('--rest', '#8d8a80'),
    paster: v('--hi', '#ffc629'),
  };
}

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
