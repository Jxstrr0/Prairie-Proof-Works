// The Shop screen's own pieces: the shop's books (money, shop time, what
// you own, the next match), your sponsor, the workshop and its upgrades,
// the saves (saves.ts) and the settings card.

import { buzz, canBuzz, getVolume, hapticsOn, play, setHaptics, setVolume } from '../audio/sound';
import { BORES, LAYOUTS, PARTS, WORKSHOP, type Tier } from '../data';
import { SHOOTERS, getMatchType } from '../data/matches';
import { SPONSORS, getSponsor, type Sponsor } from '../data/sponsors';
import { PLAYER_ID } from '../data/rivals';
import {
  buildUpgrade,
  medalsThisSeason,
  nextMatch,
  nextUpgrade,
  seasonOver,
  seasonStandings,
  shopTimeLabel,
  signSponsor,
  sponsorOpen,
} from '../sim/career';
import { ordinal, pointsLabel } from '../sim/rivals';
import { dollars } from '../sim/rifle';
import { dateLabel } from './calendar';
import { mountBackupReminder, mountSaves } from './saves';
import { isLite, setLite } from './settings';
import { wireSlider } from './slider';
import { RELOAD_EVENT, getCareer, setCareer } from './state';
import { askConfirm } from './sheet';
import { ordersHtml, wireOrders } from './orders';
import { designsHtml, wireDesigns } from './designs';

/** The shop's books: what's in the bank and what's coming up. */
function booksHtml(): string {
  const career = getCareer();
  const m = nextMatch(career);
  const shooters = [career.shooterId, career.secondShooterId].map((id) => SHOOTERS.find((s) => s.id === id)?.name).filter(Boolean);
  const table = seasonStandings(career);
  const mine = table.find((row) => row.builderId === PLAYER_ID);
  return `<section class="card" id="s-books">
      <h2 class="card__heading">The books</h2>
      <dl class="facts">
        <div><dt>Bank</dt><dd class="mono">${dollars(career.money)}</dd></div>
        <div><dt>Shop time left</dt><dd>${shopTimeLabel(career.shopHours)}</dd></div>
        <div><dt>Next match</dt><dd>${m ? `${m.name}, ${dateLabel(m)} (${getMatchType(m.type).name})` : 'Season over'}</dd></div>
        <div><dt>${shooters.length > 1 ? 'Shooters' : 'Shooter'}</dt><dd>${shooters.length ? shooters.join(' and ') : 'Not hired yet'}</dd></div>
        <div><dt>Sponsor</dt><dd>${getSponsor(career.sponsorId)?.name ?? 'None yet'}</dd></div>
        <div><dt>Points race</dt><dd>${ordinal(mine?.place ?? table.length)} of ${table.length}, ${pointsLabel(mine?.points ?? 0)}</dd></div>
        <div><dt>Workshop</dt><dd>${WORKSHOP[career.tier]?.name ?? ''}</dd></div>
        <div><dt>Season</dt><dd>${career.season}</dd></div>
      </dl>
      <p class="small pencil">Range tests take shop time and cost range fees. Shop time resets after each match, about a day per week until the next one.</p>
      <p class="small"><a href="#calendar">Open the calendar</a></p>
    </section>`;
}

/** "$25 a match, $40 more for a medal" */
function paysLine(s: Sponsor): string {
  return `${dollars(s.perMatch)} a match, ${dollars(s.perMedal)} more for a medal`;
}

/** What a sponsor wants before signing: "2 medals this season, or top 3 last season". */
function wantsLine(s: Sponsor): string {
  const medals = `${s.medals} ${s.medals === 1 ? 'medal' : 'medals'} this season`;
  return s.lastPlace ? `${medals}, or ${s.lastPlace === 1 ? 'Builder of the Year' : `top ${s.lastPlace}`} last season` : medals;
}

