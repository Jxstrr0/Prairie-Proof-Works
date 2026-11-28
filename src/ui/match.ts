// Match day, on the Calendar tab. Pick a match and a shooter, then take the
// rifle on the bench through it stage by stage: read the wind, make your
// call, watch the shots. A results card at the end.
//
// For now every match is a free practice. Dates, entry fees and purses
// arrive with the season calendar (PR 10), rival builders with the points
// race (PR 11).

import { CALLS, MATCH_TYPES, SHOOTERS, getMatchType, type CallId, type MatchTypeId } from '../data/matches';
import {
  availableCalls,
  forecast,
  isFinished,
  matchProblems,
  matchResult,
  matchType,
  playStage,
  startMatch,
  type MatchState,
  type StageResult,
} from '../sim/match';
import { proofKey } from '../sim/proof';
import { holeSize } from '../sim/report';
import { assembleRifle, buildProblems, dollars } from '../sim/rifle';
import { drawPlates } from './plates';
import { reducedMotion } from './range-shared';
import { getWorkshop, loadDraft, stampFor } from './state';
import { drawTarget } from './target';

/** Shots appear this far apart (ms) on match day, unless motion is reduced. */
const SHOT_MS = 260;

/** The last choices, so coming back to the tab keeps them. */
let pickedType: MatchTypeId = 'benchrest';
let pickedShooter = 'jo';

/** What Gord Lindqvist says on the PA at the end. */
const PA: Record<'gold' | 'silver' | 'bronze' | 'none', string> = {
  gold: 'Gord on the PA: “Folks, that’s what I call a tight group of results!”',
  silver: 'Gord on the PA: “Silver! Not bad at all. Steel yourselves for the next one.”',
  bronze: 'Gord on the PA: “Bronze on the board. A medal’s a medal!”',
  none: 'Gord on the PA: “Close, but no cigar. Back to the bench, I reckon.”',
};

const MEDAL_WORD = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' } as const;

export function mountMatchDay(root: HTMLElement): void {
  const holder = document.createElement('div');
  root.append(holder);
  showSetup(holder);
}

/** Step 1: pick the match and the shooter, and check the rifle can enter. */
function showSetup(holder: HTMLElement): void {
  const build = loadDraft();
  const { tier, money } = getWorkshop();
  const rifle = assembleRifle(build);
  const stamped = stampFor(proofKey(rifle)) !== null;

  holder.innerHTML = `
    <section class="card">
      <h2 class="card__heading">Practice match</h2>
      <p class="field__note pencil">Dated matches, entry fees and purses arrive with the season calendar. For now every match is a free practice.</p>
      <label class="field">
        <span class="field__label">Match</span>
        <select id="m-type">${MATCH_TYPES.map((t) => `<option value="${t.id}" ${t.id === pickedType ? 'selected' : ''}>${t.name}</option>`).join('')}</select>
        <span class="field__note" id="m-type-note"></span>
      </label>
      <label class="field">
        <span class="field__label">Shooter</span>
        <select id="m-shooter">${SHOOTERS.map((s) => `<option value="${s.id}" ${s.id === pickedShooter ? 'selected' : ''}>${s.name} (best at ${getMatchType(s.bestAt).name.toLowerCase()})</option>`).join('')}</select>
        <span class="field__note" id="m-shooter-note"></span>
      </label>
      <p class="field__note pencil">Rifle: ${rifle.layout.name}, ${rifle.bore.name}, ${rifle.weightKg} kg. ${stamped ? 'House proof: yes.' : 'House proof: not yet.'}</p>
      <div id="m-problems"></div>
      <p><button type="button" class="button button--wide" id="m-go">To the line</button></p>
    </section>`;

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = holder.querySelector<T>(sel);
    if (!el) throw new Error(`Match day is missing ${sel}`);
    return el;
  };
  const typeSelect = $<HTMLSelectElement>('#m-type');
  const shooterSelect = $<HTMLSelectElement>('#m-shooter');
  const go = $<HTMLButtonElement>('#m-go');

  const refresh = (): void => {
    const type = getMatchType(pickedType);
    const shooter = SHOOTERS.find((s) => s.id === pickedShooter);
    $('#m-type-note').textContent = type.blurb;
    $('#m-shooter-note').textContent = shooter?.line ?? '';
    const problems = [...buildProblems(build, tier, money), ...matchProblems(pickedType, rifle, stamped)];
    $('#m-problems').innerHTML = problems.length
      ? `<p><span class="paster paster--alarm">Can’t enter yet</span></p>
         <ul class="problems">${problems.map((p) => `<li>${p}</li>`).join('')}</ul>
         <p class="small"><a href="#build">Change the build</a> · <a href="#range">Go to the range</a></p>`
      : '';
    go.disabled = problems.length > 0;
  };

  typeSelect.addEventListener('change', () => {
    pickedType = typeSelect.value as MatchTypeId;
    refresh();
  });
  shooterSelect.addEventListener('change', () => {
    pickedShooter = shooterSelect.value;
    refresh();
  });
  go.addEventListener('click', () => {
    const state = startMatch(pickedType, rifle, pickedShooter, `match-${Date.now()}`);
    showStage(holder, state);
  });
  refresh();
}

