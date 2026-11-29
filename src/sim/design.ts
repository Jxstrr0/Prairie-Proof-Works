// Your own parts line (data/design.ts): turning a design's material and
// slider settings into a part, making a prototype, and how a design looks
// in drawings and 3D (it borrows a ready-made part's look).
//
// A design never changes once made: a new idea is a new design with a new
// id. So the part list (data/index.ts addDesignParts) can hold designs
// safely, and old builds keep their numbers.
//
// Everything returns a new Career; nothing here changes the one passed in.

import { PARTS, STAT_IDS, UNLOCKS, addDesignParts, partFits, type PartOption, type Stats } from '../data';
import { DESIGN, DESIGN_SLOTS, getDesignSlot, type DesignSlotId } from '../data/design';
import type { Career } from './career';
import type { Build } from './rifle';

export interface Design {
  /** "own-<shop token>-<n>": unique to this career, never reused. */
  id: string;
  slot: DesignSlotId;
  /** The name the player gave it. */
  name: string;
  material: string;
  /** Steps for each slider, by slider id. */
  sliders: Record<string, number>;
  /** The season it was designed in. */
  season: number;
}

/** The settings a design starts with: the first material, every slider in the middle (or plain). */
export function blankDesign(slot: DesignSlotId): Pick<Design, 'slot' | 'material' | 'sliders'> {
  const t = getDesignSlot(slot);
  return { slot, material: t.materials[0]?.id ?? '', sliders: Object.fromEntries(t.sliders.map((s) => [s.id, Math.max(s.min, 0)])) };
}

/** A slider's steps, kept inside its range and whole. */
function steps(design: Pick<Design, 'slot' | 'sliders'>, sliderId: string): number {
  const s = getDesignSlot(design.slot).sliders.find((x) => x.id === sliderId);
  if (!s) return 0;
  return Math.min(s.max, Math.max(s.min, Math.round(design.sliders[sliderId] ?? 0)));
}

/** A design's stats, weight and price (the price of each copy you buy). */
export function designNumbers(design: Pick<Design, 'slot' | 'material' | 'sliders'>): { stats: Partial<Stats>; weightKg: number; cost: number } {
  const t = getDesignSlot(design.slot);
  const material = t.materials.find((m) => m.id === design.material) ?? t.materials[0];
  const raw: Record<string, number> = {};
  const add = (from: Partial<Stats>, times = 1): void => {
    for (const id of STAT_IDS) raw[id] = (raw[id] ?? 0) + (from[id] ?? 0) * times;
  };
  add(t.base.stats);
  add(material?.stats ?? {});
  let weightKg = t.base.weightKg + (material?.weightKg ?? 0);
  let cost = t.base.cost + (material?.cost ?? 0);
  for (const slider of t.sliders) {
    const n = steps(design, slider.id);
    add(slider.perStep, n);
    weightKg += slider.weightPerStep * n;
    // Work costs money either way you push it; a plain middle costs nothing extra.
    cost += slider.costPerStep * Math.abs(n);
  }
  const stats: Partial<Stats> = {};
  for (const id of STAT_IDS) {
    const v = Math.round(raw[id] ?? 0);
    if (v !== 0) stats[id] = v;
  }
  return { stats, weightKg: Math.max(0.3, Math.round(weightKg * 100) / 100), cost: Math.round(cost / 10) * 10 };
}

/** Every design this game has seen, by part id, so lookBuild can find its look. */
const known = new Map<string, Design>();

/** A design as a part on the list: fits any layout and bore, open at the machine shop. */
export function designPart(design: Design): PartOption {
  const n = designNumbers(design);
  const t = getDesignSlot(design.slot);
  const material = t.materials.find((m) => m.id === design.material);
  return {
    id: design.id,
    slot: design.slot,
    name: design.name,
    blurb: `Your own ${material?.name.toLowerCase() ?? ''} ${t.noun}, made in your machine shop.`,
    stats: n.stats,
    weightKg: n.weightKg,
    cost: n.cost,
    unlockTier: UNLOCKS.machineShop,
    design: true,
  };
}

/** Puts a career's designs on the part list (and remembers their looks). Call it whenever a career is loaded or changes. */
export function registerDesigns(designs: readonly Design[]): void {
  addDesignParts(designs.map(designPart));
  for (const d of designs) known.set(d.id, d);
}

