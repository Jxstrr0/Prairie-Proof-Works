// How the people on match day look in 3D: your shooters, Marg the range
// officer, and the colours the crowd is dressed from. The 3D bodies,
// heads, hair and hats are in public/assets/models/people.glb (made by
// tools/blender/people.py); these tables only pick and colour them.
//
// Change a shooter's look here. Every colour is a plain "#rrggbb".

/** The body poses in the Blender file ("body-<pose>"). */
export type BodyPose = 'stand' | 'crossed' | 'pockets' | 'cup' | 'cheer' | 'seated' | 'ro' | 'bench' | 'prone' | 'standing';
export type HairStyle = 'short' | 'crop' | 'long' | 'pony' | 'bun' | 'fringe';
export type HatStyle = 'cap' | 'toque' | 'bucket' | 'none';

export interface PersonLook {
  skin: string;
  hair: string;
  hairStyle: HairStyle;
  hat: HatStyle;
  hatColour: string;
  /** A toque's pompom. */
  pom?: string;
  shirt: string;
  /** A flannel shirt: two more colours for its checks (the shirt colour is the ground). */
  plaid?: readonly [string, string];
  longSleeves: boolean;
  pants: string;
  /** Jeans (denim twill) rather than plain cotton trousers. */
  denim: boolean;
  boots: string;
  /** Ear muffs: everyone on the firing line wears them, and most of the crowd. */
  muffs: boolean;
  /** Shooting glasses: everyone on the firing line. */
  glasses: boolean;
  /** Your shooter's shooting vest (canvas, with a leather pad on the right shoulder). */
  jacket?: string;
  /** Marg's high-visibility vest. */
  vest?: string;
}

/** Skin tones for the crowd, light to dark. */
export const SKIN_TONES = ['#f3cfb0', '#e3b48e', '#c99470', '#a8714c', '#7d5034', '#5a3824'] as const;
/** Hair colours for the crowd. */
export const HAIR_COLOURS = ['#2a1d15', '#4a3322', '#6e4b2e', '#a8774a', '#d6b47c', '#8d8a86', '#d9d6d0', '#1a1716'] as const;
/** Shirts, jackets and hoodies. */
export const SHIRT_COLOURS = ['#3c5a7d', '#a8483a', '#6b5b8c', '#d7c9a7', '#4a4f55', '#b9783a', '#2f3d4f', '#8b6f4e', '#c9b9e3', '#7d3f3f', '#e6e1d6', '#5f7f8f'] as const;
/** Flannel shirts: ground, band and line colours. */
export const PLAIDS: readonly (readonly [string, string, string])[] = [
  ['#9e2f2a', '#1d1b1c', '#d9c9a0'],
  ['#2f4f6f', '#1a2533', '#c9b46a'],
  ['#5b6b3a', '#2b2b22', '#c9a35a'],
  ['#c9b9a0', '#6b4a3a', '#2f2f3a'],
];
/** Trousers: jeans blues first, then work cottons. */
export const PANTS_COLOURS = ['#3a4f6e', '#2c3a52', '#4d6488', '#5a4a3a', '#34383d', '#6b6256'] as const;
export const BOOT_COLOURS = ['#5a4330', '#3a2e24', '#7a5a3a', '#26282b'] as const;
/** Ball caps, toques and sun hats. */
export const HAT_COLOURS = ['#2b2d30', '#a8483a', '#3c5a7d', '#d7c9a7', '#5b3a6e', '#e08a2c', '#e6e1d6'] as const;

/** The shop's own colour: target yellow, only ever on things that are yours (your shooter's cap). */
export const SHOP_YELLOW = '#ffc629';

