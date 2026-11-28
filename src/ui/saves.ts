// The Saves card on the Shop screen: three slots, save codes, backup
// files and the 14-day backup reminder. Also the build-code card on the
// Build screen.
//
// Codes and backup files are read on the phone only; nothing is sent
// anywhere.

import { WORKSHOP } from '../data';
import { SEASON } from '../data/season';
import { backupFileName, backupText, decodeBuild, decodeSave, encodeBuild, encodeSave, parseBackup, type SaveData } from '../save/codes';
import { BACKUP_DAYS, allSlots, backupDue, currentSlot, daysSinceBackup, deleteSlot, markBackedUp, putInSlot, saveNow, snapshot, switchSlot } from '../save/manager';
import { SLOT_COUNT, savesWork } from '../save/store';
import { dollars } from '../sim/rifle';
import { askConfirm } from './sheet';
import { RELOAD_EVENT, loadDraft, saveDraft } from './state';

/** A message for the Saves card to show once it's drawn again (after a slot change or a load). */
let pendingMessage = '';

/** Redraw the current screen from the (new) game state. */
function reload(): void {
  document.dispatchEvent(new Event(RELOAD_EVENT));
}

/** "Season 2 · next: Dog Days Benchrest · $3,120 · Proof bench" */
function summary(data: SaveData): string {
  const next = SEASON[data.career.next];
  return [
    `Season ${data.career.season}`,
    next ? `next: ${next.name}` : 'season over',
    dollars(data.career.money),
    WORKSHOP[data.career.tier]?.name ?? '',
  ].join(' · ');
}

function savedWhen(data: SaveData): string {
  if (!data.savedAt) return '';
  return `Saved ${new Date(data.savedAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}`;
}

/** Copies text, or selects it in a box for a long-press copy if the clipboard is blocked. */
async function copyText(text: string, box: HTMLTextAreaElement, status: HTMLElement, what: string): Promise<void> {
  box.value = text;
  box.hidden = false;
  try {
    await navigator.clipboard.writeText(text);
    status.textContent = `${what} copied. Paste it somewhere safe, like a note or an email to yourself.`;
  } catch {
    box.select();
    status.textContent = `Couldn’t reach the clipboard: the ${what.toLowerCase()} is in the box. Select it all and copy.`;
  }
}

