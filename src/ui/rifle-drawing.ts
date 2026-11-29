// A flat side view of the rifle, drawn as SVG from simple shapes so it
// stays made-up and matches the match-book look. Every part slot changes
// the picture: a longer or thicker barrel, a different stock, a scope or
// irons, a bipod under the fore-end, and so on.
//
// Muzzle points right. The barrel's centre line sits at y = 50. Colours
// come from CSS classes (see .rifle-* in app.css), so both themes work.
//
// Pure text in, text out: no DOM, so the tests can check it.

import { LAYOUTS, PARTS, SLOTS } from '../data';
import type { Build } from '../sim/rifle';
import { lookBuild } from '../sim/design';

const AXIS = 50;

interface Shape {
  /** Where the action starts and ends (x). */
  actionStart: number;
  actionEnd: number;
}

/** Each layout's action length, so a long bolt looks longer than a short one. */
export const ACTION_LENGTH: Record<string, number> = {
  'falling-block': 52,
  'break-open': 46,
  'bolt-short': 56,
  'bolt-medium': 64,
  'bolt-long': 72,
  lever: 58,
  'straight-pull': 56,
  pump: 60,
  'semi-auto': 66,
  'benchrest-special': 50,
};

/** Barrel length and thickness at the breech for each barrel option. */
export const BARREL: Record<string, { length: number; thick: number; taper: number }> = {
  'barrel-sporter': { length: 150, thick: 5, taper: 0.7 },
  'barrel-standard': { length: 158, thick: 6.5, taper: 0.75 },
  'barrel-heavy': { length: 162, thick: 9, taper: 0.85 },
  'barrel-fluted': { length: 162, thick: 8.5, taper: 0.85 },
  'barrel-bull': { length: 150, thick: 12, taper: 1 },
  'barrel-stainless': { length: 165, thick: 8.5, taper: 0.85 },
  'barrel-shop-made': { length: 166, thick: 8.5, taper: 0.85 },
  'barrel-carbon': { length: 164, thick: 9, taper: 0.92 },
};

const r = (n: number): string => n.toFixed(1);

