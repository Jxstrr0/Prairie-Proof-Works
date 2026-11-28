// The Build screen: pick a layout and bore, fill the nine part slots, and
// watch the drawing, stat bars and weight and budget meters change.
//
// The form is drawn once; after each change only the parts that depend on
// it are redrawn, so the control you're using keeps its place and focus.

import {
  BORES,
  LAYOUTS,
  PARTS,
  SLOTS,
  STATS,
  WORKSHOP,
  partFits,
  type BoreId,
  type PartOption,
  type SlotId,
  type Tier,
} from '../data';
import { assembleRifle, buildProblems, dollars, refitBuild, starterBuild, type Build } from '../sim/rifle';
import { mountRifleView, type RifleView } from './rifle-view';
import { getWorkshop, loadDraft, saveDraft } from './state';

/** The workshop level's name, for "needs ..." notes on locked choices. */
function tierName(tier: Tier): string {
  return WORKSHOP.find((w) => w.tier === tier)?.name ?? 'a bigger workshop';
}

/** A part's stat changes in words, like "+8 accuracy · −10 handling". */
export function statChanges(part: PartOption): string {
  const bits = STATS.filter((s) => (part.stats[s.id] ?? 0) !== 0).map((s) => {
    const v = part.stats[s.id] ?? 0;
    return `${v > 0 ? '+' : '−'}${Math.abs(v)} ${s.name.toLowerCase()}`;
  });
  return bits.length ? bits.join(' · ') : 'No stat changes';
}

function kg(n: number): string {
  return `${n.toFixed(1)} kg`;
}

