// The season play-tester: a bot plays whole careers so a balance change can
// be checked in seconds instead of hours. It only runs when asked:
//
//   PLAYTEST=1 npx vitest run tests/playtest.test.ts
//
// Options (all optional): PLAYTEST_SHOOTER=dev, PLAYTEST_SEASONS=3,
// PLAYTEST_SEEDS=3 (tries per build it considers), PLAYTEST_THRIFT=0.15
// (how much it minds spending: 0 buys anything that helps, 0.3 is careful),
// PLAYTEST_GROUPS=1 (5-shot groups it shoots before each match) and
// PLAYTEST_STRINGS=0 (20-shot heat strings before each match): more
// testing wears the barrel faster. PLAYTEST_WEAR=0 turns barrel wear off,
// to compare.
// It writes a match-by-match log to playtest.txt in your temp folder and
// prints where.
//
// How the bot plays: before each match it tries every layout and bore it
// can afford, then swaps parts one slot at a time, keeping a swap when its
// test matches say it scores better (purse, plus points against the real
// rival scores). It proves each new rifle, shoots a 5-shot group, signs the
// best sponsor that will have it, builds the next workshop level when that
// leaves $800 in the bank, and makes simple calls on the day (a lull when
// it's windy, a rest when hot, a push when cool). It's a decent player, not
// a perfect one, and doesn't know the dice. Its barrel wears like yours
// (sim/wear.ts), and it re-barrels once a barrel is three-quarters worn
// and there's the money.
//
// What it found in 1.14 (the balance pass): see src/data/README.md.
import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { it } from 'vitest';
import { BORES, LAYOUTS, PARTS, SLOTS } from '../src/data';
import { SHOOTERS, getMatchType, type MatchTypeId } from '../src/data/matches';
import { PLAYER_ID, RIVALS } from '../src/data/rivals';
import { SEASON, type SeasonMatch } from '../src/data/season';
import { SPONSORS } from '../src/data/sponsors';
import * as C from '../src/sim/career';
import { formFor } from '../src/sim/form';
import { growCareer } from '../src/sim/growth';
import { availableCalls, cleanSki, forecast, isFinished, matchProblems, matchResult, playStage, startMatch, type MatchState } from '../src/sim/match';
import { fireProof, proofKey } from '../src/sim/proof';
import { playRival, pointsFor } from '../src/sim/rivals';
import { assembleRifle, starterBuild, type Build } from '../src/sim/rifle';
import * as W from '../src/sim/wear';

const env = (key: string, fallback: string): string => process.env[key] ?? fallback;
const SHOOTER = env('PLAYTEST_SHOOTER', 'jo');
const SEASONS = Number(env('PLAYTEST_SEASONS', '3'));
const SEEDS = Number(env('PLAYTEST_SEEDS', '3'));
const THRIFT = Number(env('PLAYTEST_THRIFT', '0.15'));
const GROUPS = Number(env('PLAYTEST_GROUPS', '1'));
const STRINGS = Number(env('PLAYTEST_STRINGS', '0'));
const WEARS = env('PLAYTEST_WEAR', '1') !== '0';
/** Wears the bot's barrel (unless PLAYTEST_WEAR=0). */
const wear = (c: C.Career, rifle: { build: Build }, kind: 'group' | 'heat' | 'proof', shots: number): C.Career => (WEARS ? W.wearRifle(c, rifle, kind, shots) : c);
const NEW_PARTS = ['stock-laminated-target', 'stock-adjustable', 'barrel-carbon', 'sights-benchrest-scope'];

/** Shoots a whole match with simple calls. */
function shoot(type: MatchTypeId, build: Build, shooter: string, seed: string, growth: C.Career['growth'], worn?: C.Career): MatchState {
  const rifle = worn ? W.wornRifle(assembleRifle(build), worn) : assembleRifle(build);
  let s = startMatch(type, rifle, shooter, seed, formFor(growth, shooter, type));
  while (!isFinished(s)) {
    const calls = availableCalls(s);
    let call: (typeof calls)[number] = 'steady';
    if (forecast(s).windKmh > 10 && calls.includes('lull')) call = 'lull';
    else if (s.heat > 0.45 && calls.includes('rest')) call = 'rest';
    else if (s.heat < 0.25 && calls.includes('push')) call = 'push';
    s = playStage(s, call);
  }
  return s;
}

