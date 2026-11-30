// Save codes, build codes and backup files: round trips, and broken or
// edited input never gets into the game.
import { describe, expect, it } from 'vitest';
import { BORES } from '../src/data/bores';
import { LAYOUTS } from '../src/data/layouts';
import { SEASON } from '../src/data/season';
import {
  BUILD_PREFIX,
  SAVE_PREFIX,
  backupFileName,
  backupText,
  cleanCareer,
  decodeBuild,
  decodeSave,
  encodeBuild,
  encodeSave,
  parseBackup,
  type SaveData,
} from '../src/save/codes';
import { buyBuild, finishMatch, hireShooter, newCareer, payEntry } from '../src/sim/career';
import { playStage, startMatch } from '../src/sim/match';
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
