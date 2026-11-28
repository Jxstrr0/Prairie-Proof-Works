// Small line icons for the tab bar and buttons, drawn for this game
// (24×24 grid, stroked with the current text colour). No outside art.

import type { TabId } from './tabs';

const PATHS: Record<TabId | 'sun' | 'moon' | 'help', string> = {
  // A garage: roof, walls and a roll-up door.
  shop: 'M3 10.5 12 4l9 6.5V20H3z M7 20v-6h10v6 M7 16.5h10',
  // A wrench.
  build:
    'M14.7 6.3a4 4 0 0 0-5.2 5.2L4 17l3 3 5.5-5.5a4 4 0 0 0 5.2-5.2l-2.4 2.4-2.6-.6-.6-2.6z',
  // A target: two rings and a centre dot.
  range: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z M12 11.2v1.6',
  // A wall calendar.
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3.5v4 M16 3.5v4 M8 14h2 M14 14h2 M8 17h2',
  // A podium.
  standings: 'M9 8h6v12H9z M3 13h6v7H3z M15 11h6v9h-6z',
  // Sun (switch to light).
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  // A question mark (help).
  help: 'M9.2 9a2.9 2.9 0 1 1 4.1 2.6c-.8.4-1.3 1.1-1.3 2v.6 M12 17.6v.2',
  // Moon (switch to dark).
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
};

/** Returns an inline SVG icon. It's decorative: the text label beside it does the talking. */
export function icon(name: keyof typeof PATHS): string {
  return `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${PATHS[name]}"/></svg>`;
}
