// Checks every data table for mistakes: a typo in an id, a part in a slot
// that doesn't exist, a stat out of range, a starter rifle over the weight
// limit. Returns a list of problems in plain words (empty means all good).
// A test runs this, so a bad edit turns the Check run red.

import { BORES } from './bores';
import { LAYOUTS } from './layouts';
import { PARTS, SLOTS } from './parts';
import { STAT_IDS, STAT_MAX, STAT_MIN } from './stats';
import type { PartOption } from './types';
import { STARTING_MONEY, WORKSHOP } from './workshop';

/** How much one part may change one stat, either way. */
export const PART_STAT_LIMIT = 20;
/** Options per slot. The plan said 5 to 7; Kelbo added new parts on 29 Nov 2026, so up to 9. */
export const MIN_OPTIONS = 5;
export const MAX_OPTIONS = 9;

/** The cheap part each slot starts with: the first option listed. */
export function starterPart(slotId: string): PartOption | undefined {
  return PARTS.find((p) => p.slot === slotId);
}

export function validateData(): string[] {
  const problems: string[] = [];
  const say = (msg: string): void => {
    problems.push(msg);
  };

  const boreIds = new Set(BORES.map((b) => b.id));
  const layoutIds = new Set(LAYOUTS.map((l) => l.id));
  const slotIds = new Set(SLOTS.map((s) => s.id));
  const tiers = new Set(WORKSHOP.map((w) => w.tier));
  const statIds = new Set<string>(STAT_IDS);

  // Ids must be unique, or two things would answer to the same name.
  const seen = new Set<string>();
  for (const id of [...LAYOUTS.map((l) => l.id), ...PARTS.map((p) => p.id), ...SLOTS.map((s) => s.id)]) {
    if (seen.has(id)) say(`The id "${id}" is used twice.`);
    seen.add(id);
  }

  WORKSHOP.forEach((w, i) => {
    if (w.tier !== i) say(`Workshop level "${w.name}" is out of order.`);
  });

  for (const b of BORES) {
    if (!tiers.has(b.unlockTier)) say(`${b.name} unlocks at a workshop level that doesn't exist.`);
    if (b.weightLimitKg <= 0) say(`${b.name} needs a weight limit above 0.`);
    if (b.stress <= 0 || b.stress > 1) say(`${b.name} stress must be above 0 and at most 1.`);
  }

  for (const l of LAYOUTS) {
    if (l.bores.length === 0) say(`${l.name} fits no bore class.`);
    for (const b of l.bores) if (!boreIds.has(b)) say(`${l.name} lists an unknown bore "${b}".`);
    for (const id of STAT_IDS) {
      const v = l.base[id];
      if (!(v >= STAT_MIN && v <= STAT_MAX)) say(`${l.name} ${id} must be ${STAT_MIN} to ${STAT_MAX}.`);
    }
    if (l.capacity < 1) say(`${l.name} must hold at least one shot.`);
    if (l.cycle < 0 || l.cycle > 100) say(`${l.name} cycle must be 0 to 100.`);
    if (l.weightKg <= 0) say(`${l.name} needs a weight above 0.`);
    if (l.cost < 0) say(`${l.name} can't cost less than nothing.`);
    if (!tiers.has(l.unlockTier)) say(`${l.name} unlocks at a workshop level that doesn't exist.`);
  }

  for (const p of PARTS) {
    if (!slotIds.has(p.slot)) say(`${p.name} is in an unknown slot "${p.slot}".`);
    for (const [stat, v] of Object.entries(p.stats)) {
      if (!statIds.has(stat)) say(`${p.name} changes an unknown stat "${stat}".`);
      if (Math.abs(v) > PART_STAT_LIMIT) say(`${p.name} changes ${stat} by more than ${PART_STAT_LIMIT}.`);
    }
    if (p.weightKg < -1 || p.weightKg > 4) say(`${p.name} weight looks wrong (${p.weightKg} kg).`);
    if (p.cost < 0) say(`${p.name} can't cost less than nothing.`);
    if (!tiers.has(p.unlockTier)) say(`${p.name} unlocks at a workshop level that doesn't exist.`);
    for (const l of p.layouts ?? []) if (!layoutIds.has(l)) say(`${p.name} lists an unknown layout "${l}".`);
    for (const b of p.bores ?? []) if (!boreIds.has(b)) say(`${p.name} lists an unknown bore "${b}".`);
    if (p.layouts && p.layouts.length === 0) say(`${p.name} fits no layout.`);
  }

  for (const s of SLOTS) {
    const options = PARTS.filter((p) => p.slot === s.id);
    if (options.length < MIN_OPTIONS || options.length > MAX_OPTIONS) {
      say(`${s.name} has ${options.length} options; it needs ${MIN_OPTIONS} to ${MAX_OPTIONS}.`);
    }
    const first = options[0];
    if (first && (first.unlockTier !== 0 || first.layouts || first.bores)) {
      say(`${s.name}'s first option must fit every rifle from day one.`);
    }
  }

  // Every layout must make a legal rifle in each of its bores with the starter parts.
  const starters = SLOTS.map((s) => starterPart(s.id)).filter((p): p is PartOption => p !== undefined);
  const starterWeight = starters.reduce((sum, p) => sum + p.weightKg, 0);
  const starterCost = starters.reduce((sum, p) => sum + p.cost, 0);
  for (const l of LAYOUTS) {
    for (const boreId of l.bores) {
      const bore = BORES.find((b) => b.id === boreId);
      if (!bore) continue;
      const weight = l.weightKg + starterWeight;
      if (weight > bore.weightLimitKg) {
        say(`${l.name} in ${bore.name} is over the weight limit even with starter parts.`);
      }
    }
  }

  // A new career must be able to afford at least one rifle on day one.
  const affordable = LAYOUTS.filter(
    (l) => l.unlockTier === 0 && l.bores.some((b) => BORES.find((x) => x.id === b)?.unlockTier === 0),
  ).filter((l) => l.cost + starterCost <= STARTING_MONEY);
  if (affordable.length === 0) say('No rifle can be built with the starting money.');

  return problems;
}
