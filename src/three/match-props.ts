// Match day's moving pieces, for the 3D match view (match-scene.ts):
//
// - your shooter on the firing line, in the stage's position (at the
//   bench, prone on a mat, or standing), wearing eyes and ears and the
//   shop's highlighter-yellow cap, with your rifle;
// - Marg the range officer behind the line, who raises an arm for her calls;
// - the crowd, behind a rope well back from the line, who hop when steel
//   falls and cheer a good stage;
// - wind flags down the lane and the red range flag, blowing as hard as
//   the stage's wind;
// - the stage's targets: a bank of steel plates (plain circles, squares or
//   diamonds, never anything shaped like a person or an animal) or a paper
//   card that shows the holes.
//
// The people are modelled in Blender (people.glb, see people.ts): each in
// their own clothes, with your shooter in the shop's yellow cap and a
// shooting vest, Marg in her orange vest with a clipboard, and the crowd
// standing about, sipping coffee or sitting in camp chairs under a shade
// canopy. Until that file loads (or if it can't), simple round shapes
// built here in code stand in. Nothing here reads the clock or touches
// the page: the scene calls update(dt) each frame, so the tests can run
// it in Node.
//
// Axes as on the Range screen: x across (right +), y up, downrange is -z.
// The bench is at the origin.

import * as THREE from 'three';
import type { PlateShape, Posture, StageScoring } from '../data/matches';
import {
  BOOT_COLOURS, CROWD, DEFAULT_SHOOTER_LOOK, HAIR_COLOURS, HAT_COLOURS, PANTS_COLOURS, PLAIDS, RO_LOOK,
  SHIRT_COLOURS, SHOOTER_LOOKS, SKIN_TONES, type HairStyle, type HatStyle, type PersonLook,
} from '../data/looks';
import type { Kit } from './kit';
import { buildGear, buildPerson, disposePerson } from './people';
import { disposeModel } from './rifle-model';

/** What the 3D needs to know about a stage. */
export interface StageView {
  posture: Posture;
  scoring: StageScoring;
  plateShape: PlateShape;
  /** Shots in the stage. On steel, one plate for each. */
  shots: number;
  /** Plate size across (mm, game numbers). */
  plateMm: number;
  distanceM: number;
  windKmh: number;
  /** Paper only: the card's rings at this share of the range card. */
  ringScale: number;
  /** Bullet hole size (mm). */
  holeMm: number;
}

/** One shot, as the sim worked it out (x and y in mm on a 50 m card). */
export interface ShotView {
  fired: boolean;
  hit: boolean;
  x: number;
  y: number;
}

export type RangeCall = 'hot' | 'cease';

/** Where your shooter sets up for each position. Prone and standing use the mat left of the bench. */
export const STATION: Record<Posture, readonly [number, number, number]> = {
  bench: [0, 0, 0],
  prone: [-1.9, 0, 0],
  standing: [-1.9, 0, 0],
};

/**
 * Where a stage's targets stand. Real match distances (50 to 700 m) won't
 * fit on the range, so they're squeezed in front of the paper berm (its
 * face is about 54 m out), which stops every shot. The scope's label
 * still gives the real distance.
 */
export function targetZ(distanceM: number): number {
  return -Math.min(52, 26 + Math.max(0, distanceM - 50) * 0.04);
}

/** Where the spotting scope stands for each position (station space): x, y, z and its size. */
const SCOPE_STAND: Record<Posture, readonly [number, number, number, number]> = {
  bench: [-0.48, 0.84, -0.12, 0.42],
  prone: [-0.62, 0, 0.0, 0.45],
  standing: [-0.95, 0, 1.0, 1],
};

/** The face of the paper berm, where misses kick up dust. */
const BERM_FACE_Z = -54.4;

/** A plate's size in the scene (m): about seven times life size, so it reads on a phone. */
export function plateSize(plateMm: number): number {
  return Math.max(0.6, (plateMm / 1000) * 7);
}

/** The wind flags down the lane (from tools/blender/range.py): x, z, pole top. */
export const RANGE_FLAGS: readonly (readonly [number, number, number])[] = [
  [-10.5, -24, 4.15],
  [10.5, -52, 4.15],
  [-10.5, -80, 4.15],
  [10.5, -104, 4.15],
];
/** The red range flag by the shelter: the range is in use. */
const RED_FLAG: readonly [number, number, number] = [-5.2, -2.2, 5.45];

/** Paper cards: the card is drawn this big (m) on its frame. */
const CARD_M = 1.5;
/** The range card's outer ring radius (mm): ten 8 mm rings. Matches TUNING.card. */
const CARD_EDGE_MM = 80;

// ---------- Colours ----------

const PAPER = '#efe3c4';
const INK = '#1b1a17';
const STEEL = '#ece9df';
const SPLASH = '#6e6a63';
const FRAME = '#3b3d40';
const TIMBER = '#86643f';
const DUST = '#c8ad74';
const FLAG = '#d2553a';
const WIND_FLAG = '#e08a2c';

