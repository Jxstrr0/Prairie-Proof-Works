// Rifle logbooks (sim/logbook.ts): a rifle is its action and bore, its
// book starts at its first match (or when named), range events only go in
// an existing book, retiring hangs it on the wall, and saves keep it all.

import { describe, expect, it } from 'vitest';
import * as C from '../src/sim/career';
import {
  LOGBOOK,
  logEvent,
  logMatch,
  logRounds,
  medalLine,
  nameRifle,
  rack,
  retireRifle,
  rifleFor,
  seasonsLine,
  wall,
} from '../src/sim/logbook';
import { starterBuild, type Build } from '../src/sim/rifle';
import { cleanCareer } from '../src/save/codes';
import { entryText } from '../src/ui/logbook';

const bolt: Build = starterBuild('bolt-short', 'mid');
const match = (medal: 'gold' | 'silver' | 'bronze' | null, extra = {}) => ({ matchId: 'thaw-opener', medal, display: '140 of 150, 4 X', shooterId: 'jo', shots: 15, ...extra });

describe('a rifle’s book', () => {
  it('starts at the first match, with a default name, and counts matches, medals and rounds', () => {
    let c = C.newCareer();
    expect(rifleFor(c, bolt)).toBeUndefined();
    c = logMatch(c, bolt, match('gold'));
    c = logMatch(c, bolt, match(null));
    const log = rifleFor(c, bolt);
    expect(log?.name).toBe('Rifle No. 1');
    expect(log?.matches).toBe(2);
    expect(log?.medals).toEqual({ gold: 1, silver: 0, bronze: 0 });
    expect(log?.rounds).toBe(30);
    expect(log?.entries.map((e) => e.kind)).toEqual(['match', 'match']);
    expect(medalLine(log ?? { medals: { gold: 0, silver: 0, bronze: 0 } })).toBe('1 gold');
  });

  it('is the same rifle whatever parts change; another action or bore is another rifle', () => {
    let c = logMatch(C.newCareer(), bolt, match('silver'));
    const reparted: Build = { ...bolt, parts: { ...bolt.parts, barrel: 'barrel-heavy' } };
    c = logMatch(c, reparted, match('bronze'));
    expect(c.rifles).toHaveLength(1);
    expect(rifleFor(c, bolt)?.build.parts.barrel).toBe('barrel-heavy');
    c = logMatch(c, starterBuild('bolt-short', 'small'), match(null));
    expect(c.rifles).toHaveLength(2);
    expect(c.rifles[1]?.name).toBe('Rifle No. 2');
  });

  it('range rounds, proof stamps, bursts and re-barrels only go in a book that exists', () => {
    let c = C.newCareer();
    c = logRounds(c, bolt, 10);
    c = logEvent(c, bolt, { kind: 'proof', load: 1.3 });
    expect(c.rifles).toHaveLength(0);
    c = logMatch(c, bolt, match(null));
    c = logRounds(c, bolt, 10);
    c = logEvent(c, bolt, { kind: 'proof', load: 1.3 });
    c = logEvent(c, bolt, { kind: 'rebarrel' });
    const log = rifleFor(c, bolt);
    expect(log?.rounds).toBe(25);
    expect(log?.barrelRounds).toBe(0);
    const rebarrel = log?.entries[log.entries.length - 1];
    expect(rebarrel).toMatchObject({ kind: 'rebarrel', rounds: 25 });
    expect(entryText(rebarrel ?? { kind: 'retired', season: 1 })).toBe('Re-barrelled: a fresh light sporter barrel after 25 rounds.');
  });

  it('notes championship trophies with the match', () => {
    const c = logMatch(C.newCareer(), bolt, match('gold', { matchId: 'hoarfrost-championship', trophies: ['cup', 'cold-barrel'] }));
    expect(rifleFor(c, bolt)?.entries.map((e) => e.kind)).toEqual(['match', 'trophy', 'trophy']);
  });

  it('can be named before its first match, and renamed; names are tidied', () => {
    let c = nameRifle(C.newCareer(), bolt, '   Old    Faithful  ');
    expect(rifleFor(c, bolt)?.name).toBe('Old Faithful');
    c = nameRifle(c, bolt, '');
    expect(rifleFor(c, bolt)?.name).toBe('Old Faithful');
    c = nameRifle(c, bolt, 'x'.repeat(60));
    expect(rifleFor(c, bolt)?.name).toHaveLength(LOGBOOK.nameLength);
    expect(c.rifles).toHaveLength(1);
  });

  it('keeps only the newest lines, but never forgets the counts', () => {
    let c = C.newCareer();
    for (let i = 0; i < LOGBOOK.maxEntries + 10; i++) c = logMatch(c, bolt, match('bronze'));
    const log = rifleFor(c, bolt);
    expect(log?.entries).toHaveLength(LOGBOOK.maxEntries);
    expect(log?.matches).toBe(LOGBOOK.maxEntries + 10);
    expect(log?.medals.bronze).toBe(LOGBOOK.maxEntries + 10);
  });
});

