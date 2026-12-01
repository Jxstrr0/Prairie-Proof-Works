// Match day: take the rifle through a match stage by stage. Read the
// wind, make your call, watch the shots. The Calendar screen starts a
// match and shows the results card (with the purse) at the end.

import { buzz, play } from '../audio/sound';
import { CALLS, SHOOTERS, type CallId } from '../data/matches';
import {
  availableCalls,
  forecast,
  isFinished,
  matchResult,
  matchType,
  playStage,
  stageRules,
  type MatchState,
  type StageResult,
} from '../sim/match';
import { holeSize } from '../sim/report';
import { dollars } from '../sim/rifle';
import { mountMatchView, type ShotView, type StageView } from './match-view';
import { drawPlates } from './plates';
import { reducedMotion } from './range-shared';
import { getWorkshop } from './state';
import { drawTarget } from './target';

/** The sound of one match shot: the report, then a ring off steel or a tick on paper. */
function shotSound(stage: StageResult, index: number): void {
  const s = stage.shots[index];
  if (!s?.fired) return;
  play('shot');
  buzz(12);
  if (stage.rules.scoring === 'rings') play('paper', 0.06);
  else if (s.score > 0) play('steel', 0.12);
}

/** Shots appear this far apart (ms) on match day, unless motion is reduced. */
const SHOT_MS = 260;
/** A little slower with the 3D on, so you can watch the steel. */
const SHOT_MS_3D = 480;

/** What the 3D view needs to know about the next stage. */
export function stageView(state: MatchState, index = state.stages.length): StageView | null {
  const type = matchType(state);
  const spec = type.stages[index];
  if (!spec) return null;
  const rules = stageRules(type, spec);
  return {
    posture: spec.posture,
    scoring: rules.scoring,
    plateShape: spec.plateShape ?? 'circle',
    shots: spec.shots,
    plateMm: spec.plateMm ?? 150,
    distanceM: spec.distanceM,
    windKmh: forecast(state, index).windKmh,
    ringScale: rules.ringScale,
    holeMm: holeSize(state.rifle),
  };
}

/** One match shot, as the 3D view shows it. */
export function shotView(stage: StageResult, index: number): ShotView {
  const s = stage.shots[index];
  return { fired: Boolean(s?.fired), hit: Boolean(s && s.score > 0), x: s?.x ?? 0, y: s?.y ?? 0 };
}

/** What Gord Lindqvist says on the PA at the end. */
export const PA: Record<'gold' | 'silver' | 'bronze' | 'none', string> = {
  gold: 'Gord on the PA: “Folks, that’s what I call a tight group of results!”',
  silver: 'Gord on the PA: “Silver! Not bad at all. Steel yourselves for the next one.”',
  bronze: 'Gord on the PA: “Bronze on the board. A medal’s a medal!”',
  none: 'Gord on the PA: “Close, but no cigar. Back to the bench, I reckon.”',
};

export const MEDAL_WORD = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' } as const;

/** One stage's result as a picture: holes on a card, or a row of plates. */
function stagePicture(state: MatchState, stage: StageResult, shown: number): string {
  if (stage.rules.scoring === 'rings') {
    // Benchrest cards are smaller: draw the shots at the card's own scale.
    const k = stage.rules.ringScale;
    const holes = stage.shots.filter((s) => s.fired).map((s) => ({ x: s.x / k, y: s.y / k }));
    return drawTarget(holes, holeSize(state.rifle) / k, Math.min(shown, holes.length), false);
  }
  return drawPlates(stage.spec.plateShape ?? 'circle', stage.shots, shown);
}

/** "47 of 50, 2 X" / "4 of 5 plates" / "9.6 s, 1 miss" */
function stageScore(state: MatchState, stage: StageResult): string {
  const jam = stage.jammed ? ' (jammed)' : '';
  const pts = matchType(state).scoring === 'points' ? ` = ${stage.outOf100} pts` : '';
  if (stage.rules.scoring === 'rings') return `${stage.points} of ${stage.spec.shots * 10}${jam}${pts}`;
  if (stage.rules.scoring === 'plates') return `${stage.points} of ${stage.spec.shots} plates${jam}${pts}`;
  return `${stage.timeS.toFixed(1)} s, ${stage.misses} ${stage.misses === 1 ? 'miss' : 'misses'}${jam}${pts}`;
}

export interface MatchHooks {
  /** After each stage, so a match left halfway can be picked up again. */
  onStage(state: MatchState): void;
  /** When the last stage is done and "See the results" is tapped. */
  onFinished(state: MatchState): void;
  /** Where the match is shot (a range's name), so the 3D can show that venue. */
  venue?: string;
}

