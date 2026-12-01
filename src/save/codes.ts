// Save codes and build codes: a whole game, or one rifle, as a line of
// text you can copy, paste or keep in a backup file.
//
//   PPW1:<base64>   a saved game (career, rifle on the bench, stamps, a match in progress)
//   PPWB1:<base64>  one rifle build, to share or keep
//
// Players' save codes are their own data: they're only ever read here, on
// the phone, never sent anywhere. Everything read from a code is checked
// before it's used, so a broken or edited code can't break the game.

import { BORES, LAYOUTS, PARTS, SLOTS, WORKSHOP, type Tier } from '../data';
import { MATCH_TYPES, SHOOTERS, getMatchType } from '../data/matches';
import { SEASON, TROPHIES } from '../data/season';
import { SPONSORS } from '../data/sponsors';
import { LEVELS, LEVEL_TYPES, TRAITS, type CounterId, type TraitId } from '../data/growth';
import { NO_FORM, type Form, type Growth, type ShooterRecord } from '../sim/form';
import { newCareer, type Career, type PastSeason, type SeasonResult, type TrophyWon } from '../sim/career';
import { availableCalls, playStage, startMatch, type MatchState, type Medal } from '../sim/match';
import { wornRifle } from '../sim/wear';
import { assembleRifle, starterBuild, type Build } from '../sim/rifle';
import { LOGBOOK, cleanRifleName, type LogEntry, type RifleLog } from '../sim/logbook';
import { ORDER_BRIEFS } from '../data/orders';
import { newOrderBook, type OrderBook } from '../sim/orders';
import { proofKey } from '../sim/proof';
import { blankRecord, cleanDesignName, registerDesigns, type Design, type DesignRecord } from '../sim/design';
import { DESIGN, DESIGN_SLOTS } from '../data/design';
import { PLAYER_ID, RIVALS } from '../data/rivals';
import type { Licence } from '../sim/licences';

export const SAVE_PREFIX = 'PPW1:';
export const BUILD_PREFIX = 'PPWB1:';

/** Everything in one save slot. */
export interface SaveData {
  /** The save format, so later versions can read older saves. */
  v: 1;
  career: Career;
  build: Build;
  /** House proof stamps: [proofKey, load]. */
  stamps: [string, number][];
  live: { matchId: string; state: MatchState } | null;
  /** When it was saved (ms since 1970), for the slot list. */
  savedAt: number;
}

// ---------- Text in and out ----------

