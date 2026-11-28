// Shooter growth: after each match, the shooter who shot it gains a match
// at that type (towards their next skill level), adds up what happened on
// the line, and picks up any trait they've now earned. The rules and
// numbers are in data/growth.ts; what a shooter brings to a match is in
// form.ts.
//
// Everything returns new objects; nothing passed in is changed.

import { LEVELS, SIGNATURE, TRAITS, getTrait, type CounterId, type Trait, type TraitId } from '../data/growth';
import { getMatchType, type MatchTypeId } from '../data/matches';
import type { Career } from './career';
import { emptyRecord, levelFor, type Growth, type ShooterRecord } from './form';
import { forecast, stageRules, type MatchState, type Medal } from './match';

/** What one match adds to a shooter's record. */
export interface Outing {
  shooterId: string;
  typeId: MatchTypeId;
  season: number;
  medal: Medal;
  /** The counters this match adds (seasons and medals are worked out when it's recorded). */
  counts: Partial<Record<CounterId, number>>;
}

/** Something worth telling the player after a match. */
export type GrowthNews =
  | { kind: 'first'; shooterId: string }
  | { kind: 'firstMedal'; shooterId: string }
  | { kind: 'level'; shooterId: string; typeId: MatchTypeId; level: number }
  | { kind: 'trait'; shooterId: string; traitId: TraitId };

/** What a finished match adds up to, for the shooter who shot it. */
export function outingFrom(state: MatchState, season: number, medal: Medal): Outing {
  const type = getMatchType(state.typeId);
  const counts: Partial<Record<CounterId, number>> = {};
  const add = (id: CounterId, n = 1): void => {
    if (n > 0) counts[id] = (counts[id] ?? 0) + n;
  };
  for (const stage of state.stages) {
    if (forecast(state, stage.index).word === 'strong') add('windy');
    if (stage.call === 'lull') add('lulls');
    if (stage.jammed) add('jams');
    if (stageRules(type, stage.spec).scoring === 'time') add('timed');
    if (stage.spec.plateMm) add('plates');
    if (type.cold) add('cold');
  }
  return { shooterId: state.shooterId, typeId: state.typeId, season, medal, counts };
}

/** How much of a counter earns this trait for this shooter: half (rounded up) for their signature trait. */
export function traitNeeds(trait: Trait, shooterId: string): number {
  return SIGNATURE[shooterId] === trait.id ? Math.ceil(trait.count / 2) : trait.count;
}

/** Adds one match to a shooter's record. Returns the new growth and what's worth saying about it. */
export function recordOuting(growth: Growth, outing: Outing): { growth: Growth; news: GrowthNews[] } {
  const before = growth[outing.shooterId] ?? emptyRecord();
  const news: GrowthNews[] = [];
  const shotBefore = Object.values(before.matches).reduce((a, n) => a + (n ?? 0), 0);
  if (shotBefore === 0) news.push({ kind: 'first', shooterId: outing.shooterId });

  const matches = { ...before.matches, [outing.typeId]: (before.matches[outing.typeId] ?? 0) + 1 };
  const oldLevel = levelFor(before.matches[outing.typeId] ?? 0);
  const newLevel = levelFor(matches[outing.typeId] ?? 0);
  if (newLevel > oldLevel) news.push({ kind: 'level', shooterId: outing.shooterId, typeId: outing.typeId, level: newLevel });

  const seasons = before.seasons.includes(outing.season) ? before.seasons : [...before.seasons, outing.season];
  const counts: Partial<Record<CounterId, number>> = { ...before.counts };
  for (const [id, n] of Object.entries(outing.counts) as [CounterId, number][]) counts[id] = (counts[id] ?? 0) + n;
  if (outing.medal) {
    if (!counts.medals) news.push({ kind: 'firstMedal', shooterId: outing.shooterId });
    counts.medals = (counts.medals ?? 0) + 1;
  }
  counts.seasons = seasons.length;

  const traits = [...before.traits];
  for (const trait of TRAITS) {
    if (traits.includes(trait.id)) continue;
    if ((counts[trait.counter] ?? 0) >= traitNeeds(trait, outing.shooterId)) {
      traits.push(trait.id);
      news.push({ kind: 'trait', shooterId: outing.shooterId, traitId: trait.id });
    }
  }

  const record: ShooterRecord = { matches, counts, traits, seasons };
  return { growth: { ...growth, [outing.shooterId]: record }, news };
}

/** Records a finished match in the career: the shooter's growth. Returns the new career and the news. */
export function growCareer(career: Career, state: MatchState, medal: Medal): { career: Career; news: GrowthNews[] } {
  const { growth, news } = recordOuting(career.growth, outingFrom(state, career.season, medal));
  return { career: { ...career, growth }, news };
}

/** The traits a shooter is working towards, closest first: [trait, how far along, how much it needs]. */
export function traitProgress(record: ShooterRecord | undefined, shooterId: string): { trait: Trait; have: number; needs: number }[] {
  const held = record?.traits ?? [];
  return TRAITS.filter((t) => !held.includes(t.id))
    .map((trait) => ({ trait, have: record?.counts[trait.counter] ?? 0, needs: traitNeeds(trait, shooterId) }))
    .sort((a, b) => b.have / b.needs - a.have / a.needs);
}

/** Matches of a type still to shoot for the next level, or null at the top level. */
export function matchesToNextLevel(record: ShooterRecord | undefined, type: MatchTypeId): number | null {
  const shot = record?.matches[type] ?? 0;
  const need = LEVELS.matches.find((n) => n > shot);
  return need === undefined ? null : need - shot;
}

/** A trait's name, for news lines. */
export function traitName(id: TraitId): string {
  return getTrait(id).name;
}
