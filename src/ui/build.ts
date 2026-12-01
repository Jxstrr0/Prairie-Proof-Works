// The Build screen: pick a layout and bore, fill the nine part slots, and
// watch the drawing, stat bars and weight and budget meters change.
//
// The form is drawn once; after each change only the parts that depend on
// it are redrawn, so the control you're using keeps its place and focus.
// The layout and part choosers are pickers (src/ui/picker.ts): the game's
// own bottom-sheet lists, with each part's price and stat changes.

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
import { makePicker, type Picker } from './picker';
import { escapeHtml } from './sheet';
import { mountRifleView, type RifleView } from './rifle-view';
import { buildCodeHtml, wireBuildCode } from './saves';
import { getBench, getCareer, getWorkshop, loadBench, saveBench, setCareer } from './state';
import { benchHtml, wireBench } from './orders';
import { buyBuild, toBuy } from '../sim/career';
import { WEAR_WORD, accuracyLoss, lifeLeftPercent, rebarrel, rebarrelCost, rebarrelHours, rebarrelProblem, wearBook, wearShare, wearState, wornRifle } from '../sim/wear';
import { WEAR } from '../data/wear';
import { logEvent, rifleFor } from '../sim/logbook';
import { logbookCardHtml, wireLogbookCard } from './logbook';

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

/**
 * One <option> for a picker. The text is the plain version; the data-
 * words give the picker's row its name, price, stat line and lock note.
 * Your own designs' names are in here, so the text is escaped too: inside a
 * <select>, today's browsers still build tags like <img> from the markup.
 */
function optionHtml(o: { id: string; name: string; price: string; detail?: string; lockedBy?: string | undefined }): string {
  const attr = (t: string): string => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const note = o.lockedBy ? `Needs ${o.lockedBy}` : '';
  return `<option value="${o.id}" data-name="${attr(o.name)}" data-price="${attr(o.price)}"${
    o.detail ? ` data-detail="${attr(o.detail)}"` : ''
  }${note ? ` data-note="${attr(note)}" disabled` : ''}>${escapeHtml(o.name)} · ${escapeHtml(o.price)}${note ? ` (${escapeHtml(note.toLowerCase())})` : ''}</option>`;
}

function kg(n: number): string {
  return `${n.toFixed(1)} kg`;
}

