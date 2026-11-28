// A row of steel plates for match day: plain shapes only (circles,
// squares, diamonds). A plate still standing is solid; one knocked down is
// drawn as an outline lying flat. Each plate has a word under it ("down",
// "miss", or "—" for a shot never fired), so colour is never the only sign.
// Pure text in, text out.

import type { PlateShape } from '../data/matches';
import type { MatchShot } from '../sim/match';

const SLOT = 52;
const R = 16;

function shape(kind: PlateShape, cx: number, cy: number, cls: string): string {
  switch (kind) {
    case 'square':
      return `<rect class="${cls}" x="${cx - R}" y="${cy - R}" width="${R * 2}" height="${R * 2}" rx="2"/>`;
    case 'diamond':
      return `<path class="${cls}" d="M${cx} ${cy - R - 3} L${cx + R + 3} ${cy} L${cx} ${cy + R + 3} L${cx - R - 3} ${cy} Z"/>`;
    default:
      return `<circle class="${cls}" cx="${cx}" cy="${cy}" r="${R}"/>`;
  }
}

/** Draws `count` plates; the first `shown` shots have been fired at them. */
export function drawPlates(kind: PlateShape, shots: readonly MatchShot[], shown = shots.length): string {
  const count = shots.length;
  const width = count * SLOT;
  const parts: string[] = [];
  let down = 0;
  shots.forEach((s, i) => {
    const cx = i * SLOT + SLOT / 2;
    const fired = i < shown;
    const hit = fired && s.fired && s.score > 0;
    if (hit) down += 1;
    // The stand the plate sits on.
    parts.push(`<path class="plate-stand" d="M${cx} 46 V58 M${cx - 10} 58 H${cx + 10}"/>`);
    if (hit) {
      // Knocked flat: a thin outline lying on the ground.
      parts.push(`<rect class="plate plate--down" x="${cx - R}" y="54" width="${R * 2}" height="4" rx="1"/>`);
    } else {
      parts.push(shape(kind, cx, 28, 'plate'));
    }
    const word = !fired ? '' : !s.fired ? '—' : hit ? 'down' : 'miss';
    if (word) parts.push(`<text class="${hit ? 'plate-word' : 'plate-word plate-word--miss'}" x="${cx}" y="74" text-anchor="middle">${word}</text>`);
  });
  const label = `${Math.min(shown, count)} of ${count} shots fired, ${down} ${down === 1 ? 'plate' : 'plates'} down.`;
  return `<svg class="plates" viewBox="0 0 ${width} 80" role="img" aria-label="${label}">${parts.join('')}</svg>`;
}
