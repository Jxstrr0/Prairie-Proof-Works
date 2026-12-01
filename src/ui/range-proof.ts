// The proof bench: set the proof load on the slider, clear the range, and
// fire one shot remotely from behind the wall. The strain gauge shows how
// close it came to the burst line. Holding at the house standard or more
// earns the house proof stamp, which matches ask for. Burst it and Marg
// Halvorsen signs the burst report.

import { buzz, play } from '../audio/sound';
import { UNLOCKS } from '../data';
import { proofFee, testHours } from '../sim/career';
import { dollars } from '../sim/rifle';
import { TUNING } from '../data/tuning';
import { fireProof, loadLabel, proofKey, proofReport } from '../sim/proof';
import { assembleRifle } from '../sim/rifle';
import { drawProofGauge, drawProofStamp } from './proof-gauge';
import { reducedMotion, showReport, type RangeContext } from './range-shared';
import { wireSlider } from './slider';
import { addStamp, stampFor } from './state';

/** Each range call shows this long (ms) before the shot, unless motion is reduced. */
const CALL_MS = 650;

export function mountProof(root: HTMLElement, ctx: RangeContext): void {
  const p = TUNING.proof;
  let load = p.houseStandard;
  let firing = false;

  root.innerHTML = `
    <section class="card">
      <h2 class="card__heading">Proof bench</h2>
      <p class="field__note pencil">One shot at a raised load, fired remotely from behind the wall. Hold at ${loadLabel(p.houseStandard)} or more for the house proof stamp, which matches ask for. Push too far and the barrel bursts.</p>
      <p class="field__note small">${
        ctx.tier >= UNLOCKS.proofBench
          ? `On your own proof bench: ${testHours('proof', ctx.tier)} h and ${dollars(proofFee(ctx.tier))} a shot.`
          : `At the Sightline Gun Club’s bench for now: ${testHours('proof', ctx.tier)} h and ${dollars(proofFee(ctx.tier))} a shot. Build your own proof bench (Shop) to test at home.`
      }</p>
      <p class="field__note small" id="p-bore-note" hidden></p>
      <div class="field">
        <label class="field__label" for="p-load">Proof load <output class="mono" id="p-load-out" for="p-load">${loadLabel(load)}</output></label>
        <input class="slider" type="range" id="p-load" min="${p.minLoad}" max="${p.maxLoad}" step="${p.step}" value="${load}">
        <div class="slider-scale" aria-hidden="true">
          <span class="slider-mark" style="--at:${(p.houseStandard - p.minLoad) / (p.maxLoad - p.minLoad)}">House ${loadLabel(p.houseStandard)}</span>
        </div>
        <p class="field__note mono small" id="p-load-note"></p>
      </div>
      <p class="range-call" id="p-call" aria-live="polite">Eyes and ears on.</p>
      <div class="gauge-frame" id="p-gauge"></div>
      <div class="stamp-frame" id="p-stamp"></div>
      <p><button type="button" class="button button--wide" id="p-fire">Clear the range and fire</button></p>
    </section>
    <section class="card report" id="p-report" hidden></section>`;

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Proof bench is missing ${sel}`);
    return el;
  };
  const slider = $<HTMLInputElement>('#p-load');
  wireSlider(slider);
  const loadOut = $('#p-load-out');
  const loadNote = $('#p-load-note');
  const call = $('#p-call');
  const gauge = $('#p-gauge');
  const stamp = $('#p-stamp');
  const boreNote = $('#p-bore-note');
  const fireButton = $<HTMLButtonElement>('#p-fire');
  const reportCard = $('#p-report');

  /** Shows this build's stamp, if it has one. Any part change needs a new proof. Also the bore's warning, if it has one. */
  const showStamp = (): void => {
    const rifle = assembleRifle(ctx.getBuild());
    const note = rifle.bore.proofNote;
    boreNote.hidden = !note;
    boreNote.textContent = note ?? '';
    const proved = stampFor(proofKey(rifle));
    stamp.innerHTML =
      proved === null
        ? '<p class="pencil small">No house proof on this build yet.</p>'
        : `${drawProofStamp(proved)}<p class="pencil small">This build is proved at ${loadLabel(proved)}.</p>`;
  };

  const showLoad = (): void => {
    loadOut.textContent = loadLabel(load);
    const over = Math.round((load - 1) * 100);
    loadNote.textContent =
      load + 1e-9 >= p.houseStandard
        ? `${over}% over a normal shot · meets the house standard`
        : `${over}% over a normal shot · under the house standard (${loadLabel(p.houseStandard)})`;
  };

  slider.addEventListener('input', () => {
    load = Math.round(Number(slider.value) * 100) / 100;
    showLoad();
  });

  fireButton.addEventListener('click', () => {
    if (firing) return;
    firing = true;
    fireButton.disabled = true;
    slider.disabled = true;
    reportCard.hidden = true;
    gauge.innerHTML = drawProofGauge(null);
    gauge.classList.remove('gauge-frame--burst');

    const rifle = assembleRifle(ctx.getBuild());
    // A proof load is hard on a barrel: it wears it like several shots.
    const stop = ctx.blocked() ?? ctx.pay(testHours('proof', ctx.tier), proofFee(ctx.tier), { kind: 'proof', count: 1 });
    if (stop) {
      call.textContent = stop;
      firing = false;
      fireButton.disabled = false;
      slider.disabled = false;
      return;
    }
    const result = fireProof(rifle, load);
    const report = proofReport(result, rifle, ctx.tier, ctx.money);

    const finish = (): void => {
      play(result.burst ? 'burst' : 'proof');
      buzz(result.burst ? [80, 40, 120] : 30);
      if (result.stamped) play('stamp', 0.6);
      play('whistle', 1.1);
      gauge.innerHTML = drawProofGauge(result.strain);
      if (result.burst) {
        // The barrel is scrap: it has to be bought again before the next test.
        ctx.scrap(rifle.build.parts.barrel);
        gauge.classList.add('gauge-frame--burst');
        call.textContent = 'Cease fire! Burst on the proof bench. Nobody hurt.';
      } else {
        call.textContent = 'Cease fire! It held. The range is safe.';
      }
      // A new or heavier stamp goes in the rifle's logbook (once per build, not every shot).
      const had = stampFor(proofKey(rifle));
      const newStamp = result.stamped && (had === null || result.load > had) ? result.load : undefined;
      if (result.stamped) addStamp(proofKey(rifle), result.load);
      ctx.record({ test: 'proof', stamped: result.stamped, burst: result.burst, ...(newStamp ? { newStamp } : {}) });
      showStamp();
      ctx.log(
        `Proof · ${loadLabel(result.load)} · ${result.burst ? 'burst' : result.stamped ? 'held, stamped' : 'held'} · grade ${report.grade} · ${rifle.layout.name}`,
      );
      // A burst report is signed by the range officer.
      const signed = result.burst ? 'Signed, Marg Halvorsen, range officer: “Nobody hurt. Wall did its job.”' : '';
      showReport(reportCard, report, signed, ctx);
      firing = false;
      fireButton.disabled = false;
      slider.disabled = false;
      fireButton.textContent = 'Clear the range and fire again';
    };

    if (reducedMotion()) {
      finish();
      return;
    }
    // The range calls, one after another, then the shot.
    const calls = ['Is the range clear?', 'Range is clear. Everyone behind the wall.', 'Firing remotely in 3, 2, 1…'];
    let i = 0;
    const next = (): void => {
      const line = calls[i];
      if (line === undefined) {
        finish();
        return;
      }
      call.textContent = line;
      i += 1;
      window.setTimeout(next, CALL_MS);
    };
    next();
  });

  // A fitted part makes it a new build: it needs proving again.
  ctx.onBuildChange(showStamp);

  gauge.innerHTML = drawProofGauge(null);
  showLoad();
  showStamp();
}