export function mountBuild(root: HTMLElement): void {
  const { tier, money } = getWorkshop();
  let build: Build = loadDraft();
  let view: RifleView | null = null;

  root.insertAdjacentHTML(
    'beforeend',
    `
    <section class="card rifle-card" aria-label="Your rifle">
      <div class="rifle-frame" id="b-drawing"></div>
      <div class="meters">
        <div class="meter" id="b-weight"></div>
        <div class="meter" id="b-cost"></div>
      </div>
    </section>

    <section class="card">
      <h2 class="card__heading">Action and bore</h2>
      <label class="field">
        <span class="field__label">Action layout</span>
        <select id="b-layout">
          ${LAYOUTS.map(
            (l) =>
              `<option value="${l.id}" ${l.unlockTier > tier ? 'disabled' : ''}>${l.name} · ${dollars(l.cost)}${
                l.unlockTier > tier ? ` (needs ${tierName(l.unlockTier)})` : ''
              }</option>`,
          ).join('')}
        </select>
      </label>
      <p class="field__note pencil" id="b-layout-note"></p>
      <fieldset class="field segmented" id="b-bores">
        <legend class="field__label">Bore class</legend>
        ${BORES.map(
          (b) =>
            `<label class="segmented__option"><input type="radio" name="bore" value="${b.id}"><span>${b.name}</span></label>`,
        ).join('')}
      </fieldset>
      <p class="field__note pencil" id="b-bore-note"></p>
    </section>

    <section class="card">
      <h2 class="card__heading">Stats</h2>
      <div class="stats" id="b-stats"></div>
    </section>

    <section class="card">
      <h2 class="card__heading">Parts</h2>
      ${SLOTS.map(
        (s) => `
        <label class="field">
          <span class="field__label">${s.name}</span>
          <select id="b-slot-${s.id}" data-slot="${s.id}"></select>
        </label>
        <p class="field__note pencil" id="b-note-${s.id}"></p>`,
      ).join('')}
    </section>

    <section class="card" aria-live="polite" id="b-status"></section>

    <p><button type="button" class="button button--quiet" id="b-reset">Start over with starter parts</button></p>
    `,
  );

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Build screen is missing ${sel}`);
    return el;
  };

  const layoutSelect = $<HTMLSelectElement>('#b-layout');
  const boreInputs = [...root.querySelectorAll<HTMLInputElement>('#b-bores input')];
  const slotSelects = SLOTS.map((s) => $<HTMLSelectElement>(`#b-slot-${s.id}`));

  /** Rebuilds each slot's option list for the current layout and bore. */
  const fillSlotOptions = (): void => {
    for (const select of slotSelects) {
      const slot = select.dataset.slot as SlotId;
      const options = PARTS.filter((p) => p.slot === slot && partFits(p, build.layout, build.bore, 5));
      select.innerHTML = options
        .map(
          (p) =>
            `<option value="${p.id}" ${p.unlockTier > tier ? 'disabled' : ''}>${p.name} · ${dollars(p.cost)}${
              p.unlockTier > tier ? ` (needs ${tierName(p.unlockTier)})` : ''
            }</option>`,
        )
        .join('');
      select.value = build.parts[slot];
    }
  };

  /** Redraws everything that depends on the build. */
  const refresh = (): void => {
    const rifle = assembleRifle(build);
    const layout = rifle.layout;

    layoutSelect.value = build.layout;
    $('#b-layout-note').textContent = `${layout.blurb} Holds ${layout.capacity} ${layout.capacity === 1 ? 'shot' : 'shots'}.`;
    for (const input of boreInputs) {
      const bore = BORES.find((b) => b.id === input.value);
      input.checked = input.value === build.bore;
      input.disabled = !bore || !layout.bores.includes(bore.id) || bore.unlockTier > tier;
    }
    const bore = rifle.bore;
    const locked = BORES.filter((b) => layout.bores.includes(b.id) && b.unlockTier > tier).map(
      (b) => ` ${b.name} needs the ${tierName(b.unlockTier)}.`,
    );
    $('#b-bore-note').textContent = bore.blurb + locked.join('');

    for (const select of slotSelects) {
      const slot = select.dataset.slot as SlotId;
      select.value = build.parts[slot];
      const part = PARTS.find((p) => p.id === build.parts[slot]);
      $(`#b-note-${slot}`).textContent = part ? `${part.blurb} ${statChanges(part)}.` : '';
    }

    // The turntable is made once, then just shown each new build.
    if (view) view.show(build);
    else view = mountRifleView($('#b-drawing'), build, 'turntable');

    // Weight and cost meters: a bar plus words, so colour is never the only sign.
    const overWeight = rifle.weightKg > bore.weightLimitKg;
    const overBudget = rifle.cost > money;
    $('#b-weight').innerHTML = meterHtml(
      'Weight',
      `${kg(rifle.weightKg)} of ${kg(bore.weightLimitKg)}`,
      rifle.weightKg / bore.weightLimitKg,
      overWeight ? 'Over the limit' : '',
    );
    $('#b-cost').innerHTML = meterHtml(
      'Cost',
      `${dollars(rifle.cost)} of ${dollars(money)}`,
      rifle.cost / money,
      overBudget ? 'Over budget' : '',
    );

    $('#b-stats').innerHTML = STATS.map(
      (s) => `
      <div class="stat">
        <div class="stat__row"><span>${s.name}</span><span class="mono">${rifle.stats[s.id]}</span></div>
        <div class="bar" aria-hidden="true"><span style="width:${rifle.stats[s.id]}%"></span></div>
      </div>`,
    ).join('');

    const problems = buildProblems(build, tier, money);
    $('#b-status').innerHTML = problems.length
      ? `<h2 class="card__heading"><span class="paster paster--alarm">Not ready</span></h2><ul class="problems">${problems
          .map((p) => `<li>${p}</li>`)
          .join('')}</ul>`
      : `<h2 class="card__heading"><span class="paster">Ready</span></h2><p>This rifle can go on the range. <a href="#range">Take it to the range</a>.</p>`;

    saveDraft(build);
  };

  layoutSelect.addEventListener('change', () => {
    const layout = LAYOUTS.find((l) => l.id === layoutSelect.value);
    if (!layout) return;
    // Keep the bore if this layout has it, otherwise take its first open one.
    const open = layout.bores.filter((b) => (BORES.find((x) => x.id === b)?.unlockTier ?? 9) <= tier);
    const bore: BoreId = open.includes(build.bore) ? build.bore : (open[0] ?? layout.bores[0] ?? 'small');
    build = refitBuild(build, layout.id, bore, tier);
    fillSlotOptions();
    refresh();
  });

  for (const input of boreInputs) {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      build = refitBuild(build, build.layout, input.value as BoreId, tier);
      fillSlotOptions();
      refresh();
    });
  }

  for (const select of slotSelects) {
    select.addEventListener('change', () => {
      const slot = select.dataset.slot as SlotId;
      build = { ...build, parts: { ...build.parts, [slot]: select.value } };
      refresh();
    });
  }

  $('#b-reset').addEventListener('click', () => {
    build = starterBuild(build.layout, build.bore);
    fillSlotOptions();
    refresh();
  });

  fillSlotOptions();
  refresh();
}

function meterHtml(label: string, value: string, share: number, warning: string): string {
  const pct = Math.min(100, Math.round(share * 100));
  return `
    <div class="stat__row"><span>${label}</span><span class="mono">${value}</span></div>
    <div class="bar ${warning ? 'bar--over' : ''}" aria-hidden="true"><span style="width:${pct}%"></span></div>
    ${warning ? `<p class="meter__warning">${warning}</p>` : ''}`;
}
