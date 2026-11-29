// Match day in 3D: watch your shooter take the rifle through each stage.
//
// The picture is the range from behind the firing line, off to the left:
// your shooter (highlighter cap) at the bench or on the mat, Marg the range
// officer behind them, the crowd behind the rope on the right, and the
// flags down the lane blowing with the stage's wind. In the top corner is
// the spotting scope: a close-up of the targets, so you can see steel fall
// and swing, or holes appear in the paper.
//
// The people, flags and targets are in match-props.ts; the range around
// them is the Range screen's (range-scene.ts). The scene only animates
// while something is moving (a stage being shot, the flags for a few
// seconds when a stage opens), then stops drawing to save the battery.
// With "reduce motion" on it never animates: each change is drawn once.

import * as THREE from 'three';
import type { Build } from '../sim/rifle';
import { loadKit, PEOPLE, RIFLE_PARTS, type Kit } from './kit';
import { createMatchProps, STATION, type RangeCall, type ShotView, type StageView } from './match-props';
import type { ClubId } from '../data/clubs';
import { addRangeBackdrop, restHeight } from './range-scene';
import { buildRifleModel } from './rifle-model';
import { createStage, readPalette, reducedMotion } from './stage';

export type { RangeCall, ShotView, StageView } from './match-props';

export interface MatchScene {
  /** A new stage: the shooter's position, the targets and the wind. */
  setStage(view: StageView): void;
  /** Repaints the rifle (a theme switch). */
  setRifle(build: Build): void;
  /** One shot, animated. */
  fire(index: number, shot: ShotView): void;
  /** These shots' results in place, with no movement. */
  settle(shots: readonly ShotView[]): void;
  call(kind: RangeCall): void;
  cheer(): void;
  /** The flags follow a new wind. */
  setWind(kmh: number): void;
  /** False once the view has been freed (it left the page). */
  alive(): boolean;
}

/** Adds the scenery around the match: sky, ground, lights and the range. Calls `redraw` when more of it loads. */
export type Backdrop = (scene: THREE.Scene, redraw: () => void, renderer?: THREE.WebGLRenderer) => void;

/** Range pieces match day hides: the Range screen's own targets and the flags' cloth (match-props draws moving ones). */
const HIDE = new Set(['steel', 'cards', 'frames', 'targets']);

function hideRangePieces(scene: THREE.Scene): void {
  scene.traverse((obj) => {
    if (HIDE.has(obj.name)) obj.visible = false;
    if (obj instanceof THREE.Mesh && (obj.material as THREE.Material).name === 'flag') obj.visible = false;
  });
}

interface CameraPose {
  at: THREE.Vector3;
  look: THREE.Vector3;
  /** How big the scope picture is from here. */
  scope: number;
}

/** Off to the left of your shooter, looking across at them, Marg and the crowd. */
function crowdPose(view: StageView): CameraPose {
  const [x] = STATION[view.posture];
  return { at: new THREE.Vector3(x - 5.1, 2, -0.5), look: new THREE.Vector3(x + 3.4, 1, 2), scope: SCOPE_SHARE.crowd };
}

/** Just behind your shooter, over their right shoulder, looking downrange. */
function linePose(view: StageView): CameraPose {
  const [x] = STATION[view.posture];
  const scope = SCOPE_SHARE.line;
  if (view.posture === 'bench') return { at: new THREE.Vector3(x + 1.6, 2.1, 3.2), look: new THREE.Vector3(x - 0.4, 0.9, -12), scope };
  // Lower for a shooter lying on the mat.
  if (view.posture === 'prone') return { at: new THREE.Vector3(x + 1.2, 1.9, 3.7), look: new THREE.Vector3(x - 0.2, -0.1, -7), scope };
  return { at: new THREE.Vector3(x + 1.7, 2.1, 3.2), look: new THREE.Vector3(x - 0.3, 0.9, -12), scope };
}

/**
 * The spotting scope's picture: this share of the view's width, 4:3,
 * tucked in the top right. Smaller while the camera looks across at the
 * crowd, so it doesn't hide them; bigger while the stage is shot.
 */