/** Materials shared by colour, so a crowd of twelve doesn't make sixty. */
class Paints {
  private cache = new Map<string, THREE.MeshStandardMaterial>();
  get(colour: string, roughness = 0.9): THREE.MeshStandardMaterial {
    const key = `${colour}|${roughness}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({ color: new THREE.Color(colour), roughness, metalness: 0 });
      this.cache.set(key, m);
    }
    return m;
  }
}

/** A small repeatable number stream (so the crowd stands in the same places every time). */
function numbers(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);
const UP = new THREE.Vector3(0, 1, 0);

/** A rounded rod from a to b: arms, legs and bodies. */
function limb(a: THREE.Vector3, b: THREE.Vector3, radius: number, material: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a);
  const length = Math.max(0.001, dir.length());
  const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 3, 8), material);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, dir.normalize());
  mesh.castShadow = true;
  return mesh;
}

// ---------- People ----------

/** Where a figure's joints are, in its own space (facing -z). */
interface Pose {
  head: THREE.Vector3;
  neck: THREE.Vector3;
  hips: THREE.Vector3;
  shoulders: [THREE.Vector3, THREE.Vector3];
  elbows: [THREE.Vector3, THREE.Vector3];
  hands: [THREE.Vector3, THREE.Vector3];
  knees: [THREE.Vector3, THREE.Vector3];
  feet: [THREE.Vector3, THREE.Vector3];
}

/** The stand-in figures' colours, from a person's look. */
interface Look {
  skin: string;
  shirt: string;
  pants: string;
  cap: string;
  /** Ear muffs on (everyone on the line wears eyes and ears). */
  muffs: boolean;
}

function simpleLook(look: PersonLook): Look {
  return { skin: look.skin, shirt: look.vest ?? look.shirt, pants: look.pants, cap: look.hat === 'none' ? look.hair : look.hatColour, muffs: look.muffs };
}

const pick = <T,>(rand: () => number, list: readonly T[]): T => list[Math.floor(rand() * list.length) % list.length]!;

/**
 * Dresses one of the crowd from the colour tables (src/data/looks.ts). In
 * winter everyone wears long sleeves and most wear a toque.
 */
export function crowdLook(rand: () => number, winter: boolean): PersonLook {
  const plaid = rand() < 0.3 ? pick(rand, PLAIDS) : null;
  const hats: HatStyle[] = winter ? ['toque', 'toque', 'toque', 'cap'] : ['cap', 'cap', 'bucket', 'none', 'none'];
  const hairs: HairStyle[] = ['short', 'crop', 'long', 'pony', 'bun', 'fringe', 'short'];
  const denim = rand() < 0.6;
  const look: PersonLook = {
    skin: pick(rand, SKIN_TONES),
    hair: pick(rand, HAIR_COLOURS),
    hairStyle: pick(rand, hairs),
    hat: pick(rand, hats),
    hatColour: pick(rand, HAT_COLOURS),
    pom: pick(rand, HAT_COLOURS),
    shirt: plaid ? plaid[0] : pick(rand, SHIRT_COLOURS),
    longSleeves: winter || plaid !== null || rand() < 0.45,
    pants: denim ? pick(rand, PANTS_COLOURS.slice(0, 3)) : pick(rand, PANTS_COLOURS.slice(3)),
    denim,
    boots: pick(rand, BOOT_COLOURS),
    muffs: rand() < 0.6,
    glasses: false,
  };
  if (plaid) look.plaid = [plaid[1], plaid[2]];
  return look;
}

/** A standing person with arms down; the crowd and the range officer. */
function standingPose(height = 1): Pose {
  const k = height;
  return {
    head: v(0, 1.62 * k, 0),
    neck: v(0, 1.42 * k, 0),
    hips: v(0, 0.92 * k, 0),
    shoulders: [v(-0.2 * k, 1.38 * k, 0), v(0.2 * k, 1.38 * k, 0)],
    elbows: [v(-0.24 * k, 1.1 * k, 0.02), v(0.24 * k, 1.1 * k, 0.02)],
    hands: [v(-0.25 * k, 0.84 * k, -0.02), v(0.25 * k, 0.84 * k, -0.02)],
    knees: [v(-0.1 * k, 0.48 * k, 0), v(0.1 * k, 0.48 * k, 0)],
    feet: [v(-0.11 * k, 0.04, 0), v(0.11 * k, 0.04, 0)],
  };
}

/** Your shooter in each position, with the rifle where `RIFLE_AT` puts it. */
const SHOOTER_POSES: Record<Posture, Pose> = {
  // Seated on the stool behind the bench, leaning in, elbows on the bench.
  bench: {
    head: v(0.03, 1.07, 0.5),
    neck: v(0.06, 1.0, 0.64),
    hips: v(0.1, 0.74, 0.8),
    shoulders: [v(-0.16, 0.98, 0.62), v(0.2, 0.98, 0.66)],
    elbows: [v(-0.3, 0.88, 0.3), v(0.3, 0.88, 0.42)],
    hands: [v(-0.06, 0.9, 0.5), v(0.05, 0.93, 0.42)],
    knees: [v(-0.08, 0.6, 0.42), v(0.28, 0.6, 0.42)],
    feet: [v(-0.08, 0.05, 0.42), v(0.3, 0.05, 0.46)],
  },
  // Lying on the mat, rifle on its bipod or a bag, elbows down.
  prone: {
    head: v(0.07, 0.3, 0.3),
    neck: v(0.05, 0.24, 0.44),
    hips: v(0.05, 0.17, 1.15),
    shoulders: [v(-0.16, 0.2, 0.52), v(0.22, 0.2, 0.52)],
    elbows: [v(-0.2, 0.07, 0.08), v(0.34, 0.07, 0.36)],
    hands: [v(0.08, 0.17, -0.2), v(0.14, 0.2, 0.22)],
    knees: [v(-0.14, 0.09, 1.55), v(0.24, 0.09, 1.55)],
    feet: [v(-0.26, 0.08, 1.95), v(0.36, 0.08, 1.95)],
  },
  // Standing, side-on a little, rifle to the right shoulder, cheek on the stock.
  standing: {
    head: v(0.1, 1.55, 0.14),
    neck: v(0.06, 1.42, 0.2),
    hips: v(0.03, 0.94, 0.15),
    shoulders: [v(-0.12, 1.38, 0.12), v(0.2, 1.38, 0.28)],
    elbows: [v(-0.04, 1.14, -0.12), v(0.4, 1.34, 0.26)],
    hands: [v(0.12, 1.36, -0.26), v(0.15, 1.36, 0.08)],
    knees: [v(-0.12, 0.48, 0.08), v(0.16, 0.48, 0.22)],
    feet: [v(-0.16, 0.04, 0.04), v(0.22, 0.04, 0.3)],
  },
};

/** Where the rifle's middle sits in each position (station space), muzzle downrange. */
export function rifleAt(posture: Posture, benchHeight: number): THREE.Vector3 {
  if (posture === 'bench') return v(0, benchHeight, 0.05);
  if (posture === 'prone') return v(0.12, 0.22, -0.2);
  return v(0.14, 1.41, -0.36);
}

interface Figure {
  group: THREE.Group;
  /** The right arm, turning at the shoulder (the range officer raises it). */
  arm: THREE.Object3D | null;
}

/** Builds a person from a pose. With `armPivot`, the right arm is its own piece so it can move. */
function figure(pose: Pose, look: Look, paints: Paints, armPivot = false): Figure {
  const g = new THREE.Group();
  const skin = paints.get(look.skin);
  const shirt = paints.get(look.shirt);
  const pants = paints.get(look.pants);
  const dark = paints.get('#26282b', 0.6);

  // Body, from the hips to the neck, and a short neck to the head.
  g.add(limb(pose.hips, pose.neck, 0.15, shirt));
  g.add(limb(pose.neck, pose.head, 0.045, skin));
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 16, 12), skin);
  head.position.copy(pose.head);
  head.castShadow = true;
  g.add(head);
  // Cap with a brim, pointing where the body faces (downrange).
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), paints.get(look.cap, 0.8));
  cap.position.copy(pose.head).add(v(0, 0.015, 0));
  g.add(cap);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.012, 0.1), paints.get(look.cap, 0.8));
  brim.position.copy(pose.head).add(v(0, 0.03, -0.12));
  g.add(brim);
  if (look.muffs) {
    // Ear muffs on a band over the cap.
    for (const s of [-1, 1]) {
      const muff = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.05, 12), dark);
      muff.rotation.z = Math.PI / 2;
      muff.position.copy(pose.head).add(v(s * 0.11, -0.005, 0));
      g.add(muff);
    }
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.012, 6, 16, Math.PI), dark);
    band.position.copy(pose.head);
    g.add(band);
  }
  // Legs, with boots.
  for (const i of [0, 1] as const) {
    const hip = pose.hips.clone().add(v(i === 0 ? -0.09 : 0.09, 0, 0));
    g.add(limb(hip, pose.knees[i], 0.075, pants));
    g.add(limb(pose.knees[i], pose.feet[i], 0.065, pants));
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.24), dark);
    boot.position.copy(pose.feet[i]).add(v(0, -0.01, -0.05));
    g.add(boot);
  }
  // Arms. The left is fixed; the right can be its own piece.
  g.add(limb(pose.shoulders[0], pose.elbows[0], 0.05, shirt));
  g.add(limb(pose.elbows[0], pose.hands[0], 0.042, skin));
  let arm: THREE.Object3D | null = null;
  if (armPivot) {
    const pivot = new THREE.Group();
    pivot.position.copy(pose.shoulders[1]);
    const at = pose.shoulders[1];
    pivot.add(limb(v(0, 0, 0), pose.elbows[1].clone().sub(at), 0.05, shirt));
    pivot.add(limb(pose.elbows[1].clone().sub(at), pose.hands[1].clone().sub(at), 0.042, skin));
    g.add(pivot);
    arm = pivot;
  } else {
    g.add(limb(pose.shoulders[1], pose.elbows[1], 0.05, shirt));
    g.add(limb(pose.elbows[1], pose.hands[1], 0.042, skin));
  }
  return { group: g, arm };
}

// ---------- Flags ----------

interface Flag {
  mesh: THREE.Mesh;
  length: number;
  height: number;
  /** Pennants narrow to a point; the range flag is square. */
  pointed: boolean;
  phase: number;
}

const FLAG_COLS = 10;

function makeFlag(at: readonly [number, number, number], colour: string, paints: Paints, length: number, height: number, pointed: boolean, phase: number): { pole: THREE.Mesh; flag: Flag } {
  const [x, z, top] = at;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, top + 0.05, 6), paints.get(pointed ? '#6b5640' : '#f2efe6'));
  pole.position.set(x, (top + 0.05) / 2, z);
  const geo = new THREE.PlaneGeometry(1, 1, FLAG_COLS, 1);
  const material = paints.get(colour, 0.9).clone();
  material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, top, z);
  // The cloth's points are moved every frame, so its bounds aren't fixed.
  mesh.frustumCulled = false;
  return { pole, flag: { mesh, length, height, pointed, phase } };
}

/**
 * Shapes a flag for this wind and moment. In a light breeze it hangs
 * down the pole; in a strong wind it streams out flat. It always blows to
 * the left, like the flags drawn in Blender.
 */
function blowFlag(flag: Flag, windKmh: number, t: number): void {
  const pos = flag.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
  const strength = Math.min(1, Math.max(0.08, windKmh / 22));
  const droop = (1 - strength) * 1.25; // radians below level
  const speed = 2 + strength * 9;
  const flap = 0.04 + strength * 0.07;
  for (let i = 0; i <= FLAG_COLS; i++) {
    const u = i / FLAG_COLS;
    const wave = Math.sin(u * 5.5 - t * speed + flag.phase) * flap * u;
    const along = u * flag.length;
    const x = -along * Math.cos(droop);
    const y = -along * Math.sin(droop);
    const h = flag.pointed ? flag.height * (1 - u * 0.92) : flag.height;
    // Top and bottom edge of this column (PlaneGeometry: row 0 is the top).
    pos.setXYZ(i, x, y, wave);
    pos.setXYZ(FLAG_COLS + 1 + i, x + Math.sin(droop) * h * 0.15, y - h, wave * 1.2);
  }
  pos.needsUpdate = true;
  flag.mesh.geometry.computeVertexNormals();
}

// ---------- Targets ----------

interface Plate {
  /** Turns about the plate's hinge: its foot (knock-down) or its hanger (swinging). */
  pivot: THREE.Group;
  face: THREE.Mesh;
  x: number;
  hit: boolean;
}

/** A plate's face: a plain circle, square or diamond, facing the line. */
function plateFace(shape: PlateShape, size: number, material: THREE.Material): THREE.Mesh {
  if (shape === 'circle') {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(size / 2, size / 2, 0.04, 28), material);
    m.rotation.x = Math.PI / 2;
    return m;
  }
  const side = shape === 'square' ? size * 0.9 : size * 0.72;
  const m = new THREE.Mesh(new THREE.BoxGeometry(side, side, 0.04), material);
  if (shape === 'diamond') m.rotation.z = Math.PI / 4;
  return m;
}

/** A paper card's picture: the range card's rings to scale, and the holes so far. */
export interface CardPainter {
  texture: THREE.Texture | null;
  paint(holes: readonly { x: number; y: number }[], holeMm: number, ringScale: number): void;
}

/** The card is painted on a small canvas. Without a page (the tests) there's no picture, just plain paper. */
function cardPainter(): CardPainter {
  if (typeof document === 'undefined') return { texture: null, paint: () => undefined };
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const ctx = canvas.getContext('2d');
  const px = 112 / CARD_EDGE_MM; // canvas pixels per card mm
  const paint = (holes: readonly { x: number; y: number }[], holeMm: number, ringScale: number): void => {
    if (!ctx) return;
    ctx.fillStyle = PAPER;
    ctx.fillRect(0, 0, 256, 256);
    // Ten rings, 7 to 10 inside the black, as on the paper card below.
    for (let ring = 1; ring <= 10; ring++) {
      const r = (CARD_EDGE_MM - (ring - 1) * 8) * px;
      ctx.beginPath();
      ctx.arc(128, 128, r, 0, Math.PI * 2);
      ctx.fillStyle = ring >= 7 ? INK : PAPER;
      ctx.fill();
      ctx.strokeStyle = ring >= 7 ? PAPER : INK;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // Holes: dark on paper, pale on the black.
    const r = Math.max(2.2, (holeMm / ringScale / 2) * px);
    for (const h of holes) {
      const hx = 128 + (h.x / ringScale) * px;
      const hy = 128 - (h.y / ringScale) * px;
      const onBlack = Math.hypot(hx - 128, hy - 128) < (CARD_EDGE_MM - 6 * 8) * px;
      ctx.beginPath();
      ctx.arc(hx, hy, r, 0, Math.PI * 2);
      ctx.fillStyle = onBlack ? PAPER : INK;
      ctx.fill();
    }
    texture.needsUpdate = true;
  };
  return { texture, paint };
}

/**
 * A plain shooting bench and stool for the winter venue (the range has its
 * own, modelled in Blender), the same height, so bench stages work there.
 */
function winterBench(paints: Paints): THREE.Group {
  const g = new THREE.Group();
  g.name = 'winter-bench';
  const timber = paints.get(TIMBER, 0.85);
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.07, 0.9), timber);
  top.position.set(0, 0.805, 0.05);
  g.add(top);
  for (const x of [-0.62, 0.62]) {
    for (const z of [-0.3, 0.4]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.77, 0.09), timber);
      leg.position.set(x, 0.385, z);
      g.add(leg);
    }
  }
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.06, 16), timber);
  seat.position.set(0.1, 0.61, 0.72);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.6, 8), paints.get(FRAME, 0.6));
  post.position.set(0.1, 0.3, 0.72);
  g.add(seat, post);
  // A sandbag for the fore-end.
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.2), paints.get('#b49a6a', 1));
  bag.position.set(0, 0.875, -0.3);
  g.add(bag);
  g.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });
  return g;
}

// ---------- Moving things ----------

interface Effect {
  start: number;
  duration: number;
  run(p: number): void;
}

interface Spectator {
  group: THREE.Group;
  baseY: number;
  /** How they stand watching. */
  still: THREE.Group;
  /** Arms in the air, shown while they cheer (Blender people only). */
  cheering: THREE.Group | null;
  /** In a camp chair: they clap from their seat rather than hop. */
  seated: boolean;
}

export interface MatchProps {
  root: THREE.Group;
  /** Sets up a new stage: the shooter's position, the targets, the wind. */
  setStage(view: StageView): void;
  /** Puts your rifle in your shooter's hands (the scene builds the model). */
  setRifle(model: THREE.Object3D, benchHeight: number): void;
  /** One shot: muzzle flash, then steel falls or swings, or a hole in the paper, or dust for a miss. */
  fire(index: number, shot: ShotView): void;
  /** Shows these shots' results straight away, with no movement ("reduce motion", or picking up a stage). */
  settle(shots: readonly ShotView[]): void;
  /** Marg raises her arm for a call. */
  call(kind: RangeCall): void;
  /** The crowd cheers. */
  cheer(): void;
  /** The flags follow a new wind (it drops for a lull). */
  setWind(kmh: number): void;
  /** Swaps the stand-in figures for the people modelled in Blender (people.glb). */
  setPeople(kit: Kit): void;
  /** Moves everything on by dt seconds. True while anything is still moving (flags aside). */
  update(dt: number): boolean;
  /** What the spotting scope looks at: the targets' middle, and how wide a view they need (m). */
  scope(): { at: THREE.Vector3; width: number };
  /** The muzzle, in scene space (for the flash). */
  muzzle(): THREE.Vector3;
  view(): StageView;
  dispose(): void;
}

/** Options for the venue. `winter`: the Snowfence Nordic Centre, on snow with no shelter or berm. */
export interface PropsOptions {
  winter?: boolean;
  /** Who's shooting (a SHOOTERS id), so they look like themselves. */
  shooter?: string | undefined;
}

export function createMatchProps(first: StageView, options: PropsOptions = {}): MatchProps {
  const paints = new Paints();
  const root = new THREE.Group();
  root.name = 'match';
  const winter = options.winter === true;
  if (winter) root.add(winterBench(paints));
  let time = 0;
  let effects: Effect[] = [];
  let view = first;
  const later = (delay: number, duration: number, run: (p: number) => void): void => {
    effects.push({ start: time + delay, duration, run });
  };

  // ----- Flags -----
  const flags: Flag[] = [];
  RANGE_FLAGS.forEach((spot, i) => {
    const { pole, flag } = makeFlag(spot, WIND_FLAG, paints, 1.0, 0.5, true, i * 1.7);
    root.add(pole, flag.mesh);
    flags.push(flag);
  });
  {
    const { pole, flag } = makeFlag(RED_FLAG, FLAG, paints, 1.2, 0.75, false, 0.6);
    root.add(pole, flag.mesh);
    flags.push(flag);
  }

  // ----- The range officer, behind the line -----
  // A holder that moves with the stage; what's inside is the stand-in
  // figure until the Blender people load, then Marg herself.
  const ro = { group: new THREE.Group(), arm: null as THREE.Object3D | null };
  ro.group.name = 'range-officer';
  root.add(ro.group);
  const standInRo = (): void => {
    const f = figure(standingPose(1), simpleLook(RO_LOOK), paints, true);
    ro.group.add(f.group);
    ro.arm = f.arm;
  };
  standInRo();

  // ----- The crowd, behind a rope off to the right, well back from the line -----
  const crowd: Spectator[] = [];
  const crowdLooks: PersonLook[] = [];
  {
    const rand = numbers(28);
    for (const spot of CROWD) {
      const look = crowdLook(rand, winter);
      crowdLooks.push(look);
      const group = new THREE.Group();
      group.position.set(spot.x, 0, spot.z);
      group.scale.setScalar(spot.scale ?? 1);
      // Watching downrange, turned a little toward the line.
      group.rotation.y = spot.turn;
      const still = new THREE.Group();
      still.name = 'still';
      const height = spot.pose === 'seated' ? 0.62 : 1;
      still.add(figure(standingPose(height), simpleLook(look), paints).group);
      group.add(still);
      root.add(group);
      crowd.push({ group, baseY: 0, still, cheering: null, seated: spot.pose === 'seated' });
    }
    // The rope line in front of them, on short posts.
    const postMat = paints.get('#f2efe6', 0.8);
    const ropeMat = paints.get(FLAG, 0.9);
    for (let i = 0; i <= 4; i++) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), postMat);
      post.position.set(4.7 + i * 1.2, 0.45, 1.3);
      root.add(post);
    }
    root.add(limb(v(4.7, 0.85, 1.3), v(9.5, 0.85, 1.3), 0.012, ropeMat));
  }
  /** The crowd's gear (chairs, cooler, canopy) and the spotting scope, once the Blender people load. */
  const gear = new THREE.Group();
  gear.name = 'crowd-gear';
  root.add(gear);
  let people: Kit | null = null;

  // ----- Your shooter -----
  const station = new THREE.Group();
  station.name = 'station';
  root.add(station);
  let shooter: THREE.Group | null = null;
  let mat: THREE.Mesh | null = null;
  let rifle: THREE.Object3D | null = null;
  let benchHeight = 0.94;
  let stationZ = 0;
  const shooterLook: PersonLook = (options.shooter ? SHOOTER_LOOKS[options.shooter] : undefined) ?? DEFAULT_SHOOTER_LOOK;
  /** The spotting scope on its tripod, beside your shooter (the corner picture is its view). */
  let scopeStand: THREE.Object3D | null = null;

  const placeShooter = (): void => {
    if (shooter) {
      station.remove(shooter);
      if (people) disposePerson(shooter);
      else disposeModel(shooter);
    }
    if (mat) {
      station.remove(mat);
      mat.geometry.dispose();
      mat = null;
    }
    const [x, y, z] = STATION[view.posture];
    station.position.set(x, y, z);
    // Marg stands behind the line, on the far side of your shooter from the camera.
    if (view.posture === 'bench') ro.group.position.set(-1.4, 0, 1.7);
    else ro.group.position.set(0.6, 0, 1.9);
    ro.group.rotation.y = view.posture === 'bench' ? -0.3 : 0.3;
    stationZ = z;
    shooter = (people && buildPerson(people, `body-${view.posture}`, shooterLook)) || figure(SHOOTER_POSES[view.posture], simpleLook(shooterLook), paints).group;
    station.add(shooter);
    if (scopeStand) {
      // On your shooter's left, out of the way of the camera over their
      // right shoulder: a short bench-top one at the bench, a low one on
      // the ground beside the mat, and on its full tripod for standing.
      const [x, y, z, size] = SCOPE_STAND[view.posture];
      scopeStand.position.set(x, y, z);
      scopeStand.scale.setScalar(size);
      if (scopeStand.parent !== station) station.add(scopeStand);
    }
    if (view.posture === 'prone') {
      mat = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.025, 2.2), paints.get('#3a3d40', 1));
      mat.position.set(0.05, 0.0125, 0.75);
      mat.receiveShadow = true;
      station.add(mat);
    }
    placeRifle();
  };

  const placeRifle = (): void => {
    if (!rifle) return;
    rifle.position.copy(rifleAt(view.posture, benchHeight));
    rifle.rotation.set(0, Math.PI / 2, 0);
    if (rifle.parent !== station) station.add(rifle);
  };

  // ----- Targets -----
  let targets = new THREE.Group();
  root.add(targets);
  let plates: Plate[] = [];
  let card: CardPainter | null = null;
  let holes: { x: number; y: number }[] = [];
  let bankZ = targetZ(view.distanceM);
  let bankWidth = 4;
  let centreY = 1.4;

  const buildTargets = (): void => {
    root.remove(targets);
    disposeModel(targets);
    targets = new THREE.Group();
    targets.name = 'stage-targets';
    root.add(targets);
    plates = [];
    holes = [];
    card = null;
    bankZ = targetZ(view.distanceM);
    const frame = paints.get(FRAME, 0.6);
    if (view.scoring === 'rings') {
      // One card on its frame, with plain cards either side.
      const painter = cardPainter();
      card = painter;
      painter.paint([], view.holeMm, view.ringScale);
      for (const x of [-2.6, 0, 2.6]) {
        const paper = new THREE.MeshStandardMaterial({ color: new THREE.Color(x === 0 && painter.texture ? '#ffffff' : PAPER), roughness: 1, map: x === 0 ? painter.texture : null });
        const face = new THREE.Mesh(new THREE.PlaneGeometry(CARD_M, CARD_M), paper);
        face.position.set(x, 1.6, bankZ + 0.03);
        targets.add(face);
        const backer = new THREE.Mesh(new THREE.BoxGeometry(CARD_M + 0.12, CARD_M + 0.12, 0.02), paints.get('#b89a6b', 1));
        backer.position.set(x, 1.6, bankZ);
        targets.add(backer);
        for (const s of [-1, 1]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.4, 0.08), paints.get(TIMBER, 0.85));
          post.position.set(x + s * 0.84, 1.2, bankZ);
          targets.add(post);
        }
      }
      bankWidth = 2.4;
      centreY = 1.6;
      return;
    }
    // A bank of plates on a rail: knock-downs sit on a base and fall back;
    // timed stages hang their plates from a top bar, and they swing and ring.
    const size = plateSize(view.plateMm);
    const gap = size + 0.4;
    const n = Math.max(1, view.shots);
    bankWidth = gap * n + 0.3;
    const hanging = view.scoring === 'time';
    const baseY = 0.5;
    const topY = baseY + size + 0.45;
    centreY = baseY + 0.1 + size / 2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(bankWidth, 0.1, 0.12), frame);
    rail.position.set(0, hanging ? topY : baseY, bankZ);
    targets.add(rail);
    for (const s of [-1, 1]) {
      const legH = hanging ? topY : baseY;
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, legH, 0.1), frame);
      leg.position.set((s * bankWidth) / 2, legH / 2, bankZ);
      targets.add(leg);
    }
    // White paint splashed on the ground under the bank, like a real steel line.
    const splash = new THREE.Mesh(new THREE.BoxGeometry(bankWidth, 0.02, 0.8), paints.get('#f2efe6', 0.8));
    splash.position.set(0, 0.01, bankZ + 0.6);
    targets.add(splash);
    // Painted white steel, a little bright so it reads at a distance.
    const steel = new THREE.MeshStandardMaterial({ color: new THREE.Color(STEEL), roughness: 0.55, emissive: new THREE.Color('#4a4842') });
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * gap) / 2 + i * gap;
      const pivot = new THREE.Group();
      pivot.name = `plate-${i}`;
      const face = plateFace(view.plateShape, size, steel);
      if (hanging) {
        pivot.position.set(x, topY - 0.05, bankZ + 0.08);
        face.position.y = -(topY - 0.05 - centreY);
        // Two short chains up to the bar.
        for (const s of [-0.18, 0.18]) pivot.add(limb(v(s * size, 0, 0), v(s * size, face.position.y + size * 0.3, 0), 0.01, frame));
      } else {
        pivot.position.set(x, baseY + 0.05, bankZ + 0.08);
        face.position.y = size / 2 + 0.05;
      }
      face.castShadow = true;
      pivot.add(face);
      targets.add(pivot);
      plates.push({ pivot, face, x, hit: false });
    }
  };

  /** A lead splash on a plate where the bullet struck. */
  const markPlate = (plate: Plate, shot: ShotView): void => {
    const size = plateSize(view.plateMm);
    const plateR = (view.plateMm / 2) * (50 / Math.max(1, view.distanceM));
    const k = (size / 2) * 0.85;
    const mx = Math.max(-1, Math.min(1, shot.x / Math.max(1, plateR))) * k;
    const my = Math.max(-1, Math.min(1, shot.y / Math.max(1, plateR))) * k;
    const dot = new THREE.Mesh(new THREE.CircleGeometry(Math.max(0.05, size * 0.09), 12), paints.get(SPLASH, 0.9));
    dot.position.set(plate.face.position.x + mx, plate.face.position.y + my, 0.025);
    plate.pivot.add(dot);
  };

  /** Knocks a plate flat, or sets it swinging. p runs 0 to 1. */
  const movePlate = (plate: Plate, p: number): void => {
    if (view.scoring === 'time') {
      // A damped swing away from the line and back.
      const t = p * 2.2;
      plate.pivot.rotation.x = 0.6 * Math.exp(-2.4 * t) * Math.sin(t * 8);
    } else {
      // Tips back and drops flat, with a little bounce at the end.
      const fall = Math.min(1, p * 1.6);
      const bounce = p > 0.62 ? Math.sin((p - 0.62) * 16) * 0.06 * (1 - p) : 0;
      plate.pivot.rotation.x = -(Math.PI / 2) * 0.94 * fall * fall + bounce;
    }
  };

  /** A puff of dust where a miss lands in the berm behind the targets. */
  const puff = (x: number, y: number, z: number, delay: number): void => {
    const dust = new THREE.Group();
    const material = new THREE.MeshStandardMaterial({ color: new THREE.Color(winter ? '#f4f7fa' : DUST), roughness: 1, transparent: true, opacity: 0.85, depthWrite: false });
    for (let i = 0; i < 5; i++) {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), material);
      ball.position.set((i - 2) * 0.12, (i % 2) * 0.12, 0);
      dust.add(ball);
    }
    dust.position.set(x, y, z);
    dust.visible = false;
    root.add(dust);
    later(delay, 0.9, (p) => {
      dust.visible = p < 1;
      dust.scale.setScalar(0.4 + p * 1.8);
      dust.position.y = y + p * 0.5;
      material.opacity = 0.85 * (1 - p);
      if (p >= 1) {
        root.remove(dust);
        disposeModel(dust);
      }
    });
  };

  const hop = (who: Spectator, delay: number, height: number, times: number): void => {
    if (who.seated) return;
    later(delay, 0.36 * times, (p) => {
      const local = (p * times) % 1;
      who.group.position.y = who.baseY + (p >= 1 ? 0 : Math.sin(local * Math.PI) * height);
    });
  };

  // ----- Muzzle flash -----
  const flash = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 10, 8),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffd27a'), transparent: true, opacity: 0.95, depthWrite: false }),
  );
  flash.visible = false;
  root.add(flash);

  const muzzle = (): THREE.Vector3 => {
    if (!rifle) return station.position.clone().add(v(0, 1, -0.6));
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(rifle);
    const centre = new THREE.Vector3();
    rifle.getWorldPosition(centre);
    return v(centre.x, centre.y, box.min.z - 0.03);
  };

  /** Where a miss lands: the paper berm on the range, the snow just past the targets in winter. */
  const missZ = (): number => (winter ? bankZ - 4 : BERM_FACE_Z);

  const flightTime = (): number => 0.12 + view.distanceM / 3000;

  const fire = (index: number, shot: ShotView): void => {
    if (!shot.fired) return;
    // The flash and the kick.
    flash.position.copy(muzzle());
    later(0, 0.07, (p) => {
      flash.visible = p < 1;
      flash.scale.setScalar(1 + p);
    });
    later(0, 0.22, (p) => {
      station.position.z = stationZ + 0.035 * (1 - p) * (p < 0.15 ? p / 0.15 : 1);
    });
    const delay = flightTime();
    if (view.scoring === 'rings') {
      later(delay, 0.01, (p) => {
        if (p < 1) return;
        holes.push({ x: shot.x, y: shot.y });
        card?.paint(holes, view.holeMm, view.ringScale);
      });
      // Through the paper and into the berm.
      puff((shot.x / view.ringScale / CARD_EDGE_MM) * (CARD_M / 2) * 0.6, winter ? 0.3 : 0.9, missZ(), delay + 0.05);
      return;
    }
    const plate = plates[index % Math.max(1, plates.length)];
    if (!plate) return;
    if (shot.hit) {
      later(delay, 0.01, (p) => {
        if (p >= 1) markPlate(plate, shot);
      });
      plate.hit = true;
      later(delay, view.scoring === 'time' ? 2.2 : 0.9, (p) => movePlate(plate, p));
      // A few in the crowd hop when steel goes down.
      if (view.scoring === 'plates') {
        for (let k = 0; k < 3; k++) {
          const who = crowd[(index * 5 + k * 3) % Math.max(1, crowd.length)];
          if (who) hop(who, delay + 0.25 + k * 0.08, 0.08, 1);
        }
      }
    } else {
      const spread = Math.max(-2, Math.min(2, shot.x / 40));
      puff(plate.x + spread, winter ? 0.3 : 0.7 + Math.min(0.6, Math.abs(shot.y) / 200), missZ(), delay);
    }
  };

  const settle = (shots: readonly ShotView[]): void => {
    effects = [];
    flash.visible = false;
    station.position.z = stationZ;
    for (const who of crowd) {
      who.group.position.y = who.baseY;
      showCheer(who, false);
    }
    if (view.scoring === 'rings') {
      holes = shots.filter((s) => s.fired).map((s) => ({ x: s.x, y: s.y }));
      card?.paint(holes, view.holeMm, view.ringScale);
      return;
    }
    shots.forEach((s, i) => {
      const plate = plates[i];
      if (!plate || !s.fired || !s.hit || plate.hit) return;
      plate.hit = true;
      markPlate(plate, s);
      movePlate(plate, 1);
    });
  };

  const call = (kind: RangeCall): void => {
    const arm = ro.arm;
    if (!arm) return;
    // Up for the call, held, then down. "Cease fire" goes higher and longer.
    const up = kind === 'cease' ? 2.7 : 2.2;
    const hold = kind === 'cease' ? 1.8 : 1.2;
    later(0, hold, (p) => {
      const lift = p < 0.2 ? p / 0.2 : p > 0.8 ? (1 - p) / 0.2 : 1;
      arm.rotation.z = up * lift;
    });
  };

  const showCheer = (who: Spectator, on: boolean): void => {
    if (!who.cheering) return;
    who.cheering.visible = on;
    who.still.visible = !on;
  };

  const cheer = (): void => {
    crowd.forEach((who, i) => {
      const delay = (i % 5) * 0.07;
      hop(who, delay, 0.14, 3);
      // Arms up for the cheer, then back down.
      later(delay, 1.6 + (i % 3) * 0.2, (p) => showCheer(who, p < 1));
    });
  };

  const update = (dt: number): boolean => {
    time += dt;
    for (const flag of flags) blowFlag(flag, view.windKmh, time);
    const keep: Effect[] = [];
    for (const e of effects) {
      if (time < e.start) {
        keep.push(e);
        continue;
      }
      const p = Math.min(1, (time - e.start) / Math.max(0.001, e.duration));
      e.run(p);
      if (p < 1) keep.push(e);
    }
    effects = keep;
    return effects.length > 0;
  };

  const setStage = (next: StageView): void => {
    const moved = next.posture !== view.posture;
    view = next;
    effects = [];
    flash.visible = false;
    for (const who of crowd) {
      who.group.position.y = who.baseY;
      showCheer(who, false);
    }
    if (ro.arm) ro.arm.rotation.z = 0;
    if (moved || !shooter) placeShooter();
    buildTargets();
    update(0);
  };

  /** Empties a holder of its stand-in figure. */
  const clear = (holder: THREE.Object3D): void => {
    for (const child of [...holder.children]) {
      holder.remove(child);
      disposeModel(child);
    }
  };

  const setPeople = (kit: Kit): void => {
    if (people) return;
    const roBody = buildPerson(kit, 'body-ro', RO_LOOK);
    const roArm = buildPerson(kit, 'ro-arm', RO_LOOK);
    if (!roBody || !roArm) return;
    people = kit;
    // Marg: her body, and her right arm on its own pivot at the shoulder.
    clear(ro.group);
    ro.group.add(roBody);
    const pivot = new THREE.Group();
    pivot.position.copy(kit.get('ro-arm')?.position ?? v(0.19, 1.41, 0));
    pivot.add(roArm);
    ro.group.add(pivot);
    ro.arm = pivot;
    // The crowd, each in their own clothes and pose.
    crowd.forEach((who, i) => {
      const spot = CROWD[i]!;
      const look = crowdLooks[i]!;
      const body = buildPerson(kit, `body-${spot.pose}`, look);
      if (!body) return;
      clear(who.still);
      who.still.add(body);
      if (!who.seated) {
        const up = buildPerson(kit, 'body-cheer', look);
        if (up) {
          up.visible = false;
          who.group.add(up);
          who.cheering = up;
        }
      }
      // A camp chair under anyone sitting.
      if (who.seated) {
        const chair = buildGear(kit, 'camp-chair');
        if (chair) who.group.add(chair);
      }
    });
    // A cooler by the rope and a shade canopy behind the crowd (not in winter).
    const cooler = buildGear(kit, 'cooler');
    if (cooler) {
      cooler.position.set(4.95, 0, 3.5);
      cooler.rotation.y = 0.3;
      gear.add(cooler);
    }
    if (!winter) {
      const canopy = buildGear(kit, 'canopy');
      if (canopy) {
        canopy.position.set(7.6, 0, 4.1);
        canopy.rotation.y = 0.12;
        gear.add(canopy);
      }
    }
    scopeStand = buildGear(kit, 'spotting-scope');
    // Your shooter, and the scope beside them.
    if (shooter) {
      station.remove(shooter);
      disposeModel(shooter);
      shooter = null;
    }
    placeShooter();
  };

  placeShooter();
  buildTargets();
  update(0);

  return {
    setPeople,
    root,
    setStage,
    setRifle(model, height) {
      if (rifle) {
        station.remove(rifle);
        disposeModel(rifle);
      }
      rifle = model;
      benchHeight = height;
      rifle.traverse((o) => {
        if (o instanceof THREE.Mesh) o.castShadow = true;
      });
      placeRifle();
    },
    fire,
    settle,
    call,
    cheer,
    setWind: (kmh) => {
      view = { ...view, windKmh: kmh };
    },
    update,
    scope: () => ({ at: v(0, centreY, bankZ), width: bankWidth }),
    muzzle,
    view: () => view,
    dispose: () => disposeModel(root),
  };
}
