// Shooter growth: skill levels by match type, traits from what happens on
// the line, signature traits, rival growth, and old saves loading.
import { describe, expect, it } from 'vitest';
import { LEVELS, RIVAL_GROWTH, SIGNATURE, TRAITS } from '../src/data/growth';
import { SHOOTERS } from '../src/data/matches';
import { TUNING } from '../src/data/tuning';
import { cleanCareer, cleanSave } from '../src/save/codes';
import { bestShooterFor, hireSecondShooter, hireShooter, newCareer } from '../src/sim/career';
import { NO_FORM, formFor, levelFor, rivalForm, type Form } from '../src/sim/form';
import { growCareer, matchesToNextLevel, outingFrom, recordOuting, traitNeeds, traitProgress, type Outing } from '../src/sim/growth';
import { isFinished, matchResult, playStage, shooterSkill, startMatch } from '../src/sim/match';
import { assembleRifle, starterBuild } from '../src/sim/rifle';

function outing(over: Partial<Outing> = {}): Outing {
  return { shooterId: 'jo', typeId: 'benchrest', season: 1, medal: null, counts: {}, ...over };
}

describe('shooter growth', () => {
  it('levels up a match type by the table, one track per type', () => {
    expect(LEVELS.matches.map((n) => levelFor(n))).toEqual([1, 2, 3, 4, 5]);
    expect(levelFor(0)).toBe(0);
    let growth = {};
    const levels: number[] = [];
    for (let i = 0; i < 12; i++) {
      const r = recordOuting(growth, outing());
      growth = r.growth;
      for (const n of r.news) if (n.kind === 'level') levels.push(n.level);
    }
    expect(levels).toEqual([1, 2, 3, 4, 5]);
    expect(formFor(growth, 'jo', 'benchrest').level).toBe(5);
    expect(formFor(growth, 'jo', 'long-range').level).toBe(0);
    expect(matchesToNextLevel(undefined, 'benchrest')).toBe(1);
  });

  it('says so the first time a shooter shoots for you', () => {
    const first = recordOuting({}, outing());
    expect(first.news[0]).toEqual({ kind: 'first', shooterId: 'jo' });
    expect(recordOuting(first.growth, outing()).news.some((n) => n.kind === 'first')).toBe(false);
  });

  it('earns traits from the counters, and a signature trait in half the time', () => {
    const wind = TRAITS.find((t) => t.id === 'wind-reader');
    if (!wind) throw new Error('no wind-reader');
    expect(SIGNATURE.ray).toBe('wind-reader');
    expect(traitNeeds(wind, 'ray')).toBe(Math.ceil(wind.count / 2));
    expect(traitNeeds(wind, 'jo')).toBe(wind.count);
    const half = { windy: traitNeeds(wind, 'ray') };
    const ray = recordOuting({}, outing({ shooterId: 'ray', counts: half }));
    expect(ray.growth.ray?.traits).toContain('wind-reader');
    expect(ray.news).toContainEqual({ kind: 'trait', shooterId: 'ray', traitId: 'wind-reader' });
    const jo = recordOuting({}, outing({ counts: half }));
    expect(jo.growth.jo?.traits).not.toContain('wind-reader');
  });

  it('counts medals and seasons, and Line veteran comes with the third season', () => {
    let growth = {};
    for (const season of [1, 1, 2, 3]) growth = recordOuting(growth, outing({ season, medal: 'gold' })).growth;
    const record = (growth as Record<string, { counts: Record<string, number>; seasons: number[]; traits: string[] }>).jo;
    expect(record?.seasons).toEqual([1, 2, 3]);
    expect(record?.counts.medals).toBe(4);
    expect(record?.traits).toContain('veteran');
  });

  it('every shooter has a signature trait that exists', () => {
    for (const s of SHOOTERS) expect(TRAITS.some((t) => t.id === SIGNATURE[s.id]), s.id).toBe(true);
  });

  it('reads a finished match: strong-wind, lull, timed, plate and cold stages', () => {
    let state = startMatch('biathlon', assembleRifle(starterBuild('straight-pull', 'small')), 'annika', 'g1');
    while (!isFinished(state)) state = playStage(state, 'steady');
    const o = outingFrom(state, 2, 'bronze');
    expect(o.counts.cold).toBe(state.stages.length);
    expect(o.counts.timed).toBe(state.stages.length);
    expect(o.counts.plates).toBe(state.stages.length);
    expect(o).toMatchObject({ shooterId: 'annika', typeId: 'biathlon', season: 2, medal: 'bronze' });

    let lr = startMatch('long-range', assembleRifle(starterBuild('bolt-medium', 'mid')), 'ray', 'g2');
    while (!isFinished(lr)) lr = playStage(lr, 'lull');
    // Only two lulls a match: the third stage is shot steady.
    expect(outingFrom(lr, 1, null).counts.lulls).toBe(Math.min(lr.stages.length, TUNING.match.lullsPerMatch));
  });

  it('growCareer records the match for whoever shot it', () => {
    let state = startMatch('benchrest', assembleRifle(starterBuild('bolt-short', 'mid')), 'jo', 'g3');
    while (!isFinished(state)) state = playStage(state, 'steady');
    const { career, news } = growCareer(hireShooter(newCareer(), 'jo'), state, null);
    expect(career.growth.jo?.matches.benchrest).toBe(1);
    expect(news.map((n) => n.kind)).toEqual(['first', 'level']);
  });

  it('shows what each shooter is working towards, closest first', () => {
    const list = traitProgress({ matches: {}, counts: { jams: 1 }, traits: [], seasons: [] }, 'hank');
    expect(list[0]?.trait.id).toBe('jam-drill');
    expect(list).toHaveLength(TRAITS.length);
  });
});

