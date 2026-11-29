// Selling your proven designs to the rival shops (data/design.ts SELLING).
//
// A shop that signs a licence pays a fee up front. From then on your design
// joins the parts it may pick (rivals.ts rivalBuild), and each match it
// fields the design it pays you a royalty. A shop only signs if the design
// suits its rifles for some of the matches left. Licences run to the end of
// the season (startNextSeason clears them), and retiring a design ends its
// licences.
//
// The catch: your part makes their rifle better, so they're harder to beat.
//
// Pure: everything comes from the career and the season. Every change
// returns a new Career.

import type { PartOption } from '../data';
import { SELLING } from '../data/design';
import { RIVALS } from '../data/rivals';
import { SEASON, type SeasonMatch } from '../data/season';
import type { Career } from './career';
import { blankRecord, designPart, isProven, type Design } from './design';
import { rivalMatchBuild } from './rivals';

export interface Licence {
  designId: string;
  rivalId: string;
  /** The season it was signed; it ends with that season. */
  season: number;
  /** Matches the shop fielded your design, and the royalties it paid. */
  fielded: number;
  earned: number;
}

/** Each rival's licensed designs as parts, by rival id (for the points race). */
export function licensedParts(career: Career): Record<string, PartOption[]> {
  const out: Record<string, PartOption[]> = {};
  for (const l of career.licences) {
    const d = career.designs.find((x) => x.id === l.designId);
    if (d) (out[l.rivalId] ??= []).push(designPart(d));
  }
  return out;
}

/** What a shop pays up front to sign for this design. */
export function signingFee(career: Career, design: Design): number {
  const medals = (career.designRecords[design.id] ?? blankRecord()).medals;
  return SELLING.signingFee + SELLING.feePerMedal * Math.min(SELLING.medalCap, medals);
}

/** What a shop pays each match it fields this design. */
export function royaltyPerMatch(design: Design): number {
  return Math.max(10, Math.round((designPart(design).cost * SELLING.royaltyShare) / 10) * 10);
}

/** The Grid Road Series matches still to come this season (the championship is by invitation, so it's left out). */
function matchesLeft(career: Career): { m: SeasonMatch; index: number }[] {
  return SEASON.map((m, index) => ({ m, index })).filter(({ m, index }) => index >= career.next && !m.invite);
}

/**
 * How many of the series matches left this season the shop would field this
 * design at, with the licences it already holds. 0 means it doesn't suit
 * their rifles: they won't sign.
 */
export function interest(career: Career, designId: string, rivalId: string): number {
  const rival = RIVALS.find((r) => r.id === rivalId);
  const design = career.designs.find((d) => d.id === designId);
  if (!rival || !design) return 0;
  const extra = [...(licensedParts(career)[rivalId] ?? []).filter((p) => p.id !== designId), designPart(design)];
  return matchesLeft(career).filter(({ m, index }) => Object.values(rivalMatchBuild(rival, m, career.season, index, extra).parts).includes(designId)).length;
}

/** The number of series matches left this season. */
export function seriesMatchesLeft(career: Career): number {
  return matchesLeft(career).length;
}

/** Why this design can't be sold to this shop now, or null if it can. */
export function licenceProblem(career: Career, designId: string, rivalId: string): string | null {
  const design = career.designs.find((d) => d.id === designId);
  const rival = RIVALS.find((r) => r.id === rivalId);
  if (!design || !rival) return 'No such design or shop.';
  if (!isProven(career.designRecords[designId])) return 'Prove the design first.';
  if (seriesMatchesLeft(career) === 0) return 'No series matches left this season.';
  if (career.licences.some((l) => l.designId === designId && l.rivalId === rivalId)) return 'They already have it.';
  const theirs = career.licences.filter((l) => l.rivalId === rivalId).map((l) => career.designs.find((d) => d.id === l.designId));
  if (theirs.some((d) => d?.slot === design.slot)) return `They already have one of your ${design.slot}s.`;
  if (career.licences.length >= SELLING.maxLicences) return `You have ${SELLING.maxLicences} licences out already.`;
  if (interest(career, designId, rivalId) === 0) return 'It doesn’t suit their rifles.';
  return null;
}

/** Signs the licence: the shop pays the fee and may field the design from the next match. Null if it can't be signed. */
export function sellLicence(career: Career, designId: string, rivalId: string): Career | null {
  if (licenceProblem(career, designId, rivalId)) return null;
  const design = career.designs.find((d) => d.id === designId);
  if (!design) return null;
  return {
    ...career,
    money: career.money + signingFee(career, design),
    licences: [...career.licences, { designId, rivalId, season: career.season, fielded: 0, earned: 0 }],
  };
}

/**
 * The royalties for a match: every licensed shop that shot it (`field`, at
 * the championship) and fielded your design pays. Call it before the match
 * is recorded (career.next still points at it).
 */
export function payRoyalties(career: Career, m: SeasonMatch, field?: readonly string[]): { career: Career; total: number } {
  if (career.licences.length === 0) return { career, total: 0 };
  const parts = licensedParts(career);
  const builds = new Map<string, string[]>();
  let total = 0;
  const licences = career.licences.map((l) => {
    const rival = RIVALS.find((r) => r.id === l.rivalId);
    const design = career.designs.find((d) => d.id === l.designId);
    if (!rival || !design || (field && !field.includes(rival.id))) return l;
    let fitted = builds.get(rival.id);
    if (!fitted) {
      fitted = Object.values(rivalMatchBuild(rival, m, career.season, career.next, parts[rival.id] ?? []).parts);
      builds.set(rival.id, fitted);
    }
    if (!fitted.includes(l.designId)) return l;
    const pay = royaltyPerMatch(design);
    total += pay;
    return { ...l, fielded: l.fielded + 1, earned: l.earned + pay };
  });
  return { career: { ...career, money: career.money + total, licences }, total };
}
