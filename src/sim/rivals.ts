// The points race: the four rival shops build a rifle for each match,
// their shooters shoot it (the same match sim as yours, always making the
// "steady on" call), and everyone is placed. Points by place; the most
// points at season's end is Builder of the Year.
//
// Pure: everything comes from the season, the match and seeded streams.

import { LAYOUTS, PARTS, SLOTS, getBore, partFits, type PartOption, type StatId, type Tier } from '../data';
import { getMatchType, type MatchTypeId } from '../data/matches';
import { MATCH_RIFLES, MATCH_WANTS, PLAYER_ID, PLAYER_SHOP, RACE, RIVALS, type Rival } from '../data/rivals';
import { SEASON, type SeasonMatch } from '../data/season';
import { isFinished, matchResult, playStage, startMatch, type Medal } from './match';
import { rivalForm } from './form';
import { createStream } from './random';
import { assembleRifle, type Build } from './rifle';

/** One builder's finish at one match. */
export interface Placing {
  builderId: string;
  /** 1 is the winner. Equal scores share a place. */
  place: number;
  points: number;
  /** "142 of 150, 6 X", or "Didn't enter". */
  display: string;
  medal: Medal;
  total: number;
}

export interface Entry {
  builderId: string;
  total: number;
  display: string;
  medal: Medal;
}

/** A rival's workshop level at a given match: it grows through the season and from one season to the next. */
export function rivalTier(rival: Rival, season: number, matchIndex: number): Tier {
  const t = rival.startTier + (season - 1) + Math.floor(matchIndex / RACE.matchesPerTier);
  return Math.max(0, Math.min(5, t)) as Tier;
}

/** What a rival will spend on a rifle at a given match. */
export function rivalBudget(rival: Rival, season: number, matchIndex: number): number {
  return rival.startBudget + (season - 1) * RACE.budgetPerSeason + matchIndex * RACE.budgetPerMatch;
}

/** How much a rival wants this part for this match (higher is better). */
function partScore(part: PartOption, rival: Rival, typeId: MatchTypeId, noise: number): number {
  const wants = MATCH_WANTS[typeId];
  let score = 0;
  for (const [stat, value] of Object.entries(part.stats) as [StatId, number][]) {
    score += value * ((wants[stat] ?? 0) + (rival.likes[stat] ?? 0) + RACE.baseWant);
  }
  return score - (rival.thrift * part.cost) / RACE.dollarsPerPoint + noise;
}

/**
 * The rifle a rival brings to a match. `extra` adds parts they may use on
 * top of the catalogue: your designs they've licensed (sim/licences.ts).
 */
export function rivalBuild(rival: Rival, typeId: MatchTypeId, tier: Tier, budget: number, seed: string, extra: readonly PartOption[] = []): Build {
  const type = getMatchType(typeId);
  const choices = MATCH_RIFLES[typeId];
  const pick =
    choices.find(([layoutId, bore]) => {
      const layout = LAYOUTS.find((l) => l.id === layoutId);
      return layout && layout.unlockTier <= tier && getBore(bore).unlockTier <= tier && layout.bores.includes(bore);
    }) ?? choices[choices.length - 1];
  if (!pick) throw new Error(`No rifle for ${typeId}`);
  const [layoutId, bore] = pick;

  const random = createStream(seed, `build-${rival.id}`);
  const parts = {} as Build['parts'];
  // Options per slot, best first for this rival.
  const ranked = new Map<string, PartOption[]>();
  const scores = new Map<string, number>();
  for (const slot of SLOTS) {
    // Your own designs are yours alone, unless this rival has licensed one (it fits any rifle).
    const options = [...PARTS.filter((p) => p.slot === slot.id && !p.design && partFits(p, layoutId, bore, tier)), ...extra.filter((p) => p.slot === slot.id)]
      .map((p) => ({ p, s: partScore(p, rival, typeId, (random.next() - 0.5) * RACE.wildSwing * rival.wildness) }))
      .sort((a, b) => b.s - a.s)
      .map((x) => {
        scores.set(x.p.id, x.s);
        return x.p;
      });
    const first = options[0];
    if (!first) throw new Error(`No ${slot.id} for ${layoutId}`);
    ranked.set(slot.id, options);
    parts[slot.id] = first.id;
  }

  // Over budget? Swap in cheaper parts, giving up the least per $ saved,
  // until it fits.
  for (let guard = 0; guard < 40; guard++) {
    if (assembleRifle({ layout: layoutId, bore, parts }).cost <= budget) break;
    let best: { slot: string; part: PartOption; lossPerDollar: number } | null = null;
    for (const slot of SLOTS) {
      const current = PARTS.find((p) => p.id === parts[slot.id]);
      if (!current) continue;
      for (const option of ranked.get(slot.id) ?? []) {
        const saves = current.cost - option.cost;
        if (saves <= 0) continue;
        const lossPerDollar = ((scores.get(current.id) ?? 0) - (scores.get(option.id) ?? 0)) / saves;
        if (!best || lossPerDollar < best.lossPerDollar) best = { slot: slot.id, part: option, lossPerDollar };
      }
    }
    if (!best) break;
    parts[best.slot as keyof Build['parts']] = best.part.id;
  }

  // Too heavy for the bore class or the match? Swap in lighter parts, the
  // biggest saving first, until it's legal.
  const limit = Math.min(getBore(bore).weightLimitKg, type.needs.maxWeightKg ?? Infinity);
  for (let guard = 0; guard < 20; guard++) {
    if (assembleRifle({ layout: layoutId, bore, parts }).weightKg <= limit) break;
    let best: { slot: string; part: PartOption; saves: number } | null = null;
    for (const slot of SLOTS) {
      const current = PARTS.find((p) => p.id === parts[slot.id]);
      for (const option of ranked.get(slot.id) ?? []) {
        const saves = (current?.weightKg ?? 0) - option.weightKg;
        if (saves > 0 && (!best || saves > best.saves)) best = { slot: slot.id, part: option, saves };
      }
    }
    if (!best) break;
    parts[best.slot as keyof Build['parts']] = best.part.id;
  }
  return { layout: layoutId, bore, parts };
}

