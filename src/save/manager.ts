// The save system: three slots, saved automatically a moment after
// anything changes, plus the 14-day backup reminder.
//
// Which slot you're playing is kept under the `ppw.slot` key. The slot's
// contents live in IndexedDB (store.ts) and are checked (codes.ts) every
// time they're read.

import { newCareer } from '../sim/career';
import { allStamps, defaultBuild, getCareer, getLive, loadDraft, onStateChange, restoreState } from '../ui/state';
import { cleanSave, type SaveData } from './codes';
import { SLOT_COUNT, askToPersist, clearSlot, readMeta, readSlot, writeMeta, writeSlot } from './store';

const SLOT_KEY = 'ppw.slot';
/** Wait this long (ms) after a change before saving, so a burst of changes saves once. */
const SAVE_DELAY_MS = 400;
/** Remind about a backup after this many days. */
export const BACKUP_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

let slot = 1;
let timer: number | null = null;
let askedToPersist = false;

/** The slot being played, 1 to 3. */
export function currentSlot(): number {
  return slot;
}

function rememberSlot(n: number): void {
  slot = n;
  try {
    localStorage.setItem(SLOT_KEY, String(n));
  } catch {
    // Private mode: the slot choice lasts until reload.
  }
}

/** The game as it stands, ready to save. */
export function snapshot(): SaveData {
  return { v: 1, career: getCareer(), build: loadDraft(), stamps: allStamps(), live: getLive(), savedAt: Date.now() };
}

/** Saves the current slot now. */
export async function saveNow(): Promise<boolean> {
  if (timer !== null) {
    window.clearTimeout(timer);
    timer = null;
  }
  const ok = await writeSlot(slot, snapshot());
  if (ok && !askedToPersist) {
    askedToPersist = true;
    void askToPersist();
  }
  if (ok && !(await readMeta('firstSave'))) await writeMeta('firstSave', Date.now());
  return ok;
}

function scheduleSave(): void {
  if (timer !== null) window.clearTimeout(timer);
  timer = window.setTimeout(() => void saveNow(), SAVE_DELAY_MS);
}

/** Reads a slot and checks it. Null for an empty or broken slot. */
export async function loadSlot(n: number): Promise<SaveData | null> {
  return cleanSave(await readSlot(n));
}

/** All three slots (index 0 is slot 1), for the slot list and backups. */
export async function allSlots(): Promise<(SaveData | null)[]> {
  return Promise.all(Array.from({ length: SLOT_COUNT }, (_, i) => loadSlot(i + 1)));
}

function freshGame(): SaveData {
  return { v: 1, career: newCareer(), build: defaultBuild(), stamps: [], live: null, savedAt: Date.now() };
}

/**
 * At start-up: open the last slot played and start saving changes.
 * A slot that's empty starts a new game in it.
 */
export async function startSaves(): Promise<void> {
  let n = 1;
  try {
    n = Number(localStorage.getItem(SLOT_KEY)) || 1;
  } catch {
    // Fall back to slot 1.
  }
  slot = n >= 1 && n <= SLOT_COUNT ? n : 1;
  const saved = await loadSlot(slot);
  if (saved) restoreState(saved);
  onStateChange(scheduleSave);
  // Leaving the page (closing the tab, switching apps): save straight away.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && timer !== null) void saveNow();
  });
}

/** Switches to another slot (saving this one first). Starts a new game if it's empty. */
export async function switchSlot(n: number): Promise<void> {
  await saveNow();
  rememberSlot(n);
  const saved = (await loadSlot(n)) ?? freshGame();
  restoreState(saved);
  await saveNow();
}

/** Puts a game into a slot (from a save code or backup), and plays it if it's the current slot. */
export async function putInSlot(n: number, data: SaveData): Promise<boolean> {
  const ok = await writeSlot(n, data);
  if (ok && n === slot) restoreState(data);
  return ok;
}

/** Empties a slot. Emptying the one you're playing starts a new game in it. */
export async function deleteSlot(n: number): Promise<void> {
  await clearSlot(n);
  if (n === slot) {
    restoreState(freshGame());
    await saveNow();
  }
}

/** Notes that a backup was just made. */
export async function markBackedUp(): Promise<void> {
  await writeMeta('lastBackup', Date.now());
}

/** Days since the last backup, or since the first save if there's never been one. Null before the first save. */
export async function daysSinceBackup(now = Date.now()): Promise<number | null> {
  const last = await readMeta('lastBackup');
  const first = await readMeta('firstSave');
  const since = typeof last === 'number' ? last : typeof first === 'number' ? first : null;
  return since === null ? null : Math.floor((now - since) / DAY_MS);
}

/** True when it's time to remind the player to download a backup. */
export async function backupDue(now = Date.now()): Promise<boolean> {
  const days = await daysSinceBackup(now);
  return days !== null && days >= BACKUP_DAYS;
}
