// Story beats and rival banter: which line is said, and by whom. The
// words are in data/story.ts. Lines are picked from a seeded stream, so
// the same match always gets the same line.

import { BANTER, BEATS, type BanterMoment } from '../data/story';
import { LEVELS } from '../data/growth';
import { getMatchType } from '../data/matches';
import { PLAYER_ID, RIVALS } from '../data/rivals';
import type { GrowthNews } from './growth';
import { createStream } from './random';
import type { Placing } from './rivals';

/** Something a rival builder said. */
export interface Banter {
  rivalId: string;
  builder: string;
  shop: string;
  text: string;
}

/** Something one of your shooters said. */
export interface Beat {
  shooterId: string;
  text: string;
}

function say(rivalId: string, moment: BanterMoment, seed: string): Banter | null {
  const rival = RIVALS.find((r) => r.id === rivalId);
  const lines = BANTER[rivalId]?.[moment];
  if (!rival || !lines?.length) return null;
  const text = lines[createStream(seed, `banter-${rivalId}-${moment}`).int(0, lines.length - 1)] ?? lines[0] ?? '';
  return { rivalId, builder: rival.builder, shop: rival.shop, text };
}

/**
 * What's said in the pits after a match. If you shot it, the rival who
 * finished closest to you has a word (the one just ahead if there is
 * one, else the one just behind). If you sat it out, the winner does.
 */
export function banterAfterMatch(placings: readonly Placing[], seed: string): Banter | null {
  const sorted = [...placings].sort((a, b) => a.place - b.place);
  const mine = sorted.findIndex((p) => p.builderId === PLAYER_ID);
  if (mine < 0) {
    const winner = sorted[0];
    return winner ? say(winner.builderId, 'wonIt', seed) : null;
  }
  const ahead = sorted[mine - 1];
  if (ahead) return say(ahead.builderId, 'beatYou', seed);
  const behind = sorted[mine + 1];
  return behind ? say(behind.builderId, 'lostToYou', seed) : null;
}

/** What's said when the season ends: the winner, or the runner-up if you won. */
export function banterSeasonEnd(table: readonly { builderId: string }[], seed: string): Banter | null {
  const winner = table[0];
  if (!winner) return null;
  if (winner.builderId !== PLAYER_ID) return say(winner.builderId, 'wonSeason', seed);
  const runnerUp = table[1];
  return runnerUp ? say(runnerUp.builderId, 'youWonSeason', seed) : null;
}

/** Your shooters' story beats from a match's growth news: their first match, first medal, a top level, their third season. */
export function storyBeats(news: readonly GrowthNews[]): Beat[] {
  const beats: Beat[] = [];
  for (const n of news) {
    const lines = BEATS[n.shooterId];
    if (!lines) continue;
    if (n.kind === 'first') beats.push({ shooterId: n.shooterId, text: lines.first });
    else if (n.kind === 'firstMedal') beats.push({ shooterId: n.shooterId, text: lines.firstMedal });
    else if (n.kind === 'level' && n.level >= LEVELS.matches.length) beats.push({ shooterId: n.shooterId, text: lines.topLevel.replace('{type}', getMatchType(n.typeId).name.toLowerCase()) });
    else if (n.kind === 'trait' && n.traitId === 'veteran') beats.push({ shooterId: n.shooterId, text: lines.veteran });
  }
  return beats;
}
