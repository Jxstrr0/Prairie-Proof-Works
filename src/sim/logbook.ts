// Rifle logbooks: each of your match rifles keeps a book of what it has
// done (matches and medals, trophies, proof stamps, bursts, re-barrels and
// rounds fired), and a rifle you retire hangs on the wall on the
// Standings screen with its book.
//
// What makes a rifle "the same rifle"? Its action layout and bore class.
// Swap the barrel, the stock or anything else and it's still the same
// rifle (that's what re-barrelling is). Build on another action or bore
// and it's another rifle, with its own book; go back and you pick up the
// old book again. A book starts at the rifle's first match, or when you
// name it. Custom order rifles leave with the customer, so they get none.
//
// Pure: no DOM, no clock, no dice. Everything returns a new Career.

import type { BoreId } from '../data';
import type { TrophyId } from '../data/season';
import type { Career } from './career';
import type { Medal } from './match';
import type { Build } from './rifle';

/** One line in a logbook. The screen turns it into words (ui/logbook.ts). */
export type LogEntry =
  | { kind: 'match'; season: number; matchId: string; medal: Medal; display: string; shooterId: string }
  | { kind: 'trophy'; season: number; trophy: TrophyId }
  | { kind: 'proof'; season: number; load: number }
  | { kind: 'burst'; season: number; partId: string }
  | { kind: 'rebarrel'; season: number; partId: string; rounds: number }
  | { kind: 'named'; season: number; name: string }
  | { kind: 'retired'; season: number };

export interface RifleLog {
  /** 1, 2, 3...: never reused in a career. */
  id: number;
  name: string;
  layout: string;
  bore: BoreId;
  /** The season its book was started. */
  since: number;
  /** Shots fired with it on your own bench: range tests and matches. */
  rounds: number;
  /** Shots on its barrel since it was last re-barrelled (for the re-barrel line). */
  barrelRounds: number;
  matches: number;
  medals: { gold: number; silver: number; bronze: number };
  /** The rifle as it was last shot, for the drawing on the wall. */
  build: Build;
  /** Oldest first. Only the newest LOGBOOK.maxEntries are kept. */
  entries: LogEntry[];
  /** The season it went on the wall, or null while it's still in use. */
  retired: number | null;
}

export const LOGBOOK = {
  /** Lines kept in each book (the counts above never forget). */
  maxEntries: 80,
  /** Longest name you can give a rifle. */
  nameLength: 24,
  /** Most rifles on the wall: retiring another takes the oldest down. */
  wallSize: 12,
} as const;

/** The rifle in use (not on the wall) on this action and bore, if it has a book yet. */
export function rifleFor(career: Pick<Career, 'rifles'>, build: Pick<Build, 'layout' | 'bore'>): RifleLog | undefined {
  return career.rifles.find((r) => r.retired === null && r.layout === build.layout && r.bore === build.bore);
}

/** "Rifle No. 3" for the next new book. */
export function defaultRifleName(career: Pick<Career, 'rifles'>): string {
  return `Rifle No. ${nextId(career)}`;
}

function nextId(career: Pick<Career, 'rifles'>): number {
  return career.rifles.reduce((a, r) => Math.max(a, r.id), 0) + 1;
}

/** Tidies a name the player typed: one line, not too long. Empty gives the fallback. */
export function cleanRifleName(name: string, fallback: string): string {
  // No < or >: a name can come from a save code, and those come from anyone.
  return name.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, LOGBOOK.nameLength) || fallback;
}

function newLog(career: Career, build: Build): RifleLog {
  return {
    id: nextId(career),
    name: defaultRifleName(career),
    layout: build.layout,
    bore: build.bore,
    since: career.season,
    rounds: 0,
    barrelRounds: 0,
    matches: 0,
    medals: { gold: 0, silver: 0, bronze: 0 },
    build,
    entries: [],
    retired: null,
  };
}

/** Changes this build's book (starting one if `start` and there's none). No book and no start: unchanged. */
function update(career: Career, build: Build, start: boolean, change: (log: RifleLog) => RifleLog): Career {
  const found = rifleFor(career, build);
  if (!found && !start) return career;
  const log = found ?? newLog(career, build);
  const next = change(log);
  const entries = next.entries.length > LOGBOOK.maxEntries ? next.entries.slice(-LOGBOOK.maxEntries) : next.entries;
  const done = { ...next, entries };
  return { ...career, rifles: found ? career.rifles.map((r) => (r.id === found.id ? done : r)) : [...career.rifles, done] };
}

