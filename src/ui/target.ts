// The paper target card as SVG, drawn to scale in millimetres (1 unit =
// 1 mm), with the holes from a string and the group marked in highlighter.
// Pure text in, text out, so the tests can check it.

import { TUNING } from '../data/tuning';

export interface Hole {
  x: number;
  y: number;
}

const RINGS = 10;
/** Rings 7 to 10 sit inside the black aiming mark. */
const BLACK_FROM = 7;

/** The widest two holes, to draw the group line between. */
function widestPair(holes: readonly Hole[]): [Hole, Hole] | null {
  let best: [Hole, Hole] | null = null;
  let widest = -1;
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = holes[i];
      const b = holes[j];
      if (!a || !b) continue;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d > widest) {
        widest = d;
        best = [a, b];
      }
    }
  }
  return best;
}

/**
 * Draws the card. `shown` is how many holes to show (for revealing them
 * one at a time); `showGroup` adds the highlighter line across the group.
 */
export function drawTarget(holes: readonly Hole[], holeMm: number, shown = holes.length, showGroup = true): string {
  const { ringMm, xRingMm } = TUNING.card;
  const edge = ringMm * RINGS;
  const pad = 12;
  const size = edge + pad;

  const rings: string[] = [];
  // Largest first so the smaller rings sit on top.
  for (let ring = 1; ring <= RINGS; ring++) {
    const r = edge - (ring - 1) * ringMm;
    const black = ring >= BLACK_FROM;
    rings.push(`<circle class="${black ? 'card-ring card-ring--black' : 'card-ring'}" r="${r}"/>`);
  }
  rings.push(`<circle class="card-ring card-ring--x" r="${xRingMm}"/>`);

  // Ring numbers along the right-hand side, like a printed card.
  const numbers: string[] = [];
  for (let ring = 1; ring <= 8; ring++) {
    const mid = edge - (ring - 0.5) * ringMm;
    const onBlack = ring >= BLACK_FROM;
    numbers.push(`<text class="${onBlack ? 'card-num card-num--light' : 'card-num'}" x="${mid}" y="1.6">${ring}</text>`);
  }

  // Shots: y is up in the sim, down in SVG, so flip it.
  const visible = holes.slice(0, shown);
  const holeR = holeMm / 2;
  const marks = visible
    .map(
      (h, i) => `<g class="card-shot">
        <circle class="card-hole" cx="${h.x.toFixed(1)}" cy="${(-h.y).toFixed(1)}" r="${holeR}"/>
        <circle class="card-mark" cx="${h.x.toFixed(1)}" cy="${(-h.y).toFixed(1)}" r="${holeR + 1.6}"/>
        <text class="card-shot-num" x="${(h.x + holeR + 2).toFixed(1)}" y="${(-h.y - holeR - 1).toFixed(1)}">${i + 1}</text>
      </g>`,
    )
    .join('');

  let group = '';
  const pair = showGroup && visible.length >= 2 ? widestPair(visible) : null;
  if (pair) {
    const [a, b] = pair;
    group = `<line class="card-group" x1="${a.x.toFixed(1)}" y1="${(-a.y).toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${(-b.y).toFixed(1)}"/>`;
  }

  return `<svg class="target-card" viewBox="${-size} ${-size} ${size * 2} ${size * 2}" role="img" aria-label="Target card with ${visible.length} ${visible.length === 1 ? 'hole' : 'holes'}">
    <rect class="card-paper" x="${-size}" y="${-size}" width="${size * 2}" height="${size * 2}" rx="4"/>
    <g>${rings.join('')}</g>
    <g>${numbers.join('')}</g>
    ${group}
    ${marks}
  </svg>`;
}
