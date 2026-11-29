// Sponsors: who signs, what they pay, and that a new season starts fresh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SPONSORS, getSponsor } from '../src/data/sponsors';
import { SHOP } from '../src/data/season';
import { cleanCareer } from '../src/save/codes';
import {
  finishMatch,
  hireShooter,
  newCareer,
  payEntry,
  signSponsor,
  skipMatch,
  sponsorOpen,
  startNextSeason,
  type Career,
} from '../src/sim/career';

const fresh = (): Career => hireShooter(newCareer(), 'jo');

describe('sponsors', () => {
  it('uses only sponsors from the approved names list, each once', () => {
    const names = readFileSync(join(import.meta.dirname, '..', 'docs', 'NAMES.md'), 'utf8');
    for (const s of SPONSORS) expect(names, s.name).toContain(`**${s.name}**`);
    expect(new Set(SPONSORS.map((s) => s.id)).size).toBe(SPONSORS.length);
  });

  it('lets a new shop sign only the small sponsors', () => {
    const open = SPONSORS.filter((s) => sponsorOpen(fresh(), s)).map((s) => s.id);
    expect(open).toEqual(['early-bird', 'hayloft', 'chinook']);
    expect(signSponsor(fresh(), 'square-deal')).toBeNull();
  });

  it('signs one sponsor at a time', () => {
    const signed = signSponsor(fresh(), 'early-bird');
    expect(signed?.sponsorId).toBe('early-bird');
    expect(signSponsor(signed as Career, 'hayloft')).toBeNull();
  });

  it('pays for each match entered, more for a medal, nothing for a skip', () => {
    const sponsor = getSponsor('hayloft');
    if (!sponsor) throw new Error('missing sponsor');
    let c = signSponsor(fresh(), 'hayloft') as Career;
    const before = c.money;
    c = payEntry(c) as Career;
    const fee = before - c.money;
    c = finishMatch(c, { medal: null, display: '120 of 150', total: 120 });
    expect(c.money).toBe(before - fee + sponsor.perMatch);
    expect(c.results[0]?.sponsorPay).toBe(sponsor.perMatch);

    const beforeSkip = c.money;
    c = skipMatch(c);
    // Only the repair jobs pay for a skip: nothing from the sponsor.
    expect(c.money).toBe(beforeSkip + SHOP.repairPay);
    expect(c.results[1]?.sponsorPay).toBe(0);

    c = payEntry(c) as Career;
    c = finishMatch(c, { medal: 'gold', display: '30 of 30', total: 30 });
    expect(c.results[2]?.sponsorPay).toBe(sponsor.perMatch + sponsor.perMedal);
  });

  it('opens bigger sponsors after medals or a good season, and starts each season unsigned', () => {
    let c = signSponsor(fresh(), 'chinook') as Career;
    for (let i = 0; i < 2; i++) c = finishMatch(payEntry(c) as Career, { medal: 'bronze', display: '', total: 1 });
    expect(sponsorOpen(c, getSponsor('gumbo') as never)).toBe(true);
    expect(sponsorOpen(c, getSponsor('bulldog') as never)).toBe(false);

    const next = startNextSeason(c);
    expect(next.sponsorId).toBeNull();
    // A top-3 finish last season opens the middle sponsors from day one.
    const topThree = { ...next, pastSeasons: [{ season: 1, winnerId: 'you', yourPlace: 1, yourPoints: 50 }] };
    expect(sponsorOpen(topThree, getSponsor('square-deal') as never)).toBe(true);
  });

  it('keeps the sponsor through a save, and drops an unknown one', () => {
    const c = signSponsor(fresh(), 'early-bird') as Career;
    expect(cleanCareer(JSON.parse(JSON.stringify(c)))?.sponsorId).toBe('early-bird');
    expect(cleanCareer({ ...c, sponsorId: 'nobody' })?.sponsorId).toBeNull();
  });
});
