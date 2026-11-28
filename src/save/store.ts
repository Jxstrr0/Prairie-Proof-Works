// Where saves live on the phone: the IndexedDB database `ppw`, with two
// stores. `slots` holds the three save slots (keys 1, 2, 3); `meta` holds
// small notes like when the last backup was made.
//
// If IndexedDB can't be opened (some private-browsing modes), every call
// fails quietly and the game keeps running from memory; the Saves card
// says so.

import type { SaveData } from './codes';

const DB_NAME = 'ppw';
const DB_VERSION = 1;
export const SLOT_COUNT = 3;

let opening: Promise<IDBDatabase> | null = null;

function open(): Promise<IDBDatabase> {
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('No IndexedDB here'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('slots')) db.createObjectStore('slots');
      if (!db.objectStoreNames.contains('meta')) db.createObjectStore('meta');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open saves'));
    request.onblocked = () => reject(new Error('Saves are open in another tab'));
  });
  // Let a later call try again after a failure.
  opening.catch(() => {
    opening = null;
  });
  return opening;
}

/** Runs one request in a transaction and waits for the transaction to finish. */
async function run<T>(store: 'slots' | 'meta', mode: IDBTransactionMode, make: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const request = make(tx.objectStore(store));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? new Error('Save failed'));
    tx.onabort = () => reject(tx.error ?? new Error('Save stopped'));
  });
}

/** True if saving works on this phone. */
export async function savesWork(): Promise<boolean> {
  try {
    await open();
    return true;
  } catch {
    return false;
  }
}

/** A slot's raw contents (check it with cleanSave before using it). */
export async function readSlot(slot: number): Promise<unknown> {
  try {
    return (await run('slots', 'readonly', (s) => s.get(slot))) ?? null;
  } catch {
    return null;
  }
}

export async function writeSlot(slot: number, data: SaveData): Promise<boolean> {
  try {
    await run('slots', 'readwrite', (s) => s.put(data, slot));
    return true;
  } catch {
    return false;
  }
}

export async function clearSlot(slot: number): Promise<boolean> {
  try {
    await run('slots', 'readwrite', (s) => s.delete(slot));
    return true;
  } catch {
    return false;
  }
}

export async function readMeta(key: string): Promise<unknown> {
  try {
    return (await run('meta', 'readonly', (s) => s.get(key))) ?? null;
  } catch {
    return null;
  }
}

export async function writeMeta(key: string, value: unknown): Promise<void> {
  try {
    await run('meta', 'readwrite', (s) => s.put(value, key));
  } catch {
    // Not worth bothering the player about a note.
  }
}

/**
 * Asks the browser to keep our saves even when the phone is short of
 * space. Browsers may say no; the backup file is the real safety net.
 */
export async function askToPersist(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
