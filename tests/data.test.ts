import { describe, expect, it } from 'vitest';
import {
  BORES,
  LAYOUTS,
  PARTS,
  SLOTS,
  STATS,
  WORKSHOP,
  getLayout,
  getPart,
  optionsFor,
} from '../src/data';
import { validateData } from '../src/data/validate';
import { CALLS, MATCH_TYPES, RIVAL_SHOOTERS, SHOOTERS } from '../src/data/matches';
import { RIVALS } from '../src/data/rivals';
import { GLOSSARY, LESSONS, TOUR } from '../src/data/help';
import { SEASON } from '../src/data/season';
import { SPONSORS } from '../src/data/sponsors';
import { TRAITS } from '../src/data/growth';
import { BANTER, BEATS } from '../src/data/story';

describe('data tables', () => {
  it('pass every check in validate.ts', () => {
    expect(validateData()).toEqual([]);
  });

  it('have the planned sizes', () => {
    expect(BORES).toHaveLength(3);
    expect(LAYOUTS).toHaveLength(10);
    expect(SLOTS).toHaveLength(9);
    expect(STATS).toHaveLength(6);
    expect(WORKSHOP).toHaveLength(6);
  });

  it('offer every slot at least one option on every rifle from day one', () => {
    for (const layout of LAYOUTS) {
      for (const bore of layout.bores) {
        for (const slot of SLOTS) {
          expect(optionsFor(slot.id, layout.id, bore, 0).length, `${layout.id}/${bore}/${slot.id}`).toBeGreaterThan(0);
        }
      }
    }
  });

  it('keep biathlon-only parts on the straight-pull', () => {
    expect(optionsFor('stock', 'bolt-medium', 'mid', 5).map((p) => p.id)).not.toContain('stock-biathlon');
    expect(optionsFor('stock', 'straight-pull', 'small', 5).map((p) => p.id)).toContain('stock-biathlon');
  });

  it('lock parts until the workshop grows', () => {
    expect(optionsFor('barrel', 'bolt-medium', 'mid', 0).map((p) => p.id)).not.toContain('barrel-shop-made');
    expect(optionsFor('barrel', 'bolt-medium', 'mid', 5).map((p) => p.id)).toContain('barrel-shop-made');
  });

  it('look things up by id', () => {
    expect(getLayout('lever').name).toBe('Lever action');
    expect(getPart('barrel-heavy').slot).toBe('barrel');
    expect(() => getPart('nope')).toThrow();
  });
});

// The game's ground rules: sport only, made-up everything. These catch the
// obvious slips; a human read is still the real check.
describe('ground rules for names and text', () => {
  const text = [
    ...BORES.flatMap((b) => [b.name, b.blurb]),
    ...LAYOUTS.flatMap((l) => [l.name, l.blurb]),
    ...SLOTS.flatMap((s) => [s.name, s.blurb, s.maker]),
    ...PARTS.flatMap((p) => [p.name, p.blurb]),
    ...STATS.flatMap((s) => [s.name, s.blurb]),
    ...WORKSHOP.flatMap((w) => [w.name, w.blurb]),
    ...MATCH_TYPES.flatMap((m) => [m.name, m.blurb, ...m.stages.map((st) => st.name)]),
    ...CALLS.flatMap((c) => [c.name, c.blurb]),
    ...SHOOTERS.flatMap((x) => [x.name, x.line]),
    ...RIVAL_SHOOTERS.flatMap((x) => [x.name, x.line]),
    ...RIVALS.flatMap((r) => [r.shop, r.builder, r.blurb]),
    ...SEASON.flatMap((m) => [m.name, m.range]),
    ...TOUR.flatMap((t) => [t.title, t.text]),
    ...LESSONS.flatMap((l) => [l.title, ...l.paragraphs]),
    ...GLOSSARY.flatMap((g) => [g.term, g.meaning]),
    ...SPONSORS.flatMap((x) => [x.name, x.blurb]),
    ...TRAITS.flatMap((t) => [t.name, t.blurb]),
    ...Object.values(BANTER).flatMap((moments) => Object.values(moments).flat()),
    ...Object.values(BEATS).flatMap((beats) => Object.values(beats)),
  ];

  const banned: [RegExp, string][] = [
    [/\bhunt|\bgame animal|\bdeer\b|\bmoose\b|\belk\b|\bduck|\bgopher|\bcoyote|\bvarmint|\bpredator/i, 'hunting or animals'],
    [/\bcombat\b|\btactical\b|\bmilitary\b|\bsniper\b|\bassault\b|\bpolice\b/i, 'combat'],
    // ("Grain Line Stocks", the stock maker, means wood grain, so it's allowed.)
    [/\bpowder\b|\bgrains?\b(?! line stocks)|\bprimer\b|\breload(ing)? data\b/i, 'ammo detail'],
    // (A dot right after a digit is a decimal, like a ×1.25 proof load, not a cartridge size.)
    [/(?<!\d)\.\d{2,3}\b|\b\d{1,2}(\.\d)?\s?mm\b|\bcal(ibre|iber)?\b/i, 'real cartridge sizes'],
    [/\b(remington|winchester|ruger|savage|browning|anschütz|anschutz|sako|tikka|mauser|marlin|henry|lapua|accuracy international|cz)\b/i, 'real makers'],
  ];

  it.each(banned)('never mention %s', (pattern, what) => {
    const hits = text.filter((t) => pattern.test(t));
    expect(hits, `found ${what}`).toEqual([]);
  });
});
