// Rifle logbooks on screen (sim/logbook.ts): the Logbook card on the Build
// screen (your own bench only), the logbook sheet, the naming sheet, and
// "Your rifles" on the Standings screen, with the wall of retired rifles.

import { PARTS } from '../data';
import { SHOOTERS } from '../data/matches';
import { SEASON, getTrophy } from '../data/season';
import {
  LOGBOOK,
  defaultRifleName,
  medalLine,
  nameRifle,
  rack,
  retireRifle,
  rifleFor,
  seasonsLine,
  wall,
  type LogEntry,
  type RifleLog,
} from '../sim/logbook';
import { loadLabel } from '../sim/proof';
import type { Build } from '../sim/rifle';
import { MEDAL_WORD } from './match';
import { drawRifle } from './rifle-drawing';
import { askConfirm, escapeHtml, openDialog } from './sheet';
import { getCareer, setCareer } from './state';

const count = (n: number): string => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const plural = (n: number, one: string, many: string): string => `${count(n)} ${n === 1 ? one : many}`;
const partName = (id: string): string => (PARTS.find((p) => p.id === id)?.name ?? 'barrel').toLowerCase();

/** One logbook line in words. */
export function entryText(e: LogEntry): string {
  switch (e.kind) {
    case 'match': {
      const name = SEASON.find((m) => m.id === e.matchId)?.name ?? 'A match';
      const shooter = SHOOTERS.find((s) => s.id === e.shooterId)?.name;
      return `${name}: ${e.medal ? MEDAL_WORD[e.medal].toLowerCase() : 'no medal'}, ${e.display}${shooter ? ` (${shooter})` : ''}.`;
    }
    case 'trophy':
      // "Won the Hoarfrost Cup", "Won the Finalist’s Plate" (the cup's name starts with "The").
      return `Won the ${getTrophy(e.trophy).name.replace(/^The /, '')}.`;
    case 'proof':
      return `House proof at ${loadLabel(e.load)}.`;
    case 'burst':
      return `Burst on the proof bench: the ${partName(e.partId)} was scrapped. Nobody hurt.`;
    case 'rebarrel':
      return `Re-barrelled: a fresh ${partName(e.partId)}${e.rounds ? ` after ${plural(e.rounds, 'round', 'rounds')}` : ''}.`;
    case 'named':
      return `Named “${e.name}”.`;
    case 'retired':
      return 'Hung on the wall.';
  }
}

/** "12 matches · 3 gold, 1 silver · 1,240 rounds" */
function tallyLine(log: RifleLog): string {
  return `${plural(log.matches, 'match', 'matches')} · ${medalLine(log)} · ${plural(log.rounds, 'round', 'rounds')}`;
}

/** Opens a rifle's logbook on a bottom sheet, newest line first. */
export function openLogbook(log: RifleLog): void {
  const season = getCareer().season;
  const lines = [...log.entries].reverse();
  const dialog = openDialog(
    'sheet--bottom',
    `<h2 class="card__heading">${escapeHtml(log.name)}</h2>
    <p class="small mono">${seasonsLine(log, season)}${log.retired !== null ? ' · on the wall' : ''}</p>
    <p class="small">${tallyLine(log)}</p>
    <div class="rifle-frame logbook__drawing">${drawRifle(log.build)}</div>
    ${
      lines.length
        ? `<ol class="logbook" reversed>${lines.map((e) => `<li><span class="mono small">S${e.season}</span> ${escapeHtml(entryText(e))}</li>`).join('')}</ol>`
        : '<p class="pencil">Nothing written yet. Its first match goes in here.</p>'
    }
    <p class="button-row confirm__buttons"><button type="button" class="button" id="lb-close">Close the book</button></p>`,
    `Logbook: ${log.name}`,
  );
  dialog.querySelector('#lb-close')?.addEventListener('click', () => dialog.close());
  dialog.querySelector<HTMLElement>('#lb-close')?.focus();
}

/** Asks for a rifle's name on a bottom sheet. Resolves with the name, or null if the player backs out. */
function askName(current: string, placeholder: string): Promise<string | null> {
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  return new Promise((resolve) => {
    let answer: string | null = null;
    const dialog = openDialog(
      'sheet--bottom confirm',
      `<h2 class="card__heading">Name this rifle</h2>
      <div class="field">
        <label class="field__label" for="lb-name">Name</label>
        <input class="text-field" type="text" id="lb-name" maxlength="${LOGBOOK.nameLength}" autocomplete="off" value="${escapeHtml(current)}" placeholder="${escapeHtml(placeholder)}">
      </div>
      <p class="small pencil">It goes on the first page of the logbook.</p>
      <p class="button-row confirm__buttons">
        <button type="button" class="button button--quiet" id="lb-cancel">Not now</button>
        <button type="button" class="button" id="lb-save">Save the name</button>
      </p>`,
      'Name this rifle',
    );
    const input = dialog.querySelector<HTMLInputElement>('#lb-name');
    const save = (): void => {
      answer = input?.value ?? '';
      dialog.close();
    };
    dialog.querySelector('#lb-save')?.addEventListener('click', save);
    dialog.querySelector('#lb-cancel')?.addEventListener('click', () => dialog.close());
    input?.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') save();
    });
    dialog.addEventListener('close', () => {
      back?.focus();
      resolve(answer);
    });
    input?.focus();
    input?.select();
  });
}