/** Your sponsor, or the ones that would sign with you now. */
function sponsorHtml(): string {
  const career = getCareer();
  const signed = getSponsor(career.sponsorId);
  if (signed) {
    return `<section class="card" id="s-sponsor">
      <h2 class="card__heading" tabindex="-1">Sponsor</h2>
      <p><strong>${signed.name}</strong> <span class="paster">Signed</span></p>
      <p class="pencil small">${signed.blurb} Pays ${paysLine(signed)}, to the end of season ${career.season}. Their paster is on your rifle case.</p>
    </section>`;
  }
  if (seasonOver(career)) {
    return `<section class="card" id="s-sponsor">
      <h2 class="card__heading" tabindex="-1">Sponsor</h2>
      <p class="pencil">Sponsors sign at the start of a season. Start the next one on the Calendar.</p>
    </section>`;
  }
  const row = (s: Sponsor, open: boolean): string => `<li class="upgrade">
        <p><strong>${s.name}</strong> <span class="paster${open ? '' : ' paster--quiet'}">${open ? 'Will sign' : 'Not yet'}</span></p>
        <p class="pencil small">${s.blurb} Pays ${paysLine(s)}.${open ? '' : ` Wants ${wantsLine(s)}.`}</p>
        ${open ? `<p><button type="button" class="button button--quiet" data-sponsor="${s.id}">Sign with ${s.name}</button></p>` : ''}
      </li>`;
  const open = SPONSORS.filter((s) => sponsorOpen(career, s));
  const later = SPONSORS.filter((s) => !sponsorOpen(career, s));
  const medals = medalsThisSeason(career);
  return `<section class="card" id="s-sponsor">
      <h2 class="card__heading" tabindex="-1">Sponsor</h2>
      <p class="pencil small">One sponsor at a time, signed to the end of the season: once you sign, you can't move up to a bigger one until next season. You have ${medals} ${medals === 1 ? 'medal' : 'medals'} this season.</p>
      <ol class="upgrades">${open.map((s) => row(s, true)).join('')}</ol>
      ${
        later.length
          ? `<details class="lesson"><summary>${later.length} bigger ${later.length === 1 ? 'sponsor wants' : 'sponsors want'} results first</summary>
        <ol class="upgrades">${later.map((s) => row(s, false)).join('')}</ol>
      </details>`
          : ''
      }
    </section>`;
}

/**
 * Why to wait before signing: the nearest bigger sponsor you could reach
 * this season with more medals. "" when there's none.
 */
function waitLine(signing: Sponsor): string {
  const career = getCareer();
  const bigger = SPONSORS.filter((s) => !sponsorOpen(career, s) && s.perMatch > signing.perMatch).sort((a, b) => a.medals - b.medals)[0];
  if (!bigger) return '';
  const short = bigger.medals - medalsThisSeason(career);
  return ` ${bigger.name} pays ${paysLine(bigger)} and signs at ${bigger.medals} medals this season${short > 0 ? ` (${short} more)` : ''}.`;
}

/**
 * The Sign buttons: ask first, because a sponsor is yours to the end of the
 * season (PPW playtest #59, 1 Dec 2026: signing a small sponsor at once
 * locked a player out of the big ones), then redraw the books and the card.
 */
function wireSponsor(root: HTMLElement): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-sponsor]')) {
    button.addEventListener('click', () => {
      const sponsor = getSponsor(button.dataset.sponsor ?? null);
      if (!sponsor) return;
      void askConfirm({
        title: `Sign with ${sponsor.name}?`,
        text: `They pay ${paysLine(sponsor)}, to the end of season ${getCareer().season}. You can't switch to another sponsor until next season.${waitLine(sponsor)}`,
        yes: 'Sign',
        no: 'Wait',
      }).then((yes) => {
        if (!yes) return;
        const next = signSponsor(getCareer(), sponsor.id);
        if (!next) return;
        setCareer(next);
        const books = root.querySelector('#s-books');
        if (books) books.outerHTML = booksHtml();
        const card = root.querySelector('#s-sponsor');
        if (card) card.outerHTML = sponsorHtml();
        root.querySelector<HTMLElement>('#s-sponsor .card__heading')?.focus();
      });
    });
  }
}

/** "Off", "70%" */
function volumeLabel(v: number): string {
  return v === 0 ? 'off' : `${v}%`;
}

/** "Bolt-action (long), Long range and 6 parts" for what a level unlocks. */
function unlocksLine(tier: Tier): string {
  const names = [...LAYOUTS.filter((l) => l.unlockTier === tier).map((l) => l.name), ...BORES.filter((b) => b.unlockTier === tier).map((b) => b.name)];
  const parts = PARTS.filter((p) => p.unlockTier === tier && !p.design).length;
  if (parts) names.push(`${parts} ${parts === 1 ? 'part' : 'parts'}`);
  return names.length ? `Unlocks ${names.join(', ')}.` : '';
}

/** The workshop: every level, what it does, and a button to build the next one. */
function workshopHtml(): string {
  const career = getCareer();
  const next = nextUpgrade(career);
  return `<section class="card" id="s-workshop">
      <h2 class="card__heading" tabindex="-1">Workshop</h2>
      <ol class="upgrades">${WORKSHOP.map((w) => {
        const built = w.tier <= career.tier;
        const isNext = next?.tier === w.tier;
        const state = built ? 'Built' : isNext ? 'Next' : 'Later';
        return `<li class="upgrade${built ? ' upgrade--built' : ''}${isNext ? ' upgrade--next' : ''}">
          <p><strong>${w.name}</strong> <span class="paster${built ? '' : ' paster--quiet'}">${state}</span>${w.cost ? ` <span class="mono small">${dollars(w.cost)}</span>` : ''}</p>
          <p class="pencil small">${w.blurb} ${w.perk} ${w.tier ? unlocksLine(w.tier) : ''}</p>
        </li>`;
      }).join('')}</ol>
      ${
        next
          ? `<p><button type="button" class="button button--wide" id="s-upgrade" ${next.cost > career.money ? 'disabled' : ''}>Build the ${next.name.toLowerCase()} (${dollars(next.cost)})</button></p>
             ${next.cost > career.money ? `<p class="small pencil">${dollars(next.cost - career.money)} short. Purses from the Calendar pay for it.</p>` : ''}`
          : '<p class="pencil">The full machine shop. Nothing left to build but rifles.</p>'
      }
    </section>`;
}

