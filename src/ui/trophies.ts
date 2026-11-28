// The trophy cabinet on the Standings tab: every championship trophy your
// shop has won, plus a plaque for each Builder of the Year, newest first.
//
// The trophies are small drawings made here (plain SVG shapes, coloured
// from the theme's --trophy-* variables), so they need no pictures and
// show the same in Lite mode. Each one has its name, season and shooter
// written underneath; the drawings themselves are decoration.

import { SHOOTERS } from '../data/matches';
import { PLAYER_ID } from '../data/rivals';
import { getTrophy, type TrophyId } from '../data/season';
import type { Career, TrophyWon } from '../sim/career';

type Kind = TrophyId | 'plaque';

/** A two-handled cup on a wooden plinth. */
const CUP = `
  <path d="M22 12h36v8c0 14-8 24-18 24S22 34 22 20z" fill="var(--trophy-gold)"/>
  <path d="M28 14h6v8c0 8 2 13 6 16-7-1-12-8-12-16z" fill="var(--trophy-gold-shine)"/>
  <path d="M22 16h-6c0 9 4 15 10 16M58 16h6c0 9-4 15-10 16" fill="none" stroke="var(--trophy-gold)" stroke-width="3.5" stroke-linecap="round"/>
  <path d="M37 44h6v8h-6z" fill="var(--trophy-gold)"/>
  <path d="M30 52h20l2 5H28z" fill="var(--trophy-gold)"/>
  <rect x="24" y="57" width="32" height="13" rx="1.5" fill="var(--trophy-plinth)"/>
  <rect x="32" y="61" width="16" height="5" fill="var(--trophy-gold-shine)"/>`;

/** A round silver plate on a little stand. */
const PLATE = `
  <circle cx="40" cy="32" r="24" fill="var(--trophy-silver)"/>
  <circle cx="40" cy="32" r="18" fill="none" stroke="var(--trophy-silver-shine)" stroke-width="2"/>
  <circle cx="40" cy="32" r="6" fill="var(--trophy-silver-shine)"/>
  <path d="M27 21a18 18 0 0 1 9-5" fill="none" stroke="var(--trophy-silver-shine)" stroke-width="2.5" stroke-linecap="round"/>
  <path d="M30 62l10-8 10 8z" fill="var(--trophy-plinth)"/>
  <rect x="24" y="62" width="32" height="8" rx="1.5" fill="var(--trophy-plinth)"/>`;

/** A star-shaped medallion on a ribbon, frosty silver. */
const AWARD = `
  <path d="M30 6h8l4 22h-8zM42 6h8l-4 22h-8z" fill="var(--hi)"/>
  <path d="M34 6h4l2 14-4 2zM46 6h-4l-2 14 4 2z" fill="var(--ink)" opacity="0.25"/>
  <circle cx="40" cy="46" r="20" fill="var(--trophy-silver)"/>
  <path d="M40 31l4.4 9 9.9 1.4-7.2 7 1.7 9.8L40 53.6l-8.8 4.6 1.7-9.8-7.2-7 9.9-1.4z" fill="var(--trophy-silver-shine)"/>
  <circle cx="40" cy="46" r="20" fill="none" stroke="var(--ink)" stroke-width="1.5" opacity="0.35"/>`;

/** A wooden shield plaque with a brass plate: Builder of the Year. */
const PLAQUE = `
  <path d="M16 8h48v38c0 12-12 20-24 26C28 66 16 58 16 46z" fill="var(--trophy-plinth)"/>
  <path d="M22 14h36v31c0 9-9 15-18 20-9-5-18-11-18-20z" fill="none" stroke="var(--trophy-gold-shine)" stroke-width="1.5" opacity="0.6"/>
  <rect x="25" y="24" width="30" height="16" rx="1.5" fill="var(--trophy-gold)"/>
  <path d="M29 30h22M29 35h14" stroke="var(--trophy-plinth)" stroke-width="2" stroke-linecap="round"/>
  <circle cx="40" cy="52" r="4" fill="var(--trophy-gold)"/>`;

const DRAWINGS: Record<Kind, string> = { cup: CUP, plate: PLATE, 'cold-barrel': AWARD, plaque: PLAQUE };

/** One trophy's drawing, as an SVG (decoration only: the caption says what it is). */
export function trophySvg(kind: Kind): string {
  return `<svg class="trophy__art" viewBox="0 0 80 74" width="80" height="74" aria-hidden="true" focusable="false">${DRAWINGS[kind]}</svg>`;
}

interface Shelf {
  kind: Kind;
  name: string;
  season: number;
  /** "Shot by Annika Brekke", or the plaque's line. */
  line: string;
}

/** Everything in the cabinet, newest season first (cups before plates before awards, then plaques). */
export function cabinet(career: Career): Shelf[] {
  const order: Kind[] = ['cup', 'plate', 'cold-barrel', 'plaque'];
  const items: Shelf[] = [
    ...career.trophies.map((t) => {
      const shooter = SHOOTERS.find((s) => s.id === t.shooterId);
      return { kind: t.id, name: getTrophy(t.id).name, season: t.season, line: shooter ? `Shot by ${shooter.name}` : getTrophy(t.id).blurb };
    }),
    ...career.pastSeasons
      .filter((p) => p.winnerId === PLAYER_ID)
      .map((p) => ({ kind: 'plaque' as const, name: 'Builder of the Year', season: p.season, line: `${p.yourPoints} points` })),
  ];
  return items.sort((a, b) => b.season - a.season || order.indexOf(a.kind) - order.indexOf(b.kind));
}

/** The Standings tab's trophy cabinet card. */
export function cabinetHtml(career: Career): string {
  const items = cabinet(career);
  const body = items.length
    ? `<ul class="cabinet">${items
        .map(
          (t) => `<li class="trophy">
            ${trophySvg(t.kind)}
            <span class="trophy__name">${t.name}</span>
            <span class="small mono">Season ${t.season}</span>
            <span class="small pencil">${t.line}</span>
          </li>`,
        )
        .join('')}</ul>`
    : `<p class="pencil">Empty for now. Finish in the top three of the points race to be invited to the Hoarfrost Championship, where the Hoarfrost Cup, the Finalist’s Plates and the Cold Barrel Award are won. Builder of the Year earns a plaque.</p>`;
  return `<section class="card">
      <h2 class="card__heading">Trophy cabinet</h2>
      ${body}
    </section>`;
}

/** Trophies just won, as a list with their drawings: for the results card and the season review. */
export function trophyListHtml(list: readonly TrophyWon[]): string {
  if (!list.length) return '';
  return `<ul class="trophies">${list
    .map((t) => {
      const trophy = getTrophy(t.id);
      const shooter = SHOOTERS.find((s) => s.id === t.shooterId);
      return `<li>${trophySvg(t.id)}<span><strong>${trophy.name}</strong><br><span class="pencil small">${trophy.blurb}${shooter ? ` Shot by ${shooter.name}.` : ''}</span></span></li>`;
    })
    .join('')}</ul>`;
}