function stock(id: string, s: Shape): string {
  const a = s.actionStart;
  const fore = s.actionEnd + 48; // where the fore-end stops
  switch (id) {
    case 'stock-benchrest':
      // Flat, deep and wide all the way forward.
      return `<path class="rifle-wood" d="M12 ${AXIS - 6} L${a} ${AXIS - 6} L${fore + 20} ${AXIS - 2} L${fore + 20} ${AXIS + 16} L${a + 10} ${AXIS + 16} L${a - 6} ${AXIS + 26} L28 ${AXIS + 26} L12 ${AXIS + 14} Z"/>`;
    case 'stock-chassis':
      // A metal skeleton: top rail, grip, buttstock frame.
      return `<g class="rifle-chassis">
        <path d="M14 ${AXIS - 8} L${a} ${AXIS - 8} M14 ${AXIS - 8} L14 ${AXIS + 20} L46 ${AXIS + 20} L${a - 4} ${AXIS + 6} M${a} ${AXIS + 6} L${fore + 10} ${AXIS + 6} L${fore + 10} ${AXIS - 2}"/>
        <path d="M${a + 14} ${AXIS + 6} L${a + 4} ${AXIS + 30}"/>
      </g>`;
    case 'stock-biathlon':
      // Upright grip, high comb, a deep hand stop under the fore-end.
      return `<path class="rifle-wood" d="M10 ${AXIS - 12} L${a - 8} ${AXIS - 8} L${a} ${AXIS - 4} L${fore} ${AXIS - 2} L${fore} ${AXIS + 8} L${a + 30} ${AXIS + 8} L${a + 24} ${AXIS + 22} L${a + 14} ${AXIS + 8} L${a + 4} ${AXIS + 8} L${a - 4} ${AXIS + 30} L${a - 16} ${AXIS + 30} L${a - 18} ${AXIS + 12} L34 ${AXIS + 22} L10 ${AXIS + 22} Z"/>`;
    case 'stock-laminated-target':
      // High straight comb, upright grip, deep fore-end; the glue lines show as stripes.
      return `<path class="rifle-wood rifle-wood--laminate" d="M12 ${AXIS - 12} L${a - 12} ${AXIS - 10} L${a} ${AXIS - 4} L${fore + 4} ${AXIS - 2} L${fore + 4} ${AXIS + 15} L${a + 12} ${AXIS + 15} L${a + 4} ${AXIS + 12} L${a - 2} ${AXIS + 30} L${a - 14} ${AXIS + 30} L${a - 17} ${AXIS + 16} L36 ${AXIS + 24} L12 ${AXIS + 27} Z"/>
        <path class="rifle-glue" d="M16 ${AXIS - 4} L${a - 14} ${AXIS - 3} M16 ${AXIS + 6} L${a - 22} ${AXIS + 9} M${a + 14} ${AXIS + 6} L${fore} ${AXIS + 6}"/>`;
    case 'stock-adjustable':
      // A cut-down comb with a cheek piece on two posts, and a hooked butt plate.
      return `<path class="rifle-wood" d="M14 ${AXIS - 4} L${a - 10} ${AXIS - 3} L${a} ${AXIS - 2} L${fore} ${AXIS - 2} L${fore} ${AXIS + 10} L${a + 10} ${AXIS + 11} L${a + 4} ${AXIS + 12} L${a - 2} ${AXIS + 30} L${a - 14} ${AXIS + 30} L${a - 16} ${AXIS + 15} L36 ${AXIS + 22} L14 ${AXIS + 24} Z"/>
        <path class="rifle-line" d="M38 ${AXIS - 5} v-6 M66 ${AXIS - 5} v-6"/>
        <rect class="rifle-wood" x="26" y="${AXIS - 16}" width="54" height="5" rx="2.5"/>
        <path class="rifle-synthetic" d="M8 ${AXIS - 13} h5.5 v37 l-3 6 l-3.5 -6 Z"/>`;
    case 'stock-walnut':
      // Slim straight-grip stock, short fore-end.
      return `<path class="rifle-wood rifle-wood--walnut" d="M12 ${AXIS - 6} L${a} ${AXIS - 4} L${fore - 16} ${AXIS - 2} L${fore - 16} ${AXIS + 6} L${a + 4} ${AXIS + 8} L${a - 10} ${AXIS + 10} L34 ${AXIS + 24} L12 ${AXIS + 24} Z"/>`;
    default: {
      // Sporter shape, shared by hardwood, synthetic and thumbhole.
      const cls = id === 'stock-synthetic' ? 'rifle-synthetic' : 'rifle-wood';
      const body = `<path class="${cls}" d="M12 ${AXIS - 8} L${a} ${AXIS - 4} L${fore} ${AXIS - 2} L${fore} ${AXIS + 6} L${a + 6} ${AXIS + 10} L${a - 6} ${AXIS + 22} L${a - 22} ${AXIS + 22} L${a - 30} ${AXIS + 12} L36 ${AXIS + 26} L12 ${AXIS + 26} Z"/>`;
      const hole = id === 'stock-thumbhole' ? `<ellipse class="rifle-hole" cx="${a - 20}" cy="${AXIS + 8}" rx="7" ry="5"/>` : '';
      return body + hole;
    }
  }
}

function action(layoutId: string, s: Shape): string {
  const { actionStart: a, actionEnd: e } = s;
  const body = `<rect class="rifle-metal" x="${a}" y="${AXIS - 7}" width="${e - a}" height="14" rx="3"/>`;
  // Trigger and guard sit under the front of the grip on every rifle.
  const trigger = `<path class="rifle-line" d="M${a + 10} ${AXIS + 7} q2 8 -2 12"/><path class="rifle-line" d="M${a + 2} ${AXIS + 7} q10 16 22 0"/>`;
  let extra = '';
  switch (layoutId) {
    case 'bolt-short':
    case 'bolt-medium':
    case 'bolt-long':
      extra = `<path class="rifle-line rifle-line--thick" d="M${e - 14} ${AXIS} l8 10"/><circle class="rifle-metal" cx="${e - 5}" cy="${AXIS + 12}" r="3.5"/>`;
      break;
    case 'straight-pull':
      extra = `<path class="rifle-line rifle-line--thick" d="M${e - 12} ${AXIS - 2} l-10 0"/><circle class="rifle-metal" cx="${e - 23}" cy="${AXIS - 2}" r="3"/>`;
      break;
    case 'lever':
      extra = `<path class="rifle-line rifle-line--thick" d="M${a + 4} ${AXIS + 7} q-2 14 10 16 q16 2 20 -16"/>`;
      break;
    case 'falling-block':
      extra = `<path class="rifle-line rifle-line--thick" d="M${a + 6} ${AXIS + 7} q4 14 34 14"/>`;
      break;
    case 'break-open':
      extra = `<circle class="rifle-metal" cx="${e - 4}" cy="${AXIS + 6}" r="4"/>`;
      break;
    case 'pump':
      extra = `<rect class="rifle-synthetic" x="${e + 30}" y="${AXIS + 3}" width="44" height="10" rx="3"/>`;
      break;
    case 'semi-auto':
      extra = `<rect class="rifle-metal" x="${a + 30}" y="${AXIS + 6}" width="16" height="18" rx="2"/>`;
      break;
    case 'benchrest-special':
      extra = `<rect class="rifle-metal" x="${a - 2}" y="${AXIS - 9}" width="${e - a + 4}" height="18" rx="4"/>`;
      break;
  }
  return body + extra + trigger;
}

