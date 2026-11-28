// Help: the "?" button's dialog (lessons, glossary, about) and the
// first-run tour. The words live in src/data/help.ts.
//
// The tour shows once, on a player's first visit; "Take the tour again"
// in the help dialog replays it. Seen is stored under `ppw.tour` ("1").
// Both use the browser's own <dialog>, which keeps keyboard focus inside
// and closes with Escape.

import { GLOSSARY, LESSONS, TOUR } from '../data/help';

const TOUR_KEY = 'ppw.tour';

function tourSeen(): boolean {
  try {
    return localStorage.getItem(TOUR_KEY) === '1';
  } catch {
    return true; // Blocked storage: don't show the tour on every visit.
  }
}

function markTourSeen(): void {
  try {
    localStorage.setItem(TOUR_KEY, '1');
  } catch {
    // Private mode: it may show again next visit.
  }
}

/** A <dialog> added to the page, removed again when it closes. */
function openDialog(className: string, html: string, label: string): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = `sheet ${className}`;
  dialog.setAttribute('aria-label', label);
  dialog.innerHTML = html;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
  return dialog;
}

/** The first-run tour: one step per screen, with the screen shown behind it. */
export function startTour(): void {
  let index = 0;
  /** Where to go when the tour closes: back to the Shop, or the Build screen after the last step. */
  let goTo = '#shop';
  const dialog = openDialog('tour', '', 'Tour');
  const draw = (): void => {
    const step = TOUR[index];
    if (!step) {
      goTo = '#build';
      dialog.close();
      return;
    }
    location.hash = `#${step.tab}`;
    const last = index === TOUR.length - 1;
    dialog.innerHTML = `
      <p class="small mono">${index + 1} of ${TOUR.length}</p>
      <h2 class="card__heading" id="tour-title">${step.title}</h2>
      <p>${step.text}</p>
      <p class="button-row">
        <button type="button" class="button" id="tour-next">${last ? 'Start building' : 'Next'}</button>
        ${last ? '' : '<button type="button" class="button button--quiet" id="tour-skip">Skip the tour</button>'}
      </p>`;
    dialog.setAttribute('aria-labelledby', 'tour-title');
    dialog.querySelector<HTMLButtonElement>('#tour-next')?.focus();
    dialog.querySelector('#tour-next')?.addEventListener('click', () => {
      index += 1;
      draw();
    });
    dialog.querySelector('#tour-skip')?.addEventListener('click', () => dialog.close());
  };
  dialog.addEventListener('close', () => {
    markTourSeen();
    location.hash = goTo;
  });
  draw();
}

/** Shows the tour on the first visit only. */
export function maybeStartTour(): void {
  if (!tourSeen()) startTour();
}

/** The help dialog: lessons, glossary, about. */
export function openHelp(): void {
  const lessons = LESSONS.map(
    (l) => `<details class="lesson"><summary>${l.title}</summary>${l.paragraphs.map((p) => `<p>${p}</p>`).join('')}</details>`,
  ).join('');
  const glossary = GLOSSARY.map((g) => `<div><dt>${g.term}</dt><dd>${g.meaning}</dd></div>`).join('');
  const dialog = openDialog(
    'help',
    `<div class="sheet__top">
      <h2 class="card__heading" id="help-title">Help</h2>
      <button type="button" class="button button--quiet" id="help-close">Close</button>
    </div>
    <h3 class="field__label">Lessons</h3>
    ${lessons}
    <p class="button-row"><button type="button" class="button button--quiet" id="help-tour">Take the tour again</button></p>
    <h3 class="field__label">Glossary</h3>
    <dl class="glossary">${glossary}</dl>
    <h3 class="field__label">About</h3>
    <p class="small">Prairie Proof Works, version <span class="mono">${__APP_VERSION__}</span>. A Longlight Interactive game by Kelbo. Every person, shop, match and range in it is made up. Sport and engineering only: paper and steel targets.</p>
    <p class="small pencil">Made with three.js (MIT licence). Fonts: Bricolage Grotesque and Red Hat Mono (SIL Open Font License). The rifles, range and sky are made in code. Most sounds were made with ElevenLabs Sound Effects. Full credits are in the game’s CREDITS.md.</p>`,
    'Help',
  );
  dialog.setAttribute('aria-labelledby', 'help-title');
  dialog.querySelector('#help-close')?.addEventListener('click', () => dialog.close());
  dialog.querySelector('#help-tour')?.addEventListener('click', () => {
    dialog.close();
    startTour();
  });
}
