// The X-ray sheet, opened from the button on the Build screen's turntable.
// The picture (src/three/xray.ts) fills the top; under it, a row of chips,
// one per part slot, and a card that shows what's fitted in the picked
// slot: the part, its maker, what you're looking at, and what it does to
// the rifle's stats.
//
// The chips are real buttons, so a keyboard or screen reader can pick
// every part; the labels on the picture do the same for fingers.

import { getLayout, getPart, PARTS, SLOTS, type SlotId } from '../data';
import { XRAY_ORDER, XRAY_SLOTS, xraySeeing } from '../data/xray';
import { dollars, type Build } from '../sim/rifle';
import { statChanges } from './build';
import { escapeHtml, openDialog } from './sheet';

/** The label for each slot on this rifle: "Scope" when there is one, "Sling" for a strap. */
export function xrayLabels(build: Build): Record<SlotId, string> {
  const labels = {} as Record<SlotId, string>;
  for (const slot of XRAY_ORDER) labels[slot] = XRAY_SLOTS[slot].label;
  if (build.parts.sights.endsWith('scope')) labels.sights = 'Scope';
  if (/sling|harness/.test(build.parts.support)) labels.support = 'Sling';
  return labels;
}

/** The card for one slot: the fitted part and what it does. Plain text in, HTML out. */
export function xrayCardHtml(build: Build, slot: SlotId | null): string {
  if (!slot) {
    return `<p class="xray-card__hint">Tap a part on the rifle, or a name above, to see what's fitted.</p>`;
  }
  const info = SLOTS.find((s) => s.id === slot);
  const part = PARTS.find((p) => p.id === build.parts[slot]) ?? getPart(build.parts[slot]);
  const change = statChanges(part);
  // The action slot is how the action is fitted; say which action it is, too.
  const seeing = slot === 'action' ? `${getLayout(build.layout).name}. ${xraySeeing(slot, part.id)}` : xraySeeing(slot, part.id);
  const weight = part.weightKg > 0 ? `${part.weightKg.toFixed(1)} kg` : 'Weighs next to nothing';
  return `
    <p class="xray-card__slot">${escapeHtml(info?.name ?? slot)}${info ? ` · from ${escapeHtml(info.maker)}` : ''}</p>
    <h3 class="xray-card__name">${escapeHtml(part.name)}</h3>
    <p class="xray-card__stats"><span class="paster">${escapeHtml(change)}</span></p>
    <p class="xray-card__seeing">${escapeHtml(seeing)}</p>
    <p class="xray-card__blurb small pencil">${escapeHtml(part.blurb)} ${weight}, ${part.cost > 0 ? dollars(part.cost) : 'free'}.</p>`;
}

export function openXray(build: Build): void {
  const labels = xrayLabels(build);
  const dialog = openDialog(
    'sheet--inspect sheet--xray',
    `<div class="sheet__top">
      <h2 class="card__heading">X-ray</h2>
      <button type="button" class="button button--quiet" id="xray-done">Done</button>
    </div>
    <div class="inspect-stage xray-stage" id="xray-stage" tabindex="0" role="img"
      aria-label="An x-ray of your rifle: the outside as a glowing outline, the parts inside in colour. Pick a part below to light it up."></div>
    <div class="xray-chips" role="group" aria-label="Parts">
      ${XRAY_ORDER.map(
        (slot) => `<button type="button" class="xray-chip" data-slot="${slot}" aria-pressed="false">${escapeHtml(labels[slot])}</button>`,
      ).join('')}
    </div>
    <div class="xray-card" id="xray-card" aria-live="polite">${xrayCardHtml(build, null)}</div>`,
    'X-ray of your rifle',
  );
  dialog.querySelector('#xray-done')?.addEventListener('click', () => dialog.close());
  const box = dialog.querySelector<HTMLElement>('#xray-stage')!;
  const card = dialog.querySelector<HTMLElement>('#xray-card')!;
  const chips = [...dialog.querySelectorAll<HTMLButtonElement>('.xray-chip')];

  let picked: SlotId | null = null;
  let view: { select(slot: SlotId | null): void } | null = null;
  const pick = (slot: SlotId | null): void => {
    // A second tap on the lit part puts it out again.
    picked = slot === picked ? null : slot;
    for (const chip of chips) {
      const on = chip.dataset.slot === picked;
      chip.setAttribute('aria-pressed', String(on));
      // Bring the lit chip into view on a narrow phone, where the row scrolls.
      if (on) chip.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    card.innerHTML = xrayCardHtml(build, picked);
    view?.select(picked);
  };
  for (const chip of chips) chip.addEventListener('click', () => pick(chip.dataset.slot as SlotId));

  import('../three/xray')
    .then((mod) => {
      if (!dialog.open) return;
      const xray = mod.mountXray(box, build, { labels, onPick: pick });
      view = xray;
      dialog.addEventListener('close', () => xray.dispose());
    })
    .catch(() => {
      box.textContent = 'The x-ray could not load. Try again with a signal.';
    });
}