function barrel(id: string, s: Shape, finishCls: string): { svg: string; muzzleX: number; muzzleR: number } {
  const b = BARREL[id] ?? { length: 155, thick: 6, taper: 0.8 };
  const x0 = s.actionEnd;
  const x1 = x0 + b.length;
  const h0 = b.thick / 2;
  const h1 = (b.thick * b.taper) / 2;
  let svg = `<path class="${finishCls}" d="M${x0} ${r(AXIS - h0)} L${x1} ${r(AXIS - h1)} L${x1} ${r(AXIS + h1)} L${x0} ${r(AXIS + h0)} Z"/>`;
  if (id === 'barrel-fluted') {
    svg += `<path class="rifle-flute" d="M${x0 + 20} ${AXIS - 1} L${x1 - 30} ${AXIS - 1} M${x0 + 20} ${AXIS + 1.6} L${x1 - 30} ${AXIS + 1.6}"/>`;
  }
  if (id === 'barrel-carbon') {
    // Carbon fibre wound over the middle, steel at each end.
    svg += `<path class="rifle-carbon" d="M${x0 + 15} ${r(AXIS - h0 - 0.6)} L${x1 - 9} ${r(AXIS - h1 - 0.6)} L${x1 - 9} ${r(AXIS + h1 + 0.6)} L${x0 + 15} ${r(AXIS + h0 + 0.6)} Z"/>`;
  }
  if (id === 'barrel-shop-made') {
    // The shop's own mark: a little yellow paster near the breech.
    svg += `<rect class="rifle-paster" x="${x0 + 10}" y="${AXIS - 3}" width="12" height="6"/>`;
  }
  return { svg, muzzleX: x1, muzzleR: h1 };
}

function muzzle(id: string, x: number, h: number): string {
  switch (id) {
    case 'muzzle-brake':
      return `<rect class="rifle-metal" x="${x}" y="${r(AXIS - h - 1.5)}" width="14" height="${r(2 * h + 3)}" rx="1"/><path class="rifle-cut" d="M${x + 4} ${r(AXIS - h)} v${r(2 * h)} M${x + 9} ${r(AXIS - h)} v${r(2 * h)}"/>`;
    case 'muzzle-tuner':
      return `<rect class="rifle-metal" x="${x - 4}" y="${r(AXIS - h - 3)}" width="16" height="${r(2 * h + 6)}" rx="2"/>`;
    case 'muzzle-snow-cap':
      return `<rect class="rifle-paster" x="${x}" y="${r(AXIS - h - 1)}" width="5" height="${r(2 * h + 2)}"/>`;
    case 'muzzle-match-crown':
      return `<path class="rifle-line" d="M${x} ${r(AXIS - h)} v${r(2 * h)}"/>`;
    default:
      return '';
  }
}

function sights(id: string, s: Shape, muzzleX: number): string {
  const a = s.actionStart;
  const e = s.actionEnd;
  const scope = (x0: number, x1: number, tube: number, bell: number): string => {
    const y = AXIS - 20;
    return `<path class="rifle-line" d="M${a + 14} ${AXIS - 7} v-7 M${e - 10} ${AXIS - 7} v-7"/>
      <path class="rifle-metal" d="M${x0} ${y - bell} L${x0 + 14} ${y - tube} L${x1 - 18} ${y - tube} L${x1} ${y - bell} L${x1} ${y + bell} L${x1 - 18} ${y + tube} L${x0 + 14} ${y + tube} L${x0} ${y + bell} Z"/>`;
  };
  switch (id) {
    case 'sights-iron':
      return `<path class="rifle-line rifle-line--thick" d="M${muzzleX - 8} ${AXIS - 3} v-7 M${e + 18} ${AXIS - 4} v-6"/>`;
    case 'sights-aperture':
      return `<path class="rifle-line rifle-line--thick" d="M${a + 8} ${AXIS - 7} v-8 M${muzzleX - 8} ${AXIS - 3} v-8"/><circle class="rifle-ring" cx="${a + 8}" cy="${AXIS - 17}" r="3.5"/><circle class="rifle-ring" cx="${muzzleX - 8}" cy="${AXIS - 13}" r="3"/>`;
    case 'sights-biathlon':
      return `<path class="rifle-line rifle-line--thick" d="M${a + 8} ${AXIS - 7} v-8 M${muzzleX - 10} ${AXIS - 3} v-8"/><rect class="rifle-metal" x="${a + 2}" y="${AXIS - 23}" width="12" height="9" rx="2"/><rect class="rifle-metal" x="${muzzleX - 18}" y="${AXIS - 18}" width="16" height="8" rx="2"/>`;
    case 'sights-low-scope':
      return scope(a + 2, e + 36, 4, 6);
    case 'sights-target-scope':
      return scope(a - 8, e + 90, 4.5, 8);
    case 'sights-long-scope':
      return scope(a - 4, e + 60, 5.5, 9) + `<rect class="rifle-metal" x="${a + 34}" y="${AXIS - 33}" width="8" height="6" rx="1"/>`;
    case 'sights-benchrest-scope':
      // Long and slim, with a tall turret.
      return scope(a - 12, e + 104, 4, 7.5) + `<rect class="rifle-metal" x="${a + 49}" y="${AXIS - 38}" width="7" height="14" rx="1"/>`;
    default:
      return '';
  }
}

