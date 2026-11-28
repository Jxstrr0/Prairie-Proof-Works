// Player settings that live on this phone.
//
// Lite mode swaps the 3D rifle and range for the flat drawings: quicker to
// load, easier on the battery, and the only choice on phones that can't
// draw 3D. Stored under `ppw.lite` ("1" on, "0" off). With nothing stored,
// it starts on only if the phone asks to save data.

const LITE_KEY = 'ppw.lite';

/** True if this browser can draw 3D at all. Kept here so the 3D code only loads when it's used. */
export function canUse3d(): boolean {
  try {
    const canvas = document.createElement('canvas');
    return Boolean(canvas.getContext('webgl2') ?? canvas.getContext('webgl'));
  } catch {
    return false;
  }
}

export function isLite(): boolean {
  try {
    const stored = localStorage.getItem(LITE_KEY);
    if (stored === '1') return true;
    if (stored === '0') return false;
  } catch {
    // Blocked storage: fall through to the default.
  }
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connection?.saveData === true;
}

export function setLite(on: boolean): void {
  try {
    localStorage.setItem(LITE_KEY, on ? '1' : '0');
  } catch {
    // Private mode: the choice lasts until the page reloads.
  }
}
