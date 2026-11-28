// The proof bench's drawings: the strain gauge and the house proof stamp.
//
// The gauge is a half dial from 0% to 120% of what the rifle can take.
// 100% is the burst line: the needle past it means the barrel burst.
// Both zones carry a word ("holds", "burst"), so colour is never the only sign.
// Pure text in, text out.

import { loadLabel } from '../sim/proof';

const CX = 100;
const CY = 100;
const R = 80;
/** The dial runs to 120%, so a burst still shows where the needle went. */
const DIAL_MAX = 1.2;

/** A point on the dial for a strain share (0 = far left, 1.2 = far right). */
function point(share: number, radius = R): { x: number; y: number } {
  const t = Math.min(DIAL_MAX, Math.max(0, share)) / DIAL_MAX;
  const angle = Math.PI * (1 - t);
  return { x: CX + radius * Math.cos(angle), y: CY - radius * Math.sin(angle) };
}

function arc(from: number, to: number): string {
  const a = point(from);
  const b = point(to);
  return `M${a.x.toFixed(1)} ${a.y.toFixed(1)} A${R} ${R} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/** The strain gauge. `strain` is null before the first shot (needle at rest). */
export function drawProofGauge(strain: number | null): string {
  const share = strain ?? 0;
  const tip = point(share, R - 14);
  const lineIn = point(1, R - 10);
  const lineOut = point(1, R + 8);
  const ticks = [0, 0.25, 0.5, 0.75, 1]
    .map((s) => {
      const a = point(s, R - 6);
      const b = point(s, R + 2);
      const label = point(s, R - 18);
      return `<line class="gauge-tick" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>
        <text class="gauge-num" x="${label.x.toFixed(1)}" y="${(label.y + 3).toFixed(1)}" text-anchor="middle">${Math.round(s * 100)}</text>`;
    })
    .join('');
  const reading = strain === null ? 'no reading yet' : `${Math.round(share * 100)}% strain${share >= 1 ? ', burst' : ', held'}`;

  return `<svg class="proof-gauge" viewBox="0 0 200 122" role="img" aria-label="Strain gauge: ${reading}. The burst line is at 100%.">
    <path class="gauge-zone" d="${arc(0, 1)}"/>
    <path class="gauge-zone gauge-zone--burst" d="${arc(1, DIAL_MAX)}"/>
    ${ticks}
    <line class="gauge-burst-line" x1="${lineIn.x.toFixed(1)}" y1="${lineIn.y.toFixed(1)}" x2="${lineOut.x.toFixed(1)}" y2="${lineOut.y.toFixed(1)}"/>
    <text class="gauge-word" x="20" y="116" text-anchor="middle">holds</text>
    <text class="gauge-word gauge-word--burst" x="180" y="116" text-anchor="middle">burst</text>
    <line class="${share >= 1 ? 'gauge-needle gauge-needle--burst' : 'gauge-needle'}" x1="${CX}" y1="${CY}" x2="${tip.x.toFixed(1)}" y2="${tip.y.toFixed(1)}"/>
    <circle class="gauge-hub" cx="${CX}" cy="${CY}" r="5"/>
    <text class="gauge-reading" x="${CX}" y="118" text-anchor="middle">${strain === null ? '—' : `${Math.round(share * 100)}%`}</text>
  </svg>`;
}

/** The house proof stamp, inked on at an angle like a rubber stamp. */
export function drawProofStamp(load: number): string {
  return `<svg class="proof-stamp" viewBox="0 0 120 120" role="img" aria-label="House proof stamp, proved at ${loadLabel(load)}">
    <circle class="stamp-ring" cx="60" cy="60" r="54"/>
    <circle class="stamp-ring stamp-ring--thin" cx="60" cy="60" r="46"/>
    <path id="stamp-top" d="M22 60 A38 38 0 0 1 98 60" fill="none"/>
    <text class="stamp-arc"><textPath href="#stamp-top" startOffset="50%" text-anchor="middle">HOUSE PROOF</textPath></text>
    <text class="stamp-big" x="60" y="70" text-anchor="middle">PPW</text>
    <text class="stamp-load" x="60" y="92" text-anchor="middle">${loadLabel(load)}</text>
  </svg>`;
}
