// The four summer clubs, each with its own look on match day (and on the
// Calendar's next-match card).
//
// They all share the range modelled in tools/blender/range.py: the
// firing-line shelter, bench, proof wall, flags and clubhouse. Sightline,
// the home club, is that range as it is (it's also the Range screen). The
// other three add their own landmarks from a small file of their own
// (club-<id>.glb, made by the same script and only loaded for their match
// days and Calendar cards), leave out some shared pieces, and repaint a few:
//
// - Windrow Range: long, open and windy. No shelterbelts, hay raked into
//   windrows across the fields, the windsock, and a wind farm on the horizon.
// - Old Brickyard Range: the steel stands in the old clay pit, with the
//   brickworks chimney beyond and the beehive kilns by the gate.
// - Rail Spur Rifle Club: the grain elevator and the rail line with its
//   hopper cars, the club's old boxcar, and the dusty lever-match stage.
//
// This file holds plain data only (no three.js), so the match and calendar
// screens can use it without loading the 3D.

import type { Land } from '../three/scenery';

export type ClubId = 'sightline' | 'windrow' | 'brickyard' | 'railspur';

export interface Club {
  id: ClubId;
  /** The club's name, as on the calendar (src/data/season.ts). */
  range: string;
  /** Its own landmarks' file in public/assets/models/ (none for the home club). */
  file: string | null;
  /** Shared range pieces it leaves out (by their Blender names). */
  hide: readonly string[];
  /** New colours for shared materials, by Blender material name (the clubhouse siding and trim). */
  paint: Readonly<Record<string, string>>;
  /** A colour laid over the mown lane's own (white leaves it be). */
  lane: string;
  /** The land round the range, where it differs from the home club's. */
  land: Partial<Land>;
  /** Words for the 3D picture, for screen readers. */
  describe: string;
  /**
   * Where the camera stands on the Calendar's next-match card, and what it
   * looks at (three.js metres: x right, y up, downrange is -z; the rifle
   * on the bench is at 0, 0, 0), so the club's landmarks are in the picture.
   */
  card: { at: readonly [number, number, number]; look: readonly [number, number, number] };
}

export const CLUBS: Record<ClubId, Club> = {
  sightline: {
    id: 'sightline',
    range: 'Sightline Gun Club',
    file: null,
    hide: [],
    paint: {},
    lane: '#ffffff',
    land: {},
    describe: 'the home club: a timber firing-line shelter, paper and steel down a mown lane between earth berms, and shelterbelts beyond',
    card: { at: [0.6, 1.3, 1.45], look: [-0.15, 0.92, -6] },
  },
  windrow: {
    id: 'windrow',
    range: 'Windrow Range',
    file: 'club-windrow.glb',
    // Open ground: the wind comes across the fields with no trees to stop it.
    hide: ['shelterbelts', 'trunks', 'sidebelts', 'sidetrunks', 'sideberms'],
    paint: { paint: '#dfe4e6', trim: '#3d5a78' },
    lane: '#f2ead2',
    land: { prairie: '#cdb98a' },
    describe: 'open fields with hay raked into long windrows, an orange windsock standing straight out, and wind turbines on the far horizon',
    card: { at: [-26, 3.4, 4], look: [-34, 1.5, -80] },
  },
  brickyard: {
    id: 'brickyard',
    range: 'Old Brickyard Range',
    file: 'club-brickyard.glb',
    // The pit's own clay banks take the place of the berms.
    hide: ['berms', 'sideberms'],
    paint: { paint: '#e9dcc3', trim: '#8f3f2c' },
    lane: '#e8b9a0',
    land: {},
    describe: 'the steel set in an old clay pit with red banks on three sides, a tall brick chimney beyond, beehive kilns by the gate and pallets of old bricks',
    card: { at: [0, 1.8, -3.5], look: [-10, 3, -60] },
  },
  railspur: {
    id: 'railspur',
    range: 'Rail Spur Rifle Club',
    file: 'club-railspur.glb',
    // The elevator and the cars on the line stand clear of trees.
    hide: ['sidebelts', 'sidetrunks'],
    paint: { paint: '#8e3b2c', trim: '#efe9dc' },
    lane: '#e9e0cf',
    land: { prairie: '#c9b68e', road: '#d8ccb2' },
    describe: 'a red wooden grain elevator beside the rail line with a string of hopper cars, the club’s old boxcar by the clubhouse, and a dusty plank stage for the lever matches',
    card: { at: [2, 1.9, -3.5], look: [-30, 5, -150] },
  },
};

/** The club a match is shot at, from its range's name. Anything unknown is the home club. */
export function clubFor(range?: string): Club {
  return Object.values(CLUBS).find((c) => c.range === range) ?? CLUBS.sightline;
}
