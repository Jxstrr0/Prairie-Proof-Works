// The Range screen: the rifle on the bench, a choice of test, and a log of
// today's results. Each test lives in its own file (range-grouping.ts,
// range-heat.ts) and gets a RangeContext to read and change the bench rifle.
//
// The sim decides every shot from a seed; this screen only picks a fresh
// seed for each run.

import type { SlotId } from '../data';
import { assembleRifle, buildProblems, type Build } from '../sim/rifle';
import { mountGrouping } from './range-grouping';
import { mountHeatString } from './range-heat';
import type { RangeContext } from './range-shared';
import { drawRifle } from './rifle-drawing';
import { getWorkshop, loadDraft, saveDraft } from './state';

type TestId = 'grouping' | 'heat';

const TESTS: { id: TestId; name: string }[] = [
  { id: 'grouping', name: 'Grouping' },
  { id: 'heat', name: 'Heat string' },
];

/** This visit's results, newest first. Forgotten on reload until saves arrive. */
const log: string[] = [];
let runs = 0;
/** The test picked last, so coming back to the tab keeps it. */
let currentTest: TestId = 'grouping';

export function mountRange(root: HTMLElement): void {
  const { tier, money } = getWorkshop();
  let build: Build = loadDraft();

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
      <fieldset class="field segmented" id="r-tests">
        <legend class="field__label">Test</legend>
        ${TESTS.map(
          (t) =>
            `<label class="segmented__option"><input type="radio" name="r-test" value="${t.id}" ${t.id === currentTest ? 'checked' : ''}><span>${t.name}</span></label>`,
        ).join('')}
        <label class="segmented__option"><input type="radio" name="r-test" value="proof" disabled><span>Proof bench · soon</span></label>
      </fieldset>
    </section>

    <div id="r-test"></div>

    <section class="card" id="r-log" hidden>
      <h2 class="card__heading">Today’s tests</h2>
      <ol class="history" id="r-log-list"></ol>
    </section>`,
  );

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error(`Range screen is missing ${sel}`);
    return el;
  };

  const showRifle = (): void => {
    const rifle = assembleRifle(build);
    $('#r-rifle').innerHTML = drawRifle(build);
    $('#r-rifle-note').textContent = `${rifle.layout.name}, ${rifle.bore.name}. Accuracy ${rifle.stats.accuracy}, stiffness ${rifle.stats.stiffness}, cooling ${rifle.stats.cooling}.`;
  };

  const showLog = (): void => {
    $('#r-log').hidden = log.length === 0;
    $('#r-log-list').innerHTML = log
      .slice(0, 8)
      .map((line) => `<li>${line}</li>`)
      .join('');
  };

  const ctx: RangeContext = {
    tier,
    money,
    getBuild: () => build,
    fitPart: (slot: SlotId, partId: string) => {
      build = { ...build, parts: { ...build.parts, [slot]: partId } };
      saveDraft(build);
      showRifle();
    },
    log: (line: string) => {
      log.unshift(line);
      showLog();
    },
    nextSeed: (kind: string) => {
      runs += 1;
      return `${kind}-${Date.now()}-${runs}`;
    },
  };

  const testRoot = $('#r-test');
  const showTest = (): void => {
    if (currentTest === 'heat') mountHeatString(testRoot, ctx);
    else mountGrouping(testRoot, ctx);
  };

  for (const input of root.querySelectorAll<HTMLInputElement>('#r-tests input')) {
    input.addEventListener('change', () => {
      if (!input.checked || input.value === 'proof') return;
      currentTest = input.value as TestId;
      showTest();
    });
  }

  showRifle();
  showTest();
  showLog();
}
