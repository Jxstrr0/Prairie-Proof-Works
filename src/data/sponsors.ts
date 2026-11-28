// Sponsors: made-up local businesses from docs/NAMES.md (approved by
// Kelbo). The ids are the first names these sponsors had; they stay the
// same so old saves keep their signed sponsor. Sign one at a time, for the rest of the season. A sponsor pays
// a little for every match you enter, and a bonus for each medal.
//
// The bigger sponsors want results first: some medals this season, or a
// good finish in last season's points race.

export interface Sponsor {
  id: string;
  name: string;
  /** What they are, from NAMES.md. */
  blurb: string;
  /** Paid for every match you enter (not skipped), in $. */
  perMatch: number;
  /** Paid on top for any medal, in $. */
  perMedal: number;
  /** To sign: this many medals this season... */
  medals: number;
  /** ...or this place or better in last season's points race (0: no such route). */
  lastPlace: number;
}

export const SPONSORS: readonly Sponsor[] = [
  { id: 'early-bird', name: 'Dawn Patrol Coffee', blurb: 'The coffee truck at every match.', perMatch: 25, perMedal: 25, medals: 0, lastPlace: 0 },
  { id: 'hayloft', name: 'Bent Nail Hardware', blurb: 'Nuts, bolts and shop rags.', perMatch: 20, perMedal: 40, medals: 0, lastPlace: 0 },
  { id: 'chinook', name: 'Gravy Boat Diner', blurb: 'Pie, gravy and the best booth for reading the scores.', perMatch: 30, perMedal: 20, medals: 0, lastPlace: 0 },
  { id: 'gumbo', name: 'Mudroom Boot Co.', blurb: 'Work boots made for prairie mud.', perMatch: 50, perMedal: 50, medals: 2, lastPlace: 3 },
  { id: 'plainsong', name: 'Grid Road FM', blurb: 'The local station that reads out match results.', perMatch: 40, perMedal: 80, medals: 2, lastPlace: 3 },
  { id: 'long-furrow', name: 'Tidy Rows Seed Co.', blurb: 'Seed and fertilizer dealer.', perMatch: 60, perMedal: 40, medals: 3, lastPlace: 3 },
  { id: 'bulldog', name: 'Hopper Bottom Bins', blurb: 'Bins and augers for harvest time.', perMatch: 90, perMedal: 100, medals: 5, lastPlace: 2 },
  { id: 'square-deal', name: 'Steady Hand Insurance', blurb: 'Farm and shop insurance, very keen on range safety.', perMatch: 120, perMedal: 60, medals: 5, lastPlace: 1 },
];

export function getSponsor(id: string | null): Sponsor | undefined {
  return SPONSORS.find((s) => s.id === id);
}