describe('growth on match day', () => {
  it('levels and traits add skill, up to the cap', () => {
    const base = shooterSkill('long-range', 'jo');
    expect(shooterSkill('long-range', 'jo', NO_FORM)).toBe(base);
    expect(shooterSkill('long-range', 'jo', { level: 2, traits: [] })).toBeCloseTo(base + 2 * LEVELS.skillPerLevel);
    expect(shooterSkill('benchrest', 'jo', { level: 5, traits: ['veteran'] })).toBeLessThanOrEqual(LEVELS.skillCap);
    expect(shooterSkill('benchrest', 'jo')).toBe(TUNING.match.skillBest);
  });

  it('a grown shooter scores better on average, but not out of sight', () => {
    const rifle = assembleRifle(starterBuild('bolt-medium', 'mid'));
    const average = (form: Form): number => {
      let sum = 0;
      for (let i = 0; i < 40; i++) {
        let s = startMatch('long-range', rifle, 'jo', `grow${i}`, form);
        while (!isFinished(s)) s = playStage(s, 'steady');
        sum += matchResult(s, 0, 0).total;
      }
      return sum / 40;
    };
    const fresh = average(NO_FORM);
    const grown = average({ level: 5, traits: ['wind-reader', 'veteran'] });
    expect(grown).toBeGreaterThan(fresh);
    expect(grown).toBeLessThan(fresh * 1.25);
  });

  it('Jam drill halves the time lost to a jam', () => {
    // A heavy falling-block, pushed hard on every stage, jams on the speed steel.
    const rifle = assembleRifle(starterBuild('falling-block', 'long'));
    const run = (form: Form) => {
      let s = startMatch('speed-steel', rifle, 'dev', 'j0', form);
      while (!isFinished(s)) s = playStage(s, 'push');
      return s.stages;
    };
    const plain = run(NO_FORM);
    const drilled = run({ level: 0, traits: ['jam-drill'] });
    const i = plain.findIndex((s) => s.jammed);
    expect(i).toBeGreaterThanOrEqual(0);
    expect(drilled[i]?.timeS).toBeCloseTo((plain[i]?.timeS ?? 0) - TUNING.match.jamClearS / 2, 0);
  });

  it('rival shooters grow a level a season, up to their cap', () => {
    expect(rivalForm(1)).toEqual(NO_FORM);
    expect(rivalForm(2).level).toBe(1);
    expect(rivalForm(99).level).toBe(RIVAL_GROWTH.maxLevel);
  });

  it('sends the shooter with the most skill to the line', () => {
    const career = { ...hireShooter(newCareer(), 'jo'), season: 2, money: 5000 };
    const two = hireSecondShooter(career, 'dev');
    if (!two) throw new Error('no second shooter');
    expect(bestShooterFor(two, 'benchrest')).toBe('jo');
    expect(bestShooterFor(two, 'speed-steel')).toBe('dev');
    // Dev has shot a lot of long range; Jo hasn't. Neither is best at it.
    const grown = { ...two, growth: { dev: { matches: { 'long-range': 8 }, counts: {}, traits: [], seasons: [1] } } };
    expect(bestShooterFor(two, 'long-range')).toBe('jo');
    expect(bestShooterFor(grown, 'long-range')).toBe('dev');
  });
});

