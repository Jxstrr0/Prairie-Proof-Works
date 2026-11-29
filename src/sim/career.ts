// The career: money in the bank, the parts you own, shop time before the
// next match, your shooter (and later a second one), and the season's
// results so far.
//
// Money is spent when you buy parts for a build (parts you already own
// are free to fit again), on range fees, proof shots and entry fees. It
// comes in from purses and your sponsor (data/sponsors.ts). Shop time is spent on range tests; between two
// matches you get a few shop days, about one per week of the gap.
//
// Everything returns a new Career; nothing here changes the one passed in.

import { LAYOUTS, PARTS, SLOTS, STARTING_MONEY, UNLOCKS, WORKSHOP, type Tier, type WorkshopTier } from '../data';
import { PLAYER_ID } from '../data/rivals';
import { SECOND_SHOOTER, SHOOTERS, getMatchType, type MatchTypeId, type Shooter } from '../data/matches';
import type { Medal } from './match';
import { SEASON, SHOP, type SeasonMatch, type TrophyId } from '../data/season';
import { getSponsor, type Sponsor } from '../data/sponsors';
import type { Build } from './rifle';
import { raceMatch, standings, type Placing } from './rivals';
import { formFor, type Growth } from './form';
import { shooterSkill } from './match';
import { lapseOrders, newOrderBook, type OrderBook } from './orders';
import type { Design, DesignRecord } from './design';
import { licensedParts, payRoyalties, type Licence } from './licences';
import { forgetWear } from './wear';
import type { RifleLog } from './logbook';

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
  /** Skipped: what the repair jobs at the counter paid instead (SHOP.repairPay). Missing in older saves. */
  jobPay?: number;
  /** Royalties from rival shops that fielded your licensed designs at this match. Missing when none. */
  royalties?: number;
  skipped: boolean;
  /** Everyone's finish at this match, winner first (the points race). */
  placings: Placing[];
}