/** UTF-8 text to base64 (names and the −30 sign aren't plain ASCII). */
function toBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function fromBase64(code: string): string | null {
  try {
    const binary = atob(code.replace(/\s+/g, ''));
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

function parse(code: string, prefix: string): unknown {
  // Far longer than any real code: not ours, so don't even unpack it.
  if (code.length > SAVE_LIMITS.codeLength) return null;
  const trimmed = code.trim();
  if (!trimmed.startsWith(prefix)) return null;
  const json = fromBase64(trimmed.slice(prefix.length));
  if (json === null) return null;
  try {
    return JSON.parse(json) as unknown;
  } catch {
    return null;
  }
}

// ---------- Checking what a code holds ----------

type Loose = Record<string, unknown>;
const isObject = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const medalOf = (v: unknown): Medal => (v === 'gold' || v === 'silver' || v === 'bronze' ? v : null);

/**
 * How much a save may hold. A real game stays far inside these; they stop
 * a made-up code from stuffing the page until it stalls.
 */
export const SAVE_LIMITS = {
  /** The longest save code the game will read (characters). A real one is a few thousand. */
  codeLength: 2_000_000,
  /** The biggest backup file (characters): three codes and the note. */
  backupLength: 6_100_000,
  pastSeasons: 500,
  trophies: 2000,
  stamps: 500,
  rifles: 300,
  text: 40,
  seed: 80,
} as const;

/**
 * Text from a save that is shown on a screen (a score such as "142 of 150,
 * 6 X"): kept short, and without the characters that could turn it into
 * page markup. A save can come from anyone.
 */
export function cleanText(value: unknown, max: number = SAVE_LIMITS.text): string {
  if (typeof value !== 'string') return '';
  // eslint-disable-next-line no-control-regex
  return value.replace(/[<>&"'`\u0000-\u001f\u007f]/g, '').slice(0, max);
}

/** A shop in the points race: yours or one of the rivals. Anything else is made up. */
const isBuilder = (v: unknown): v is string => v === PLAYER_ID || RIVALS.some((r) => r.id === v);
/** One of the shooters you can hire, or '' (none written down). */
const shooterOf = (v: unknown): string => (SHOOTERS.some((s) => s.id === v) ? String(v) : '');
/** A proof key as the game writes it ("layout|bore|part,part"): ids only. */
const isProofKey = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9|,_-]{1,400}$/.test(v);

/** A build whose layout, bore and parts all still exist. */
export function cleanBuild(value: unknown): Build | null {
  if (!isObject(value) || !isObject(value.parts)) return null;
  const layout = LAYOUTS.find((l) => l.id === value.layout);
  const bore = BORES.find((b) => b.id === value.bore);
  if (!layout || !bore) return null;
  const parts = {} as Build['parts'];
  for (const slot of SLOTS) {
    const part = PARTS.find((p) => p.id === (value.parts as Loose)[slot.id] && p.slot === slot.id);
    if (!part) return null;
    parts[slot.id] = part.id;
  }
  return { layout: layout.id, bore: bore.id, parts };
}

function cleanResult(value: unknown): SeasonResult | null {
  if (!isObject(value) || !SEASON.some((m) => m.id === value.matchId)) return null;
  const medal = medalOf(value.medal);
  // One line for each shop that took part: your shop and the rivals, nobody made up.
  const seen = new Set<string>();
  const placings = Array.isArray(value.placings)
    ? value.placings
        .filter(isObject)
        .filter((p) => isBuilder(p.builderId) && !seen.has(p.builderId) && Boolean(seen.add(p.builderId)))
        .map((p) => ({
          builderId: String(p.builderId),
          place: num(p.place, 5),
          points: num(p.points, 0),
          display: cleanText(p.display),
          medal: medalOf(p.medal),
          total: num(p.total, 0),
        }))
    : [];
  return {
    matchId: String(value.matchId),
    medal,
    display: cleanText(value.display),
    fee: num(value.fee, 0),
    purse: num(value.purse, 0),
    sponsorPay: num(value.sponsorPay, 0),
    // Repair-job pay for a skipped match (1.14 on); older saves have none.
    ...(value.jobPay !== undefined ? { jobPay: num(value.jobPay, 0) } : {}),
    // Royalties from licensed designs (1.22 on).
    ...(value.royalties !== undefined ? { royalties: num(value.royalties, 0) } : {}),
    skipped: value.skipped === true,
    placings,
  };
}

function cleanPast(value: unknown): PastSeason | null {
  // (The winner is your shop or a rival; a season won by nobody we know is dropped.)
  if (!isObject(value) || !isBuilder(value.winnerId)) return null;
  return { season: num(value.season, 1), winnerId: value.winnerId, yourPlace: num(value.yourPlace, 5), yourPoints: num(value.yourPoints, 0) };
}

const COUNTERS: readonly CounterId[] = ['windy', 'lulls', 'jams', 'timed', 'plates', 'cold', 'medals', 'seasons'];
const count = (v: unknown): number => Math.max(0, Math.round(num(v, 0)));
const traitList = (v: unknown): TraitId[] =>
  Array.isArray(v) ? [...new Set(v.filter((id): id is TraitId => TRAITS.some((t) => t.id === id)))] : [];

/** One shooter's growth: known match types, counters and traits only, no negative counts. */
function cleanRecord(value: unknown): ShooterRecord {
  const v = isObject(value) ? value : {};
  const matches: ShooterRecord['matches'] = {};
  const counts: ShooterRecord['counts'] = {};
  const m = isObject(v.matches) ? v.matches : {};
  const c = isObject(v.counts) ? v.counts : {};
  for (const type of LEVEL_TYPES) if (count(m[type]) > 0) matches[type] = count(m[type]);
  for (const id of COUNTERS) if (count(c[id]) > 0) counts[id] = count(c[id]);
  const seasons = Array.isArray(v.seasons) ? [...new Set(v.seasons.slice(-SAVE_LIMITS.pastSeasons).map((s) => count(s)).filter((s) => s > 0))] : [];
  return { matches, counts, traits: traitList(v.traits), seasons };
}

/** Every shooter's growth. (Saves from before 1.5 have none: everyone starts fresh.) */
function cleanGrowth(value: unknown): Growth {
  if (!isObject(value)) return {};
  const growth: Growth = {};
  for (const s of SHOOTERS) if (isObject(value[s.id])) growth[s.id] = cleanRecord(value[s.id]);
  return growth;
}

/** A match's shooter form: a level from 0 to 5 and known traits. */
function cleanForm(value: unknown): Form {
  if (!isObject(value)) return NO_FORM;
  return { level: Math.min(LEVELS.matches.length, count(value.level)), traits: traitList(value.traits) };
}

function cleanTrophy(value: unknown): TrophyWon | null {
  if (!isObject(value)) return null;
  const trophy = TROPHIES.find((t) => t.id === value.id);
  if (!trophy) return null;
  return { id: trophy.id, season: Math.max(1, Math.round(num(value.season, 1))), shooterId: shooterOf(value.shooterId) };
}

const GRADE_IDS = ['A', 'B', 'C', 'D', 'F'] as const;
const grade = (v: unknown): (typeof GRADE_IDS)[number] | null => GRADE_IDS.find((g) => g === v) ?? null;

/** Custom orders. (Saves from before 1.17 have none: an empty book.) */
function cleanOrders(value: unknown): OrderBook {
  const fresh = newOrderBook();
  if (!isObject(value)) return fresh;
  const known = new Set(ORDER_BRIEFS.map((b) => b.id));
  let taken: OrderBook['taken'] = null;
  if (isObject(value.taken) && known.has(String(value.taken.briefId))) {
    const build = cleanBuild(value.taken.build);
    const tested = isObject(value.taken.tested) ? value.taken.tested : {};
    if (build) {
      taken = {
        briefId: String(value.taken.briefId),
        build,
        dueBefore: Math.min(SEASON.length - 1, Math.max(0, Math.round(num(value.taken.dueBefore, 0)))),
        tested: {
          key: isProofKey(tested.key) ? tested.key : proofKey(assembleRifle(build)),
          group: grade(tested.group),
          heat: grade(tested.heat),
        },
      };
      // The order rifle's own barrel wear (1.24.1); older saves have none.
      const wear = cleanWear(value.taken.wear);
      if (Object.keys(wear).length > 0) taken.wear = wear;
    }
  }
  return {
    taken,
    done: Array.isArray(value.done) ? [...new Set(value.done.map(String).filter((id) => known.has(id)))] : [],
    delivered: Math.max(0, Math.round(num(value.delivered, 0))),
    rep: Math.max(0, Math.round(num(value.rep, 0))),
    lapsed: cleanText(value.lapsed) || null,
  };
}

/** Your own designs: known slots and materials, sliders as numbers, a name. (Saves from before 1.20 have none.) */
function cleanDesigns(value: unknown): Design[] {
  if (!Array.isArray(value)) return [];
  const designs: Design[] = [];
  for (const d of value) {
    if (!isObject(d) || typeof d.id !== 'string' || !/^own-[a-z0-9]+-\d+$/.test(d.id)) continue;
    const table = DESIGN_SLOTS.find((t) => t.slot === d.slot);
    if (!table || !table.materials.some((m) => m.id === d.material) || designs.some((x) => x.id === d.id)) continue;
    const sliders: Record<string, number> = {};
    const raw = isObject(d.sliders) ? d.sliders : {};
    for (const s of table.sliders) sliders[s.id] = Math.min(s.max, Math.max(s.min, Math.round(num(raw[s.id], 0))));
    const name = cleanDesignName(typeof d.name === 'string' ? d.name : '', `Proof Works ${table.noun}`);
    designs.push({ id: d.id, slot: table.slot, name, material: String(d.material), sliders, season: Math.max(1, Math.round(num(d.season, 1))) });
  }
  return designs.slice(0, DESIGN.maxDesigns);
}

/** Each design's track record, for designs that still exist. (Saves from before 1.20 have none.) */
function cleanDesignRecords(value: unknown, designs: readonly Design[]): Record<string, DesignRecord> {
  const records: Record<string, DesignRecord> = {};
  if (!isObject(value)) return records;
  for (const d of designs) {
    const r = value[d.id];
    if (!isObject(r)) continue;
    const count = (v: unknown): number => Math.max(0, Math.round(num(v, 0)));
    records[d.id] = { ...blankRecord(), group: grade(r.group), heat: grade(r.heat), proved: r.proved === true, bursts: count(r.bursts), matches: count(r.matches), medals: count(r.medals) };
  }
  return records;
}

/** Licences to rival shops: known designs and shops, one per pair, counts as numbers. (Saves from before 1.22 have none.) */
function cleanLicences(value: unknown, designs: readonly Design[]): Licence[] {
  if (!Array.isArray(value)) return [];
  const out: Licence[] = [];
  for (const l of value) {
    if (!isObject(l)) continue;
    const designId = String(l.designId);
    const rivalId = String(l.rivalId);
    if (!designs.some((d) => d.id === designId) || !RIVALS.some((r) => r.id === rivalId)) continue;
    if (out.some((x) => x.designId === designId && x.rivalId === rivalId)) continue;
    const count = (v: unknown): number => Math.max(0, Math.round(num(v, 0)));
    out.push({ designId, rivalId, season: Math.max(1, count(l.season)), fielded: count(l.fielded), earned: count(l.earned) });
  }
  return out;
}

/** Wear points on each barrel: known barrels only, numbers of 0 or more. (Saves from before 1.23 have none: every barrel starts fresh.) */
function cleanWear(value: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!isObject(value)) return out;
  for (const part of PARTS) {
    if (part.slot !== 'barrel') continue;
    const points = num(value[part.id], 0);
    if (points > 0) out[part.id] = Math.round(points * 10) / 10;
  }
  return out;
}

/** One logbook line: a known kind with sensible values, or null. */
function cleanEntry(e: unknown): LogEntry | null {
  if (!isObject(e)) return null;
  const season = Math.max(1, Math.round(num(e.season, 1)));
  const part = typeof e.partId === 'string' && PARTS.some((p) => p.id === e.partId) ? e.partId : 'barrel-standard';
  switch (e.kind) {
    case 'match':
      if (!SEASON.some((m) => m.id === e.matchId)) return null;
      return { kind: 'match', season, matchId: String(e.matchId), medal: medalOf(e.medal), display: cleanText(e.display), shooterId: shooterOf(e.shooterId) };
    case 'trophy':
      return TROPHIES.some((t) => t.id === e.trophy) ? { kind: 'trophy', season, trophy: e.trophy as TrophyWon['id'] } : null;
    case 'proof':
      return { kind: 'proof', season, load: Math.max(1, num(e.load, 1)) };
    case 'burst':
      return { kind: 'burst', season, partId: part };
    case 'rebarrel':
      return { kind: 'rebarrel', season, partId: part, rounds: Math.max(0, Math.round(num(e.rounds, 0))) };
    case 'named':
      return { kind: 'named', season, name: cleanRifleName(String(e.name ?? ''), 'Rifle') };
    case 'retired':
      return { kind: 'retired', season };
    default:
      return null;
  }
}

/** Rifle logbooks: known actions and bores, unique ids, counts as numbers. (Saves from before 1.24 have none.) */
function cleanRifles(value: unknown): RifleLog[] {
  if (!Array.isArray(value)) return [];
  const out: RifleLog[] = [];
  for (const r of value) {
    if (!isObject(r)) continue;
    const id = Math.round(num(r.id, 0));
    const layout = LAYOUTS.find((l) => l.id === r.layout);
    const bore = BORES.find((b) => b.id === r.bore);
    if (id < 1 || !layout || !bore || out.some((x) => x.id === id)) continue;
    const retired = r.retired === null || r.retired === undefined ? null : Math.max(1, Math.round(num(r.retired, 1)));
    // Only one book in use for each action and bore.
    if (retired === null && out.some((x) => x.retired === null && x.layout === layout.id && x.bore === bore.id)) continue;
    const count = (v: unknown): number => Math.max(0, Math.round(num(v, 0)));
    const medals = isObject(r.medals) ? r.medals : {};
    const build = cleanBuild(r.build);
    out.push({
      id,
      name: cleanRifleName(typeof r.name === 'string' ? r.name : '', `Rifle No. ${id}`),
      layout: layout.id,
      bore: bore.id,
      since: Math.max(1, count(r.since)),
      rounds: count(r.rounds),
      barrelRounds: count(r.barrelRounds),
      matches: count(r.matches),
      medals: { gold: count(medals.gold), silver: count(medals.silver), bronze: count(medals.bronze) },
      build: build && build.layout === layout.id && build.bore === bore.id ? build : starterBuild(layout.id, bore.id),
      entries: (Array.isArray(r.entries) ? r.entries : []).map(cleanEntry).filter((x): x is LogEntry => x !== null).slice(-LOGBOOK.maxEntries),
      retired,
    });
    if (out.length >= SAVE_LIMITS.rifles) break;
  }
  return out;
}

/** A career with every field checked; anything missing takes the new-career value. */
export function cleanCareer(value: unknown): Career | null {
  if (!isObject(value)) return null;
  const fresh = newCareer();
  // Designs first: they join the part list, so owned parts and builds that use them check out.
  const designs = cleanDesigns(value.designs);
  registerDesigns(designs);
  const known = new Set<string>([...LAYOUTS.map((l) => l.id), ...PARTS.map((p) => p.id)]);
  const tier = Math.round(num(value.tier, 0));
  return {
    season: Math.max(1, Math.round(num(value.season, 1))),
    next: Math.min(SEASON.length, Math.max(0, Math.round(num(value.next, 0)))),
    money: Math.round(num(value.money, fresh.money)),
    owned: Array.isArray(value.owned) ? [...new Set(value.owned.map(String).filter((id) => known.has(id)))] : fresh.owned,
    shopHours: Math.max(0, num(value.shopHours, fresh.shopHours)),
    tier: (tier >= 0 && tier < WORKSHOP.length ? tier : 0) as Tier,
    shooterId: SHOOTERS.some((s) => s.id === value.shooterId) ? String(value.shooterId) : null,
    // (Older saves have no second shooter. It must be a known shooter, and not the first one.)
    secondShooterId:
      SHOOTERS.some((s) => s.id === value.secondShooterId) && value.secondShooterId !== value.shooterId ? String(value.secondShooterId) : null,
    sponsorId: SPONSORS.some((s) => s.id === value.sponsorId) ? String(value.sponsorId) : null,
    // (A season has one result a match; the lists below keep their newest lines, up to a cap no real game reaches.)
    results: Array.isArray(value.results)
      ? value.results
          .slice(0, SEASON.length)
          .map(cleanResult)
          .filter((r): r is SeasonResult => r !== null)
      : [],
    pastSeasons: Array.isArray(value.pastSeasons)
      ? value.pastSeasons
          .slice(-SAVE_LIMITS.pastSeasons)
          .map(cleanPast)
          .filter((p): p is PastSeason => p !== null)
      : [],
    growth: cleanGrowth(value.growth),
    // (Saves from before 1.8 have no trophies.)
    trophies: Array.isArray(value.trophies)
      ? value.trophies
          .slice(-SAVE_LIMITS.trophies)
          .map(cleanTrophy)
          .filter((t): t is TrophyWon => t !== null)
      : [],
    orders: cleanOrders(value.orders),
    designs,
    designRecords: cleanDesignRecords(value.designRecords, designs),
    licences: cleanLicences(value.licences, designs),
    barrelWear: cleanWear(value.barrelWear),
    rifles: cleanRifles(value.rifles),
  };
}

/**
 * A match in progress: kept only if it still makes sense. Nothing a save
 * says about the stages already shot is believed. A match is worked out
 * from its seed and the calls made (sim/match.ts), so the stages are shot
 * again here from those, with the rifle rebuilt from its build. A save
 * from anyone can't put its own text or numbers on the match screens, and
 * your own match comes back exactly as it was.
 */
function cleanLive(value: unknown, career: Career): SaveData['live'] {
  if (!isObject(value) || !isObject(value.state)) return null;
  const state = value.state;
  const next = SEASON[career.next];
  if (!next || value.matchId !== next.id || state.typeId !== next.type) return null;
  if (!MATCH_TYPES.some((t) => t.id === state.typeId) || !SHOOTERS.some((s) => s.id === state.shooterId)) return null;
  const build = isObject(state.rifle) ? cleanBuild(state.rifle.build) : null;
  if (!build || !Array.isArray(state.stages) || typeof state.seed !== 'string') return null;
  const seed = state.seed;
  // (The seed is only ever fed to the dice, but keep it a short plain one all the same.)
  if (seed.length > SAVE_LIMITS.seed || cleanText(seed, SAVE_LIMITS.seed) !== seed) return null;
  if (state.stages.length > getMatchType(next.type).stages.length) return null;
  // (With its barrel's wear, as it was when the match started.)
  let replay = startMatch(next.type, wornRifle(assembleRifle(build), career), String(state.shooterId), seed, cleanForm(state.form));
  for (const stage of state.stages) {
    const call = isObject(stage) ? stage.call : null;
    const open = availableCalls(replay);
    const used = open.find((c) => c === call);
    // A call that wasn't open at that point: this isn't a match the game played.
    if (!used) return null;
    replay = playStage(replay, used);
  }
  return { matchId: next.id, state: replay };
}

/** A whole save, checked. Null if it can't be used at all. */
export function cleanSave(value: unknown): SaveData | null {
  if (!isObject(value) || value.v !== 1) return null;
  const career = cleanCareer(value.career);
  const build = cleanBuild(value.build);
  if (!career || !build) return null;
  const stamps = Array.isArray(value.stamps)
    ? value.stamps
        .slice(-SAVE_LIMITS.stamps)
        .filter((s): s is [string, unknown] => Array.isArray(s) && s.length === 2 && isProofKey(s[0]))
        .map(([key, load]) => [key, num(load, 0)] as [string, number])
        .filter(([, load]) => load > 0)
    : [];
  return { v: 1, career, build, stamps, live: cleanLive(value.live, career), savedAt: num(value.savedAt, 0) };
}

// ---------- The codes ----------

export function encodeSave(data: SaveData): string {
  return SAVE_PREFIX + toBase64(JSON.stringify(data));
}

/** Reads a save code. Null if it isn't one, or it's broken. */
export function decodeSave(code: string): SaveData | null {
  return cleanSave(parse(code, SAVE_PREFIX));
}

export function encodeBuild(build: Build): string {
  return BUILD_PREFIX + toBase64(JSON.stringify(build));
}

/** Reads a build code. Null if it isn't one, or a part no longer exists. */
export function decodeBuild(code: string): Build | null {
  return cleanBuild(parse(code, BUILD_PREFIX));
}

// ---------- Backup files ----------

/** prairie-proof-works-backup-2026-11-28.txt */
export function backupFileName(date: { year: number; month: number; day: number }): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `prairie-proof-works-backup-${date.year}-${pad(date.month)}-${pad(date.day)}.txt`;
}

/** A backup file: a short note, then one line per slot ("Slot 2: PPW1:..."). */
export function backupText(slots: readonly (SaveData | null)[]): string {
  const lines = [
    'Prairie Proof Works backup',
    'Keep this file somewhere safe. To restore, open Shop, Saves, "Restore from a backup file".',
    '',
  ];
  slots.forEach((data, i) => {
    if (data) lines.push(`Slot ${i + 1}: ${encodeSave(data)}`);
  });
  return `${lines.join('\n')}\n`;
}

/** Reads a backup file back into slots (index 0 to 2). Lines that aren't good save codes are skipped. */
export function parseBackup(text: string, slotCount: number): (SaveData | null)[] {
  const slots: (SaveData | null)[] = Array.from({ length: slotCount }, () => null);
  // (A file far bigger than three save codes isn't one of our backups.)
  if (text.length > SAVE_LIMITS.backupLength) return slots;
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*Slot\s+(\d+)\s*:\s*(PPW1:\S+)/.exec(line);
    if (!match) continue;
    const index = Number(match[1]) - 1;
    const data = match[2] ? decodeSave(match[2]) : null;
    if (index >= 0 && index < slotCount && data) slots[index] = data;
  }
  return slots;
}