/** One stage's result as a picture: holes on a card, or a row of plates. */
function stagePicture(state: MatchState, stage: StageResult, shown: number): string {
  const type = matchType(state);
  if (type.scoring === 'rings') {
    // Benchrest cards are smaller: draw the shots at the card's own scale.
    const k = type.ringScale ?? 1;
    const holes = stage.shots.filter((s) => s.fired).map((s) => ({ x: s.x / k, y: s.y / k }));
    return drawTarget(holes, holeSize(state.rifle) / k, Math.min(shown, holes.length), false);
  }
  return drawPlates(stage.spec.plateShape ?? 'circle', stage.shots, shown);
}

/** "47 of 50, 2 X" / "4 of 5 plates" / "9.6 s, 1 miss" */
function stageScore(state: MatchState, stage: StageResult): string {
  const type = matchType(state);
  const jam = stage.jammed ? ' (jammed)' : '';
  if (type.scoring === 'rings') return `${stage.points} of ${stage.spec.shots * 10}${jam}`;
  if (type.scoring === 'plates') return `${stage.points} of ${stage.spec.shots} plates${jam}`;
  return `${stage.timeS.toFixed(1)} s, ${stage.misses} ${stage.misses === 1 ? 'miss' : 'misses'}${jam}`;
}

/** Step 2: before a stage, read the wind and make the call; then shoot it. */
function showStage(holder: HTMLElement, state: MatchState): void {
  const type = matchType(state);
  const index = state.stages.length;
  const spec = type.stages[index];
  if (!spec) {
    showResults(holder, state);
    return;
  }
  const fc = forecast(state);
  const calls = availableCalls(state);
  const shooter = SHOOTERS.find((s) => s.id === state.shooterId);

  holder.innerHTML = `
    <section class="card">
      <p class="small mono">${type.name} · stage ${index + 1} of ${type.stages.length}</p>
      <h2 class="card__heading">${spec.name}</h2>
      <p class="pencil">${spec.shots} shots, ${spec.posture === 'bench' ? 'from the bench' : spec.posture}${spec.skiS ? ', after a ski loop' : ''}, at ${spec.distanceM} m. Wind ${fc.windKmh} km/h, ${fc.word}${fc.gust >= 0.4 ? ' and gusty' : ''}.</p>
      <fieldset class="field calls" id="m-calls">
        <legend class="field__label">Your call for ${shooter?.name.split(' ')[0] ?? 'your shooter'}</legend>
        ${calls
          .map((id, i) => {
            const info = CALLS.find((c) => c.id === id);
            const left = id === 'rest' ? ` (${state.restsLeft} left)` : '';
            return `<label class="call"><input type="radio" name="m-call" value="${id}" ${i === 0 ? 'checked' : ''}><span><strong>${info?.name ?? id}${left}</strong><br><span class="pencil small">${info?.blurb ?? ''}</span></span></label>`;
          })
          .join('')}
      </fieldset>
      <p class="range-call" id="m-said" aria-live="polite">Eyes and ears on.</p>
      <div class="target-frame" id="m-picture"></div>
      <p class="range-readout mono" id="m-readout" aria-live="polite"></p>
      <p><button type="button" class="button button--wide" id="m-shoot">Shoot the stage</button></p>
    </section>
    ${state.stages.length ? `<section class="card"><h2 class="card__heading">So far</h2><ol class="history">${state.stages.map((s) => `<li>${s.spec.name}: ${stageScore(state, s)}</li>`).join('')}</ol></section>` : ''}`;

  const $ = <T extends HTMLElement>(sel: string): T => {
    const el = holder.querySelector<T>(sel);
    if (!el) throw new Error(`Match stage is missing ${sel}`);
    return el;
  };
  const shoot = $<HTMLButtonElement>('#m-shoot');
  const picture = $('#m-picture');
  const said = $('#m-said');
  const readout = $('#m-readout');
  const inputs = [...holder.querySelectorAll<HTMLInputElement>('#m-calls input')];

  shoot.addEventListener('click', () => {
    const call = (inputs.find((i) => i.checked)?.value ?? 'steady') as CallId;
    shoot.disabled = true;
    inputs.forEach((i) => (i.disabled = true));
    const next = playStage(state, call);
    const stage = next.stages[next.stages.length - 1];
    if (!stage) return;
    const total = stage.shots.length;

    const done = (): void => {
      picture.innerHTML = stagePicture(next, stage, total);
      said.textContent = stage.lines.join(' ');
      readout.textContent = stageScore(next, stage);
      shoot.disabled = false;
      shoot.textContent = isFinished(next) ? 'See the results' : 'Next stage';
      // Swap the button's job: it now moves on.
      const moveOn = shoot.cloneNode(true) as HTMLButtonElement;
      shoot.replaceWith(moveOn);
      moveOn.addEventListener('click', () => {
        if (isFinished(next)) showResults(holder, next);
        else showStage(holder, next);
        holder.querySelector<HTMLElement>('.card__heading')?.scrollIntoView({ block: 'nearest' });
      });
    };

    said.textContent = stage.lines[0] ?? 'Commence fire.';
    if (reducedMotion()) {
      done();
      return;
    }
    let shown = 0;
    const step = (): void => {
      shown += 1;
      picture.innerHTML = stagePicture(next, stage, shown);
      readout.textContent = `Shot ${shown} of ${total}`;
      window.setTimeout(shown < total ? step : done, SHOT_MS);
    };
    picture.innerHTML = stagePicture(next, stage, 0);
    window.setTimeout(step, SHOT_MS);
  });

  picture.innerHTML = type.scoring === 'rings' ? drawTarget([], holeSize(state.rifle) / (type.ringScale ?? 1)) : drawPlates(spec.plateShape ?? 'circle', Array.from({ length: spec.shots }, () => ({ x: 0, y: 0, score: 0, fired: false })), 0);
}

