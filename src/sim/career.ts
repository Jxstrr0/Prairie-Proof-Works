// The career: money in the bank, the parts you own, shop time before the
// next match, your shooter, and the season's results so far.
//
// Money is spent when you buy parts for a build (parts you already own
// are free to fit again), on range fees, proof shots and entry fees. It
// comes in from purses and your sponsor (data/sponsors.ts). Shop time is spent on range tests; between two
// matches you get a few shop days, about one per week of the gap.
//
// Everything returns a new Career; nothing here changes the one passed in.

import { LAYOUTS, PARTS, SLOTS, STARTING_MONEY, UNLOCKS, WORKSHOP, type Tier, type WorkshopTier } from '../data';
import { PLAYER_ID } from '../data/rivals';
import type { Medal } from './match';
import { SEASON, SHOP, type SeasonMatch } from '../data/season';
import { getSponsor, type Sponsor } from '../data/sponsors';
import type { Build } from './rifle';
import { raceMatch, standings, type Placing } from './rivals';

export interface SeasonResult {
  matchId: string;
  /** Null for no medal. */
  medal: Medal;
  /** "142 of 150, 6 X", or "Skipped". */
  display: string;
  fee: number;
  purse: number;
  /** What your sponsor paid for this match (0 with no sponsor, or skipped). */
  sponsorPay: number;
  skipped: boolean;
  /** Everyone's finish at this match, winner first (the points race). */
  placings: Placing[];
}

/** How an earlier season ended. */
export interface PastSeason {
  season: number;
  /** Builder of the Year's id ("you" for your shop). */
  winnerId: string;
  yourPlace: number;
  yourPoints: number;
}

export interface Career {
  season: number;
  /** Index in SEASON of the next match; SEASON.length once the season is over. */
  next: number;
  money: number;
  /** Ids of the layouts and parts you own. */
  owned: string[];
  /** Shop hours left before the next match. */
  shopHours: number;
  /** Your workshop level (0 the garage bay ... 5 the machine shop). */
  tier: Tier;
  /** Your hired shooter, or null before you hire one. */
  shooterId: string | null;
  /** Your sponsor this season, or null. Contracts run to the end of the season. */
  sponsorId: string | null;
  results: SeasonResult[];
  pastSeasons: PastSeason[];
}

/** The cheap starter parts (the first option in each slot) and the break-open layout: yours on day one. */
export function starterOwned(): string[] {
  const parts = SLOTS.map((s) => PARTS.find((p) => p.slot === s.id)?.id).filter((id): id is string => Boolean(id));
  return ['break-open', ...parts];
}

export function newCareer(): Career {
  return {
    season: 1,
    next: 0,
    money: STARTING_MONEY,
    owned: starterOwned(),
    shopHours: SHOP.daysBeforeOpener * SHOP.hoursPerDay,
    tier: 0,
    shooterId: null,
    sponsorId: null,
    results: [],
    pastSeasons: [],
  };
}

export interface Purchase {
  id: string;
  name: string;
  cost: number;
}

/** What you'd have to buy to build this rifle: the layout and parts you don't own yet. */
export function toBuy(build: Build, owned: readonly string[]): Purchase[] {
  const list: Purchase[] = [];
  const layout = LAYOUTS.find((l) => l.id === build.layout);
  if (layout && !owned.includes(layout.id)) list.push({ id: layout.id, name: layout.name, cost: layout.cost });
  for (const slot of SLOTS) {
    const part = PARTS.find((p) => p.id === build.parts[slot.id]);
    if (part && !owned.includes(part.id)) list.push({ id: part.id, name: part.name, cost: part.cost });
  }
  return list;
}

export function costToBuy(build: Build, owned: readonly string[]): number {
  return toBuy(build, owned).reduce((a, p) => a + p.cost, 0);
}

/** Buys everything this build still needs. Null if there isn't the money. */
export function buyBuild(career: Career, build: Build): Career | null {
  const list = toBuy(build, career.owned);
  const cost = list.reduce((a, p) => a + p.cost, 0);
  if (cost > career.money) return null;
  return { ...career, money: career.money - cost, owned: [...career.owned, ...list.map((p) => p.id)] };
}