/** A trophy in your cabinet: which one, the season it was won, and who shot it. */
export interface TrophyWon {
  id: TrophyId;
  season: number;
  shooterId: string;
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
  /** Your second shooter, hired later in a career (SECOND_SHOOTER), or null. */
  secondShooterId: string | null;
  /** Your sponsor this season, or null. Contracts run to the end of the season. */
  sponsorId: string | null;
  results: SeasonResult[];
  pastSeasons: PastSeason[];
  /** How each shooter who has shot for you has grown: skill levels and traits (sim/growth.ts). */
  growth: Growth;
  /** Championship trophies won, every season, oldest first. */
  trophies: TrophyWon[];
  /** Custom orders: the one you're working on, and the ones done this season (sim/orders.ts). */
  orders: OrderBook;
  /** Your own designs (the parts line, at the machine shop), oldest first (sim/design.ts). */
  designs: Design[];
  /** Each design's track record on the range and at matches, by design id. */
  designRecords: Record<string, DesignRecord>;
  /** Your designs licensed to rival shops this season (sim/licences.ts). */
  licences: Licence[];
  /** Wear points on each barrel you own, by part id (sim/wear.ts). Missing means brand new. */
  barrelWear: Record<string, number>;
  /** Your match rifles' logbooks, in use and on the wall (sim/logbook.ts). */
  rifles: RifleLog[];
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
    secondShooterId: null,
    sponsorId: null,
    results: [],
    pastSeasons: [],
    growth: {},
    trophies: [],
    orders: newOrderBook(),
    designs: [],
    designRecords: {},
    licences: [],
    barrelWear: {},
    rifles: [],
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
 * price, if there's the money. Either way the next barrel starts fresh.
 */
export function scrapPart(career: Career, partId: string): Career {
  const part = PARTS.find((p) => p.id === partId);
  const remake = part && part.slot === 'barrel' && career.tier >= UNLOCKS.machineShop ? Math.round(part.cost * SHOP.remakeShare) : null;
  const fresh = forgetWear(career, [partId]);
  if (remake !== null && remake <= career.money) return { ...fresh, money: career.money - remake };
  return { ...fresh, owned: career.owned.filter((id) => id !== partId) };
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

/**
 * Hires (or changes) your first shooter. Picking your second shooter
 * swaps the two, so nobody is on the books twice.
 */
export function hireShooter(career: Career, shooterId: string): Career {
  const secondShooterId = career.secondShooterId === shooterId ? career.shooterId : career.secondShooterId;
  return { ...career, shooterId, secondShooterId };
}

/** Whether a second shooter can be hired yet: from season 2, or with enough medals this season. */
export function secondShooterOpen(career: Career): boolean {
  return career.season >= SECOND_SHOOTER.fromSeason || medalsThisSeason(career) >= SECOND_SHOOTER.medals;
}

/** Hires the second shooter and pays the signing fee. Null if it isn't open yet, there's one already, or there isn't the money. */
export function hireSecondShooter(career: Career, shooterId: string): Career | null {
  const known = SHOOTERS.some((s) => s.id === shooterId);
  if (!known || !career.shooterId || career.secondShooterId || shooterId === career.shooterId) return null;
  if (!secondShooterOpen(career) || SECOND_SHOOTER.signingFee > career.money) return null;
  return { ...career, secondShooterId: shooterId, money: career.money - SECOND_SHOOTER.signingFee };
}

/** Your shooters, first one first (none before you hire). */
export function yourShooters(career: Career): Shooter[] {
  return [career.shooterId, career.secondShooterId]
    .map((id) => SHOOTERS.find((s) => s.id === id))
    .filter((s): s is Shooter => s !== undefined);
}

/**
 * Who should shoot a match of this type: the one with the most skill at it
 * (their speciality, levels and traits all count), else your first shooter.
 */
export function bestShooterFor(career: Career, type: MatchTypeId): string | null {
  const team = yourShooters(career);
  const skill = (id: string): number => shooterSkill(type, id, formFor(career.growth, id, type));
  const best = team.reduce<Shooter | undefined>((a, s) => (!a || skill(s.id) > skill(a.id) ? s : a), undefined);
  return best?.id ?? null;
}

/** "best at benchrest", for a shooter list. */
export function bestAtLabel(shooter: Shooter): string {
  return `best at ${getMatchType(shooter.bestAt).name.toLowerCase()}`;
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

/**
 * Moves on past the next match, recording what happened, and sets the shop
 * time for the gap. A custom order that was due before this match lapses.
 */
function advance(career: Career, result: SeasonResult): Career {
  const done = SEASON[career.next];
  const following = SEASON[career.next + 1];
  const days = done && following ? shopDaysBetween(done, following) : 0;
  return lapseOrders({
    ...career,
    next: career.next + 1,
    results: [...career.results, result],
    shopHours: days * SHOP.hoursPerDay,
  });
}

export function canEnter(career: Career): boolean {
  const m = nextMatch(career);
  return Boolean(m) && (m?.fee ?? 0) <= career.money && invited(career);
}

/** Pays the entry fee for the next match. Null if there isn't the money, you aren't invited, or the season is over. */
export function payEntry(career: Career): Career | null {
  const m = nextMatch(career);
  if (!m || m.fee > career.money || !invited(career)) return null;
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

/**
 * Records the next match's result (entry already paid), places everyone and
 * pays out the purse and the sponsor. At the championship it also hands out
 * trophies: pass the stages' misses so a clean ski-and-shoot stage counts.
 */
export function finishMatch(career: Career, score: YourScore, shooterId?: string, cleanSkiStage = false): Career {
  const m = nextMatch(career);
  if (!m) return career;
  const purse = purseFor(m, score.medal);
  const sponsorPay = sponsorPayFor(career, score.medal);
  const field = m.invite ? championshipField(career) : undefined;
  const placings = raceMatch(m, career.season, career.next, { builderId: PLAYER_ID, ...score }, field, licensedParts(career));
  const won = m.invite ? trophiesFor(placings, cleanSkiStage) : [];
  const shooter = shooterId ?? career.shooterId ?? '';
  const paid = payRoyalties(career, m, field);
  return advance(
    {
      ...paid.career,
      money: paid.career.money + purse + sponsorPay,
      trophies: [...career.trophies, ...won.map((id) => ({ id, season: career.season, shooterId: shooter }))],
    },
    { matchId: m.id, medal: score.medal, display: score.display, fee: m.fee, purse, sponsorPay, skipped: false, placings, ...(paid.total ? { royalties: paid.total } : {}) },
  );
}

/**
 * Sits out the next match: no fee, no purse, no points. The rivals shoot it
 * anyway (at the championship, the ones invited). The shop takes repair jobs
 * at the counter instead, which pays a little, so an empty bank is never
 * the end of a career.
 */
export function skipMatch(career: Career): Career {
  const m = nextMatch(career);
  if (!m) return career;
  const field = m.invite ? championshipField(career) : undefined;
  const placings = raceMatch(m, career.season, career.next, null, field, licensedParts(career));
  const display = m.invite && !invited(career) ? 'Not invited' : 'Skipped';
  const jobPay = SHOP.repairPay;
  const paid = payRoyalties(career, m, field);
  return advance(
    { ...paid.career, money: paid.career.money + jobPay },
    { matchId: m.id, medal: null, display, fee: 0, purse: 0, sponsorPay: 0, jobPay, skipped: true, placings, ...(paid.total ? { royalties: paid.total } : {}) },
  );
}

/**
 * This season's points table so far: the Grid Road Series only. The
 * championship is by invitation and scores no points, so it's left out.
 */
export function seasonStandings(career: Career): ReturnType<typeof standings> {
  const series = career.results.filter((r) => !SEASON.find((m) => m.id === r.matchId)?.invite);
  return standings(series.map((r) => r.placings));
}

// ---------- The championship ----------

/** The championship, the season's last match (by invitation). */
export function championship(): SeasonMatch | null {
  return SEASON.find((m) => m.invite) ?? null;
}

/** Who's invited to the championship: the top builders in the Series points race, best first. */
export function championshipField(career: Career): string[] {
  const m = championship();
  if (!m?.invite) return [];
  return seasonStandings(career)
    .slice(0, m.invite)
    .map((row) => row.builderId);
}

/** Whether you may enter the next match: always, except the championship needs an invitation. */
export function invited(career: Career): boolean {
  const m = nextMatch(career);
  return !m?.invite || championshipField(career).includes(PLAYER_ID);
}

/** Your trophies from a championship's finishing order: the cup for 1st, a plate for the rest of the podium, and the Cold Barrel Award for a clean ski-and-shoot stage. */
export function trophiesFor(placings: readonly Placing[], cleanSkiStage: boolean): TrophyId[] {
  const mine = placings.find((p) => p.builderId === PLAYER_ID);
  if (!mine) return [];
  const won: TrophyId[] = [];
  if (mine.place === 1) won.push('cup');
  else if (mine.place <= 3) won.push('plate');
  if (cleanSkiStage) won.push('cold-barrel');
  return won;
}

/** Trophies won in one season. */
export function trophiesIn(career: Career, season: number): TrophyWon[] {
  return career.trophies.filter((t) => t.season === season);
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
    // Last season's customers can come back with the same briefs.
    orders: { ...career.orders, done: [] },
    // Licences run to the end of the season; shops can sign again.
    licences: [],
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
