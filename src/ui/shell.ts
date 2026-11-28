// The phone shell: a header, the current screen, and the five tabs along
// the bottom. Tapping a tab changes the "#..." in the address, and the
// screen follows it, so the browser's back button works too.
//
// Screens not built yet show a "Coming soon" card; built ones mount themselves.

import { mountBuild } from './build';
import { icon } from './icons';
import { mountRange } from './range';
import { mountCalendar } from './calendar';
import { maybeStartTour, openHelp } from './help';
import { mountShop } from './shop';
import { RELOAD_EVENT } from './state';
import { mountStandings } from './standings';
import { TABS, getTab, tabFromHash, type TabId } from './tabs';
import { currentTheme, toggleTheme } from './theme';

/** A target card: black rings on manila, the game's main motif. Decorative only. */
function targetCard(): string {
  const rings = [46, 38, 30, 22, 14]
    .map((r, i) => `<circle cx="50" cy="50" r="${r}" class="${i >= 3 ? 'ring ring--black' : 'ring'}"/>`)
    .join('');
  return `<svg class="target" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
    ${rings}
    <circle cx="50" cy="50" r="5" class="ring ring--x"/>
    <circle cx="57" cy="44" r="2.2" class="hole"/>
    <circle cx="46" cy="53" r="2.2" class="hole"/>
    <circle cx="52" cy="58" r="2.2" class="hole"/>
  </svg>`;
}

function screenHtml(id: TabId): string {
  const tab = getTab(id);
  const hero =
    id === 'shop'
      ? `<div class="hero">
          ${targetCard()}
          <p class="hero__note pencil">Build it. Break it. Tune it.</p>
        </div>`
      : '';
  const footer =
    id === 'shop'
      ? `<p class="small pencil">Version <span class="mono">${__APP_VERSION__}</span> · Longlight Interactive</p>`
      : '';
  return `
    <h1 class="screen__title" tabindex="-1">${tab.title}</h1>
    <p class="screen__blurb">${tab.blurb}</p>
    ${hero}
    ${
      tab.coming
        ? `<section class="card">
      <h2 class="card__heading"><span class="paster">Coming soon</span></h2>
      <p>${tab.coming}</p>
    </section>`
        : ''
    }
    ${footer}`;
}

function themeButtonHtml(): string {
  const dark = currentTheme() === 'dark';
  // The button names what it will switch TO.
  return dark
    ? `${icon('sun')}<span class="visually-hidden">Switch to light theme</span>`
    : `${icon('moon')}<span class="visually-hidden">Switch to dark (indoor range) theme</span>`;
}

export function mountShell(root: HTMLElement): void {
  root.innerHTML = `
    <a class="skip-link" href="#screen">Skip to content</a>
    <header class="topbar">
      <p class="wordmark"><span class="wordmark__big">Prairie Proof Works</span></p>
      <div class="topbar__buttons">
        <button type="button" class="icon-button" id="help-open">${icon('help')}<span class="visually-hidden">Help</span></button>
        <button type="button" class="icon-button" id="theme-toggle">${themeButtonHtml()}</button>
      </div>
    </header>
    <main id="screen" class="screen"></main>
    <nav class="tabbar" aria-label="Main">
      <ul>
        ${TABS.map(
          (t) => `<li><a class="tabbar__link" href="#${t.id}" data-tab="${t.id}">${icon(t.id)}<span>${t.label}</span></a></li>`,
        ).join('')}
      </ul>
    </nav>`;

  const screen = root.querySelector<HTMLElement>('#screen');
  const themeButton = root.querySelector<HTMLButtonElement>('#theme-toggle');
  if (!screen || !themeButton) throw new Error('Shell failed to build');

  root.querySelector('#help-open')?.addEventListener('click', openHelp);

  themeButton.addEventListener('click', () => {
    toggleTheme();
    themeButton.innerHTML = themeButtonHtml();
  });

  let shown: TabId | null = null;
  const show = (moveFocus: boolean, force = false): void => {
    const id = tabFromHash(location.hash);
    if (id === shown && !force) return;
    shown = id;
    screen.innerHTML = screenHtml(id);
    // Screens that are built so far add themselves under the heading.
    if (id === 'shop') mountShop(screen);
    if (id === 'build') mountBuild(screen);
    if (id === 'range') mountRange(screen);
    if (id === 'calendar') mountCalendar(screen);
    if (id === 'standings') mountStandings(screen);
    document.title = `${getTab(id).label} · Prairie Proof Works`;
    for (const link of root.querySelectorAll<HTMLAnchorElement>('.tabbar__link')) {
      if (link.dataset.tab === id) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    // After a tab tap, put keyboard and screen-reader focus on the new heading.
    if (moveFocus) screen.querySelector<HTMLElement>('.screen__title')?.focus();
  };

  window.addEventListener('hashchange', () => show(true));
  maybeStartTour();
  // A different game was loaded (another save slot, a save code, a build
  // code): draw the current screen again from the new state.
  document.addEventListener(RELOAD_EVENT, () => show(false, true));
  show(false);
}
