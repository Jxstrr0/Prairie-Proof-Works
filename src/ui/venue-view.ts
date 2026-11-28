// The venue in 3D on the Calendar's next-match card. Only the Snowfence
// Nordic Centre has its own 3D venue so far (the winter biathlon and the
// championship are shot there); other matches show no picture here.
//
// Like the rifle views, the 3D code is a separate download that only
// loads when it's needed, and never in Lite mode or on a phone that can't
// draw 3D. If it can't load, the box simply stays empty and hidden.

import { WINTER_VENUE } from '../data/season';
import type { Build } from '../sim/rifle';
import { canUse3d, isLite } from './settings';

/** Whether this venue has a 3D view (and the phone will show it). */
export function hasVenueView(range: string): boolean {
  return range === WINTER_VENUE && !isLite() && canUse3d();
}

/** Fills `container` with the venue in 3D, the rifle on the bench lying on the middle mat. */
export function mountVenueView(container: HTMLElement, range: string, build: Build): void {
  if (!hasVenueView(range)) {
    container.hidden = true;
    return;
  }
  import('../three/winter-scene')
    .then((mod) => {
      if (!container.isConnected) return; // the screen changed while it loaded
      const host = document.createElement('div');
      host.className = 'stage stage--range';
      host.setAttribute('role', 'img');
      host.setAttribute(
        'aria-label',
        `The ${range}: shooting mats on a snowy firing line, your rifle on the middle mat, five-circle target boards at 50 m, snow fences, floodlights and spruce woods.`,
      );
      container.replaceChildren(host);
      mod.mountWinterScene(host, build);
    })
    .catch(() => {
      container.hidden = true;
    });
}
