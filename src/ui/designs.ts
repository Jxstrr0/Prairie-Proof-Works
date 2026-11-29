// Your own parts line on screen (Shop): the design book, and the design
// sheet where you pick a material, set the sliders, name it and make a
// prototype. The rules are in src/sim/design.ts; the numbers in
// src/data/design.ts.

import { buzz, play } from '../audio/sound';
import { STATS, UNLOCKS, type PartOption } from '../data';
import { DESIGN, DESIGN_SLOTS, getDesignSlot, type DesignSlotId } from '../data/design';
import { blankDesign, defaultDesignName, designNumbers, designPart, makePrototype, prototypeCost, prototypeProblem, type Design } from '../sim/design';
import { shopTimeLabel } from '../sim/career';
import { dollars } from '../sim/rifle';
import { statChanges } from './build';
import { escapeHtml, openDialog } from './sheet';
import { wireSlider } from './slider';
import { getCareer, setCareer } from './state';

/** A slider's position in words: "Heavy 3", "Middle", "Plain". */
function sliderWord(low: string, high: string, n: number, min: number): string {
  if (n === 0) return min < 0 ? 'Middle' : low;
  return n < 0 ? `${low} ${-n}` : `${high} ${n}`;
}

/** One design in the book. */
function designRow(d: Design): string {
  const part: PartOption = designPart(d);
  const t = getDesignSlot(d.slot);
  const material = t.materials.find((m) => m.id === d.material)?.name ?? '';
  const owned = getCareer().owned.includes(d.id);
  return `<li class="upgrade">
      <p><strong>${escapeHtml(d.name)}</strong> <span class="type-chip">${material} ${t.noun}</span></p>
      <p class="small">${escapeHtml(statChanges(part))}</p>
      <p class="small pencil">${part.weightKg.toFixed(1)} kg · ${dollars(part.cost)} a copy · ${owned ? 'one in the shop' : 'none in the shop'} · designed in season ${d.season}</p>
    </li>`;
}

/** The parts line card on the Shop screen. */
export function designsHtml(): string {
  const career = getCareer();
  if (career.tier < UNLOCKS.machineShop) return '';
  const book = career.designs;
  return `<section class="card" id="s-designs">
      <h2 class="card__heading" tabindex="-1">Your parts line</h2>
      <p class="pencil small">The machine shop can make barrels and stocks to your own design. Pick a material, set the sliders, name it, and make a prototype (${dollars(DESIGN.toolingFee)} tooling and ${DESIGN.prototypeHours} h on top of the part). It then shows in the Build screen’s part lists, ready to fit.</p>
      ${book.length ? `<ol class="upgrades">${book.map(designRow).join('')}</ol>` : '<p class="pencil">No designs yet.</p>'}
      ${
        book.length < DESIGN.maxDesigns
          ? `<p class="button-row">${DESIGN_SLOTS.map((t) => `<button type="button" class="button button--quiet" data-design="${t.slot}">Design a ${t.noun}</button>`).join('')}</p>`
          : `<p class="small pencil">The design book is full (${DESIGN.maxDesigns}).</p>`
      }
    </section>`;
}

/** The parts line card's buttons. `onChange` redraws anything else that shows money or shop time. */
export function wireDesigns(root: HTMLElement, onChange?: () => void): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-design]')) {
    button.addEventListener('click', () => {
      openDesignSheet(button.dataset.design === 'stock' ? 'stock' : 'barrel', () => {
        const card = root.querySelector('#s-designs');
        if (card) card.outerHTML = designsHtml();
        wireDesigns(root, onChange);
        onChange?.();
        root.querySelector<HTMLElement>('#s-designs .card__heading')?.focus();
      });
    });
  }
}

