// The Range screen. For now it runs the grouping test: fire 5 or 10 slow,
// careful shots on paper at the 50 m lane, watch the holes appear, then
// read the report card. The heat string and proof bench come next.
//
// The sim decides every hole from a seed; this file only picks a fresh
// seed for each string and shows the result.

import { TUNING } from '../data/tuning';
import { fireString, type StringResult } from '../sim/range';
import { groupingReport, holeSize, scoreCard, type Report } from '../sim/report';
import { assembleRifle, buildProblems, dollars, type Build } from '../sim/rifle';
import { drawRifle } from './rifle-drawing';
import { getWorkshop, loadDraft, saveDraft } from './state';
import { drawTarget } from './target';

interface PastGroup {
  n: number;
  shots: number;
  group: number;
  grade: string;
  layout: string;
}

/** This visit's groups, newest first. Forgotten on reload until saves arrive. */
const history: PastGroup[] = [];
let stringsFired = 0;

/** Holes appear this far apart (ms), unless the phone asks for less motion. */
const REVEAL_MS = 380;

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function mountRange(root: HTMLElement): void {
  const { tier, money } = getWorkshop();
  let build: Build = loadDraft();
  let shotCount = 5;
  let firing = false;

  const problems = buildProblems(build, tier, money);
  if (problems.length > 0) {
    root.insertAdjacentHTML(
      'beforeend',
      `<section class="card">
        <h2 class="card__heading"><span class="paster paster--alarm">Not ready</span></h2>
        <p>The rifle on the bench can’t go on the range yet:</p>
        <ul class="problems">${problems.map((p) => `<li>${p}</li>`).join('')}</ul>
        <p><a class="button" href="#build">Back to the bench</a></p>
      </section>`,
    );
    return;
  }

  root.insertAdjacentHTML(
    'beforeend',
    `
    <section class="card">
      <h2 class="card__heading">On the bench</h2>
      <div class="rifle-frame" id="r-rifle"></div>
      <p class="field__note pencil" id="r-rifle-note"></p>
    </section>

    <section class="card">
      <h2 class="card__heading">Grouping test</h2>
      <p class="field__note pencil">Slow, careful shots on paper at the 50 m lane. The smaller the group, the better.</p>
      <fieldset class="field segmented" id="r-shots">
        <legend class="field__label">Shots</legend>
        <label class="segmented__option"><input type="radio" name="shots" value="5" checked><span>5 shots</span></label>
        <label class="segmented__option"><input type="radio" name="shots" value="10"><span>10 shots</span></label>
      </fieldset>
      <p class="range-call" id="r-call" aria-live="polite">Eyes and ears on.</p>
      <div class="target-frame" id="r-target"></div>
      <p class="range-readout mono" id="r-readout" aria-live="polite"></p>
      <p><button type="button" class="button button--wide" id="r-fire">Fire the string</button></p>
    </section>

    <section class="card report" id="r-report" hidden></section>

    <section class="card" id="r-history" hidden>
      <h2 class="card__heading">Today’s groups</h2>
      <ol class="history" id="r-history-list"></ol>
    </section>

    <section class="card">
      <h2 class="card__heading"><span class="paster">Coming soon</span></h2>
      <p>The heat string and the proof bench.</p>
    </section>`,
  );

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Range screen is missing ${sel}`);
    return el;
  };
  const fireButton = $<HTMLButtonElement>('#r-fire');
  const call = $('#r-call');
  const target = $('#r-target');
  const readout = $('#r-readout');
  const reportCard = $('#r-report');

  const showRifle = (): void => {
    const rifle = assembleRifle(build);
    $('#r-rifle').innerHTML = drawRifle(build);
    $('#r-rifle-note').textContent = `${rifle.layout.name}, ${rifle.bore.name}. Accuracy ${rifle.stats.accuracy}, stiffness ${rifle.stats.stiffness}, cooling ${rifle.stats.cooling}.`;
  };

  const showHistory = (): void => {
    $('#r-history').hidden = history.length === 0;
    $('#r-history-list').innerHTML = history
      .slice(0, 6)
      .map((h) => `<li><span class="mono">${h.group.toFixed(1)} mm</span> · grade ${h.grade} · ${h.shots} shots · ${h.layout}</li>`)
      .join('');
  };

  const showReport = (report: Report, result: StringResult): void => {
    const rifle = assembleRifle(build);
    const score = scoreCard(result.shots, holeSize(rifle));
    const hint = report.hint;
    reportCard.hidden = false;
    reportCard.innerHTML = `
      <div class="report__top">
        <span class="grade-stamp" aria-label="Grade ${report.grade}">${report.grade}</span>
        <div>
          <h2 class="card__heading">Report card</h2>
          <p class="report__headline">${report.headline}</p>
        </div>
      </div>
      <p class="mono small">Score ${score.total} of ${result.shots.length * 10}, ${score.xCount} in the X ring.</p>
      <ul class="report__notes pencil">${report.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
      ${
        hint
          ? `<p class="report__hint"><span class="paster">Hint</span> ${hint.text} (${dollars(hint.part.cost)})</p>
             <p><button type="button" class="button" id="r-fit">Fit the ${hint.part.name.toLowerCase()}</button></p>`
          : ''
      }`;
    const fit = reportCard.querySelector<HTMLButtonElement>('#r-fit');
    // The hint only ever names a part that fits, is unlocked and is affordable.
    fit?.addEventListener('click', () => {
      if (!hint) return;
      build = { ...build, parts: { ...build.parts, [hint.slot]: hint.part.id } };
      saveDraft(build);
      showRifle();
      fit.replaceWith(Object.assign(document.createElement('p'), { textContent: 'Fitted. Fire another string to see the difference.', className: 'pencil' }));
    });
  };

  const shotInputs = [...root.querySelectorAll<HTMLInputElement>('#r-shots input')];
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

    const rifle = assembleRifle(build);
    stringsFired += 1;
    // A fresh seed for every string. (The sim itself never reads the clock;
    // only this screen does, to pick the seed.)
    const seed = `group-${Date.now()}-${stringsFired}`;
    const result = fireString(rifle, {
      shots: shotCount,
      secondsBetween: TUNING.report.groupingSecondsBetween,
      seed,
    });
    const hole = holeSize(rifle);
    const report = groupingReport(rifle, result, tier, money);

    call.textContent = 'The line is hot. Commence fire.';
    readout.textContent = '';

    const finish = (): void => {
      target.innerHTML = drawTarget(result.shots, hole);
      readout.textContent = `Group ${result.group.toFixed(1)} mm`;
      call.textContent = 'Cease fire! The line is safe.';
      history.unshift({ n: stringsFired, shots: result.shots.length, group: result.group, grade: report.grade, layout: rifle.layout.name });
      showHistory();
      showReport(report, result);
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
      if (shown < result.shots.length) window.setTimeout(step, REVEAL_MS);
      else window.setTimeout(finish, REVEAL_MS);
    };
    target.innerHTML = drawTarget([], hole);
    window.setTimeout(step, REVEAL_MS);
  });

  showRifle();
  target.innerHTML = drawTarget([], holeSize(assembleRifle(build)));
  showHistory();
}