/** Before a stage: read the wind and make the call; then shoot it. */
export function showStage(holder: HTMLElement, state: MatchState, hooks: MatchHooks): void {
  const type = matchType(state);
  const index = state.stages.length;
  const spec = type.stages[index];
  if (!spec) {
    hooks.onFinished(state);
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
            const left = id === 'rest' ? ` (${state.restsLeft} left)` : id === 'lull' ? ` (${state.lullsLeft} left)` : '';
            return `<label class="call"><input type="radio" name="m-call" value="${id}" ${i === 0 ? 'checked' : ''}><span><strong>${info?.name ?? id}${left}</strong><br><span class="pencil small">${info?.blurb ?? ''}</span></span></label>`;
          })
          .join('')}
      </fieldset>
      <div class="match-3d" id="m-3d" hidden></div>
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
  // The 3D match view (skipped in Lite mode). Everything below works without it.
  const firstView = stageView(state, index);
  const view3d = firstView ? mountMatchView($('#m-3d'), state, firstView, hooks.venue) : null;
  const shotMs = view3d?.shown ? SHOT_MS_3D : SHOT_MS;

  shoot.addEventListener('click', () => {
    const call = (inputs.find((i) => i.checked)?.value ?? 'steady') as CallId;
    shoot.disabled = true;
    inputs.forEach((i) => (i.disabled = true));
    const next = playStage(state, call);
    hooks.onStage(next);
    const stage = next.stages[next.stages.length - 1];
    if (!stage) return;
    const total = stage.shots.length;

    const done = (): void => {
      if (reducedMotion()) {
        play('shot');
        view3d?.settle(stage.shots.map((_, i) => shotView(stage, i)));
      }
      view3d?.call('cease');
      // A strong stage gets a cheer from behind the rope.
      if (stage.outOf100 >= 80) view3d?.cheer();
      play('whistle', reducedMotion() ? 0.4 : 0.2);
      picture.innerHTML = stagePicture(next, stage, total);
      said.textContent = stage.lines.join(' ');
      readout.textContent = stageScore(next, stage);
      shoot.disabled = false;
      shoot.textContent = isFinished(next) ? 'See the results' : 'Next stage';
      // Swap the button's job: it now moves on.
      const moveOn = shoot.cloneNode(true) as HTMLButtonElement;
      shoot.replaceWith(moveOn);
      moveOn.addEventListener('click', () => {
        if (isFinished(next)) hooks.onFinished(next);
        else showStage(holder, next, hooks);
        holder.querySelector<HTMLElement>('.card__heading')?.scrollIntoView({ block: 'nearest' });
        // Then make sure the Shoot button is clear of the tab bar (PPW playtest
        // #64, 1 Dec 2026: from stage 3 it sat under the tabs). The page's
        // scroll-padding-bottom keeps it above the bar.
        holder.querySelector<HTMLElement>('#m-shoot')?.scrollIntoView({ block: 'nearest' });
      });
    };

    said.textContent = stage.lines[0] ?? 'Commence fire.';
    view3d?.wind(stage.windKmh);
    view3d?.call('hot');
    // A gust before a windy stage.
    if (stage.windKmh >= 12) play('wind');
    if (reducedMotion()) {
      done();
      return;
    }
    let shown = 0;
    const step = (): void => {
      shown += 1;
      shotSound(stage, shown - 1);
      view3d?.fire(shown - 1, shotView(stage, shown - 1));
      picture.innerHTML = stagePicture(next, stage, shown);
      readout.textContent = `Shot ${shown} of ${total}`;
      window.setTimeout(shown < total ? step : done, shotMs);
    };
    picture.innerHTML = stagePicture(next, stage, 0);
    // With the 3D on, a beat after "commence fire" before the first shot.
    window.setTimeout(step, view3d?.shown ? shotMs * 2 : shotMs);
  });

  const rules = stageRules(type, spec);
  picture.innerHTML = rules.scoring === 'rings' ? drawTarget([], holeSize(state.rifle) / rules.ringScale) : drawPlates(spec.plateShape ?? 'circle', Array.from({ length: spec.shots }, () => ({ x: 0, y: 0, score: 0, fired: false })), 0);
}

/** The results card, with any extra lines (the purse) and buttons the caller adds. */
export function resultsHtml(state: MatchState, title: string, extra: string, buttons: string): string {
  const { tier, money } = getWorkshop();
  const type = matchType(state);
  const result = matchResult(state, tier, money);
  const medal = result.medal;
  return `
    <section class="card report">
      <div class="report__top">
        <span class="grade-stamp medal-stamp" aria-label="${medal ? `${MEDAL_WORD[medal]} medal` : 'No medal'}">${medal ? MEDAL_WORD[medal] : '—'}</span>
        <div>
          <h2 class="card__heading">${title}</h2>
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
      ${extra}
      <ul class="report__notes pencil">${result.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
      ${result.hint ? `<p class="report__hint"><span class="paster">Hint</span> ${result.hint.text} (${dollars(result.hint.part.cost)})</p>` : ''}
      <p class="pencil">${PA[medal ?? 'none']}</p>
      <p class="button-row">${buttons}</p>
    </section>`;
}
