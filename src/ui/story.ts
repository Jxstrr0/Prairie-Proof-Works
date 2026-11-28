// Story beats and rival banter on screen: a shooter's words at a big
// moment, and a rival builder's word in the pits. Which line is said is
// worked out in sim/story.ts; the words are in data/story.ts.

import { SHOOTERS } from '../data/matches';
import type { Banter, Beat } from '../sim/story';

/** Your shooters' words at their story beats, as quotes. Empty if there are none. */
export function beatsHtml(beats: readonly Beat[]): string {
  return beats
    .map((b) => {
      const name = SHOOTERS.find((s) => s.id === b.shooterId)?.name ?? 'Your shooter';
      return `<figure class="quote"><blockquote>“${b.text}”</blockquote><figcaption>${name}</figcaption></figure>`;
    })
    .join('');
}

/** A rival builder's word in the pits. Empty if nobody said anything. */
export function banterHtml(banter: Banter | null, heading = 'In the pits'): string {
  if (!banter) return '';
  return `<figure class="quote quote--rival"><figcaption class="small mono">${heading}</figcaption><blockquote>“${banter.text}”</blockquote><figcaption>${banter.builder}, ${banter.shop}</figcaption></figure>`;
}
