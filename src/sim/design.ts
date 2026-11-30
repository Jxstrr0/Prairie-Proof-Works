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
import type { Medal } from './match';
import type { Grade } from './report';
import type { Build } from './rifle';
import { forgetWear } from './wear';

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

/**
 * Tidies a name the player typed (or one read from a save code): one line,
 * not too long, and no < or > (a save code can come from anyone, and a name
 * with them could be read as page markup). Empty gives a default.
 */
export function cleanDesignName(name: string, fallback: string): string {
  const tidy = name.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, DESIGN.nameLength);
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

/**
 * Takes a design out of the book, with the copy in your shop, to make room
 * for a new one. Null if a rifle on a bench (yours or an order's) still
 * uses it: fit something else first.
 */
export function retireDesign(career: Career, designId: string, benchBuilds: readonly Build[]): Career | null {
  if (!career.designs.some((d) => d.id === designId)) return null;
  const inUse = [...benchBuilds, ...(career.orders.taken ? [career.orders.taken.build] : [])].some((b) => Object.values(b.parts).includes(designId));
  if (inUse) return null;
  const { [designId]: _gone, ...records } = career.designRecords;
  return {
    ...forgetWear(career, [designId]),
    designs: career.designs.filter((d) => d.id !== designId),
    owned: career.owned.filter((id) => id !== designId),
    designRecords: records,
    // Its licences end too: the shops stop fielding it.
    licences: career.licences.filter((l) => l.designId !== designId),
  };
}

// ---------- A design's track record ----------
//
// Every range test and match with a rifle carrying one of your designs adds
// to that design's record. A design is "proven" once it has held a house
// proof, grouped B or better (or run a heat string at B or better), and
// shot a match.

export interface DesignRecord {
  /** Best grouping test grade on the paper lane, and best heat string grade. */
  group: Grade | null;
  heat: Grade | null;
  /** Held a house proof on some rifle. */
  proved: boolean;
  /** Times a rifle carrying it burst on the proof bench (a design barrel is scrapped like any other). */
  bursts: number;
  /** Matches shot with it, and medals won. */
  matches: number;
  medals: number;
}

export function blankRecord(): DesignRecord {
  return { group: null, heat: null, proved: false, bursts: 0, matches: 0, medals: 0 };
}

const GRADE_ORDER: readonly Grade[] = ['A', 'B', 'C', 'D', 'F'];
const best = (a: Grade | null, b: Grade): Grade => (a !== null && GRADE_ORDER.indexOf(a) <= GRADE_ORDER.indexOf(b) ? a : b);
const atLeastB = (g: Grade | null): boolean => g !== null && GRADE_ORDER.indexOf(g) <= 1;

/** Your designs fitted to this build. */
function designsOn(career: Career, build: Build): string[] {
  const mine = new Set(career.designs.map((d) => d.id));
  return [...new Set(Object.values(build.parts))].filter((id) => mine.has(id));
}

function updateRecords(career: Career, build: Build, change: (r: DesignRecord) => DesignRecord): Career {
  const ids = designsOn(career, build);
  if (ids.length === 0) return career;
  const records = { ...career.designRecords };
  for (const id of ids) records[id] = change(records[id] ?? blankRecord());
  return { ...career, designRecords: records };
}

export type RangeResult =
  | { test: 'group'; grade: Grade }
  | { test: 'heat'; grade: Grade }
  | { test: 'proof'; stamped: boolean; burst: boolean; /** A new or heavier house proof on this exact build: its load, for the rifle's logbook. */ newStamp?: number };

/** Notes a range test on every design fitted to the tested rifle. */
export function recordDesignTest(career: Career, build: Build, result: RangeResult): Career {
  return updateRecords(career, build, (r) => {
    if (result.test === 'group') return { ...r, group: best(r.group, result.grade) };
    if (result.test === 'heat') return { ...r, heat: best(r.heat, result.grade) };
    return { ...r, proved: r.proved || result.stamped, bursts: r.bursts + (result.burst ? 1 : 0) };
  });
}

/** Notes a match shot with your rifle on every design fitted to it. */
export function recordDesignMatch(career: Career, build: Build, medal: Medal): Career {
  return updateRecords(career, build, (r) => ({ ...r, matches: r.matches + 1, medals: r.medals + (medal ? 1 : 0) }));
}

/** What a design still needs to be proven, as a checklist. */
export function provenChecklist(record: DesignRecord): { text: string; met: boolean }[] {
  return [
    { text: 'Held a house proof', met: record.proved },
    { text: 'Grouped B or better, or a heat string at B or better', met: atLeastB(record.group) || atLeastB(record.heat) },
    { text: 'Shot a match', met: record.matches > 0 },
  ];
}

export function isProven(record: DesignRecord | undefined): boolean {
  return record !== undefined && provenChecklist(record).every((x) => x.met);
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