const SCOPE_SHARE = { crowd: 0.3, line: 0.46 };
const SCOPE_ASPECT = 4 / 3;

/** Another venue's scenery (the Snowfence Nordic Centre, or another summer club). Without one, it's the home club's range. */
export interface Venue {
  backdrop: Backdrop;
  /** Snow underfoot: no firing-line shelter, and misses kick up snow. */
  winter: boolean;
}

/** One of the summer clubs (src/data/clubs.ts): the range, with that club's own landmarks. */
export function clubVenue(club: ClubId): Venue {
  return { backdrop: (scene, redraw, renderer) => addRangeBackdrop(scene, redraw, renderer, club), winter: false };
}

export function mountMatchScene(container: HTMLElement, build: Build, first: StageView, venue?: Venue, shooter?: string): MatchScene {
  const backdrop = venue?.backdrop ?? addRangeBackdrop;
  const stage = createStage(container, { aspect: 16 / 10, fov: 44, alpha: false, shadows: true });
  const { scene, camera, renderer } = stage;

  // A label over the scope picture (drawn by the page, so it stays crisp).
  const label = document.createElement('span');
  label.className = 'scope-label';
  label.setAttribute('aria-hidden', 'true');
  const tag = document.createElement('span');
  tag.className = 'scope-label__tag';
  label.append(tag);
  container.append(label);

  const props = createMatchProps(first, { winter: venue?.winter ?? false, shooter });
  scene.add(props.root);

  // Two places for the camera: off to the side, looking across the line
  // at your shooter with Marg and the crowd behind (while you make your
  // call, and for the cheer); and just behind your shooter, looking
  // downrange past the flags (while the stage is shot). It glides between
  // them, or with "reduce motion" on, stays behind the shooter.
  const pose = { at: new THREE.Vector3(), look: new THREE.Vector3(), scope: SCOPE_SHARE.line };
  const aim = (p: CameraPose): void => {
    pose.at.copy(p.at);
    pose.look.copy(p.look);
    pose.scope = p.scope;
    camera.position.copy(p.at);
    camera.lookAt(p.look);
  };
  let glide: { from: CameraPose; to: CameraPose; t: number; duration: number } | null = null;
  const glideTo = (to: CameraPose, duration: number): void => {
    if (reducedMotion()) return;
    glide = { from: { at: pose.at.clone(), look: pose.look.clone(), scope: pose.scope }, to, t: 0, duration };
  };
  const stepGlide = (dt: number): boolean => {
    if (!glide) return false;
    glide.t = Math.min(1, glide.t + dt / glide.duration);
    // Ease in and out.
    const k = glide.t * glide.t * (3 - 2 * glide.t);
    camera.position.lerpVectors(glide.from.at, glide.to.at, k);
    pose.look.lerpVectors(glide.from.look, glide.to.look, k);
    pose.at.copy(camera.position);
    pose.scope = glide.from.scope + (glide.to.scope - glide.from.scope) * k;
    camera.lookAt(pose.look);
    if (glide.t >= 1) glide = null;
    return true;
  };
  aim(reducedMotion() ? linePose(first) : crowdPose(first));

  const scope = new THREE.PerspectiveCamera(10, SCOPE_ASPECT, 0.5, 1200);
  const aimScope = (): void => {
    const { at, width } = props.scope();
    // From the line, looking at the targets, zoomed to fit them across.
    scope.position.set(at.x * 0.3, 1.5, 0);
    scope.lookAt(at);
    const distance = scope.position.distanceTo(at);
    const half = (width * 0.54) / SCOPE_ASPECT;
    scope.fov = (2 * Math.atan(half / distance) * 180) / Math.PI;
    scope.updateProjectionMatrix();
    const v = props.view();
    tag.textContent = `Scope · ${v.distanceM} m`;
  };
  aimScope();

  const size = new THREE.Vector2();
  stage.setDraw(() => {
    renderer.getSize(size);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.shadowMap.autoUpdate = true;
    renderer.render(scene, camera);
    // The scope: a second, zoomed camera in the corner. Shadows are already worked out.
    const margin = Math.round(size.x * 0.025);
    const w = Math.round(size.x * pose.scope);
    const h = Math.round(w / SCOPE_ASPECT);
    const x = size.x - w - margin;
    const y = size.y - h - margin;
    renderer.setScissorTest(true);
    renderer.setScissor(x, y, w, h);
    renderer.setViewport(x, y, w, h);
    renderer.shadowMap.autoUpdate = false;
    renderer.render(scene, scope);
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, size.x, size.y);
    renderer.shadowMap.autoUpdate = true;
    Object.assign(label.style, { right: `${margin}px`, top: `${margin}px`, width: `${w}px`, height: `${h}px` });
  });

  // ----- The rifle -----
  let current = build;
  let kit: Kit | null = null;
  const placeRifle = (): void => {
    props.setRifle(buildRifleModel(current, readPalette(), kit), restHeight(current));
    // A bipod or front rest stands on the bench by itself: no sandbag.
    const bag = scene.getObjectByName('sandbag-front');
    if (bag) bag.visible = current.parts.support !== 'support-bipod' && current.parts.support !== 'support-front-rest';
  };
  // The scenery: the range, or another venue's.
  backdrop(
    scene,
    () => {
      if (!stage.alive()) return;
      hideRangePieces(scene);
      placeRifle();
      stage.render();
    },
    renderer,
  );
  hideRangePieces(scene);
  // Room in the sun's shadows for the mat, the range officer and the crowd.
  const sun = scene.getObjectByName('sun');
  if (sun instanceof THREE.DirectionalLight) {
    Object.assign(sun.shadow.camera, { left: -4, right: 11, top: 8, bottom: -6 });
    sun.shadow.camera.updateProjectionMatrix();
    // Match day redraws its shadows every frame while it moves, so a smaller
    // shadow picture than the still Range screen's keeps phones cool.
    sun.shadow.mapSize.set(1024, 1024);
  }
  placeRifle();
  void loadKit(RIFLE_PARTS).then((k) => {
    if (!k || !stage.alive()) return;
    kit = k;
    placeRifle();
    stage.render();
  });
  // The people modelled in Blender take over from the stand-ins when they arrive.
  void loadKit(PEOPLE).then((k) => {
    if (!k || !stage.alive()) return;
    props.setPeople(k);
    stage.render();
  });

  // ----- Drawing: only while something moves -----
  let running = false;
  let last = 0;
  let awakeUntil = 0;
  const frame = (now: number): void => {
    if (!stage.alive()) {
      running = false;
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const moving = stepGlide(dt);
    const busy = props.update(dt) || moving;
    stage.render();
    if (busy || now < awakeUntil) requestAnimationFrame(frame);
    else running = false;
  };
  /** Keeps drawing for at least `ms` (and while anything still moves). */
  const wake = (ms: number): void => {
    if (!stage.alive()) return;
    if (reducedMotion()) {
      props.update(0);
      stage.render();
      return;
    }
    awakeUntil = Math.max(awakeUntil, performance.now() + ms);
    if (!running) {
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    }
  };

  stage.render();
  wake(2500);

  return {
    setStage(view) {
      props.setStage(view);
      aimScope();
      glide = null;
      aim(reducedMotion() ? linePose(view) : crowdPose(view));
      stage.render();
      wake(2500);
    },
    setRifle(next) {
      current = next;
      placeRifle();
      stage.render();
    },
    fire(index, shot) {
      props.fire(index, shot);
      wake(600);
    },
    settle(shots) {
      props.settle(shots);
      stage.render();
    },
    call(kind) {
      props.call(kind);
      // "The line is hot": over to your shooter. "Cease fire": back to the crowd.
      if (kind === 'hot') glideTo(linePose(props.view()), 0.9);
      else glideTo(crowdPose(props.view()), 1.6);
      wake(400);
    },
    cheer() {
      props.cheer();
      wake(400);
    },
    setWind(kmh) {
      props.setWind(kmh);
      wake(1500);
    },
    alive: () => stage.alive(),
  };
}
