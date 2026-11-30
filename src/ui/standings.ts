// The Standings tab: the builders' points race for this season, the last
// match's finishing order, your trophy cabinet (trophies.ts), the four
// rival shops, and past Builders of the Year. Also the small finishing-order table the Calendar's results card
// and season review reuse.

import { RIVAL_SHOOTERS } from '../data/matches';
import { PLAYER_ID, RACE, RIVALS } from '../data/rivals';
import { SEASON } from '../data/season';
import { seasonOver, seasonStandings, type Career } from '../sim/career';
import { ordinal, pointsLabel, shopName, type Placing } from '../sim/rivals';
import { MEDAL_WORD } from './match';
import { escapeHtml } from './sheet';
import { getCareer } from './state';
import { cabinetHtml } from './trophies';
import { rifleWallHtml, wireRifleWall } from './logbook';

/**
 * "Prairie Proof Works (you)" for your row, the shop's name otherwise.
 * Escaped: results come out of a save, and a save can come from anyone.
 */
function nameFor(builderId: string): string {
  return escapeHtml(builderId === PLAYER_ID ? `${shopName(builderId)} (you)` : shopName(builderId));
}

/** A match's finishing order as a small table. */
export function placingsTable(placings: readonly Placing[], caption: string): string {
  return `<table class="results">
    <caption class="small pencil">${caption}</caption>
    <thead><tr><th scope="col">Place</th><th scope="col">Shop</th><th scope="col">Score</th><th scope="col">Pts</th></tr></thead>
    <tbody>${placings
      .map(
        (p) => `<tr${p.builderId === PLAYER_ID ? ' class="results__you"' : ''}>
          <td>${ordinal(p.place)}</td>
          <td>${nameFor(p.builderId)}${p.medal ? ` <span class="small">(${MEDAL_WORD[p.medal].toLowerCase()})</span>` : ''}</td>
          <td class="mono">${escapeHtml(p.display)}</td>
          <td class="mono">${Number(p.points)}</td>
        </tr>`,
      )
      .join('')}</tbody>
  </table>`;
}

/** The season's points table. */
export function pointsTable(career: Career): string {
  const table = seasonStandings(career);
  const over = seasonOver(career);
  return `<table class="results">
    <thead><tr><th scope="col">#</th><th scope="col">Shop</th><th scope="col">Gold</th><th scope="col">Points</th></tr></thead>
    <tbody>${table
      .map(
        (row) => `<tr${row.builderId === PLAYER_ID ? ' class="results__you"' : ''}>
          <td>${row.place}</td>
          <td>${nameFor(row.builderId)}${over && row.place === 1 && row.points > 0 ? ' <span class="paster">Builder of the Year</span>' : ''}</td>
          <td class="mono">${row.golds}</td>
          <td class="mono">${row.points}</td>
        </tr>`,
      )
      .join('')}</tbody>
  </table>`;
}

export function mountStandings(root: HTMLElement): void {
  const career = getCareer();
  const done = career.results.length;
  const last = career.results[done - 1];
  const lastMatch = last ? SEASON.find((m) => m.id === last.matchId) : undefined;
  const pointsLine = RACE.points.map((p, i) => `${ordinal(i + 1)} ${p}`).join(', ');

  root.insertAdjacentHTML(
    'beforeend',
    `<section class="card">
      <h2 class="card__heading">Season ${career.season} points</h2>
      <p class="small pencil">${done} of ${SEASON.length} matches shot. Points by place: ${pointsLine}; the First Frost Finals count double. A skipped match scores nothing. The top three shops are invited to the Hoarfrost Championship, which plays for trophies, not points.</p>
      ${pointsTable(career)}
    </section>
    ${
      last && lastMatch
        ? `<section class="card"><h2 class="card__heading">Last match</h2>${placingsTable(last.placings, lastMatch.name)}</section>`
        : ''
    }
    ${cabinetHtml(career)}
    ${rifleWallHtml()}
    <section class="card">
      <h2 class="card__heading">The other shops</h2>
      <ul class="rivals">${RIVALS.map((r) => {
        const shooter = RIVAL_SHOOTERS.find((s) => s.id === r.shooterId);
        return `<li><strong>${r.shop}</strong><br><span class="small">${r.builder}, with ${shooter?.name ?? 'their shooter'} on the line</span><br><span class="pencil small">${r.blurb}</span></li>`;
      }).join('')}</ul>
    </section>
    ${
      career.pastSeasons.length
        ? `<section class="card"><h2 class="card__heading">Builders of the Year</h2><ul class="rivals">${career.pastSeasons
            .map(
              (p) =>
                `<li>Season ${p.season}: <strong>${p.winnerId === PLAYER_ID ? 'You!' : escapeHtml(shopName(p.winnerId))}</strong><br><span class="pencil small">Your shop came ${ordinal(p.yourPlace)} with ${pointsLabel(p.yourPoints)}.</span></li>`,
            )
            .join('')}</ul></section>`
        : ''
    }`,
  );
  wireRifleWall(root);
}