/**
 * An on/off switch: a real checkbox (role "switch", so screen readers say
 * "on" or "off"), drawn by the CSS as a sliding knob with the word On or
 * Off beside it, so the colour is never the only sign.
 */
function switchHtml(id: string, on: boolean): string {
  return `<span class="switch">
    <input type="checkbox" role="switch" id="${id}" ${on ? 'checked' : ''}>
    <span class="switch__word mono" aria-hidden="true"></span>
  </span>`;
}

export function mountShop(root: HTMLElement): void {
  // Under the target picture, above the version line.
  const hero = root.querySelector('.hero');
  const where: InsertPosition = hero ? 'afterend' : 'beforeend';
  (hero ?? root).insertAdjacentHTML(
    where,
    `${booksHtml()}
    ${ordersHtml()}
    ${sponsorHtml()}
    ${workshopHtml()}
    ${designsHtml()}
    <div id="s-saves"></div>
    <section class="card">
      <h2 class="card__heading">Settings</h2>
      <label class="check">
        <span class="check__words"><strong>Lite mode</strong><br><span class="pencil small">Flat drawings instead of the 3D rifle and range. Quicker to load and easier on the battery.</span></span>
        ${switchHtml('s-lite', isLite())}
      </label>
      <div class="field">
        <label class="field__label" for="s-volume">Sound <output class="mono" id="s-volume-out" for="s-volume">${volumeLabel(getVolume())}</output></label>
        <input class="slider" type="range" id="s-volume" min="0" max="100" step="10" value="${getVolume()}">
        <p class="button-row"><button type="button" class="button button--quiet" id="s-sound-test">Ring a plate</button></p>
      </div>
      ${
        canBuzz()
          ? `<label class="check">
        <span class="check__words"><strong>Buzz</strong><br><span class="pencil small">A small buzz for each shot, a jam or a burst.</span></span>
        ${switchHtml('s-haptics', hapticsOn())}
      </label>`
          : ''
      }
      <p class="small pencil">Plays offline once it has loaded. To keep it on your home screen, use your browser’s Share or menu button, then “Add to Home Screen”.</p>
    </section>`,
  );
  wireUpgrade(root);
  wireSponsor(root);
  wireDesigns(root, () => {
    const books = root.querySelector('#s-books');
    if (books) books.outerHTML = booksHtml();
  });
  wireOrders(root);
  // The note about a lapsed order shows once.
  const book = getCareer().orders;
  if (book.lapsed) setCareer({ ...getCareer(), orders: { ...book, lapsed: null } });
  // The saves card and backup reminder read the saves first, so they arrive a moment later.
  const saves = root.querySelector<HTMLElement>('#s-saves');
  if (saves) void mountSaves(saves);
  void mountBackupReminder(root);
  const lite = root.querySelector<HTMLInputElement>('#s-lite');
  lite?.addEventListener('change', () => setLite(lite.checked));
  const volume = root.querySelector<HTMLInputElement>('#s-volume');
  if (volume) wireSlider(volume);
  const volumeOut = root.querySelector<HTMLOutputElement>('#s-volume-out');
  volume?.addEventListener('input', () => {
    setVolume(Number(volume.value));
    if (volumeOut) volumeOut.textContent = volumeLabel(Number(volume.value));
  });
  root.querySelector('#s-sound-test')?.addEventListener('click', () => {
    play('steel');
    buzz(20);
  });
  const haptics = root.querySelector<HTMLInputElement>('#s-haptics');
  haptics?.addEventListener('change', () => {
    setHaptics(haptics.checked);
    if (haptics.checked) buzz(30);
  });
}

/**
 * The upgrade button: build it, then draw the whole Shop again, as a
 * hand-over does. An upgrade changes the bank, the order board, the parts
 * line and more (PPW playtest #56, 1 Dec 2026: the order board stayed old
 * after the heat chamber, and its Take buttons did nothing).
 */
function wireUpgrade(root: HTMLElement): void {
  root.querySelector('#s-upgrade')?.addEventListener('click', () => {
    const next = buildUpgrade(getCareer());
    if (!next) return;
    setCareer(next);
    document.dispatchEvent(new Event(RELOAD_EVENT));
    document.querySelector<HTMLElement>('#s-workshop .card__heading')?.focus();
  });
}
