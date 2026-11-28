// Story beats and rival banter: who speaks, which moment, the same line
// every time for the same match, and every rival and shooter has words.
import { describe, expect, it } from 'vitest';
import { LEVELS } from '../src/data/growth';
import { SHOOTERS } from '../src/data/matches';
import { PLAYER_ID, RIVALS } from '../src/data/rivals';
import { BANTER, BEATS } from '../src/data/story';
import { recordOuting } from '../src/sim/growth';
import type { Placing } from '../src/sim/rivals';
import { banterAfterMatch, banterSeasonEnd, storyBeats } from '../src/sim/story';
import { banterHtml, beatsHtml } from '../src/ui/story';

function placings(order: string[]): Placing[] {
  return order.map((builderId, i) => ({ builderId, place: i + 1, points: 0, display: '', medal: null, total: 0 }));
}

describe('rival banter', () => {
  it('every rival has at least two lines for every moment', () => {
    for (const r of RIVALS) {
      const lines = BANTER[r.id];
      expect(lines, r.id).toBeDefined();
      for (const list of Object.values(lines ?? {})) expect(list.length, r.id).toBeGreaterThanOrEqual(2);
    }
  });

  it('the rival just ahead of you has a word, or the one just behind if you won', () => {
    const second = banterAfterMatch(placings(['hailstone', PLAYER_ID, 'gustafson', 'fencepost', 'quarterline']), 'a');
    expect(second?.rivalId).toBe('hailstone');
    expect(BANTER.hailstone?.beatYou).toContain(second?.text);
    const first = banterAfterMatch(placings([PLAYER_ID, 'quarterline', 'gustafson', 'fencepost', 'hailstone']), 'a');
    expect(first?.rivalId).toBe('quarterline');
    expect(BANTER.quarterline?.lostToYou).toContain(first?.text);
  });

  it('the winner speaks when you sat it out', () => {
    const said = banterAfterMatch(placings(['fencepost', 'gustafson', 'hailstone', 'quarterline']), 'b');
    expect(said?.builder).toBe('Lyle Trask');
    expect(BANTER.fencepost?.wonIt).toContain(said?.text);
  });

  it('says the same line for the same match, and varies between matches', () => {
    const order = placings(['gustafson', PLAYER_ID, 'fencepost', 'hailstone', 'quarterline']);
    expect(banterAfterMatch(order, 's1-thaw-opener')).toEqual(banterAfterMatch(order, 's1-thaw-opener'));
    const seen = new Set(Array.from({ length: 30 }, (_, i) => banterAfterMatch(order, `s${i}`)?.text));
    expect(seen.size).toBeGreaterThan(1);
  });

  it('at season’s end: the winner, or the runner-up when you won', () => {
    expect(BANTER.gustafson?.wonSeason).toContain(banterSeasonEnd([{ builderId: 'gustafson' }, { builderId: PLAYER_ID }], 'e')?.text);
    expect(BANTER.hailstone?.youWonSeason).toContain(banterSeasonEnd([{ builderId: PLAYER_ID }, { builderId: 'hailstone' }], 'e')?.text);
    expect(banterSeasonEnd([], 'e')).toBeNull();
  });
});

describe('story beats', () => {
  it('every shooter has a line for every beat', () => {
    for (const s of SHOOTERS) for (const line of Object.values(BEATS[s.id] ?? {})) expect(line.length, s.id).toBeGreaterThan(10);
    for (const s of SHOOTERS) expect(Object.keys(BEATS[s.id] ?? {})).toHaveLength(4);
  });

  it('first match, first medal, top level and third season', () => {
    const outing = { shooterId: 'priya', typeId: 'silhouette' as const, season: 1, medal: 'bronze' as const, counts: {} };
    const first = recordOuting({}, outing);
    expect(storyBeats(first.news).map((b) => b.text)).toEqual([BEATS.priya?.first, BEATS.priya?.firstMedal]);
    expect(storyBeats(recordOuting(first.growth, outing).news)).toEqual([]);
    const top = storyBeats([{ kind: 'level', shooterId: 'ray', typeId: 'long-range', level: LEVELS.matches.length }]);
    expect(top[0]?.text).toContain('long range');
    expect(top[0]?.text).not.toContain('{type}');
    expect(storyBeats([{ kind: 'trait', shooterId: 'hank', traitId: 'veteran' }])[0]?.text).toBe(BEATS.hank?.veteran);
  });

  it('draws quotes without a broken value', () => {
    expect(beatsHtml([{ shooterId: 'jo', text: 'Hi' }])).toContain('Jo Kowalchuk');
    expect(banterHtml(null)).toBe('');
    expect(banterHtml({ rivalId: 'gustafson', builder: 'Ingrid Gustafson', shop: 'Fieldstone Rifleworks', text: 'Hm.' })).toContain('Fieldstone Rifleworks');
  });
});