describe('the wall', () => {
  it('a retired rifle hangs on the wall; the next match on that action and bore starts a new book', () => {
    let c = logMatch(C.newCareer(), bolt, match('gold'));
    const first = rifleFor(c, bolt);
    if (!first) throw new Error('no book');
    c = retireRifle(c, first.id) ?? c;
    expect(rifleFor(c, bolt)).toBeUndefined();
    expect(wall(c).map((r) => r.id)).toEqual([first.id]);
    expect(wall(c)[0]?.entries.at(-1)?.kind).toBe('retired');
    expect(retireRifle(c, first.id)).toBeNull();
    c = logMatch(c, bolt, match(null));
    expect(rack(c)).toHaveLength(1);
    expect(rifleFor(c, bolt)?.id).not.toBe(first.id);
  });

  it('holds so many; the oldest comes down', () => {
    let c = C.newCareer();
    for (let i = 0; i < LOGBOOK.wallSize + 2; i++) {
      c = logMatch(c, bolt, match(null));
      const log = rifleFor(c, bolt);
      c = (log && retireRifle(c, log.id)) || c;
    }
    expect(wall(c)).toHaveLength(LOGBOOK.wallSize);
    expect(wall(c).some((r) => r.id === 1)).toBe(false);
  });

  it('says which seasons a rifle shot', () => {
    expect(seasonsLine({ since: 1, retired: 3 }, 5)).toBe('Seasons 1 to 3');
    expect(seasonsLine({ since: 2, retired: null }, 2)).toBe('Season 2');
  });
});

describe('saves', () => {
  it('keep every book; older saves have none; broken ones are dropped or fixed', () => {
    let c = logMatch(C.newCareer(), bolt, match('gold', { trophies: ['cup'] }));
    c = nameRifle(c, bolt, 'Old Faithful');
    c = logEvent(c, bolt, { kind: 'proof', load: 1.35 });
    expect(cleanCareer(JSON.parse(JSON.stringify(c)))?.rifles).toEqual(c.rifles);
    const { rifles: _gone, ...old } = c;
    expect(cleanCareer(JSON.parse(JSON.stringify(old)))?.rifles).toEqual([]);
    const broken = {
      ...c,
      rifles: [
        { id: 0, layout: 'bolt-short', bore: 'mid' },
        { id: 5, layout: 'no-such-action', bore: 'mid' },
        { id: 6, layout: 'bolt-short', bore: 'mid', name: 42, entries: [{ kind: 'match', matchId: 'nowhere' }, { kind: 'rubbish' }, { kind: 'retired', season: 2 }], retired: 2 },
      ],
    };
    const cleaned = cleanCareer(broken)?.rifles ?? [];
    expect(cleaned.map((r) => r.id)).toEqual([6]);
    expect(cleaned[0]?.name).toBe('Rifle No. 6');
    expect(cleaned[0]?.entries).toEqual([{ kind: 'retired', season: 2 }]);
    expect(cleaned[0]?.build.layout).toBe('bolt-short');
  });
});
