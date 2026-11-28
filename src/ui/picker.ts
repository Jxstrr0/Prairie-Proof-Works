// The picker: the game's own drop-down, in place of the phone's grey
// wheel or list. Used for the action layout and the part slots on Build.
//
// How it works: the real <select> stays in the page as the source of
// truth (the Build code reads its value and listens for "change"), but
// it's hidden. A button shows the chosen option; tapping it opens a
// bottom sheet listing every option as a row. Picking a row sets the
// select's value and fires "change", just as the phone's own list would.
//
// Each <option> can carry extra words for its row:
//   data-name    the name in bold (falls back to the option's text)
//   data-price   "$700" or "owned", on the right in mono
//   data-detail  a pencil line under the name, like the stat changes
//   data-note    why it's locked, like "Needs Heat chamber"
// A disabled option shows as locked: it can be read but not picked.
//
// Keyboard: Up and Down (and Home and End) move between rows, Enter or
// Space picks, Escape closes without a change.

import { escapeHtml, openDialog } from './sheet';

export interface Picker {
  /** Redraws the button from the select. Call after changing the select's value or options in code. */
  sync(): void;
}

let count = 0;

/** The words for one option's row (or the button), safe for HTML. */
function optionParts(option: HTMLOptionElement): { name: string; price: string; detail: string; note: string } {
  return {
    name: escapeHtml(option.dataset.name ?? option.textContent ?? ''),
    price: escapeHtml(option.dataset.price ?? ''),
    detail: escapeHtml(option.dataset.detail ?? ''),
    note: escapeHtml(option.dataset.note ?? ''),
  };
}

const CHEVRON = '<svg class="icon picker__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10l5 5 5-5"/></svg>';

/**
 * Swaps a <select> for a picker button. `labelId` is the id of the
 * visible label above it, read out with the button and used as the
 * sheet's heading.
 */
export function makePicker(select: HTMLSelectElement, labelId: string): Picker {
  count += 1;
  const valueId = `picker-value-${count}`;

  // The real select: hidden from eyes, fingers, Tab and screen readers.
  select.classList.add('visually-hidden');
  select.tabIndex = -1;
  select.setAttribute('aria-hidden', 'true');

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'picker';
  button.setAttribute('aria-haspopup', 'dialog');
  // Read out as "Action layout, Break-open single-shot, owned, button".
  button.setAttribute('aria-labelledby', `${labelId} ${valueId}`);
  select.after(button);

  const sync = (): void => {
    const chosen = select.selectedOptions[0];
    if (!chosen) {
      button.innerHTML = `<span class="picker__value" id="${valueId}">Nothing to pick</span>${CHEVRON}`;
      return;
    }
    const { name, price } = optionParts(chosen);
    button.innerHTML = `<span class="picker__value" id="${valueId}"><span class="picker__name">${name}</span>${
      price ? `<span class="visually-hidden">, </span><span class="picker__price mono">${price}</span>` : ''
    }</span>${CHEVRON}`;
  };

  const open = (): void => {
    const heading = document.getElementById(labelId)?.textContent?.trim() || 'Pick one';
    const rows = [...select.options]
      .map((option, i) => {
        const { name, price, detail, note } = optionParts(option);
        const chosen = option.selected;
        const locked = option.disabled;
        return `<li><button type="button" class="picker__option${chosen ? ' picker__option--chosen' : ''}${
          locked ? ' picker__option--locked' : ''
        }" data-index="${i}" ${chosen ? 'aria-current="true"' : ''} ${locked ? 'aria-disabled="true"' : ''}>
          <span class="picker__mark" aria-hidden="true"></span>
          <span class="picker__words">
            <span class="picker__row"><span class="picker__name">${name}</span>${price ? `<span class="picker__price mono">${price}</span>` : ''}</span>
            ${detail ? `<span class="picker__detail pencil">${detail}</span>` : ''}
            ${chosen ? '<span class="paster picker__tag">On the bench</span>' : ''}
            ${locked && note ? `<span class="paster paster--quiet picker__tag">${note}</span>` : ''}
          </span>
        </button></li>`;
      })
      .join('');
    const dialog = openDialog(
      'sheet--bottom picker-sheet',
      `<div class="sheet__top">
        <h2 class="card__heading" id="picker-title">${escapeHtml(heading)}</h2>
        <button type="button" class="button button--quiet" id="picker-close">Close</button>
      </div>
      <ul class="picker__list">${rows}</ul>`,
      heading,
    );
    dialog.setAttribute('aria-labelledby', 'picker-title');
    const options = [...dialog.querySelectorAll<HTMLButtonElement>('.picker__option')];

    const pick = (row: HTMLButtonElement): void => {
      if (row.getAttribute('aria-disabled') === 'true') return; // Locked: stays open so the note can be read.
      const index = Number(row.dataset.index);
      const changed = select.selectedIndex !== index;
      select.selectedIndex = index;
      dialog.close();
      if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
      sync();
    };

    for (const row of options) row.addEventListener('click', () => pick(row));
    dialog.querySelector('#picker-close')?.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => button.focus());

    // Up, Down, Home and End move between rows.
    dialog.addEventListener('keydown', (event) => {
      const at = options.indexOf(document.activeElement as HTMLButtonElement);
      let next = -1;
      if (event.key === 'ArrowDown') next = Math.min(options.length - 1, at + 1);
      else if (event.key === 'ArrowUp') next = Math.max(0, at < 0 ? 0 : at - 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = options.length - 1;
      if (next < 0) return;
      event.preventDefault();
      options[next]?.focus();
    });

    // Start on the chosen row, scrolled into view.
    const current = options[select.selectedIndex] ?? options[0];
    current?.focus();
    current?.scrollIntoView({ block: 'nearest' });
  };

  button.addEventListener('click', open);
  sync();
  return { sync };
}
