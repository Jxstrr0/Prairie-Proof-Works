// The Range screen: the rifle on the bench, a choice of test, and a log of
// today's results. Each test lives in its own file (range-grouping.ts,
// range-heat.ts, range-proof.ts) and gets a RangeContext to read and change
// the bench rifle.
//
// The sim decides every shot from a seed; this screen only picks a fresh
// seed for each run.

import type { SlotId } from '../data';
import { assembleRifle, buildProblems, type Build } from '../sim/rifle';
import { mountGrouping } from './range-grouping';
import { mountHeatString } from './range-heat';
import { mountProof } from './range-proof';
import type { RangeContext } from './range-shared';
import { mountRifleView, type RifleView } from './rifle-view';
import { getBench, getCareer, getWorkshop, loadBench, saveBench, setCareer, stampFor } from './state';
import { benchHtml, wireBench } from './orders';
import { recordOrderTest } from '../sim/orders';
import { recordDesignTest } from '../sim/design';
import { scrapPart, shopTimeLabel, spendOnTest, toBuy } from '../sim/career';
import { dollars } from '../sim/rifle';
import { getPart } from '../data';
import { loadLabel, proofKey } from '../sim/proof';
import { logEvent, logRounds } from '../sim/logbook';
import { WEAR_WORD, accuracyLoss, lifeLeftPercent, wearBook, wearRifleOn, wearShare, wearState, wornRifle } from '../sim/wear';

type TestId = 'grouping' | 'heat' | 'proof';

const TESTS: { id: TestId; name: string }[] = [
  { id: 'grouping', name: 'Grouping' },
  { id: 'heat', name: 'Heat string' },
  { id: 'proof', name: 'Proof bench' },
];

/** This visit's results, newest first. Forgotten on reload until saves arrive. */
const log: string[] = [];
let runs = 0;
/** The test picked last, so coming back to the tab keeps it. */
let currentTest: TestId = 'grouping';

