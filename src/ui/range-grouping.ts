// The grouping test: 5 or 10 slow, careful shots on paper at the 50 m
// lane. The holes appear one at a time, then the report card.

import { buzz, play } from '../audio/sound';
import { UNLOCKS, WORKSHOP } from '../data';
import { testHours } from '../sim/career';
import { TUNING } from '../data/tuning';
import { coldFactor, fireString } from '../sim/range';
import { groupingReport, holeSize, scoreCard } from '../sim/report';
import { assembleRifle } from '../sim/rifle';
import { REVEAL_MS, reducedMotion, showReport, type RangeContext } from './range-shared';
import { drawTarget } from './target';

type Lane = 'paper' | 'cold' | 'wind';

const LANES: { id: Lane; name: string; needs: number }[] = [
  { id: 'paper', name: 'Paper lane', needs: 0 },
  { id: 'cold', name: 'Cold, −30', needs: UNLOCKS.coldLane },
  { id: 'wind', name: 'Windy lane', needs: UNLOCKS.windLane },
];

/** The lane you picked last, kept while you switch tests. */
let pickedLane: Lane = 'paper';

/** A line for the report on what the cold or the wind did. */
function laneNote(lane: Lane, rifle: ReturnType<typeof assembleRifle>, shots: readonly { x: number }[]): string {
  if (lane === 'cold') {
    return `At −30 the group opens up ×${coldFactor(rifle).toFixed(2)} (weather ${rifle.stats.weather}). Cold-rated parts and a good finish help.`;
  }
  if (lane === 'wind') {
    const drift = shots.reduce((a, s) => a + s.x, 0) / Math.max(1, shots.length);
    return `A ${TUNING.lanes.windKmh} km/h crosswind pushed the group about ${Math.abs(drift).toFixed(0)} mm. ${rifle.bore.name} drifts ×${rifle.bore.windDrift.toFixed(2)} as much as a mid bore; on match day your shooter reads the wind.`;
  }
  return '';
}

export function mountGrouping(root: HTMLElement, ctx: RangeContext): void {
  let shotCount = 5;
  if ((LANES.find((l) => l.id === pickedLane)?.needs ?? 0) > ctx.tier) pickedLane = 'paper';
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
      <fieldset class="field segmented" id="g-lane">
        <legend class="field__label">Lane</legend>
        ${LANES.map(
          (l) =>
            `<label class="segmented__option"><input type="radio" name="g-lane" value="${l.id}" ${l.id === pickedLane ? 'checked' : ''} ${l.needs > ctx.tier ? 'disabled' : ''}><span>${l.name}</span></label>`,
        ).join('')}
      </fieldset>
      <p class="field__note small" id="g-lane-note"></p>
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

  const laneInputs = [...root.querySelectorAll<HTMLInputElement>('#g-lane input')];
  const laneNoteEl = $('#g-lane-note');
  const showLaneNote = (): void => {
    const locked = LANES.filter((l) => l.needs > ctx.tier).map((l) => `${l.name} needs the ${WORKSHOP[l.needs]?.name.toLowerCase() ?? 'next upgrade'}`);
    const here = pickedLane === 'cold' ? 'In the cold chamber at −30.' : pickedLane === 'wind' ? `On the leased lane at Windrow Range, about ${TUNING.lanes.windKmh} km/h of crosswind.` : 'Still air on the 50 m paper lane.';
    laneNoteEl.textContent = `${here}${locked.length ? ` ${locked.join('; ')} (Shop).` : ''}`;
  };
  showLaneNote();
  for (const input of laneInputs) {
    input.addEventListener('change', () => {
      if (input.checked) pickedLane = input.value as Lane;
      showLaneNote();
    });
  }

  for (const input of shotInputs) {
    input.addEventListener('change', () => {
      if (input.checked) shotCount = Number(input.value);
    });
  }

  const enableLanes = (): void => {
    laneInputs.forEach((i) => (i.disabled = (LANES.find((l) => l.id === i.value)?.needs ?? 0) > ctx.tier));
  };

  fireButton.addEventListener('click', () => {
    if (firing) return;
    firing = true;
    fireButton.disabled = true;
    shotInputs.forEach((i) => (i.disabled = true));
    laneInputs.forEach((i) => (i.disabled = true));
    reportCard.hidden = true;

    // The rifle as it really shoots: a worn barrel costs accuracy.
    const rifle = ctx.getRifle();
    const loss = assembleRifle(ctx.getBuild()).stats.accuracy - rifle.stats.accuracy;
    // Each test takes shop time and range fees (per shot, by bore).
    const stop = ctx.blocked() ?? ctx.pay(testHours('grouping', ctx.tier), shotCount * rifle.bore.shotCost, { kind: 'group', count: shotCount });
    if (stop) {
      call.textContent = stop;
      firing = false;
      fireButton.disabled = false;
      shotInputs.forEach((i) => (i.disabled = false));
      enableLanes();
      return;
    }
    const result = fireString(rifle, {
      shots: shotCount,
      secondsBetween: TUNING.report.groupingSecondsBetween,
      seed: ctx.nextSeed('group'),
      cold: pickedLane === 'cold',
      windKmh: pickedLane === 'wind' ? TUNING.lanes.windKmh : 0,
      gust: pickedLane === 'wind' ? TUNING.lanes.gust : 0,
    });
    const lane = pickedLane;
    const hole = holeSize(rifle);
    const report = groupingReport(rifle, result, ctx.tier, ctx.money);
    const score = scoreCard(result.shots, hole);

    call.textContent = 'The line is hot. Commence fire.';
    readout.textContent = '';

    const finish = (): void => {
      // With reduced motion the holes appear at once: one report, then the whistle.
      if (reducedMotion()) play('shot');
      play('whistle', reducedMotion() ? 0.4 : 0.15);
      target.innerHTML = drawTarget(result.shots, hole);
      readout.textContent = `Group ${result.group.toFixed(1)} mm`;
      call.textContent = 'Cease fire! The line is safe.';
      const laneName = lane === 'paper' ? '' : ` · ${LANES.find((l) => l.id === lane)?.name.toLowerCase()}`;
      // Custom orders count the paper lane only.
      if (lane === 'paper') ctx.record({ test: 'group', grade: report.grade });
      ctx.log(`Group${laneName} · ${result.group.toFixed(1)} mm · grade ${report.grade} · ${result.shots.length} shots · ${rifle.layout.name}`);
      const worn = loss > 0 ? ` The barrel is worn: −${loss} accuracy. Re-barrel it on the Build screen.` : '';
      showReport(reportCard, report, `Score ${score.total} of ${result.shots.length * 10}, ${score.xCount} in the X ring. ${laneNote(lane, rifle, result.shots)}${worn}`.trim(), ctx);
      firing = false;
      fireButton.disabled = false;
      shotInputs.forEach((i) => (i.disabled = false));
      enableLanes();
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
      play('shot');
      play('paper', 0.06);
      buzz(12);
      target.innerHTML = drawTarget(result.shots, hole, shown, false);
      readout.textContent = `Shot ${shown} of ${result.shots.length}`;
      window.setTimeout(shown < result.shots.length ? step : finish, REVEAL_MS);
    };
    target.innerHTML = drawTarget([], hole);
    window.setTimeout(step, REVEAL_MS);
  });

  target.innerHTML = drawTarget([], holeSize(assembleRifle(ctx.getBuild())));
}