/** Saves a text file to the phone's downloads. */
function download(name: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function downloadBackup(status: HTMLElement): Promise<void> {
  await saveNow();
  const slots = await allSlots();
  const now = new Date();
  const name = backupFileName({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() });
  download(name, backupText(slots));
  await markBackedUp();
  status.textContent = `Backup saved as ${name}. Keep it somewhere safe.`;
}

/** The reminder shown at the top of the Shop when a backup is due. */
export async function mountBackupReminder(root: HTMLElement): Promise<void> {
  if (!(await backupDue())) return;
  const days = (await daysSinceBackup()) ?? 0;
  const card = document.createElement('section');
  card.className = 'card';
  card.innerHTML = `
    <h2 class="card__heading"><span class="paster">Back up</span> It’s been ${days} days</h2>
    <p class="pencil">Saves live on this phone only. A backup file keeps them safe if the browser clears its storage or you change phones.</p>
    <p class="button-row"><button type="button" class="button" id="br-go">Download a backup</button></p>
    <p class="small" id="br-status" aria-live="polite"></p>`;
  root.querySelector('.hero')?.after(card);
  card.querySelector('#br-go')?.addEventListener('click', () => {
    const status = card.querySelector<HTMLElement>('#br-status');
    if (status) void downloadBackup(status).then(() => card.querySelector('#br-go')?.remove());
  });
}

/** The Saves card. */
export async function mountSaves(holder: HTMLElement): Promise<void> {
  const works = await savesWork();
  const slots = await allSlots();
  const playing = currentSlot();
  // While playing, the slot list shows what's on screen now, not the last write.
  slots[playing - 1] = snapshot();

  holder.innerHTML = `
    <section class="card" id="sv-card">
      <h2 class="card__heading" tabindex="-1">Saves</h2>
      <p class="small pencil">${
        works
          ? 'The game saves itself on this phone as you play. Three slots, so you can keep separate careers.'
          : 'Saving isn’t working in this browser (private browsing can block it). Your game lasts until you close the page: copy a save code to keep it.'
      }</p>
      <ol class="slots">${Array.from({ length: SLOT_COUNT }, (_, i) => {
        const n = i + 1;
        const data = slots[i];
        const isPlaying = n === playing;
        return `<li class="slot${isPlaying ? ' slot--playing' : ''}">
          <p><strong>Slot ${n}</strong>${isPlaying ? ' <span class="paster">Playing</span>' : ''}</p>
          <p class="small">${data ? summary(data) : 'Empty'}</p>
          ${data && !isPlaying ? `<p class="small pencil">${savedWhen(data)}</p>` : ''}
          <p class="button-row">
            ${isPlaying ? '' : `<button type="button" class="button button--quiet" data-play="${n}">${data ? 'Play' : 'New game'}</button>`}
            ${data ? `<button type="button" class="button button--quiet" data-delete="${n}">${isPlaying ? 'Start over' : 'Delete'}</button>` : ''}
          </p>
        </li>`;
      }).join('')}</ol>

      <h3 class="field__label">Save codes</h3>
      <p class="small pencil">A save code is the whole game as one line of text, starting PPW1:. Keep one as a spare, or move a game to another phone.</p>
      <p class="button-row">
        <button type="button" class="button button--quiet" id="sv-copy">Copy this game’s code</button>
      </p>
      <label class="field">
        <span class="field__label">Load a save code into slot ${playing}</span>
        <textarea id="sv-code" rows="3" spellcheck="false" autocomplete="off" placeholder="PPW1:..."></textarea>
      </label>
      <p class="button-row"><button type="button" class="button button--quiet" id="sv-load">Load the code</button></p>

      <h3 class="field__label">Backup file</h3>
      <p class="small pencil">All three slots in one small text file. The game reminds you every ${BACKUP_DAYS} days.</p>
      <p class="button-row">
        <button type="button" class="button button--quiet" id="sv-backup">Download a backup</button>
        <label class="button button--quiet file-button">Restore from a backup file<input type="file" id="sv-restore" accept=".txt,text/plain" class="visually-hidden"></label>
      </p>
      <p class="small" id="sv-status" aria-live="polite"></p>
    </section>`;

  const status = holder.querySelector<HTMLElement>('#sv-status');
  const codeBox = holder.querySelector<HTMLTextAreaElement>('#sv-code');
  if (!status || !codeBox) return;
  if (pendingMessage) {
    status.textContent = pendingMessage;
    pendingMessage = '';
  }
  const redraw = async (message: string): Promise<void> => {
    // The Shop screen is drawn again; the new Saves card shows the message.
    pendingMessage = message;
    reload();
  };

  holder.querySelectorAll<HTMLButtonElement>('[data-play]').forEach((button) =>
    button.addEventListener('click', () => {
      const n = Number(button.dataset.play);
      void switchSlot(n).then(() => redraw(`Now playing slot ${n}.`));
    }),
  );
  holder.querySelectorAll<HTMLButtonElement>('[data-delete]').forEach((button) =>
    button.addEventListener('click', () => {
      const n = Number(button.dataset.delete);
      const fresh = n === playing;
      void askConfirm({
        title: fresh ? `Start slot ${n} over?` : `Delete slot ${n}?`,
        text: 'This game will be gone. A save code or backup file is the only way back.',
        yes: fresh ? 'Start over' : 'Delete it',
        danger: true,
      }).then((sure) => {
        if (sure) void deleteSlot(n).then(() => redraw(fresh ? `Slot ${n} starts fresh.` : `Slot ${n} is empty.`));
      });
    }),
  );
  holder.querySelector('#sv-copy')?.addEventListener('click', () => {
    void copyText(encodeSave(snapshot()), codeBox, status, 'Save code');
  });
  holder.querySelector('#sv-load')?.addEventListener('click', () => {
    const data = decodeSave(codeBox.value);
    if (!data) {
      status.textContent = 'That doesn’t look like a working save code. It should start PPW1: and be one unbroken line.';
      return;
    }
    void askConfirm({
      title: `Replace slot ${playing}?`,
      text: `The game in slot ${playing} is swapped for this one: ${summary(data)}.`,
      yes: 'Replace it',
      danger: true,
    }).then((sure) => {
      if (sure) void putInSlot(playing, data).then(() => redraw(`Loaded into slot ${playing}: ${summary(data)}.`));
    });
  });
  holder.querySelector('#sv-backup')?.addEventListener('click', () => void downloadBackup(status));
  const restore = holder.querySelector<HTMLInputElement>('#sv-restore');
  restore?.addEventListener('change', () => {
    const file = restore.files?.[0];
    if (!file) return;
    restore.value = ''; // So picking the same file again still works.
    void file.text().then(async (text) => {
      const found = parseBackup(text, SLOT_COUNT);
      const count = found.filter(Boolean).length;
      if (!count) {
        status.textContent = 'No save codes found in that file.';
        return;
      }
      const slots = `${count} ${count === 1 ? 'slot' : 'slots'}`;
      const sure = await askConfirm({
        title: `Restore ${slots}?`,
        text: 'Slots in the backup file replace what’s here now.',
        yes: 'Restore',
        danger: true,
      });
      if (!sure) return;
      for (let i = 0; i < found.length; i++) {
        const data = found[i];
        if (data) await putInSlot(i + 1, data);
      }
      await redraw(`Restored ${count} ${count === 1 ? 'slot' : 'slots'} from the backup.`);
    });
  });
}

/** The build-code card on the Build screen: share a rifle, or load one. */
export function buildCodeHtml(): string {
  return `<section class="card">
      <h2 class="card__heading">Build code</h2>
      <p class="small pencil">This rifle as one line of text, starting PPWB1:. Share it, or keep a favourite. Loading one puts it on the bench; you still buy any parts you don’t own.</p>
      <p class="button-row"><button type="button" class="button button--quiet" id="bc-copy">Copy this rifle’s code</button></p>
      <label class="field">
        <span class="field__label">Load a build code</span>
        <textarea id="bc-code" rows="2" spellcheck="false" autocomplete="off" placeholder="PPWB1:..."></textarea>
      </label>
      <p class="button-row"><button type="button" class="button button--quiet" id="bc-load">Put it on the bench</button></p>
      <p class="small" id="bc-status" aria-live="polite"></p>
    </section>`;
}

export function wireBuildCode(root: HTMLElement): void {
  const box = root.querySelector<HTMLTextAreaElement>('#bc-code');
  const status = root.querySelector<HTMLElement>('#bc-status');
  if (!box || !status) return;
  root.querySelector('#bc-copy')?.addEventListener('click', () => void copyText(encodeBuild(loadDraft()), box, status, 'Build code'));
  root.querySelector('#bc-load')?.addEventListener('click', () => {
    const build = decodeBuild(box.value);
    if (!build) {
      status.textContent = 'That doesn’t look like a working build code. It should start PPWB1:.';
      return;
    }
    saveDraft(build);
    reload();
    const fresh = document.querySelector<HTMLElement>('#bc-status');
    if (fresh) fresh.textContent = 'On the bench. Check the status line for anything to buy.';
  });
}