/** The Build screen's Logbook card for the rifle on your bench. */
export function logbookCardHtml(build: Build): string {
  const career = getCareer();
  const log = rifleFor(career, build);
  if (!log) {
    return `<section class="card" id="b-logbook">
      <h2 class="card__heading" tabindex="-1">Logbook</h2>
      <p class="pencil">Every match rifle keeps a logbook: its matches and medals, trophies, proof stamps and re-barrels. This one’s starts at its first match. A rifle is its action and bore: change the other parts and it’s still the same rifle.</p>
      <p><button type="button" class="button button--quiet" id="b-log-name">Name it now</button></p>
    </section>`;
  }
  const last = log.entries[log.entries.length - 1];
  return `<section class="card" id="b-logbook">
      <h2 class="card__heading" tabindex="-1">Logbook</h2>
      <p><strong>${escapeHtml(log.name)}</strong> <span class="small mono">${seasonsLine(log, career.season)}</span></p>
      <p class="small">${tallyLine(log)}</p>
      ${last ? `<p class="small pencil">Last line: ${escapeHtml(entryText(last))}</p>` : ''}
      <p class="button-row">
        <button type="button" class="button" id="b-log-open">Read the logbook</button>
        <button type="button" class="button button--quiet" id="b-log-name">Rename</button>
        <button type="button" class="button button--quiet" id="b-log-retire">Hang it on the wall</button>
      </p>
    </section>`;
}

/** Wires the Logbook card's buttons. `getBuild` gives the rifle on the bench now; `redraw` puts a fresh card in. */
export function wireLogbookCard(root: HTMLElement, getBuild: () => Build, redraw: () => void): void {
  const card = root.querySelector('#b-logbook');
  if (!card) return;
  card.querySelector('#b-log-open')?.addEventListener('click', () => {
    const log = rifleFor(getCareer(), getBuild());
    if (log) openLogbook(log);
  });
  card.querySelector('#b-log-name')?.addEventListener('click', async () => {
    const career = getCareer();
    const log = rifleFor(career, getBuild());
    const name = await askName(log?.name ?? '', log?.name ?? defaultRifleName(career));
    if (name === null) return;
    setCareer(nameRifle(getCareer(), getBuild(), name));
    redraw();
  });
  card.querySelector('#b-log-retire')?.addEventListener('click', async () => {
    const log = rifleFor(getCareer(), getBuild());
    if (!log) return;
    const yes = await askConfirm({
      title: `Hang ${log.name} on the wall?`,
      text: `It goes on the wall on the Standings screen with its logbook, for good. Its parts stay on your shelf. The next match you shoot on this action and bore starts a new rifle with a new book.`,
      yes: 'Hang it on the wall',
      no: 'Keep shooting it',
    });
    if (!yes) return;
    const done = retireRifle(getCareer(), log.id);
    if (!done) return;
    setCareer(done);
    redraw();
  });
}

/** One rifle on the Standings card: drawing, name, seasons and record, and its logbook button. */
function rifleRow(log: RifleLog, season: number): string {
  return `<li class="wall__rifle">
      <div class="wall__art" aria-hidden="true">${drawRifle(log.build)}</div>
      <p><strong>${escapeHtml(log.name)}</strong> <span class="small mono">${seasonsLine(log, season)}</span></p>
      <p class="small">${tallyLine(log)}</p>
      <p><button type="button" class="button button--quiet" data-logbook="${log.id}">Read the logbook</button></p>
    </li>`;
}

/** The Standings screen's "Your rifles": the ones in use, then the wall. */
export function rifleWallHtml(): string {
  const career = getCareer();
  const inUse = rack(career);
  const hung = wall(career);
  if (!inUse.length && !hung.length) {
    return `<section class="card">
      <h2 class="card__heading">Your rifles</h2>
      <p class="pencil">Each match rifle keeps a logbook from its first match. Retire one from the Build screen and it hangs here on the wall, with its medals.</p>
    </section>`;
  }
  return `<section class="card" id="st-rifles">
      <h2 class="card__heading">Your rifles</h2>
      ${inUse.length ? `<h3 class="small mono">In the rack</h3><ul class="upgrades">${inUse.map((r) => rifleRow(r, career.season)).join('')}</ul>` : ''}
      <h3 class="small mono">On the wall</h3>
      ${
        hung.length
          ? `<ul class="upgrades wall">${hung.map((r) => rifleRow(r, career.season)).join('')}</ul>`
          : '<p class="pencil small">Nothing on the wall yet. Retire a rifle from the Build screen (Logbook) and it hangs here with its medals.</p>'
      }
    </section>`;
}

export function wireRifleWall(root: HTMLElement): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-logbook]')) {
    button.addEventListener('click', () => {
      const log = getCareer().rifles.find((r) => r.id === Number(button.dataset.logbook));
      if (log) openLogbook(log);
    });
  }
}
