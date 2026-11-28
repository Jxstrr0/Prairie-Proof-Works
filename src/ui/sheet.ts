// Sheets: the game's own pop-up cards, in place of the browser's grey boxes.
//
// Every sheet is the browser's <dialog>, which keeps keyboard focus inside,
// closes with Escape, and hides the page behind it from screen readers.
// "bottom" sheets slide up from the bottom of the screen, where a thumb
// can reach them; the others sit in the middle (help, the tour).

/** A <dialog> added to the page, removed again when it closes. */
export function openDialog(className: string, html: string, label: string): HTMLDialogElement {
  const dialog = document.createElement('dialog');
  dialog.className = `sheet ${className}`;
  dialog.setAttribute('aria-label', label);
  dialog.innerHTML = html;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove());
  // A tap on the dimmed page around a sheet closes it. (A tap inside the
  // sheet lands on something in it, so the target isn't the dialog itself.)
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
    if (!inside) dialog.close();
  });
  dialog.showModal();
  return dialog;
}

/** Makes text safe to put inside HTML. */
export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export interface ConfirmOptions {
  title: string;
  text: string;
  /** The words on the "go ahead" button, like "Delete slot 2". */
  yes: string;
  /** The words on the "stop" button. */
  no?: string;
  /** True for something that can't be undone: the go-ahead button turns alarm red. */
  danger?: boolean;
}

/**
 * Asks a yes-or-no question on a bottom sheet. Resolves true only when the
 * player presses the go-ahead button; Escape, a tap outside or "Keep it"
 * all count as no. Focus starts on the safe button.
 */
export function askConfirm(options: ConfirmOptions): Promise<boolean> {
  const back = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  return new Promise((resolve) => {
    let answer = false;
    const dialog = openDialog(
      'sheet--bottom confirm',
      `<h2 class="card__heading" id="confirm-title">${escapeHtml(options.title)}</h2>
      <p id="confirm-text">${escapeHtml(options.text)}</p>
      <p class="button-row confirm__buttons">
        <button type="button" class="button button--quiet" id="confirm-no">${escapeHtml(options.no ?? 'Keep it')}</button>
        <button type="button" class="button ${options.danger ? 'button--alarm' : ''}" id="confirm-yes">${escapeHtml(options.yes)}</button>
      </p>`,
      options.title,
    );
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-labelledby', 'confirm-title');
    dialog.setAttribute('aria-describedby', 'confirm-text');
    dialog.querySelector<HTMLButtonElement>('#confirm-no')?.focus();
    dialog.querySelector('#confirm-no')?.addEventListener('click', () => dialog.close());
    dialog.querySelector('#confirm-yes')?.addEventListener('click', () => {
      answer = true;
      dialog.close();
    });
    dialog.addEventListener('close', () => {
      back?.focus();
      resolve(answer);
    });
  });
}