function support(id: string, s: Shape): string {
  const fore = s.actionEnd + 36;
  switch (id) {
    case 'support-bipod':
      return `<path class="rifle-line rifle-line--thick" d="M${fore} ${AXIS + 8} l-10 30 M${fore} ${AXIS + 8} l10 30"/>`;
    case 'support-front-rest':
      return `<path class="rifle-rest" d="M${fore - 16} ${AXIS + 16} h32 l6 24 h-44 Z"/>`;
    case 'support-carry-sling':
      return `<path class="rifle-strap" d="M26 ${AXIS + 24} Q${(26 + fore) / 2} ${AXIS + 58} ${fore} ${AXIS + 8}"/>`;
    case 'support-shooting-sling':
      return `<path class="rifle-strap" d="M${s.actionStart - 10} ${AXIS + 20} Q${(s.actionStart + fore) / 2} ${AXIS + 44} ${fore} ${AXIS + 8}"/>`;
    case 'support-harness':
      return `<path class="rifle-strap" d="M30 ${AXIS - 8} Q60 ${AXIS - 44} 100 ${AXIS - 6} M${s.actionEnd + 10} ${AXIS - 4} Q${s.actionEnd + 40} ${AXIS - 40} ${fore + 20} ${AXIS - 3}"/>`;
    default:
      return '';
  }
}

/** The metal colour class for each finish. */
function finishClass(id: string): string {
  switch (id) {
    case 'finish-satin':
      return 'rifle-metal rifle-metal--satin';
    case 'finish-ceramic':
      return 'rifle-metal rifle-metal--ceramic';
    default:
      return 'rifle-metal';
  }
}

/** A plain-words description of the build, for screen readers. */
export function describeBuild(build: Build): string {
  const layout = LAYOUTS.find((l) => l.id === build.layout);
  const parts = SLOTS.map((slot) => PARTS.find((p) => p.id === build.parts[slot.id]))
    .filter((p) => p && p.cost > 0)
    .map((p) => p?.name.toLowerCase());
  return `Side view of a ${layout?.name.toLowerCase() ?? 'rifle'}${parts.length ? ` with a ${parts.join(', ')}` : ''}.`;
}

/** The whole drawing as an SVG string. */
export function drawRifle(build: Build): string {
  // Your own designs borrow a ready-made part's look.
  build = lookBuild(build);
  const length = ACTION_LENGTH[build.layout] ?? 58;
  const shape: Shape = { actionStart: 110, actionEnd: 110 + length };
  const fin = build.parts.finish;
  const metal = finishClass(fin);

  const b = barrel(build.parts.barrel, shape, metal);
  const parts = [
    support(build.parts.support, shape).includes('rifle-rest') ? support(build.parts.support, shape) : '',
    stock(build.parts.stock, shape),
    b.svg,
    action(build.layout, shape).replace(/class="rifle-metal"/g, `class="${metal}"`),
    muzzle(build.parts.muzzle, b.muzzleX, b.muzzleR),
    sights(build.parts.sights, shape, b.muzzleX),
    support(build.parts.support, shape).includes('rifle-rest') ? '' : support(build.parts.support, shape),
    fin === 'finish-sponsor' && build.parts.stock !== 'stock-chassis' ? `<rect class="rifle-paster" x="40" y="${AXIS + 4}" width="26" height="9" transform="rotate(-4 53 ${AXIS + 8})"/>` : '',
  ];

  // A fixed view box (fits the longest action, barrel and muzzle brake), so
  // every rifle is drawn at the same scale and a longer one looks longer.
  return `<svg class="rifle-drawing" viewBox="6 2 362 94" role="img" aria-label="${describeBuild(build)}">${parts.join('')}</svg>`;
}