/**
 * A part destroyed (a burst barrel): it's gone and must be bought again.
 * With the machine shop, a barrel is remade on the spot for part of its
 * price, if there's the money.
 */
export function scrapPart(career: Career, partId: string): Career {
  const part = PARTS.find((p) => p.id === partId);
  const remake = part && part.slot === 'barrel' && career.tier >= UNLOCKS.machineShop ? Math.round(part.cost * SHOP.remakeShare) : null;
  if (remake !== null && remake <= career.money) return { ...career, money: career.money - remake };
  return { ...career, owned: career.owned.filter((id) => id !== partId) };
}

/** The next workshop upgrade, or null at the machine shop. */
export function nextUpgrade(career: Career): WorkshopTier | null {
  return WORKSHOP.find((w) => w.tier === career.tier + 1) ?? null;
}

/** Builds the next workshop upgrade. Null if there isn't one or there isn't the money. */
export function buildUpgrade(career: Career): Career | null {
  const up = nextUpgrade(career);
  if (!up || up.cost > career.money) return null;
  return { ...career, tier: up.tier, money: career.money - up.cost };
}

export type TestId = 'grouping' | 'heat' | 'proof';

/** Shop hours a range test takes at your workshop level. */
export function testHours(test: TestId, tier: Tier): number {
  if (test === 'heat' && tier < UNLOCKS.heatChamber) return SHOP.awayHours.heat;
  if (test === 'proof' && tier < UNLOCKS.proofBench) return SHOP.awayHours.proof;
  return SHOP.testHours[test];
}

/** What one proof shot costs: at home with the proof bench, at the club without. */
export function proofFee(tier: Tier): number {
  return tier >= UNLOCKS.proofBench ? SHOP.proofFee : SHOP.clubProofFee;
}

/** Pays for a range test. Null if there isn't the shop time or the money. */
export function spendOnTest(career: Career, hours: number, fee: number): Career | null {
  if (hours > career.shopHours || fee > career.money) return null;
  return { ...career, shopHours: career.shopHours - hours, money: career.money - fee };
}

export function nextMatch(career: Career): SeasonMatch | null {
  return SEASON[career.next] ?? null;
}

export function seasonOver(career: Career): boolean {
  return career.next >= SEASON.length;
}

export function hireShooter(career: Career, shooterId: string): Career {
  return { ...career, shooterId };
}

/** Day of the season year, counting from 1 April, so January's biathlon comes last. */
export function seasonDay(m: SeasonMatch): number {
  const monthDays = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const fromApril = (m.month + 12 - 4) % 12; // April = 0 ... January = 9
  let days = m.day;
  for (let i = 0; i < fromApril; i++) days += monthDays[(3 + i) % 12] ?? 30;
  return days;
}

/** Shop days between one match and the next: about one per week of the gap. */
export function shopDaysBetween(a: SeasonMatch, b: SeasonMatch): number {
  const weeks = Math.round((seasonDay(b) - seasonDay(a)) / 7);
  return Math.min(SHOP.maxDays, Math.max(SHOP.minDays, weeks));
}

/** Moves on past the next match, recording what happened, and sets the shop time for the gap. */
function advance(career: Career, result: SeasonResult): Career {
  const done = SEASON[career.next];
  const following = SEASON[career.next + 1];
  const days = done && following ? shopDaysBetween(done, following) : 0;
  return {
    ...career,
    next: career.next + 1,
    results: [...career.results, result],
    shopHours: days * SHOP.hoursPerDay,
  };
}

export function canEnter(career: Career): boolean {
  const m = nextMatch(career);
  return Boolean(m) && (m?.fee ?? 0) <= career.money;
}

/** Pays the entry fee for the next match. Null if there isn't the money or the season is over. */
export function payEntry(career: Career): Career | null {
  const m = nextMatch(career);
  if (!m || m.fee > career.money) return null;
  return { ...career, money: career.money - m.fee };
}