describe('growth in saves', () => {
  it('old careers load with no growth', () => {
    expect(cleanCareer({ shooterId: 'jo' })?.growth).toEqual({});
  });

  it('keeps known shooters, types, counters and traits only', () => {
    const career = cleanCareer({
      growth: {
        jo: { matches: { benchrest: 3, nonsense: 4, lever: -2 }, counts: { lulls: 2.4, bogus: 9 }, traits: ['patient', 'flying', 'patient'], seasons: [1, 1, 2] },
        stranger: { matches: { benchrest: 3 } },
        ray: 'not a record',
      },
    });
    expect(career?.growth).toEqual({ jo: { matches: { benchrest: 3 }, counts: { lulls: 2 }, traits: ['patient'], seasons: [1, 2] } });
  });

  it('a match in progress from before growth loads with no form', () => {
    const build = starterBuild('bolt-short', 'mid');
    const state = playStage(startMatch('benchrest', assembleRifle(build), 'jo', 'live'), 'steady');
    const { form: _dropped, ...old } = state;
    const career = { ...hireShooter(newCareer(), 'jo') };
    const save = cleanSave({ v: 1, career, build, stamps: [], live: { matchId: 'thaw-opener', state: old }, savedAt: 0 });
    expect(save?.live?.state.form).toEqual(NO_FORM);
    const withForm = cleanSave({ v: 1, career, build, stamps: [], live: { matchId: 'thaw-opener', state: { ...state, form: { level: 9, traits: ['patient', 'x'] } } }, savedAt: 0 });
    expect(withForm?.live?.state.form).toEqual({ level: LEVELS.matches.length, traits: ['patient'] });
  });
});

describe('growth on screen', () => {
  it('words the news and draws the cards without a broken value', async () => {
    const { growthNewsText, shooterCardHtml, starsText, yourShootersHtml } = await import('../src/ui/shooters');
    expect(starsText(2)).toBe('★★☆☆☆');
    expect(growthNewsText({ kind: 'level', shooterId: 'ray', typeId: 'long-range', level: 2 })).toBe('Ray is up to level 2 at long range (★★☆☆☆).');
    expect(growthNewsText({ kind: 'trait', shooterId: 'hank', traitId: 'jam-drill' })).toMatch(/^Hank picked up a trait: Jam drill\./);
    const career = { ...hireShooter(newCareer(), 'jo'), growth: { jo: { matches: { benchrest: 4 }, counts: { lulls: 2 }, traits: ['veteran' as const], seasons: [1, 2, 3] } } };
    for (const s of SHOOTERS) expect(shooterCardHtml(career, s.id), s.id).not.toMatch(/NaN|undefined|null/);
    const card = yourShootersHtml(career);
    expect(card).toContain('Jo Kowalchuk');
    expect(card).toContain('Line veteran');
    expect(card).toContain('level 3 of 5');
  });
});