const add = (log: RifleLog, entry: LogEntry): RifleLog => ({ ...log, entries: [...log.entries, entry] });

/** A match shot with your rifle: starts its book if it has none. Trophies won there go in too. */
export function logMatch(
  career: Career,
  build: Build,
  match: { matchId: string; medal: Medal; display: string; shooterId: string; shots: number; trophies?: readonly TrophyId[] },
): Career {
  return update(career, build, true, (log) => {
    let next: RifleLog = {
      ...log,
      build,
      matches: log.matches + 1,
      rounds: log.rounds + match.shots,
      barrelRounds: log.barrelRounds + match.shots,
      medals: match.medal ? { ...log.medals, [match.medal]: log.medals[match.medal] + 1 } : log.medals,
    };
    next = add(next, { kind: 'match', season: career.season, matchId: match.matchId, medal: match.medal, display: match.display, shooterId: match.shooterId });
    for (const trophy of match.trophies ?? []) next = add(next, { kind: 'trophy', season: career.season, trophy });
    return next;
  });
}

/** Shots on the range with your own rifle (only once it has a book). */
export function logRounds(career: Career, build: Build, shots: number): Career {
  if (shots <= 0) return career;
  return update(career, build, false, (log) => ({ ...log, rounds: log.rounds + shots, barrelRounds: log.barrelRounds + shots }));
}

/** A house proof stamp, a burst, or a re-barrel on your own rifle (only once it has a book). */
export function logEvent(career: Career, build: Build, event: { kind: 'proof'; load: number } | { kind: 'burst' } | { kind: 'rebarrel' }): Career {
  return update(career, build, false, (log) => {
    const season = career.season;
    const partId = build.parts.barrel;
    if (event.kind === 'proof') return add(log, { kind: 'proof', season, load: event.load });
    // A new barrel either way: the barrel count starts again.
    if (event.kind === 'burst') return add({ ...log, barrelRounds: 0 }, { kind: 'burst', season, partId });
    return add({ ...log, barrelRounds: 0 }, { kind: 'rebarrel', season, partId, rounds: log.barrelRounds });
  });
}

/** Names (or renames) the rifle on this action and bore, starting its book if it has none. */
export function nameRifle(career: Career, build: Build, name: string): Career {
  return update(career, build, true, (log) => {
    const clean = cleanRifleName(name, log.name);
    if (clean === log.name && log.entries.length > 0) return log;
    return add({ ...log, name: clean, build }, { kind: 'named', season: career.season, name: clean });
  });
}

/**
 * Hangs a rifle on the wall: its book closes. The parts stay on your
 * shelf for the next rifle; building on that action and bore again starts
 * a new book. The wall holds LOGBOOK.wallSize: the oldest comes down.
 */
export function retireRifle(career: Career, rifleId: number): Career | null {
  const log = career.rifles.find((r) => r.id === rifleId && r.retired === null);
  if (!log) return null;
  const hung = add({ ...log, retired: career.season }, { kind: 'retired', season: career.season });
  let rifles = career.rifles.map((r) => (r.id === rifleId ? hung : r));
  const hungUp = rifles.filter((r) => r.retired !== null).sort((a, b) => (a.retired ?? 0) - (b.retired ?? 0) || a.id - b.id);
  if (hungUp.length > LOGBOOK.wallSize) {
    const oldest = hungUp[0];
    rifles = rifles.filter((r) => r !== oldest);
  }
  return { ...career, rifles };
}

/** Rifles still in use, and the ones on the wall (most recently hung first). */
export function rack(career: Pick<Career, 'rifles'>): RifleLog[] {
  return career.rifles.filter((r) => r.retired === null);
}

export function wall(career: Pick<Career, 'rifles'>): RifleLog[] {
  return career.rifles.filter((r) => r.retired !== null).sort((a, b) => (b.retired ?? 0) - (a.retired ?? 0) || b.id - a.id);
}

/** "3 gold, 1 silver", or "no medals yet". */
export function medalLine(log: Pick<RifleLog, 'medals'>): string {
  const bits = (['gold', 'silver', 'bronze'] as const).filter((m) => log.medals[m] > 0).map((m) => `${log.medals[m]} ${m}`);
  return bits.length ? bits.join(', ') : 'no medals yet';
}

/** "Seasons 1 to 3", or "Season 2". */
export function seasonsLine(log: Pick<RifleLog, 'since' | 'retired'>, now: number): string {
  const end = log.retired ?? now;
  return end > log.since ? `Seasons ${log.since} to ${end}` : `Season ${log.since}`;
}
