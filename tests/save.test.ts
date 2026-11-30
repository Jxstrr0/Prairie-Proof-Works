// Save codes, build codes and backup files: round trips, and broken or
// edited input never gets into the game.
import { describe, expect, it } from 'vitest';
import { BORES } from '../src/data/bores';
import { LAYOUTS } from '../src/data/layouts';
import { SEASON } from '../src/data/season';
import {
  BUILD_PREFIX,
  SAVE_PREFIX,
  SAVE_LIMITS,
  backupFileName,
  backupText,
  cleanCareer,
  cleanSave,
  decodeBuild,
  decodeSave,
  encodeBuild,
  encodeSave,
  parseBackup,
  type SaveData,
} from '../src/save/codes';
import { buyBuild, finishMatch, hireShooter, newCareer, payEntry } from '../src/sim/career';
import { availableCalls, isFinished, playStage, startMatch, type MatchState } from '../src/sim/match';
import { ORDER_BRIEFS } from '../src/data/orders';
import { assembleRifle, starterBuild } from '../src/sim/rifle';

function sampleSave(): SaveData {
  const build = starterBuild('bolt-short', 'mid');
  let career = hireShooter(newCareer(), 'priya');
  career = buyBuild(career, build) ?? career;
  career = payEntry(career) ?? career;
  career = finishMatch(career, { medal: 'bronze', display: '128 of 150, 2 X', total: 128 });
  const state = playStage(startMatch('silhouette', assembleRifle(build), 'priya', 'seed-1'), 'steady');
  return {
    v: 1,
    career,
    build,
    stamps: [['bolt-short|mid|x', 1.3]],
    live: { matchId: 'mud-season-steel', state },
    savedAt: 1_800_000_000_000,
  };
}

describe('save codes', () => {
  it('round-trip a whole game', () => {
    const data = sampleSave();
    const code = encodeSave(data);
    expect(code.startsWith(SAVE_PREFIX)).toBe(true);
    const back = decodeSave(code);
    expect(back?.career).toEqual(data.career);
    expect(back?.build).toEqual(data.build);
    expect(back?.stamps).toEqual(data.stamps);
    expect(back?.live?.matchId).toBe('mud-season-steel');
    expect(back?.live?.state.stages).toHaveLength(1);
  });

  it('survive spaces and line breaks around the code', () => {
    const code = encodeSave(sampleSave());
    const wrapped = `  ${code.slice(0, 20)}\n${code.slice(20)}  `;
    expect(decodeSave(wrapped)).not.toBeNull();
  });

  it('turn away anything that isn’t a good code', () => {
    expect(decodeSave('')).toBeNull();
    expect(decodeSave('hello')).toBeNull();
    expect(decodeSave(`${SAVE_PREFIX}not base64!!`)).toBeNull();
    expect(decodeSave(`${SAVE_PREFIX}${btoa('{"v":2}')}`)).toBeNull();
    expect(decodeSave(encodeBuild(starterBuild('lever', 'small')))).toBeNull();
  });

  it('drop a match in progress that no longer matches the calendar', () => {
    const data = sampleSave();
    const moved = { ...data, live: data.live ? { ...data.live, matchId: 'dog-days' } : null };
    expect(decodeSave(encodeSave(moved))?.live).toBeNull();
  });

  it('clean an edited career: unknown parts, bad numbers and a made-up shooter', () => {
    const career = cleanCareer({
      season: 2,
      next: 99,
      money: 'lots',
      owned: ['bolt-short', 'gold-plated-barrel', 'bolt-short'],
      tier: 9,
      shooterId: 'someone',
      results: [{ matchId: 'nope' }, { matchId: 'thaw-opener', medal: 'platinum', placings: [{ builderId: 'you', place: 1 }] }],
    });
    expect(career?.next).toBe(SEASON.length);
    expect(career?.money).toBe(newCareer().money);
    expect(career?.owned).toEqual(['bolt-short']);
    expect(career?.tier).toBe(0);
    expect(career?.shooterId).toBeNull();
    expect(career?.results).toHaveLength(1);
    expect(career?.results[0]?.medal).toBeNull();
    expect(career?.pastSeasons).toEqual([]);
    // Older saves have no second shooter, and no trophies.
    expect(career?.secondShooterId).toBeNull();
    expect(career?.trophies).toEqual([]);
  });

  it('take < and > out of names, so a shared code can never carry page markup', () => {
    const career = cleanCareer({
      designs: [{ id: 'own-abc-1', slot: 'barrel', material: 'steel', sliders: {}, season: 1, name: '<img src onerror=x>' }],
      rifles: [{ id: 1, layout: LAYOUTS[0]?.id, bore: BORES[0]?.id, name: 'Old <b>Faithful</b>', entries: [{ kind: 'named', season: 1, name: '<svg>' }] }],
    });
    const names = [career?.designs[0]?.name, career?.rifles[0]?.name, JSON.stringify(career?.rifles[0]?.entries)].join(' ');
    expect(career?.designs[0]?.name).toBe('img src onerror=x');
    expect(career?.rifles[0]?.name).toBe('Old bFaithful/b');
    expect(names).not.toMatch(/[<>]/);
  });

  it('keep known trophies and drop made-up ones', () => {
    const career = cleanCareer({ trophies: [{ id: 'cup', season: 2, shooterId: 'jo' }, { id: 'golden-goose', season: 1 }, 'cup'] });
    expect(career?.trophies).toEqual([{ id: 'cup', season: 2, shooterId: 'jo' }]);
  });

  it('keep a second shooter, but never the same one twice or a made-up one', () => {
    expect(cleanCareer({ shooterId: 'jo', secondShooterId: 'ray' })?.secondShooterId).toBe('ray');
    expect(cleanCareer({ shooterId: 'jo', secondShooterId: 'jo' })?.secondShooterId).toBeNull();
    expect(cleanCareer({ shooterId: 'jo', secondShooterId: 'nobody' })?.secondShooterId).toBeNull();
  });
});

