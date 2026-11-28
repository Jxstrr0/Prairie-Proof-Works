// The Shop screen's own pieces: the shop's books (money, shop time, what
// you own, the next match) and the settings card. Workshop upgrades arrive
// with the growing workshop (PR 12).

import { SHOOTERS, getMatchType } from '../data/matches';
import { PLAYER_ID } from '../data/rivals';
import { nextMatch, seasonStandings, shopTimeLabel } from '../sim/career';
import { ordinal, pointsLabel } from '../sim/rivals';
import { dollars } from '../sim/rifle';
import { dateLabel } from './calendar';
import { isLite, setLite } from './settings';
import { getCareer } from './state';

/** The shop's books: what's in the bank and what's coming up. */
function booksHtml(): string {
  const career = getCareer();
  const m = nextMatch(career);
  const shooter = SHOOTERS.find((s) => s.id === career.shooterId);
  const table = seasonStandings(career);
  const mine = table.find((row) => row.builderId === PLAYER_ID);
  return `<section class="card">
      <h2 class="card__heading">The books</h2>
      <dl class="facts">
        <div><dt>Bank</dt><dd class="mono">${dollars(career.money)}</dd></div>
        <div><dt>Shop time left</dt><dd>${shopTimeLabel(career.shopHours)}</dd></div>
        <div><dt>Next match</dt><dd>${m ? `${m.name}, ${dateLabel(m)} (${getMatchType(m.type).name})` : 'Season over'}</dd></div>
        <div><dt>Shooter</dt><dd>${shooter ? shooter.name : 'Not hired yet'}</dd></div>
        <div><dt>Points race</dt><dd>${ordinal(mine?.place ?? table.length)} of ${table.length}, ${pointsLabel(mine?.points ?? 0)}</dd></div>
        <div><dt>Season</dt><dd>${career.season}</dd></div>
      </dl>
      <p class="small pencil">Range tests take shop time and cost range fees. Shop time resets after each match, about a day per week until the next one.</p>
      <p class="small"><a href="#calendar">Open the calendar</a></p>
    </section>`;
}

export function mountShop(root: HTMLElement): void {
  // Under the target picture, above the version line.
  const hero = root.querySelector('.hero');
  const where: InsertPosition = hero ? 'afterend' : 'beforeend';
  (hero ?? root).insertAdjacentHTML(
    where,
    `${booksHtml()}
    <section class="card">
      <h2 class="card__heading">Settings</h2>
      <label class="check">
        <input type="checkbox" id="s-lite" ${isLite() ? 'checked' : ''}>
        <span><strong>Lite mode</strong><br><span class="pencil small">Flat drawings instead of the 3D rifle and range. Quicker to load and easier on the battery.</span></span>
      </label>
    </section>`,
  );
  const lite = root.querySelector<HTMLInputElement>('#s-lite');
  lite?.addEventListener('change', () => setLite(lite.checked));
}
