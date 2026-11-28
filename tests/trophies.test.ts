// The trophy cabinet: what's on the shelf, in what order, and the drawings.
import { describe, expect, it } from 'vitest';
import { newCareer } from '../src/sim/career';
import { cabinet, cabinetHtml, trophyListHtml, trophySvg } from '../src/ui/trophies';

describe('the trophy cabinet', () => {
  it('is empty, with a word on how to fill it, for a new shop', () => {
    expect(cabinet(newCareer())).toEqual([]);
    expect(cabinetHtml(newCareer())).toMatch(/Empty for now/);
  });

  it('holds championship trophies and Builder of the Year plaques, newest season first', () => {
    const career = {
      ...newCareer(),
      trophies: [
        { id: 'plate' as const, season: 1, shooterId: 'jo' },
        { id: 'cold-barrel' as const, season: 2, shooterId: 'annika' },
        { id: 'cup' as const, season: 2, shooterId: 'annika' },
      ],
      pastSeasons: [
        { season: 1, winnerId: 'you', yourPlace: 1, yourPoints: 88 },
        { season: 2, winnerId: 'gustafson', yourPlace: 2, yourPoints: 70 },
      ],
    };
    const shelf = cabinet(career);
    expect(shelf.map((t) => `${t.season} ${t.kind}`)).toEqual(['2 cup', '2 cold-barrel', '1 plate', '1 plaque']);
    expect(shelf[0]?.line).toBe('Shot by Annika Brekke');
    expect(shelf[3]?.line).toBe('88 points');
    const html = cabinetHtml(career);
    expect(html).toContain('The Hoarfrost Cup');
    expect(html).toContain('Builder of the Year');
  });

  it('draws every trophy as decoration, coloured from the theme', () => {
    for (const kind of ['cup', 'plate', 'cold-barrel', 'plaque'] as const) {
      const svg = trophySvg(kind);
      expect(svg).toContain('aria-hidden="true"');
      // Colours come from CSS variables only, so both themes work.
      expect(svg).not.toMatch(/#[0-9a-f]{3,6}\b/i);
    }
    expect(trophyListHtml([])).toBe('');
    expect(trophyListHtml([{ id: 'cup', season: 1, shooterId: 'jo' }])).toContain('Shot by Jo Kowalchuk.');
  });
});
