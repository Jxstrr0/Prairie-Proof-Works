// The Shop screen's own pieces. For now that's the settings card; money,
// shop days and upgrades arrive with the match calendar (PR 10) and the
// growing workshop (PR 12).

import { isLite, setLite } from './settings';

export function mountShop(root: HTMLElement): void {
  root.insertAdjacentHTML(
    'beforeend',
    `<section class="card">
      <h2 class="card__heading">Settings</h2>
      <label class="check">
        <input type="checkbox" id="s-lite" ${isLite() ? 'checked' : ''}>
        <span><strong>Lite mode</strong><br><span class="pencil small">Flat drawings instead of the 3D rifle and range. Quicker to load and easier on the battery.</span></span>
      </label>
    </section>`,
  );
  const lite = root.querySelector<HTMLInputElement>('#s-lite');
  lite?.addEventListener('change', () => setLite(lite.checked));
}