/** Your shooters (src/data/matches.ts SHOOTERS), each in the shop's yellow cap and a canvas shooting vest. */
export const SHOOTER_LOOKS: Record<string, PersonLook> = {
  jo: {
    skin: '#e3b48e', hair: '#6e4b2e', hairStyle: 'pony', hat: 'cap', hatColour: SHOP_YELLOW,
    shirt: '#2f3d4f', longSleeves: true, pants: '#3a4f6e', denim: true, boots: '#5a4330',
    muffs: true, glasses: true, jacket: '#c9b48a',
  },
  dev: {
    skin: '#a8714c', hair: '#1a1716', hairStyle: 'crop', hat: 'cap', hatColour: SHOP_YELLOW,
    shirt: '#7d3f3f', longSleeves: true, pants: '#34383d', denim: false, boots: '#26282b',
    muffs: true, glasses: true, jacket: '#b8a47e',
  },
  annika: {
    skin: '#f3cfb0', hair: '#d6b47c', hairStyle: 'long', hat: 'toque', hatColour: SHOP_YELLOW, pom: '#5b3a6e',
    shirt: '#5f7f8f', longSleeves: true, pants: '#2c3a52', denim: false, boots: '#3a2e24',
    muffs: true, glasses: true, jacket: '#c9b48a',
  },
  ray: {
    skin: '#c99470', hair: '#2a1d15', hairStyle: 'short', hat: 'cap', hatColour: SHOP_YELLOW,
    shirt: '#9e2f2a', plaid: ['#1d1b1c', '#d9c9a0'], longSleeves: true, pants: '#3a4f6e', denim: true, boots: '#7a5a3a',
    muffs: true, glasses: true, jacket: '#a89874',
  },
  hank: {
    skin: '#e3b48e', hair: '#d9d6d0', hairStyle: 'fringe', hat: 'cap', hatColour: SHOP_YELLOW,
    shirt: '#d7c9a7', longSleeves: true, pants: '#5a4a3a', denim: false, boots: '#5a4330',
    muffs: true, glasses: true, jacket: '#8b7a5a',
  },
  priya: {
    skin: '#7d5034', hair: '#1a1716', hairStyle: 'bun', hat: 'cap', hatColour: SHOP_YELLOW,
    shirt: '#6b5b8c', longSleeves: true, pants: '#2c3a52', denim: true, boots: '#26282b',
    muffs: true, glasses: true, jacket: '#c9b48a',
  },
};

/** Anyone not in the table above (a shooter added later) wears this. */
export const DEFAULT_SHOOTER_LOOK: PersonLook = SHOOTER_LOOKS.jo!;

/** Marg Halvorsen, the range officer: navy range shirt, orange vest, clipboard. */
export const RO_LOOK: PersonLook = {
  skin: '#e3b48e', hair: '#8d8a86', hairStyle: 'short', hat: 'bucket', hatColour: '#d7c9a7',
  shirt: '#2f3d4f', longSleeves: true, pants: '#5a4a3a', denim: false, boots: '#3a2e24',
  muffs: true, glasses: true, vest: '#e86a1f',
};

/** How the crowd is laid out: where each person stands (x, z, turn) and their pose. */
export interface CrowdSpot {
  x: number;
  z: number;
  /** Turn (radians, + to the left), so they face the line. */
  turn: number;
  pose: BodyPose;
  /** Smaller: a kid. */
  scale?: number;
}

/** The crowd, behind the rope to the right of the line (match-props.ts puts the rope at z 1.3). */
export const CROWD: readonly CrowdSpot[] = [
  { x: 5.3, z: 2.2, turn: 0.45, pose: 'crossed' },
  { x: 6.15, z: 2.35, turn: 0.4, pose: 'stand', scale: 0.72 },
  { x: 6.9, z: 2.15, turn: 0.35, pose: 'cup' },
  { x: 7.8, z: 2.4, turn: 0.3, pose: 'pockets' },
  { x: 8.7, z: 2.25, turn: 0.25, pose: 'stand' },
  { x: 5.75, z: 3.2, turn: 0.5, pose: 'seated' },
  { x: 7.3, z: 3.3, turn: 0.35, pose: 'crossed' },
  { x: 8.25, z: 3.25, turn: 0.3, pose: 'cup' },
  { x: 9.3, z: 3.15, turn: 0.2, pose: 'seated' },
  { x: 6.55, z: 4.2, turn: 0.4, pose: 'pockets' },
  { x: 7.95, z: 4.3, turn: 0.3, pose: 'stand' },
  { x: 8.9, z: 4.4, turn: 0.25, pose: 'stand', scale: 0.78 },
];