export function mountRange(root: HTMLElement): void {
  const { tier, money } = getWorkshop();
  let build: Build = loadBench();
  root.insertAdjacentHTML('beforeend', benchHtml());
  wireBench(root);

  const unpaid = toBuy(build, getCareer().owned);
  const problems = [
    ...buildProblems(build, tier, money, getCareer().owned),
    ...(unpaid.length ? [`Not bought yet: ${unpaid.map((p) => p.name.toLowerCase()).join(', ')}. Buy them on the Build screen.`] : []),
  ];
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
      <p class="field__note mono small" id="r-shop" aria-live="polite"></p>
      <fieldset class="field segmented" id="r-tests">
        <legend class="field__label">Test</legend>
        ${TESTS.map(
          (t) =>
            `<label class="segmented__option"><input type="radio" name="r-test" value="${t.id}" ${t.id === currentTest ? 'checked' : ''}><span>${t.name}</span></label>`,
        ).join('')}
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

  let view: RifleView | null = null;
  const showRifle = (): void => {
    const career = getCareer();
    const book = wearBook(career, getBench());
    const rifle = wornRifle(assembleRifle(build), book);
    if (view) view.show(build);
    else view = mountRifleView($('#r-rifle'), build, 'range');
    $('#r-shop').textContent = `Shop time before the next match: ${shopTimeLabel(career.shopHours)} · bank ${dollars(career.money)}`;
    const stats = `${rifle.layout.name}, ${rifle.bore.name}. Accuracy ${rifle.stats.accuracy}, stiffness ${rifle.stats.stiffness}, cooling ${rifle.stats.cooling}, toughness ${rifle.stats.toughness}.`;
    // A barrel that burst on the proof bench is scrap (playtest, 30 Nov 2026: this line still said
    // "fresh, 100% life left" and showed the old stamp), so say so until a new one is bought.
    if (!career.owned.includes(build.parts.barrel)) {
      $('#r-rifle-note').textContent = `${stats} Barrel: none. It burst or left the shop: buy a new one on the Build screen.`;
      return;
    }
    const proved = stampFor(proofKey(rifle));
    const share = wearShare(book, build.parts.barrel);
    const loss = accuracyLoss(share);
    const barrel = `Barrel: ${WEAR_WORD[wearState(share)].toLowerCase()}, ${lifeLeftPercent(share)}% life left${loss ? ` (−${loss} accuracy)` : ''}.`;
    $('#r-rifle-note').textContent = `${stats} ${barrel} ${proved === null ? 'No house proof yet.' : `House proof at ${loadLabel(proved)}.`}`;
  };

  const showLog = (): void => {
    $('#r-log').hidden = log.length === 0;
    $('#r-log-list').innerHTML = log
      .slice(0, 8)
      .map((line) => `<li>${line}</li>`)
      .join('');
  };

  /** Tests that want to know when the bench rifle changes. Reset when a test is shown. */
  let buildListeners: (() => void)[] = [];

  const ctx: RangeContext = {
    tier,
    money,
    getBuild: () => build,
    getRifle: () => wornRifle(assembleRifle(build), wearBook(getCareer(), getBench())),
    fitPart: (slot: SlotId, partId: string) => {
      build = { ...build, parts: { ...build.parts, [slot]: partId } };
      // A hint's part is bought on the spot (the hint only names parts you can afford).
      const career = getCareer();
      const part = getPart(partId);
      if (!career.owned.includes(partId) && part.cost <= career.money) {
        setCareer({ ...career, money: career.money - part.cost, owned: [...career.owned, partId] });
      }
      saveBench(build);
      showRifle();
      buildListeners.forEach((fn) => fn());
    },
    onBuildChange: (fn: () => void) => {
      buildListeners.push(fn);
    },
    pay: (hours, fee, shots) => {
      const career = getCareer();
      if (hours > career.shopHours) return 'Out of shop time: the next match is up. Head to the Calendar.';
      if (fee > career.money) return `Not enough money for the range fees (${dollars(fee)}).`;
      const paid = spendOnTest(career, hours, fee);
      if (!paid) return 'Can’t pay for that test.';
      // Every shot wears the barrel a little (sim/wear.ts), and your own rifle's logbook counts the rounds.
      // The order rifle wears its own barrel, not your match rifle's.
      const worn = wearRifleOn(paid, getBench(), assembleRifle(build), shots.kind, shots.count);
      setCareer(getBench() === 'own' ? logRounds(worn, build, shots.count) : worn);
      showRifle();
      return null;
    },
    blocked: () => {
      const missing = toBuy(build, getCareer().owned);
      return missing.length ? `Buy a new ${missing.map((p) => p.name.toLowerCase()).join(', ')} on the Build screen first.` : null;
    },
    scrap: (partId: string) => {
      setCareer(scrapPart(getCareer(), partId));
      showRifle();
    },
    log: (line: string) => {
      log.unshift(getBench() === 'order' ? `Order · ${line}` : line);
      showLog();
      // A test can change what the bench note says (a new proof stamp).
      showRifle();
      // ...and the order brief's checklist.
      const benchCard = root.querySelector('#bench-card');
      if (benchCard) {
        benchCard.outerHTML = benchHtml();
        wireBench(root);
      }
    },
    record: (result) => {
      let career = recordDesignTest(getCareer(), build, result);
      // Your own rifle's logbook: a new proof stamp, or a burst.
      if (getBench() === 'own' && result.test === 'proof') {
        if (result.newStamp) career = logEvent(career, build, { kind: 'proof', load: result.newStamp });
        if (result.burst) career = logEvent(career, build, { kind: 'burst' });
      }
      if (getBench() === 'order' && result.test !== 'proof') career = recordOrderTest(career, result.test, result.grade, build);
      setCareer(career);
    },
    nextSeed: (kind: string) => {
      runs += 1;
      return `${kind}-${Date.now()}-${runs}`;
    },
  };

  const testRoot = $('#r-test');
  const showTest = (): void => {
    buildListeners = [];
    if (currentTest === 'heat') mountHeatString(testRoot, ctx);
    else if (currentTest === 'proof') mountProof(testRoot, ctx);
    else mountGrouping(testRoot, ctx);
  };

  for (const input of root.querySelectorAll<HTMLInputElement>('#r-tests input')) {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      currentTest = input.value as TestId;
      showTest();
    });
  }

  showRifle();
  showTest();
  showLog();
}
