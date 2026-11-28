// Your shooters' growth on screen: skill stars for each match type, the
// traits they've picked up, what they're working towards, and the news
// after a match ("Ray is up to level 2 at long range").
//
// The rules are in data/growth.ts and sim/growth.ts; this file only words
// and draws them. Stars always come with words for screen readers.

import { COUNTER_WORDS, LEVELS, LEVEL_TYPES, SIGNATURE, getTrait } from '../data/growth';
import { SHOOTERS, getMatchType } from '../data/matches';
import type { Career } from '../sim/career';
import { levelFor } from '../sim/form';
import { matchesToNextLevel, traitProgress, type GrowthNews } from '../sim/growth';

const TOP = LEVELS.matches.length;

/** "★★☆☆☆" for level 2. */
export function starsText(level: number): string {
  return '★'.repeat(level) + '☆'.repeat(Math.max(0, TOP - level));
}

/** Stars for the eye, "level 2 of 5" for a screen reader. */
export function starsHtml(level: number): string {
  return `<span class="stars" aria-hidden="true">${starsText(level)}</span><span class="visually-hidden">level ${level} of ${TOP}</span>`;
}

function firstName(shooterId: string): string {
  return SHOOTERS.find((s) => s.id === shooterId)?.name.split(' ')[0] ?? 'Your shooter';
}

/** One line of news after a match, in plain words. */
export function growthNewsText(news: GrowthNews): string {
  const who = firstName(news.shooterId);
  if (news.kind === 'first') return `${who}’s first match for Prairie Proof Works.`;
  if (news.kind === 'firstMedal') return `${who}’s first medal for the shop.`;
  if (news.kind === 'level') {
    const top = news.level >= TOP ? ' That’s the top level.' : '';
    return `${who} is up to level ${news.level} at ${getMatchType(news.typeId).name.toLowerCase()} (${starsText(news.level)}).${top}`;
  }
  const trait = getTrait(news.traitId);
  return `${who} picked up a trait: ${trait.name}. ${trait.blurb}`;
}

/** The news list for the results card (empty if there's none). */
export function growthNewsHtml(news: readonly GrowthNews[]): string {
  if (!news.length) return '';
  return `<ul class="report__notes growth-news">${news
    .map((n) => `<li>${n.kind === 'trait' ? '<span class="paster">New trait</span> ' : n.kind === 'level' ? '<span class="paster paster--quiet">Level up</span> ' : ''}${growthNewsText(n)}</li>`)
    .join('')}</ul>`;
}

/** A short line for the hire list: "9 matches for you, 2 traits". Empty for someone who's never shot for you. */
export function historyLine(career: Career, shooterId: string): string {
  const record = career.growth[shooterId];
  if (!record) return '';
  const shot = Object.values(record.matches).reduce((a, n) => a + (n ?? 0), 0);
  const traits = record.traits.length;
  return `${shot} ${shot === 1 ? 'match' : 'matches'} for you${traits ? `, ${traits} ${traits === 1 ? 'trait' : 'traits'}` : ''}`;
}

/** One shooter's card: a fold-out with stars per match type, traits, and what's next. */
export function shooterCardHtml(career: Career, shooterId: string): string {
  const shooter = SHOOTERS.find((s) => s.id === shooterId);
  if (!shooter) return '';
  const record = career.growth[shooterId];
  const seasons = record?.seasons.length ?? 0;
  const history = historyLine(career, shooterId);
  const levels = LEVEL_TYPES.map((type) => {
    const level = levelFor(record?.matches[type] ?? 0);
    const more = matchesToNextLevel(record, type);
    const next = more === null ? 'top level' : `${more} more for level ${level + 1}`;
    return `<div><dt>${getMatchType(type).name}${shooter.bestAt === type ? ' <span class="small">(their match)</span>' : ''}</dt><dd>${starsHtml(level)} <span class="small pencil">${next}</span></dd></div>`;
  }).join('');
  const traits = record?.traits.length
    ? `<ul class="traits">${record.traits.map((id) => `<li><span class="paster paster--quiet">${getTrait(id).name}</span> ${getTrait(id).blurb}</li>`).join('')}</ul>`
    : '<p class="pencil small">No traits yet. They come from what happens on the line.</p>';
  const working = traitProgress(record, shooterId)
    .slice(0, 2)
    .map(
      ({ trait, have, needs }) =>
        `<li><strong>${trait.name}</strong>${SIGNATURE[shooterId] === trait.id ? ' (their signature, picked up in half the time)' : ''}: ${Math.min(have, needs)} of ${needs} ${COUNTER_WORDS[trait.counter]}. <span class="pencil">${trait.blurb}</span></li>`,
    )
    .join('');
  return `<details class="lesson shooter-card">
      <summary>${shooter.name}${history ? ` <span class="small pencil">· ${history}</span>` : ''}</summary>
      <p class="pencil small">${shooter.line} ${seasons ? `${seasons} ${seasons === 1 ? 'season' : 'seasons'} with the shop.` : 'New to the shop.'}</p>
      <h3 class="small">Skill by match</h3>
      <dl class="facts">${levels}</dl>
      <h3 class="small">Traits</h3>
      ${traits}
      ${working ? `<h3 class="small">Working towards</h3><ul class="traits">${working}</ul>` : ''}
    </details>`;
}

/** The "Your shooters" card for the Calendar: one fold-out per shooter on the books. */
export function yourShootersHtml(career: Career): string {
  const ids = [career.shooterId, career.secondShooterId].filter((id): id is string => Boolean(id));
  if (!ids.length) return '';
  return `<section class="card">
      <h2 class="card__heading">Your shooters</h2>
      <p class="pencil small">Shooters grow the more they shoot for you: a star at a match type every few matches of it, and traits from what happens on the line.</p>
      ${ids.map((id) => shooterCardHtml(career, id)).join('')}
    </section>`;
}