export function mountBuild(root: HTMLElement): void {
  const { tier } = getWorkshop();
  let build: Build = loadBench();
  /** A price, or "owned" for something already in the shop. */
  const price = (id: string, cost: number): string => (getCareer().owned.includes(id) ? 'owned' : dollars(cost));
  let view: RifleView | null = null;

  root.insertAdjacentHTML(
    'beforeend',
    `
    ${benchHtml()}
    <section class="card rifle-card" aria-label="${getBench() === 'order' ? 'The order rifle' : 'Your rifle'}">
      <div class="rifle-frame" id="b-drawing"></div>
      <div class="meters">
        <div class="meter" id="b-weight"></div>
        <div class="meter" id="b-cost"></div>
      </div>
    </section>

    <section class="card">
      <h2 class="card__heading">Action and bore</h2>
      <div class="field">
        <span class="field__label" id="b-layout-label">Action layout</span>
        <select id="b-layout"></select>
      </div>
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

    <section class="card" id="b-barrel" aria-live="polite"></section>

    ${getBench() === 'own' ? '<div id="b-logbook-slot"></div>' : ''}

    <section class="card">
      <h2 class="card__heading">Parts</h2>
      ${SLOTS.map(
        (s) => `
        <div class="field">
          <span class="field__label"><span id="b-label-${s.id}">${s.name}</span> <span class="small pencil">from ${s.maker.replace(/&/g, '&amp;')}</span></span>
          <select id="b-slot-${s.id}" data-slot="${s.id}"></select>
        </div>
        <p class="field__note pencil" id="b-note-${s.id}"></p>`,
      ).join('')}
    </section>

    <section class="card" aria-live="polite" id="b-status" tabindex="-1"></section>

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
  const pickers: Picker[] = [
    makePicker(layoutSelect, 'b-layout-label'),
    ...SLOTS.map((s, i) => makePicker(slotSelects[i] as HTMLSelectElement, `b-label-${s.id}`)),
  ];

  /** Fills the layout list (prices change to "owned" after buying). */
  const fillLayoutOptions = (): void => {
    layoutSelect.innerHTML = LAYOUTS.map((l) =>
      optionHtml({
        id: l.id,
        name: l.name,
        price: price(l.id, l.cost),
        detail: `Holds ${l.capacity} ${l.capacity === 1 ? 'shot' : 'shots'}`,
        lockedBy: l.unlockTier > tier ? tierName(l.unlockTier) : undefined,
      }),
    ).join('');
  };

  /** " · 40% life left" for a barrel you own that has seen some shooting. */
  const lifeNote = (partId: string): string => {
    const career = getCareer();
    const book = wearBook(career, getBench());
    if (!career.owned.includes(partId) || !book.barrelWear[partId]) return '';
    return ` · ${lifeLeftPercent(wearShare(book, partId))}% life left`;
  };

  /** The barrel life card: how worn the fitted barrel is, and the re-barrel button. */
  const showBarrel = (): void => {
    const career = getCareer();
    const id = build.parts.barrel;
    const part = PARTS.find((p) => p.id === id);
    const card = $('#b-barrel');
    if (!part) {
      card.innerHTML = '';
      return;
    }
    const owned = career.owned.includes(id);
    // Each rifle wears its own barrel: the order bench's rifle has its own wear.
    const on = getBench();
    const book = wearBook(career, on);
    const share = owned ? wearShare(book, id) : 0;
    const state = wearState(share);
    const level = state === 'fresh' ? 'ok' : state === 'worn' ? 'close' : 'over';
    const loss = accuracyLoss(share);
    const left = lifeLeftPercent(share);
    const problem = owned ? rebarrelProblem(career, id, on) : null;
    const cost = rebarrelCost(career, id);
    const hours = rebarrelHours(career);
    card.innerHTML = `
      <h2 class="card__heading">Barrel life</h2>
      <div class="stat__row"><span>${part.name}</span><span class="mono">${left}% life left</span></div>
      <div class="bar bar--${level}" aria-hidden="true"><span style="width:${left}%"></span></div>
      <p class="meter__word meter__word--${level}">${WEAR_WORD[state]}${loss ? `: −${loss} accuracy` : ''}</p>
      <p class="field__note pencil">${
        owned
          ? `Every shot wears the barrel. Past half its life it starts to lose accuracy, up to −${WEAR.maxLoss} once it’s shot out. A fresh copy, fitted, puts it right.`
          : 'A new barrel comes fresh, with all its life ahead of it.'
      }</p>
      ${
        owned && book.barrelWear[id]
          ? `<p><button type="button" class="button" id="b-rebarrel" ${problem ? 'disabled aria-describedby="b-rebarrel-why"' : ''}>Re-barrel for ${dollars(cost)} (${hours} h)</button></p>
             ${problem ? `<p class="field__note small" id="b-rebarrel-why">${problem}</p>` : ''}`
          : ''
      }`;
    card.querySelector('#b-rebarrel')?.addEventListener('click', () => {
      const done = rebarrel(getCareer(), id, on);
      if (!done) return;
      // A re-barrel of your own rifle goes in its logbook.
      setCareer(getBench() === 'own' ? logEvent(done, build, { kind: 'rebarrel' }) : done);
      fillSlotOptions();
      refresh();
      card.querySelector<HTMLElement>('.card__heading')?.focus();
    });
  };

  /** The Logbook card (your own bench only): follows the action and bore. */
  let logKey = '';
  const showLogbook = (force = false): void => {
    const slot = root.querySelector<HTMLElement>('#b-logbook-slot');
    if (!slot) return;
    // Only redrawn when the rifle (action and bore) or its book changes, so focus stays put.
    const log = rifleFor(getCareer(), build);
    const key = `${build.layout}|${build.bore}|${log?.id}|${log?.entries.length}|${JSON.stringify(log?.entries[log.entries.length - 1] ?? null)}|${log?.name}`;
    if (key === logKey && !force) return;
    logKey = key;
    slot.innerHTML = logbookCardHtml(build);
    wireLogbookCard(slot, () => build, () => {
      showLogbook(true);
      slot.querySelector<HTMLElement>('.card__heading')?.focus();
    });
  };

  /** Rebuilds each slot's option list for the current layout and bore. */
  const fillSlotOptions = (): void => {
    for (const select of slotSelects) {
      const slot = select.dataset.slot as SlotId;
      // Your own designs show too (only this career's: the part list can hold another save's).
      const mine = new Set(getCareer().designs.map((d) => d.id));
      const options = PARTS.filter((p) => p.slot === slot && (!p.design || mine.has(p.id) || p.id === build.parts[slot]) && partFits(p, build.layout, build.bore, 5));
      select.innerHTML = options
        .map((p) =>
          optionHtml({
            id: p.id,
            name: p.name,
            price: price(p.id, p.cost),
            detail: statChanges(p) + lifeNote(p.id),
            lockedBy: p.unlockTier > tier ? tierName(p.unlockTier) : undefined,
          }),
        )
        .join('');
      select.value = build.parts[slot];
    }
  };

  /** Redraws everything that depends on the build. */
  const refresh = (): void => {
    const fullRifle = assembleRifle(build);
    // The stats show the rifle as it really shoots: a worn barrel costs accuracy.
    const rifle = wornRifle(fullRifle, wearBook(getCareer(), getBench()));
    const wornBy = fullRifle.stats.accuracy - rifle.stats.accuracy;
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

    // Weight and cost meters: a bar plus a state word, so colour is never the only sign.
    // Cost counts only what you'd still have to buy; owned parts are free to fit.
    const money = getCareer().money;
    const shopping = toBuy(build, getCareer().owned);
    const newCost = shopping.reduce((a, p) => a + p.cost, 0);
    const overWeight = rifle.weightKg > bore.weightLimitKg;
    const overBudget = newCost > money;
    $('#b-weight').innerHTML = meterHtml(
      'Weight',
      `${kg(rifle.weightKg)} of ${kg(bore.weightLimitKg)}`,
      rifle.weightKg / bore.weightLimitKg,
      overWeight ? 'Over the limit' : '',
    );
    $('#b-cost').innerHTML = meterHtml(
      'To buy',
      `${dollars(newCost)} of ${dollars(money)} in the bank`,
      money > 0 ? newCost / money : newCost > 0 ? 1.1 : 0,
      overBudget ? 'Over budget' : '',
    );

    $('#b-stats').innerHTML = STATS.map(
      (s) => `
      <div class="stat">
        <div class="stat__row"><span>${s.name}${s.id === 'accuracy' && wornBy ? ` <span class="small pencil">(−${wornBy}, worn barrel)</span>` : ''}</span><span class="mono">${rifle.stats[s.id]}</span></div>
        <div class="bar" aria-hidden="true"><span style="width:${rifle.stats[s.id]}%"></span></div>
      </div>`,
    ).join('');

    showBarrel();
    showLogbook();

    const problems = buildProblems(build, tier, money, getCareer().owned);
    $('#b-status').innerHTML = problems.length
      ? `<h2 class="card__heading"><span class="paster paster--alarm">Not ready</span></h2><ul class="problems">${problems
          .map((p) => `<li>${p}</li>`)
          .join('')}</ul>`
      : shopping.length
        ? `<h2 class="card__heading"><span class="paster">To buy</span></h2>
           <ul class="problems">${shopping.map((p) => `<li>${p.name}: ${dollars(p.cost)}</li>`).join('')}</ul>
           <p><button type="button" class="button button--wide" id="b-buy">Buy them for ${dollars(newCost)}</button></p>`
        : `<h2 class="card__heading"><span class="paster">Ready</span></h2><p>You own every part. <a href="#range">Take it to the range</a>.</p>`;
    root.querySelector('#b-buy')?.addEventListener('click', () => {
      const bought = buyBuild(getCareer(), build);
      if (!bought) return;
      setCareer(bought);
      fillSlotOptions();
      refresh();
      root.querySelector<HTMLElement>('#b-status')?.focus();
    });
    // Layout prices change to "owned" after buying.
    fillLayoutOptions();
    layoutSelect.value = build.layout;
    for (const picker of pickers) picker.sync();

    saveBench(build);

    // On the order bench, the brief's checklist follows the build (weight, stats, parts).
    const benchCard = root.querySelector('#bench-card');
    if (benchCard && getBench() === 'order') {
      benchCard.outerHTML = benchHtml();
      wireBench(root);
    }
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

  wireBench(root);
  fillLayoutOptions();
  fillSlotOptions();
  refresh();

  // Build codes are for your own rifle, so they stay off the order bench.
  if (getBench() === 'own') {
    root.insertAdjacentHTML('beforeend', buildCodeHtml());
    wireBuildCode(root);
  }
}

/**
 * One weight or budget meter: the words, an LED bar and a state word under it.
 * Under 75% of the limit is "Room to spare", 75% up to the limit is "Getting
 * close", and past it is the warning ("Over the limit", "Over budget"). The
 * bar's colour follows the same three steps, so colour never works alone.
 */
function meterHtml(label: string, value: string, share: number, warning: string): string {
  const pct = Math.min(100, Math.round(share * 100));
  const level = warning ? 'over' : share >= 0.75 ? 'close' : 'ok';
  const word = warning || (level === 'close' ? 'Getting close' : 'Room to spare');
  return `
    <div class="stat__row"><span>${label}</span><span class="mono">${value}</span></div>
    <div class="bar bar--${level}" aria-hidden="true"><span style="width:${pct}%"></span></div>
    <p class="meter__word meter__word--${level}">${word}</p>`;
}