const rivalCache = new Map<string, number[]>();
/** The rivals' real scores at this match (they don't depend on you). */
function rivalTotals(c: C.Career, m: SeasonMatch): number[] {
  const key = `${c.season}-${m.id}`;
  let totals = rivalCache.get(key);
  if (!totals) {
    const index = SEASON.findIndex((x) => x.id === m.id);
    totals = RIVALS.map((r) => playRival(r, m, c.season, index).total);
    rivalCache.set(key, totals);
  }
  return totals;
}

/** What a rifle is worth at this match, averaged over a few test matches. */
function worth(c: C.Career, m: SeasonMatch, build: Build, shooter: string): number {
  const timed = getMatchType(m.type).scoring === 'time';
  let sum = 0;
  for (let i = 0; i < SEEDS; i++) {
    const r = matchResult(shoot(m.type, build, shooter, `try-${c.season}-${m.id}-${i}`, c.growth), c.tier, c.money);
    const place = 1 + rivalTotals(c, m).filter((t) => (timed ? t < r.total : t > r.total)).length;
    sum += C.purseFor(m, r.medal) + 40 * pointsFor(place, m.id) + (timed ? -r.total : r.total) * 0.5;
  }
  return sum / SEEDS;
}

function legal(build: Build, type: MatchTypeId): boolean {
  try {
    const rifle = assembleRifle(build);
    return matchProblems(type, rifle, true).length === 0 && fireProof(rifle, 1.25).stamped;
  } catch {
    return false;
  }
}

function fits(partId: string, b: Build): boolean {
  const p = PARTS.find((x) => x.id === partId);
  return Boolean(p) && (!p?.layouts || p.layouts.includes(b.layout)) && (!p?.bores || p.bores.includes(b.bore));
}

/** The best rifle the bot can find for this match within its budget. */
function chooseBuild(c: C.Career, m: SeasonMatch, budget: number, current: Build, shooter: string): Build {
  let best = current;
  let bestWorth = legal(current, m.type) ? worth(c, m, current, shooter) : -Infinity;
  for (const layout of LAYOUTS.filter((l) => l.unlockTier <= c.tier)) {
    for (const bore of layout.bores) {
      if ((BORES.find((x) => x.id === bore)?.unlockTier ?? 9) > c.tier) continue;
      let b: Build = { layout: layout.id, bore, parts: { ...current.parts } };
      for (const s of SLOTS) if (!fits(b.parts[s.id], b)) b.parts[s.id] = PARTS.find((p) => p.slot === s.id && fits(p.id, b))?.id ?? b.parts[s.id];
      if (C.costToBuy(b, c.owned) > budget) continue;
      let w = legal(b, m.type) ? worth(c, m, b, shooter) : -Infinity;
      for (let pass = 0; pass < 2; pass++) {
        for (const s of SLOTS) {
          for (const p of PARTS.filter((x) => x.slot === s.id && x.unlockTier <= c.tier && x.id !== b.parts[s.id] && fits(x.id, b))) {
            const next: Build = { ...b, parts: { ...b.parts, [s.id]: p.id } };
            const extra = C.costToBuy(next, c.owned) - C.costToBuy(b, c.owned);
            if (C.costToBuy(next, c.owned) > budget || !legal(next, m.type)) continue;
            const nw = worth(c, m, next, shooter);
            if (nw > w + 1 + Math.max(0, extra) * THRIFT) {
              w = nw;
              b = next;
            }
          }
        }
      }
      if (w > bestWorth) {
        bestWorth = w;
        best = b;
      }
    }
  }
  return best;
}