/** The design sheet for a barrel or a stock. `done` runs after a prototype is made. */
function openDesignSheet(slot: DesignSlotId, done: () => void): void {
  const t = getDesignSlot(slot);
  const settings = blankDesign(slot);
  const career = getCareer();
  const dialog = openDialog(
    'sheet--bottom design-sheet',
    `<h2 class="card__heading" id="d-title">New ${t.noun} design</h2>
    <fieldset class="field segmented" id="d-material">
      <legend class="field__label">Material</legend>
      ${t.materials
        .map(
          (m) =>
            `<label class="segmented__option"><input type="radio" name="d-material" value="${m.id}" ${m.id === settings.material ? 'checked' : ''}><span>${m.name}</span></label>`,
        )
        .join('')}
    </fieldset>
    <p class="field__note pencil" id="d-material-note"></p>
    ${t.sliders
      .map(
        (s) => `<div class="field">
        <label class="field__label" for="d-${s.id}">${s.name}: <output class="mono" id="d-${s.id}-out" for="d-${s.id}"></output></label>
        <input class="slider" type="range" id="d-${s.id}" data-slider="${s.id}" min="${s.min}" max="${s.max}" step="1" value="${settings.sliders[s.id] ?? 0}">
        <p class="slider-ends small pencil" aria-hidden="true"><span>${s.low}</span><span>${s.high}</span></p>
      </div>`,
      )
      .join('')}
    <div class="field">
      <label class="field__label" for="d-name">Name</label>
      <input class="text-field" type="text" id="d-name" maxlength="${DESIGN.nameLength}" autocomplete="off" placeholder="${escapeHtml(defaultDesignName(career, slot))}">
    </div>
    <div class="design-preview" aria-live="polite" id="d-preview"></div>
    <p class="button-row confirm__buttons">
      <button type="button" class="button button--quiet" id="d-cancel">Not now</button>
      <button type="button" class="button" id="d-make">Make the prototype</button>
    </p>`,
    `New ${t.noun} design`,
  );
  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = dialog.querySelector<T>(sel);
    if (!el) throw new Error(`Design sheet is missing ${sel}`);
    return el;
  };

  const show = (): void => {
    const material = t.materials.find((m) => m.id === settings.material);
    $('#d-material-note').textContent = material?.blurb ?? '';
    for (const s of t.sliders) $(`#d-${s.id}-out`).textContent = sliderWord(s.low, s.high, settings.sliders[s.id] ?? 0, s.min);
    const n = designNumbers(settings);
    const problem = prototypeProblem(getCareer(), settings);
    const stats = STATS.filter((s) => (n.stats[s.id] ?? 0) !== 0)
      .map((s) => `<li><span>${s.name}</span><span class="mono">${(n.stats[s.id] ?? 0) > 0 ? '+' : '−'}${Math.abs(n.stats[s.id] ?? 0)}</span></li>`)
      .join('');
    $('#d-preview').innerHTML = `
      <ul class="design-stats">${stats || '<li>No stat changes</li>'}</ul>
      <p class="small">${n.weightKg.toFixed(1)} kg · ${dollars(n.cost)} a copy</p>
      <p class="small"><strong>Prototype: ${dollars(prototypeCost(settings))} and ${DESIGN.prototypeHours} h.</strong> You have ${dollars(getCareer().money)} and ${shopTimeLabel(getCareer().shopHours)}.</p>
      ${problem ? `<p class="small"><span class="paster paster--alarm">Can’t yet</span> ${problem}</p>` : ''}`;
    $<HTMLButtonElement>('#d-make').disabled = problem !== null;
  };

  for (const input of dialog.querySelectorAll<HTMLInputElement>('#d-material input')) {
    input.addEventListener('change', () => {
      if (input.checked) settings.material = input.value;
      show();
    });
  }
  for (const input of dialog.querySelectorAll<HTMLInputElement>('[data-slider]')) {
    wireSlider(input);
    input.addEventListener('input', () => {
      settings.sliders[input.dataset.slider ?? ''] = Number(input.value);
      show();
    });
  }
  $('#d-cancel').addEventListener('click', () => dialog.close());
  $('#d-make').addEventListener('click', () => {
    // A token from the clock keeps this design's id unique (the sim never reads the clock).
    const next = makePrototype(getCareer(), settings, $<HTMLInputElement>('#d-name').value, Date.now().toString(36));
    if (!next) return;
    setCareer(next);
    play('steel');
    buzz(30);
    dialog.close();
    done();
  });
  show();
}
