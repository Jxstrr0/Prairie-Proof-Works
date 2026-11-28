// The grouping test: 5 or 10 slow, careful shots on paper at the 50 m
// lane. The holes appear one at a time, then the report card.

import { SHOP } from '../data/season';
import { TUNING } from '../data/tuning';
import { fireString } from '../sim/range';
import { groupingReport, holeSize, scoreCard } from '../sim/report';
import { assembleRifle } from '../sim/rifle';
import { REVEAL_MS, reducedMotion, showReport, type RangeContext } from './range-shared';
import { drawTarget } from './target';

export function mountGrouping(root: HTMLElement, ctx: RangeContext): void {
  let shotCount = 5;
  let firing = false;

  root.innerHTML = `
    <section class="card">
      <h2 class="card__heading">Grouping test</h2>
      <p class="field__note pencil">Slow, careful shots on paper at the 50 m lane. The smaller the group, the better.</p>
      <fieldset class="field segmented" id="g-shots">
        <legend class="field__label">Shots</legend>
        <label class="segmented__option"><input type="radio" name="g-shots" value="5" checked><span>5 shots</span></label>
        <label class="segmented__option"><input type="radio" name="g-shots" value="10"><span>10 shots</span></label>
      </fieldset>
      <p class="range-call" id="g-call" aria-live="polite">Eyes and ears on.</p>
      <div class="target-frame" id="g-target"></div>
      <p class="range-readout mono" id="g-readout" aria-live="polite"></p>
      <p><button type="button" class="button button--wide" id="g-fire">Fire the string</button></p>
    </section>
    <section class="card report" id="g-report" hidden></section>`;

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Grouping test is missing ${sel}`);
    return el;
  };
  const fireButton = $<HTMLButtonElement>('#g-fire');
  const call = $('#g-call');
  const target = $('#g-target');
  const readout = $('#g-readout');
  const reportCard = $('#g-report');
  const shotInputs = [...root.querySelectorAll<HTMLInputElement>('#g-shots input')];

  for (const input of shotInputs) {
    input.addEventListener('change', () => {
      if (input.checked) shotCount = Number(input.value);
    });
  }

  fireButton.addEventListener('click', () => {
    if (firing) return;
    firing = true;
    fireButton.disabled = true;
    shotInputs.forEach((i) => (i.disabled = true));
    reportCard.hidden = true;

    const rifle = assembleRifle(ctx.getBuild());
    // Each test takes shop time and range fees (per shot, by bore).
    const stop = ctx.blocked() ?? ctx.pay(SHOP.testHours.grouping, shotCount * rifle.bore.shotCost);
    if (stop) {
      call.textContent = stop;
      firing = false;
      fireButton.disabled = false;
      shotInputs.forEach((i) => (i.disabled = false));
      return;
    }
    const result = fireString(rifle, {
      shots: shotCount,
      secondsBetween: TUNING.report.groupingSecondsBetween,
      seed: ctx.nextSeed('group'),
    });
    const hole = holeSize(rifle);
    const report = groupingReport(rifle, result, ctx.tier, ctx.money);
    const score = scoreCard(result.shots, hole);

    call.textContent = 'The line is hot. Commence fire.';
    readout.textContent = '';

    const finish = (): void => {
      target.innerHTML = drawTarget(result.shots, hole);
      readout.textContent = `Group ${result.group.toFixed(1)} mm`;
      call.textContent = 'Cease fire! The line is safe.';
      ctx.log(`Group · ${result.group.toFixed(1)} mm · grade ${report.grade} · ${result.shots.length} shots · ${rifle.layout.name}`);
      showReport(reportCard, report, `Score ${score.total} of ${result.shots.length * 10}, ${score.xCount} in the X ring.`, ctx);
      firing = false;
      fireButton.disabled = false;
      shotInputs.forEach((i) => (i.disabled = false));
      fireButton.textContent = 'Fire another string';
    };

    if (reducedMotion()) {
      finish();
      return;
    }
    // Reveal the holes one at a time.
    let shown = 0;
    const step = (): void => {
      shown += 1;
      target.innerHTML = drawTarget(result.shots, hole, shown, false);
      readout.textContent = `Shot ${shown} of ${result.shots.length}`;
      window.setTimeout(shown < result.shots.length ? step : finish, REVEAL_MS);
    };
    target.innerHTML = drawTarget([], hole);
    window.setTimeout(step, REVEAL_MS);
  });

  target.innerHTML = drawTarget([], holeSize(assembleRifle(ctx.getBuild())));
}