it.skipIf(!process.env.PLAYTEST)('plays whole careers', () => {
  let c = C.hireShooter(C.newCareer(), SHOOTER);
  let build = starterBuild('break-open', 'small');
  const stamped = new Set<string>();
  const log: string[] = [`Play-test: ${SHOOTER}, ${SEASONS} seasons, ${SEEDS} tries per build, thrift ${THRIFT}, ${GROUPS} groups and ${STRINGS} heat strings a match`];
  for (let season = 1; season <= SEASONS; season++) {
    log.push('', `=== Season ${season} ===`);
    let rebarrels = 0;
    let rebarrelSpend = 0;
    while (!C.seasonOver(c)) {
      const m = C.nextMatch(c);
      if (!m) break;
      if (!c.sponsorId) {
        const s = [...SPONSORS].reverse().find((x) => C.sponsorOpen(c, x));
        if (s) c = C.signSponsor(c, s.id) ?? c;
      }
      const up = C.nextUpgrade(c);
      if (up && c.money - up.cost > 800) c = C.buildUpgrade(c) ?? c;
      if (C.secondShooterOpen(c) && !c.secondShooterId && c.money > 2500) {
        const other = SHOOTERS.find((s) => s.id !== c.shooterId && s.bestAt === m.type) ?? SHOOTERS.find((s) => s.id !== c.shooterId);
        if (other) c = C.hireSecondShooter(c, other.id) ?? c;
      }
      // Re-barrel a barrel that's three-quarters worn, if it leaves the entry fee.
      const barrel = build.parts.barrel;
      if (W.wearShare(c, barrel) >= 0.75 && c.money - W.rebarrelCost(c, barrel) > m.fee + 100) {
        const fresh = W.rebarrel(c, barrel);
        if (fresh) {
          rebarrels += 1;
          rebarrelSpend += c.money - fresh.money;
          c = fresh;
        }
      }
      const shooter = C.bestShooterFor(c, m.type) ?? SHOOTER;
      const budget = Math.max(0, c.money - m.fee - C.proofFee(c.tier) - 60);
      const next = C.invited(c) ? chooseBuild(c, m, budget, build, shooter) : build;
      const bought = C.invited(c) && legal(next, m.type) ? C.buyBuild(c, next) : null;
      const spent = bought ? c.money - bought.money : 0;
      if (bought) {
        c = bought;
        build = next;
        const key = proofKey(assembleRifle(build));
        const rifle = assembleRifle(build);
        if (!stamped.has(key)) {
          c = C.spendOnTest(c, C.testHours('proof', c.tier), C.proofFee(c.tier)) ?? c;
          c = wear(c, rifle, 'proof', 1);
          stamped.add(key);
        }
        for (let g = 0; g < GROUPS; g++) {
          const tested = C.spendOnTest(c, 1, 5 * rifle.bore.shotCost);
          if (tested) c = wear(tested, rifle, 'group', 5);
        }
        for (let h = 0; h < STRINGS; h++) {
          const tested = C.spendOnTest(c, 1, 20 * rifle.bore.shotCost);
          if (tested) c = wear(tested, rifle, 'heat', 20);
        }
      }
      const paid = bought ? C.payEntry(c) : null;
      if (!paid) {
        const why = C.invited(c) ? 'skipped (repair jobs)' : 'not invited';
        c = C.skipMatch(c);
        log.push(`${m.name.padEnd(26)} ${why}, bank $${Math.round(c.money)}`);
        continue;
      }
      const s = shoot(m.type, build, shooter, `real-${season}-${m.id}`, paid.growth, paid);
      const r = matchResult(s, paid.tier, paid.money);
      c = growCareer(C.finishMatch(paid, { medal: r.medal, display: r.display, total: r.total }, shooter, cleanSki(s)), s, r.medal).career;
      if (WEARS) c = W.wearFromMatch(c, s.rifle, m.type);
      const res = c.results[c.results.length - 1];
      const place = res?.placings.find((p) => p.builderId === PLAYER_ID)?.place;
      log.push(
        `${m.name.padEnd(26)} ${shooter.padEnd(7)} ${(r.medal ?? '-').padEnd(7)} ${r.display.padEnd(22)} ${place}/${res?.placings.length}  barrel ${W.lifeLeftPercent(W.wearShare(c, build.parts.barrel))}%  spent $${spent}  won $${(res?.purse ?? 0) + (res?.sponsorPay ?? 0)}  bank $${Math.round(c.money)}  workshop ${c.tier}  ${build.layout}/${build.bore}`,
      );
    }
    const table = C.seasonStandings(c);
    log.push(
      `Standings: ${table.map((row) => `${row.builderId} ${row.points}`).join(', ')}`,
      `Re-barrels ${rebarrels} ($${rebarrelSpend}), barrels now: ${Object.entries(c.barrelWear).map(([id, pts]) => `${id} ${Math.round(pts)}`).join(', ') || 'all fresh'}`,
      `Medals ${C.medalsThisSeason(c)}, bank $${Math.round(c.money)}, workshop ${c.tier}, new parts owned: ${NEW_PARTS.filter((id) => c.owned.includes(id)).join(', ') || 'none'}`,
    );
    c = C.startNextSeason(c);
  }
  const file = join(tmpdir(), 'playtest.txt');
  writeFileSync(file, log.join('\n'));
  console.log(`Play-test log: ${file}`);
}, 600_000);
