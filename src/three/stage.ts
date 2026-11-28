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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }

  const scene = new THREE.Scene();
  let envMap: THREE.Texture | null = null;
  if (options.reflections) {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envMap = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envMap;
    scene.environmentIntensity = 0.55;
    room.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    pmrem.dispose();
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
      renderer.dispose();
      stages.delete(stage);
    },
  };
  stages.add(stage);
  return stage;
}

/** Reads the model colours from the theme's CSS variables. */
export function readPalette(): import('./rifle-model').Palette {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  return {
    wood: v('--wood', '#a8743f'),
    walnut: v('--wood-walnut', '#6e4529'),
    synthetic: v('--synthetic', '#4b4d4a'),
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