/** What a medal pays at this match. */
export function purseFor(m: SeasonMatch, medal: Medal): number {
  return medal ? Math.round(m.purse * SHOP.medalShare[medal]) : 0;
}

/** Medals won so far this season. */
export function medalsThisSeason(career: Career): number {
  return career.results.filter((r) => r.medal).length;
}

/** Whether a sponsor will sign with you now: enough medals this season, or a good finish last season. */
export function sponsorOpen(career: Career, sponsor: Sponsor): boolean {
  const last = career.pastSeasons[career.pastSeasons.length - 1];
  const byPlace = sponsor.lastPlace > 0 && last !== undefined && last.yourPlace <= sponsor.lastPlace;
  return medalsThisSeason(career) >= sponsor.medals || byPlace;
}

/** Signs a sponsor for the rest of the season. Null if you already have one, or they won't sign yet. */
export function signSponsor(career: Career, sponsorId: string): Career | null {
  const sponsor = getSponsor(sponsorId);
  if (!sponsor || career.sponsorId || seasonOver(career) || !sponsorOpen(career, sponsor)) return null;
  return { ...career, sponsorId };
}

/** What your sponsor pays for a match you entered. */
export function sponsorPayFor(career: Career, medal: Medal): number {
  const sponsor = getSponsor(career.sponsorId);
  return sponsor ? sponsor.perMatch + (medal ? sponsor.perMedal : 0) : 0;
}

/** Your score at a match, from matchResult. */
export interface YourScore {
  medal: Medal;
  display: string;
  /** Rings, plates, points or seconds: what places you against the rivals. */
  total: number;
}

/** Records the next match's result (entry already paid), places everyone and pays out the purse and the sponsor. */
export function finishMatch(career: Career, score: YourScore): Career {
  const m = nextMatch(career);
  if (!m) return career;
  const purse = purseFor(m, score.medal);
  const sponsorPay = sponsorPayFor(career, score.medal);
  const placings = raceMatch(m, career.season, career.next, { builderId: PLAYER_ID, ...score });
  return advance(
    { ...career, money: career.money + purse + sponsorPay },
    { matchId: m.id, medal: score.medal, display: score.display, fee: m.fee, purse, sponsorPay, skipped: false, placings },
  );
}

/** Sits out the next match: no fee, no purse, no points. The rivals shoot it anyway. */
export function skipMatch(career: Career): Career {
  const m = nextMatch(career);
  if (!m) return career;
  const placings = raceMatch(m, career.season, career.next, null);
  return advance(career, { matchId: m.id, medal: null, display: 'Skipped', fee: 0, purse: 0, sponsorPay: 0, skipped: true, placings });
}

/** This season's points table so far. */
export function seasonStandings(career: Career): ReturnType<typeof standings> {
  return standings(career.results.map((r) => r.placings));
}

/** Starts the next season: same shop, money and parts, fresh calendar, no sponsor yet. Notes who won the last one. */
export function startNextSeason(career: Career): Career {
  const table = seasonStandings(career);
  const mine = table.find((row) => row.builderId === PLAYER_ID);
  const past: PastSeason = {
    season: career.season,
    winnerId: table[0]?.builderId ?? PLAYER_ID,
    yourPlace: mine?.place ?? table.length,
    yourPoints: mine?.points ?? 0,
  };
  return {
    ...career,
    season: career.season + 1,
    next: 0,
    results: [],
    pastSeasons: [...career.pastSeasons, past],
    sponsorId: null,
    shopHours: SHOP.daysBeforeOpener * SHOP.hoursPerDay,
  };
}

/** "2 days 5 h", "6 h", "no time" */
export function shopTimeLabel(hours: number): string {
  if (hours <= 0) return 'no shop time';
  const days = Math.floor(hours / SHOP.hoursPerDay);
  const rest = hours % SHOP.hoursPerDay;
  const d = days ? `${days} ${days === 1 ? 'day' : 'days'}` : '';
  const h = rest ? `${rest} h` : '';
  return [d, h].filter(Boolean).join(' ');
}