// A save code or backup file can come from anyone, so nothing a save says
// may reach a screen as page markup (attack test, 30 Nov 2026: results and
// a match in progress still could, after 1.24.0.1 fixed the names).
describe('a save from anyone', () => {
  const NASTY = ['<img src=x onerror=alert(1)>', '"><svg onload=alert(1)>', "'><script>alert(1)</script>", '&lt;b&gt;', '`${alert(1)}`'];

  /** Every piece of text in a value, with where it sits. */
  function texts(value: unknown, at = 'save'): [string, string][] {
    if (typeof value === 'string') return [[at, value]];
    if (Array.isArray(value)) return value.flatMap((v, i) => texts(v, `${at}[${i}]`));
    if (typeof value === 'object' && value !== null) return Object.entries(value).flatMap(([k, v]) => [...texts(k, `${at} key`), ...texts(v, `${at}.${k}`)]);
    return [];
  }

  it('never keeps page markup in results, records, orders, stamps or a match in progress', () => {
    for (const bad of NASTY) {
      const raw = JSON.parse(JSON.stringify(sampleSave())) as Record<string, any>;
      const first = SEASON[0]?.id;
      raw.career.results = [
        {
          matchId: first,
          medal: 'gold',
          display: bad,
          placings: [
            { builderId: bad, place: 1, points: 10, display: bad, medal: 'gold', total: 1 },
            { builderId: 'you', place: 2, points: 7, display: bad, medal: null, total: 1 },
            { builderId: 'you', place: 3, points: 5, display: 'twice', medal: null, total: 1 },
          ],
        },
      ];
      raw.career.pastSeasons = [
        { season: 1, winnerId: bad, yourPlace: 1, yourPoints: 1 },
        { season: 2, winnerId: 'you', yourPlace: 1, yourPoints: 1 },
      ];
      raw.career.trophies = [{ id: 'cup', season: 1, shooterId: bad }];
      raw.career.orders = { taken: { briefId: ORDER_BRIEFS[0]?.id, build: raw.build, dueBefore: 3, tested: { key: bad, group: 'A', heat: 'A' } }, done: [], delivered: 0, rep: 0, lapsed: bad };
      raw.career.rifles = [{ id: 1, layout: LAYOUTS[0]?.id, bore: BORES[0]?.id, name: bad, entries: [{ kind: 'match', season: 1, matchId: first, medal: null, display: bad, shooterId: bad }] }];
      raw.stamps = [[bad, 1.3], ['bolt-short|mid|x', 1.3]];
      // The stage already shot says whatever it likes, numbers included.
      const stage = raw.live.state.stages[0];
      stage.spec.name = bad;
      stage.lines = [bad];
      stage.points = bad;
      stage.timeS = bad;
      stage.outOf100 = bad;
      stage[bad] = bad;

      const back = cleanSave(raw);
      expect(back).not.toBeNull();
      for (const [where, text] of texts(back)) expect(text, where).not.toMatch(/[<>]/);
      // Shown as plain words, and only shops and shooters the game knows.
      const career = back?.career;
      expect(career?.results[0]?.placings.map((p) => p.builderId)).toEqual(['you']);
      expect(career?.results[0]?.display).not.toMatch(/[<>&"'`]/);
      expect(career?.pastSeasons.map((p) => p.winnerId)).toEqual(['you']);
      expect(career?.trophies[0]?.shooterId).toBe('');
      expect(career?.orders.lapsed ?? '').not.toMatch(/[<>&"'`]/);
      expect(career?.orders.taken?.tested.key).toMatch(/^[A-Za-z0-9|,_-]+$/);
      expect(back?.stamps).toEqual([['bolt-short|mid|x', 1.3]]);
    }
  });

  it('shoots a match in progress again from its seed and calls, so made-up stages are never believed', () => {
    const data = sampleSave();
    const honest = JSON.parse(JSON.stringify(data.live?.state)) as MatchState;
    const raw = JSON.parse(JSON.stringify(data)) as Record<string, any>;
    const stage = raw.live.state.stages[0];
    stage.points = 9999;
    stage.outOf100 = 9999;
    stage.spec.name = 'Free gold';
    stage.shots = [];
    raw.live.state.heat = -50;
    raw.live.state.restsLeft = 99;
    const back = cleanSave(raw);
    expect(back?.live?.state.stages).toEqual(honest.stages);
    expect(back?.live?.state.heat).toBe(honest.heat);
    expect(back?.live?.state.restsLeft).toBe(honest.restsLeft);
  });

  it('brings your own match back exactly as it was, at every match of the season and after any calls', () => {
    const build = starterBuild('bolt-short', 'mid');
    SEASON.forEach((m, index) => {
      // Three ways through each match: always the first call open, always the last, and a mix.
      for (const pick of [0, 1, 2]) {
        let state = startMatch(m.type, assembleRifle(build), 'priya', `s3-${m.id}-1764500000000`, { level: 2, traits: [] });
        const career = { ...hireShooter(newCareer(), 'priya'), next: index };
        let stageNo = 0;
        while (!isFinished(state)) {
          const open = availableCalls(state);
          const call = open[pick === 0 ? 0 : pick === 1 ? open.length - 1 : (stageNo + index) % open.length] ?? 'steady';
          state = playStage(state, call);
          stageNo += 1;
          const back = decodeSave(encodeSave({ v: 1, career, build, stamps: [], live: { matchId: m.id, state }, savedAt: 1 }));
          expect(back?.live?.state, `${m.id}, stage ${stageNo}`).toEqual(state);
        }
      }
    });
  });

  it('drops a match in progress whose calls the game would never have allowed', () => {
    const data = sampleSave();
    for (const call of ['fly', '', null, 7, 'rest,rest', '__proto__']) {
      const raw = JSON.parse(JSON.stringify(data)) as Record<string, any>;
      raw.live.state.stages[0].call = call;
      expect(cleanSave(raw)?.live, String(call)).toBeNull();
    }
    // More stages than the match has, or a seed that isn't a plain short one.
    const long = JSON.parse(JSON.stringify(data)) as Record<string, any>;
    long.live.state.stages = Array.from({ length: 50 }, () => ({ call: 'steady' }));
    expect(cleanSave(long)?.live).toBeNull();
    const seeded = JSON.parse(JSON.stringify(data)) as Record<string, any>;
    seeded.live.state.seed = '<b>';
    expect(cleanSave(seeded)?.live).toBeNull();
    // The rest of the game still loads.
    expect(cleanSave(seeded)?.career).toEqual(data.career);
  });

  it('keeps long lists to a size no real game reaches, and turns away a code or file that is far too big', () => {
    const raw = JSON.parse(JSON.stringify(sampleSave())) as Record<string, any>;
    raw.career.pastSeasons = Array.from({ length: 5000 }, (_, i) => ({ season: i + 1, winnerId: 'you', yourPlace: 1, yourPoints: 1 }));
    raw.career.results = Array.from({ length: 5000 }, () => raw.career.results[0]);
    raw.stamps = Array.from({ length: 5000 }, (_, i) => [`bolt-short|mid|x${i}`, 1.3]);
    const back = cleanSave(raw);
    expect(back?.career.pastSeasons).toHaveLength(SAVE_LIMITS.pastSeasons);
    // (The newest are the ones kept.)
    expect(back?.career.pastSeasons.at(-1)?.season).toBe(5000);
    expect(back?.career.results.length).toBeLessThanOrEqual(SEASON.length);
    expect(back?.stamps).toHaveLength(SAVE_LIMITS.stamps);

    const code = encodeSave(sampleSave());
    expect(decodeSave(code)).not.toBeNull();
    expect(decodeSave(code + ' '.repeat(SAVE_LIMITS.codeLength))).toBeNull();
    const file = backupText([sampleSave(), null, null]);
    expect(parseBackup(file, 3)[0]).not.toBeNull();
    expect(parseBackup(file + '\n'.repeat(SAVE_LIMITS.backupLength), 3)).toEqual([null, null, null]);
  });
});

describe('build codes', () => {
  it('round-trip a rifle', () => {
    const build = starterBuild('falling-block', 'long');
    const code = encodeBuild(build);
    expect(code.startsWith(BUILD_PREFIX)).toBe(true);
    expect(decodeBuild(code)).toEqual(build);
  });

  it('turn away a part that doesn’t exist or sits in the wrong slot', () => {
    const build = starterBuild('lever', 'small');
    expect(decodeBuild(encodeBuild({ ...build, parts: { ...build.parts, barrel: 'laser-barrel' } }))).toBeNull();
    expect(decodeBuild(encodeBuild({ ...build, parts: { ...build.parts, barrel: build.parts.trigger } }))).toBeNull();
    expect(decodeBuild('PPWB1:%%%')).toBeNull();
  });
});

describe('backup files', () => {
  it('are named by date', () => {
    expect(backupFileName({ year: 2026, month: 3, day: 7 })).toBe('prairie-proof-works-backup-2026-03-07.txt');
  });

  it('hold each slot and read back into the same slots', () => {
    const data = sampleSave();
    const text = backupText([data, null, data]);
    expect(text).toContain('Slot 1: PPW1:');
    expect(text).not.toContain('Slot 2:');
    const slots = parseBackup(text, 3);
    expect(slots[0]?.career).toEqual(data.career);
    expect(slots[1]).toBeNull();
    expect(slots[2]?.career).toEqual(data.career);
  });

  it('skip broken lines and slots that don’t exist', () => {
    const code = encodeSave(sampleSave());
    const slots = parseBackup(`Slot 1: PPW1:broken\nSlot 7: ${code}\nnotes\nSlot 2: ${code}\r\n`, 3);
    expect(slots.map((s) => s !== null)).toEqual([false, true, false]);
  });
});
