// The heat string: shots in a row at a set pace until the zero walks off
// the bull or the action jams. Shows the holes walking on the card and the
// heat trace building shot by shot, then the report card.

import { buzz, play } from '../audio/sound';
import { UNLOCKS } from '../data';
import { testHours } from '../sim/career';
import { PACES, heatStringReport, runHeatString, type PaceId } from '../sim/heat-string';
import { holeSize } from '../sim/report';
import { drawHeatTrace } from './heat-trace';
import { reducedMotion, showReport, type RangeContext } from './range-shared';
import { drawTarget } from './target';

/** Shots come quicker here than in the grouping test (ms apart). */
const STEP_MS = 170;

export function mountHeatString(root: HTMLElement, ctx: RangeContext): void {
  let pace: PaceId = 'rapid';
  let firing = false;

  root.innerHTML = `
    <section class="card">
      <h2 class="card__heading">Heat string</h2>
      <p class="field__note pencil">Shot after shot until the heat walks the zero off the bull or jams the action. The longer it holds, the better.</p>
      <p class="field__note small">${
        ctx.tier >= UNLOCKS.heatChamber
          ? `In the heat chamber: ${testHours('heat', ctx.tier)} h a string.`
          : `Outside, waiting on the barrel: ${testHours('heat', ctx.tier)} h a string. The heat chamber (Shop) makes it ${testHours('heat', UNLOCKS.heatChamber)} h.`
      }</p>
      <fieldset class="field segmented" id="h-pace">
        <legend class="field__label">Pace</legend>
        ${PACES.map(
          (p, i) =>
            `<label class="segmented__option"><input type="radio" name="h-pace" value="${p.id}" ${i === 0 ? 'checked' : ''}><span>${p.name} · ${p.seconds} s</span></label>`,
        ).join('')}
      </fieldset>
      <p class="range-call" id="h-call" aria-live="polite">Eyes and ears on.</p>
      <div class="target-frame" id="h-target"></div>
      <div class="trace-frame" id="h-trace"></div>
      <p class="range-readout mono" id="h-readout" aria-live="polite"></p>
      <p><button type="button" class="button button--wide" id="h-fire">Start the heat string</button></p>
    </section>
    <section class="card report" id="h-report" hidden></section>`;

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Heat string is missing ${sel}`);
    return el;
  };
  const fireButton = $<HTMLButtonElement>('#h-fire');
  const call = $('#h-call');
  const target = $('#h-target');
  const trace = $('#h-trace');
  const readout = $('#h-readout');
  const reportCard = $('#h-report');
  const paceInputs = [...root.querySelectorAll<HTMLInputElement>('#h-pace input')];

  for (const input of paceInputs) {
    input.addEventListener('change', () => {
      if (input.checked) pace = input.value as PaceId;
    });
  }

  fireButton.addEventListener('click', () => {
    if (firing) return;
    firing = true;
    fireButton.disabled = true;
    paceInputs.forEach((i) => (i.disabled = true));
    reportCard.hidden = true;

    const rifle = ctx.getRifle();
    const result = runHeatString(rifle, pace, ctx.nextSeed('heat'));
    // Shop time and range fees for every shot fired; a hot string wears the barrel faster.
    const stop = ctx.blocked() ?? ctx.pay(testHours('heat', ctx.tier), result.string.shots.length * rifle.bore.shotCost, { kind: 'heat', count: result.string.shots.length });
    if (stop) {
      call.textContent = stop;
      firing = false;
      fireButton.disabled = false;
      paceInputs.forEach((i) => (i.disabled = false));
      return;
    }
    const report = heatStringReport(result, rifle, ctx.tier, ctx.money);
    const hole = holeSize(rifle);
    const shots = result.string.shots;

    call.textContent = 'The line is hot. Fire at your pace.';

    const finish = (): void => {
      if (reducedMotion()) play('shot');
      play('whistle', reducedMotion() ? 0.4 : 0.15);
      if (result.stop === 'jammed') buzz([40, 60, 40]);
      target.innerHTML = drawTarget(shots, hole, shots.length, false);
      trace.innerHTML = drawHeatTrace(result);
      readout.textContent = `Held ${result.held} ${result.held === 1 ? 'shot' : 'shots'}`;
      call.textContent =
        result.stop === 'jammed'
          ? 'Cease fire! Jam on the line. Clear it and let it cool.'
          : result.stop === 'walked'
            ? 'Cease fire! Off the bull. Let it cool.'
            : 'Cease fire! String complete.';
      ctx.record({ test: 'heat', grade: report.grade });
      ctx.log(`Heat string · held ${result.held} · grade ${report.grade} · ${result.pace.name} · ${rifle.layout.name}`);
      showReport(reportCard, report, `Last shot fired at heat ${Math.round(shots[shots.length - 1]?.heat ?? 0)}; walk point ${Math.round(result.string.profile.walkStart)}, jam point ${Math.round(result.string.profile.jamAt)}.`, ctx);
      firing = false;
      fireButton.disabled = false;
      paceInputs.forEach((i) => (i.disabled = false));
      fireButton.textContent = 'Run another string';
    };

    if (reducedMotion()) {
      finish();
      return;
    }
    let shown = 0;
    const step = (): void => {
      shown += 1;
      play('shot');
      play('paper', 0.06);
      buzz(12);
      target.innerHTML = drawTarget(shots, hole, shown, false);
      trace.innerHTML = drawHeatTrace(result, shown);
      readout.textContent = `Shot ${shown} · heat ${Math.round(shots[shown - 1]?.heat ?? 0)}`;
      window.setTimeout(shown < shots.length ? step : finish, STEP_MS);
    };
    window.setTimeout(step, STEP_MS);
  });

  const rifle = ctx.getRifle();
  target.innerHTML = drawTarget([], holeSize(rifle));
}
