// Pieces every range test shares: the context a test gets from the Range
// screen, the report card, and the "less motion" check.

import type { Hint, Report } from '../sim/report';
import type { RangeResult } from '../sim/design';
import { dollars, type Build, type Rifle } from '../sim/rifle';
import type { WearKind } from '../data/wear';
import type { SlotId, Tier } from '../data';

/** What a range test can see and do. The Range screen hands this over. */
export interface RangeContext {
  tier: Tier;
  money: number;
  /** The rifle on the bench right now. */
  getBuild(): Build;
  /** The bench rifle as it really shoots: its barrel's wear taken off its accuracy (sim/wear.ts). */
  getRifle(): Rifle;
  /** Swaps one part on the bench rifle (from a report card hint). */
  fitPart(slot: SlotId, partId: string): void;
  /** Runs `fn` whenever the bench rifle changes (a hint's part is fitted). */
  onBuildChange(fn: () => void): void;
  /**
   * Pays for a test in shop hours and range fees, and wears the barrel for
   * the shots fired. Returns why it can't, or null once paid.
   */
  pay(hours: number, fee: number, shots: { kind: WearKind; count: number }): string | null;
  /** Why the bench rifle can't be tested right now (a part not paid for), or null. */
  blocked(): string | null;
  /** A part destroyed on the proof bench: it has to be bought again. */
  scrap(partId: string): void;
  /**
   * Notes a test's result: on your designs fitted to the rifle (their
   * track record), and for a custom order on the order bench. Call it
   * before log(), which redraws the order's checklist.
   */
  record(result: RangeResult): void;
  /** Adds a line to "Today's tests". */
  log(line: string): void;
  /** A fresh seed for each run. Only screens read the clock; the sim never does. */
  nextSeed(kind: string): string;
}

/** Holes and trace points appear this far apart (ms), unless motion is reduced. */
export const REVEAL_MS = 380;

export function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Fills a report card section and wires its "Fit" button. */
export function showReport(card: HTMLElement, report: Report, extraLine: string, ctx: RangeContext): void {
  const hint: Hint | null = report.hint;
  card.hidden = false;
  card.innerHTML = `
    <div class="report__top">
      <span class="grade-stamp" aria-label="Grade ${report.grade}">${report.grade}</span>
      <div>
        <h2 class="card__heading">Report card</h2>
        <p class="report__headline">${report.headline}</p>
      </div>
    </div>
    ${extraLine ? `<p class="mono small">${extraLine}</p>` : ''}
    <ul class="report__notes pencil">${report.notes.map((n) => `<li>${n}</li>`).join('')}</ul>
    ${
      hint
        ? `<p class="report__hint"><span class="paster">Hint</span> ${hint.text} (${dollars(hint.part.cost)})</p>
           <p><button type="button" class="button" data-fit>Fit the ${hint.part.name.toLowerCase()}</button></p>`
        : ''
    }`;
  const fit = card.querySelector<HTMLButtonElement>('[data-fit]');
  // The hint only ever names a part that fits, is unlocked and is affordable.
  fit?.addEventListener('click', () => {
    if (!hint) return;
    ctx.fitPart(hint.slot, hint.part.id);
    const done = document.createElement('p');
    done.className = 'pencil';
    done.textContent = 'Fitted. Run the test again to see the difference.';
    fit.replaceWith(done);
  });
}