/** What a prototype costs: the first copy plus the tooling. */
export function prototypeCost(design: Pick<Design, 'slot' | 'material' | 'sliders'>): number {
  return designNumbers(design).cost + DESIGN.toolingFee;
}

/** Tidies a name the player typed: one line, not too long. Empty gives a default. */
export function cleanDesignName(name: string, fallback: string): string {
  const tidy = name.replace(/\s+/g, ' ').trim().slice(0, DESIGN.nameLength);
  return tidy || fallback;
}

/** "Barrel No. 3" for the next design in a slot. */
export function defaultDesignName(career: Career, slot: DesignSlotId): string {
  const t = getDesignSlot(slot);
  const n = career.designs.filter((d) => d.slot === slot).length + 1;
  return `Proof Works ${t.noun} No. ${n}`;
}

/** Why a prototype can't be made now, or null if it can. */
export function prototypeProblem(career: Career, design: Pick<Design, 'slot' | 'material' | 'sliders'>): string | null {
  if (career.tier < UNLOCKS.machineShop) return 'Designs need the machine shop.';
  if (career.designs.length >= DESIGN.maxDesigns) return `The design book is full (${DESIGN.maxDesigns}).`;
  if (career.shopHours < DESIGN.prototypeHours) return `A prototype takes ${DESIGN.prototypeHours} h of shop time.`;
  if (career.money < prototypeCost(design)) return 'Not enough money for the prototype.';
  return null;
}

/**
 * Makes the prototype: the design goes in the book, the first copy is
 * yours, and it costs money and shop time. `token` makes the id unique to
 * this career (the screen makes it once, from the clock; the sim never
 * reads the clock). Null if it can't be made now.
 */
export function makePrototype(career: Career, settings: Pick<Design, 'slot' | 'material' | 'sliders'>, name: string, token: string): Career | null {
  if (prototypeProblem(career, settings)) return null;
  const t = getDesignSlot(settings.slot);
  if (!t.materials.some((m) => m.id === settings.material)) return null;
  const sliders = Object.fromEntries(t.sliders.map((s) => [s.id, steps(settings, s.id)]));
  const n = career.designs.length + 1;
  const design: Design = {
    id: `own-${token}-${n}`,
    slot: settings.slot,
    name: cleanDesignName(name, defaultDesignName(career, settings.slot)),
    material: settings.material,
    sliders,
    season: career.season,
  };
  if (PARTS.some((p) => p.id === design.id && !p.design)) return null;
  registerDesigns([design]);
  return {
    ...career,
    money: career.money - prototypeCost(design),
    shopHours: career.shopHours - DESIGN.prototypeHours,
    designs: [...career.designs, design],
    owned: [...career.owned, design.id],
  };
}

/** Takes a design out of the book. Copies you own stay usable until they leave the shop. */
export function retireDesign(career: Career, designId: string): Career {
  return { ...career, designs: career.designs.filter((d) => d.id !== designId) };
}

// ---------- How a design looks ----------

/** The ready-made part a design's drawing and 3D model borrow. */
export function designLook(design: Pick<Design, 'slot' | 'material' | 'sliders'>, layoutId: string, bore: Build['bore']): string {
  const t = getDesignSlot(design.slot);
  const material = t.materials.find((m) => m.id === design.material) ?? t.materials[0];
  let look = material?.look ?? '';
  if (design.slot === 'barrel' && design.material === 'steel') {
    const contour = steps(design, 'contour');
    look = contour >= 4 ? 'barrel-bull' : contour >= 2 ? 'barrel-heavy' : contour <= -2 ? 'barrel-sporter' : 'barrel-standard';
  }
  const part = PARTS.find((p) => p.id === look);
  // Some stock shapes only fit some actions; plain walnut fits them all.
  if (!part || !partFits(part, layoutId, bore, 5)) return design.slot === 'stock' ? 'stock-walnut' : 'barrel-standard';
  return look;
}

/** The build with any designed parts swapped for the ready-made parts whose look they borrow. */
export function lookBuild(build: Build): Build {
  let parts = build.parts;
  for (const slot of DESIGN_SLOTS) {
    const design = known.get(build.parts[slot.slot]);
    if (design) parts = { ...parts, [slot.slot]: designLook(design, build.layout, build.bore) };
  }
  return parts === build.parts ? build : { ...build, parts };
}