/** Step 3: the results card. */
function showResults(holder: HTMLElement, state: MatchState): void {
  const { tier, money } = getWorkshop();
  const type = matchType(state);
  const result = matchResult(state, tier, money);
  const medal = result.medal;
  holder.innerHTML = `
    <section class="card report">
      <div class="report__top">
        <span class="grade-stamp medal-stamp" aria-label="${medal ? `${MEDAL_WORD[medal]} medal` : 'No medal'}">${medal ? MEDAL_WORD[medal] : '—'}</span>
        <div>
          <h2 class="card__heading">Results: ${type.name}</h2>
          <p class="report__headline">${result.headline}</p>
        </div>
      </div>
      <table class="results">
        <thead><tr><th scope="col">Stage</th><th scope="col">Call</th><th scope="col">Score</th></tr></thead>
        <tbody>${state.stages
          .map((s) => `<tr><td>${s.spec.name}</td><td>${CALLS.find((c) => c.id === s.call)?.name ?? s.call}</td><td class="mono">${stageScore(state, s)}</td></tr>`)
          .join('')}</tbody>
        <tfoot><tr><th scope="row" colspan="2">Total</th><td class="mono">${result.display}</td></tr></tfoot>
      </table>
      <p class="small pencil">Medal lines: gold ${type.medals[0]}, silver ${type.medals[1]}, bronze ${type.medals[2]}${type.scoring === 'time' ? ' s or quicker' : ' or more'}.</p>
      <ul class="report__notes pencil">${result.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
      ${result.hint ? `<p class="report__hint"><span class="paster">Hint</span> ${result.hint.text} (${dollars(result.hint.part.cost)})</p>` : ''}
      <p class="pencil">${PA[medal ?? 'none']}</p>
      <p class="button-row">
        <button type="button" class="button" id="m-again">Shoot it again</button>
        <button type="button" class="button button--quiet" id="m-new">Pick another match</button>
      </p>
    </section>`;
  holder.querySelector('#m-again')?.addEventListener('click', () => {
    showStage(holder, startMatch(state.typeId, state.rifle, state.shooterId, `match-${Date.now()}`));
  });
  holder.querySelector('#m-new')?.addEventListener('click', () => showSetup(holder));
}
