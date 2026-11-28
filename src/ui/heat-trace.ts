// The heat string's trace: two small charts, one above the other.
//   Top: barrel heat at each shot, with the rifle's walk point and jam
//        point drawn as labelled dashed lines.
//   Bottom: how far the zero had walked at each shot (mm), with the
//        "off the bull" line where the range officer calls it.
// Every line has a word beside it, so colour is never the only sign.
// Pure text in, text out.

import { TUNING } from '../data/tuning';
import type { HeatStringResult } from '../sim/heat-string';

const W = 320;
const LEFT = 30;
const RIGHT = 8;
const HEAT_TOP = 22;
const HEAT_BOTTOM = 104;
const WALK_TOP = 136;
const WALK_BOTTOM = 196;

export function drawHeatTrace(result: HeatStringResult, shown = result.string.shots.length): string {
  const shots = result.string.shots;
  const profile = result.string.profile;
  const limit = TUNING.heatString.walkLimitMm;
  const count = Math.max(shots.length, 10);
  const xStep = (W - LEFT - RIGHT) / count;
  const x = (i: number): number => LEFT + xStep * (i + 0.5);

  const heatMax = Math.max(profile.jamAt, ...shots.map((s) => s.heat)) * 1.08;
  const yHeat = (h: number): number => HEAT_BOTTOM - (h / heatMax) * (HEAT_BOTTOM - HEAT_TOP);
  const walkMax = Math.max(limit * 1.4, ...shots.map((s) => s.walk));
  const yWalk = (w: number): number => WALK_BOTTOM - (Math.min(w, walkMax) / walkMax) * (WALK_BOTTOM - WALK_TOP);

  const visible = shots.slice(0, shown);
  const heatLine = visible.map((s, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${yHeat(s.heat).toFixed(1)}`).join(' ');
  const heatDots = visible
    .map((s, i) => `<circle class="trace-dot" cx="${x(i).toFixed(1)}" cy="${yHeat(s.heat).toFixed(1)}" r="2"/>`)
    .join('');
  const walkBars = visible
    .map((s, i) => {
      const top = yWalk(s.walk);
      const over = s.walk > limit;
      return `<rect class="${over ? 'trace-bar trace-bar--over' : 'trace-bar'}" x="${(x(i) - xStep * 0.35).toFixed(1)}" y="${top.toFixed(1)}" width="${(xStep * 0.7).toFixed(1)}" height="${(WALK_BOTTOM - top).toFixed(1)}"/>`;
    })
    .join('');

  const hLine = (y: number, cls: string, label: string): string =>
    `<line class="${cls}" x1="${LEFT}" x2="${W - RIGHT}" y1="${y.toFixed(1)}" y2="${y.toFixed(1)}"/><text class="trace-label" x="${LEFT + 3}" y="${(y - 3).toFixed(1)}">${label}</text>`;

  const ticks: string[] = [];
  for (let i = 0; i < count; i++) {
    if ((i + 1) % 5 === 0 || i === 0) {
      ticks.push(`<text class="trace-tick" x="${x(i).toFixed(1)}" y="${WALK_BOTTOM + 12}" text-anchor="middle">${i + 1}</text>`);
    }
  }

  return `<svg class="heat-trace" viewBox="0 0 ${W} ${WALK_BOTTOM + 18}" role="img" aria-label="Heat trace: ${visible.length} shots. Barrel heat climbs each shot; the zero starts to walk past the walk point.">
    <text class="trace-title" x="${LEFT}" y="12">Barrel heat</text>
    <line class="trace-axis" x1="${LEFT}" x2="${LEFT}" y1="${HEAT_TOP}" y2="${HEAT_BOTTOM}"/>
    <line class="trace-axis" x1="${LEFT}" x2="${W - RIGHT}" y1="${HEAT_BOTTOM}" y2="${HEAT_BOTTOM}"/>
    ${hLine(yHeat(profile.walkStart), 'trace-mark', 'walk point')}
    ${profile.jamAt <= heatMax ? hLine(yHeat(profile.jamAt), 'trace-mark trace-mark--alarm', 'jam point') : ''}
    <path class="trace-line" d="${heatLine}"/>
    ${heatDots}

    <text class="trace-title" x="${LEFT}" y="${WALK_TOP - 8}">Zero walk (mm)</text>
    <line class="trace-axis" x1="${LEFT}" x2="${LEFT}" y1="${WALK_TOP}" y2="${WALK_BOTTOM}"/>
    <line class="trace-axis" x1="${LEFT}" x2="${W - RIGHT}" y1="${WALK_BOTTOM}" y2="${WALK_BOTTOM}"/>
    <text class="trace-tick" x="${LEFT - 4}" y="${WALK_BOTTOM}" text-anchor="end">0</text>
    <text class="trace-tick" x="${LEFT - 4}" y="${(yWalk(limit) + 3).toFixed(1)}" text-anchor="end">${limit}</text>
    ${walkBars}
    ${hLine(yWalk(limit), 'trace-mark trace-mark--alarm', 'off the bull')}
    ${ticks.join('')}
  </svg>`;
}