/** The rifle a rival brings to this match of this season (with any of your designs they've licensed). */
export function rivalMatchBuild(rival: Rival, m: SeasonMatch, season: number, matchIndex: number, extra: readonly PartOption[] = []): Build {
  const seed = `s${season}-${m.id}-${rival.id}`;
  return rivalBuild(rival, m.type, rivalTier(rival, season, matchIndex), rivalBudget(rival, season, matchIndex), seed, extra);
}

/** A rival shoots a match (always the "steady on" call). */
export function playRival(rival: Rival, m: SeasonMatch, season: number, matchIndex: number, extra: readonly PartOption[] = []): Entry {
  const seed = `s${season}-${m.id}-${rival.id}`;
  const tier = rivalTier(rival, season, matchIndex);
  const rifle = assembleRifle(rivalMatchBuild(rival, m, season, matchIndex, extra));
  // Rival shooters grow a level a season, like yours (data/growth.ts).
  let state = startMatch(m.type, rifle, rival.shooterId, seed, rivalForm(season));
  while (!isFinished(state)) state = playStage(state, 'steady');
  const result = matchResult(state, tier, 0);
  return { builderId: rival.id, total: result.total, display: result.display, medal: result.medal };
}

/** Points for a place at this match (the finals count double; the championship, by invitation, scores none). */
export function pointsFor(place: number, matchId: string): number {
  if (SEASON.find((m) => m.id === matchId)?.invite) return 0;
  const base = RACE.points[place - 1] ?? 0;
  return matchId === RACE.finalsId ? base * RACE.finalsMultiplier : base;
}

/** Places everyone who entered. Lower times win timed matches; higher scores win the rest. */
export function placeEntries(entries: readonly Entry[], m: SeasonMatch): Placing[] {
  const timed = getMatchType(m.type).scoring === 'time';
  const beats = (a: Entry, b: Entry): boolean => (timed ? a.total < b.total : a.total > b.total);
  return entries
    .map((e) => {
      const place = 1 + entries.filter((o) => beats(o, e)).length;
      return { ...e, place, points: pointsFor(place, m.id) };
    })
    .sort((a, b) => a.place - b.place);
}

/**
 * Every rival's result at a match, plus yours if you entered, placed.
 * `field` limits which rivals shoot it (the championship's invitations);
 * leave it out and they all do. `licensed` is each rival's licensed
 * designs, by rival id.
 */
export function raceMatch(
  m: SeasonMatch,
  season: number,
  matchIndex: number,
  you: Entry | null,
  field?: readonly string[],
  licensed: Readonly<Record<string, readonly PartOption[]>> = {},
): Placing[] {
  const entries = RIVALS.filter((r) => !field || field.includes(r.id)).map((r) => playRival(r, m, season, matchIndex, licensed[r.id] ?? []));
  if (you) entries.push({ ...you, builderId: PLAYER_ID });
  return placeEntries(entries, m);
}

export interface StandingRow {
  builderId: string;
  /** 1 is top. Shops level on points and golds share a place. */
  place: number;
  shop: string;
  points: number;
  golds: number;
  /** Matches entered. */
  entered: number;
}

/** The season table: most points first; ties go to the shop with more golds. */
export function standings(placings: readonly (readonly Placing[])[]): StandingRow[] {
  const ids = [PLAYER_ID, ...RIVALS.map((r) => r.id)];
  const rows = ids
    .map((id) => {
      const mine = placings.flatMap((list) => list.filter((p) => p.builderId === id));
      return {
        builderId: id,
        shop: shopName(id),
        points: mine.reduce((a, p) => a + p.points, 0),
        golds: mine.filter((p) => p.medal === 'gold').length,
        entered: mine.length,
      };
    })
    .sort((a, b) => b.points - a.points || b.golds - a.golds);
  const ahead = (a: (typeof rows)[number], b: (typeof rows)[number]): boolean => a.points > b.points || (a.points === b.points && a.golds > b.golds);
  return rows.map((row) => ({ ...row, place: 1 + rows.filter((o) => ahead(o, row)).length }));
}

export function shopName(builderId: string): string {
  if (builderId === PLAYER_ID) return PLAYER_SHOP;
  return RIVALS.find((r) => r.id === builderId)?.shop ?? builderId;
}

/** "1 point", "7 points" */
export function pointsLabel(n: number): string {
  return `${n} ${n === 1 ? 'point' : 'points'}`;
}

/** "1st", "2nd", "3rd", "4th" */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}
