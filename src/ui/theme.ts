// Light ("match book") and dark ("indoor range") themes.
//
// The page starts in whatever the phone prefers. Tapping the theme button
// flips it and remembers the choice under the `ppw.theme` key. Every
// colour lives in CSS variables in styles/theme.css; this file only sets
// `data-theme` on <html>.

export type Theme = 'light' | 'dark';

const KEY = 'ppw.theme';

/** The saved choice, or null if the player never picked one (or storage is blocked). */
function savedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function systemTheme(): Theme {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function currentTheme(): Theme {
  return savedTheme() ?? systemTheme();
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  // Tints the phone's own status bar to match the plum top bar (--bar).
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (meta) meta.content = theme === 'dark' ? '#3a1d48' : '#2d1638';
  // The 3D views listen for this to repaint the rifle in the new colours.
  document.dispatchEvent(new Event('ppw:theme'));
}

/** Flips the theme, saves the choice and returns the new one. */
export function toggleTheme(): Theme {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // Private mode or blocked storage: the switch still works until reload.
  }
  applyTheme(next);
  return next;
}

/** Sets the starting theme and follows the phone's setting until the player picks one. */
export function initTheme(): void {
  applyTheme(currentTheme());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!savedTheme()) applyTheme(systemTheme());
  });
}
