// The venue in 3D on the Calendar's next-match card: the rifle on the
// bench at the club the match is shot at (each summer club has its own
// landmarks, src/data/clubs.ts), or on the middle mat at the Snowfence
// Nordic Centre.
//
// Like the rifle views, the 3D code is a separate download that only
// loads when it's needed, and never in Lite mode or on a phone that can't
// draw 3D. If it can't load, the box simply stays empty and hidden.

import { SEASON, WINTER_VENUE } from '../data/season';
import type { Build } from '../sim/rifle';
import { clubFor } from '../data/clubs';
import { canUse3d, isLite } from './settings';

/** Whether this venue has a 3D view (and the phone will show it). */
export function hasVenueView(range: string): boolean {
  return SEASON.some((m) => m.range === range) && !isLite() && canUse3d();
}

/** Words for the picture, for screen readers. */
export function describeVenue(range: string): string {
  if (range === WINTER_VENUE) {
    return `The ${range}: shooting mats on a snowy firing line, your rifle on the middle mat, five-circle target boards at 50 m, snow fences, floodlights and spruce woods.`;
  }
  return `${range}, your rifle on the bench: ${clubFor(range).describe}.`;
}

/** Fills `container` with the venue in 3D. */
export function mountVenueView(container: HTMLElement, range: string, build: Build): void {
  if (!hasVenueView(range)) {
    container.hidden = true;
    return;
  }
  const winter = range === WINTER_VENUE;
  (winter ? import('../three/winter-scene') : import('../three/range-scene'))
    .then((mod) => {
      if (!container.isConnected) return; // the screen changed while it loaded
      const host = document.createElement('div');
      host.className = 'stage stage--range';
      host.setAttribute('role', 'img');
      host.setAttribute('aria-label', describeVenue(range));
      container.replaceChildren(host);
      if ('mountWinterScene' in mod) mod.mountWinterScene(host, build);
      else mod.mountRangeScene(host, build, clubFor(range).id, true);
    })
    .catch(() => {
      container.hidden = true;
    });
}
