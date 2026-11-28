// A shooter's form: what they bring to a match from their growth so far
// (data/growth.ts). The match sim reads it; sim/growth.ts writes the
// records it comes from.
//
// Kept apart from growth.ts so the match sim can use it without a loop of
// imports (growth.ts reads finished matches from match.ts).

import { LEVELS, RIVAL_GROWTH, TRAITS, type CounterId, type Trait, type TraitId } from '../data/growth';
import type { MatchTypeId } from '../data/matches';

/** One shooter's growth with your shop. */
export interface ShooterRecord {
  /** Matches shot for you, by match type. */
  matches: Partial<Record<MatchTypeId, number>>;
  /** What happened on the line, added up (see CounterId in data/growth.ts). */
  counts: Partial<Record<CounterId, number>>;
  /** Traits picked up, in the order they were earned. */
  traits: TraitId[];
  /** The seasons they shot at least one match in. */
  seasons: number[];
}

/** Every shooter who has shot for you, by shooter id. */
export type Growth = Record<string, ShooterRecord>;

/** What a shooter brings to one match: their level at its type, and their traits. */
export interface Form {
  level: number;
  traits: TraitId[];
}

/** A shooter with no history: no levels, no traits. */
export const NO_FORM: Form = { level: 0, traits: [] };

export function emptyRecord(): ShooterRecord {
  return { matches: {}, counts: {}, traits: [], seasons: [] };
}

/** The level (0 to 5) reached after this many matches of a type. */
export function levelFor(matches: number): number {
  return LEVELS.matches.filter((need) => matches >= need).length;
}

/** A shooter's level at a match type (0 if they've never shot for you). */
export function shooterLevel(growth: Growth, shooterId: string, type: MatchTypeId): number {
  return levelFor(growth[shooterId]?.matches[type] ?? 0);
}

/** Your shooter's form for a match of this type. */
export function formFor(growth: Growth, shooterId: string, type: MatchTypeId): Form {
  const record = growth[shooterId];
  if (!record) return NO_FORM;
  return { level: levelFor(record.matches[type] ?? 0), traits: [...record.traits] };
}

/** A rival shooter's form: one level a season after the first, up to the rivals' cap. No traits. */
export function rivalForm(season: number): Form {
  return { level: Math.min(RIVAL_GROWTH.maxLevel, Math.max(0, season - 1)), traits: [] };
}

type Multiplier = Exclude<keyof Trait['effect'], 'skill'>;

/** All of a form's traits' multipliers for one kind of moment, multiplied together (1 with none). */
export function traitEffect(form: Form | undefined, key: Multiplier): number {
  if (!form) return 1;
  return form.traits.reduce((a, id) => a * (TRAITS.find((t) => t.id === id)?.effect[key] ?? 1), 1);
}

/** The skill (0 to 1) a form adds on top of the shooter's base: levels, plus traits like Line veteran. */
export function formSkill(form: Form | undefined): number {
  if (!form) return 0;
  const fromTraits = form.traits.reduce((a, id) => a + (TRAITS.find((t) => t.id === id)?.effect.skill ?? 0), 0);
  return form.level * LEVELS.skillPerLevel + fromTraits;
}
