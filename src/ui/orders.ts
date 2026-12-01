// Custom orders on screen: the order board on the Shop, the bench switch
// on Build and Range, and the brief as a checklist while you work on it.
// The rules live in src/sim/orders.ts; the customers and briefs in
// src/data/orders.ts.

import { buzz, play } from '../audio/sound';
import { getBrief, getCustomer, type OrderBrief } from '../data/orders';
import {
  bonusFor,
  deliverOrder,
  dropOrder,
  dueLabel,
  eligibleBriefs,
  firstName,
  orderBoard,
  orderNeeds,
  orderStars,
  partsLeaving,
  pointsToNextStar,
  takeOrder,
  type Need,
} from '../sim/orders';
import { starsHtml } from './shooters';
import { proofKey } from '../sim/proof';
import { assembleRifle, dollars } from '../sim/rifle';
import { wearBook, wearShare } from '../sim/wear';
import { getLayout, getPart, LAYOUTS } from '../data';
import { askConfirm, escapeHtml } from './sheet';
import { RELOAD_EVENT, getBench, getCareer, loadDraft, setBench, setCareer, stampFor } from './state';

/** Whether the rifle on the order bench has the house proof. */
function orderStamped(): boolean {
  const taken = getCareer().orders.taken;
  return taken ? stampFor(proofKey(assembleRifle(taken.build))) !== null : false;
}

/** The brief as a checklist: each line with a word chip (Done or Not yet), so colour never works alone. */
function needsHtml(needs: readonly Need[]): string {
  return `<ul class="needs">${needs
    .map(
      (n) => `<li class="needs__row${n.met ? ' needs__row--met' : ''}">
        <span class="paster${n.met ? '' : ' paster--quiet'}">${n.met ? 'Done' : 'Not yet'}</span>
        <span>${escapeHtml(n.text)}${n.now === n.text ? '' : ` <span class="small pencil">(${escapeHtml(n.now)})</span>`}</span>
      </li>`,
    )
    .join('')}</ul>`;
}

/** What a brief asks for, in one short line, for the board. */
function briefLine(brief: OrderBrief): string {
  const bits: string[] = [];
  if (brief.layouts) bits.push(brief.layouts.map((id) => LAYOUTS.find((l) => l.id === id)?.name ?? id).join(' or '));
  if (brief.group) bits.push(`groups at ${brief.group} or better`);
  if (brief.heat) bits.push(`heat string at ${brief.heat} or better`);
  if (brief.maxWeightKg !== undefined) bits.push(`${brief.maxWeightKg.toFixed(1)} kg or lighter`);
  for (const [stat, min] of Object.entries(brief.minStats ?? {})) bits.push(`${stat} ${min}+`);
  if (brief.wantsPart) bits.push(`with a ${brief.wantsPart.map((id) => getPart(id).name.toLowerCase()).join(' or ')}`);
  bits.push('house proof');
  return bits.join(' · ');
}

const BORE_NAMES: Record<string, string> = { small: 'Small bore', mid: 'Mid bore', long: 'Long range' };

/** The shop's reputation: stars, and what the next one brings. */
function reputationHtml(): string {
  const rep = getCareer().orders.rep;
  const stars = orderStars(rep);
  const toGo = pointsToNextStar(rep);
  const next =
    toGo === null
      ? 'The best name out past the grid roads.'
      : `${toGo} more ${toGo === 1 ? 'point' : 'points'} to the next star.${stars === 0 ? ' The clubs come once the shop has a name.' : ''}`;
  return `<p class="small reputation"><strong>Reputation</strong> ${starsHtml(stars)} <span class="pencil">${next} Beat a brief’s grade for a bonus and an extra point; a late or dropped order costs points.</span></p>`;
}

// ---------- The Shop's order board ----------

/** The orders card: the order you're working on, or the briefs on the board. */
export function ordersHtml(): string {
  const career = getCareer();
  const book = career.orders;
  const lapsed = book.lapsed ? `<p class="pencil small">${escapeHtml(book.lapsed)} took their order elsewhere: it wasn’t ready in time.</p>` : '';
  const taken = book.taken;
  const brief = taken ? getBrief(taken.briefId) : undefined;
  if (taken && brief) {
    const customer = getCustomer(brief.customer);
    const needs = orderNeeds(brief, taken, orderStamped(), wearShare(wearBook(getCareer(), 'order'), taken.build.parts.barrel), getCareer().owned.includes(taken.build.parts.barrel));
    const ready = needs.every((n) => n.met);
    const leaving = partsLeaving(taken.build);
    const cost = leaving.reduce((a, id) => a + (LAYOUTS.some((l) => l.id === id) ? getLayout(id).cost : getPart(id).cost), 0);
    const bonus = bonusFor(brief, taken);
    return `<section class="card" id="s-orders">
      <h2 class="card__heading" tabindex="-1">Custom order</h2>
      ${lapsed}
      ${reputationHtml()}
      <figure class="quote"><blockquote>“${escapeHtml(brief.ask)}”</blockquote><figcaption>${escapeHtml(customer.name)}</figcaption></figure>
      <p class="small">${BORE_NAMES[brief.bore] ?? ''}. Pays <strong class="mono">${dollars(brief.pay)}</strong>. Due before ${escapeHtml(dueLabel(taken))}.</p>
      ${needsHtml(needs)}
      <p class="small pencil">The rifle leaves with its parts (the plain starter parts stay). The parts on it now cost ${dollars(cost)}, so you’d clear ${dollars(brief.pay + bonus - cost)}${
        bonus ? `, with a ${dollars(bonus)} bonus for beating the brief` : ''
      }.</p>
      <p class="button-row">
        ${getBench() === 'order' ? '<a class="button button--quiet" href="#build">Back to the order bench</a>' : '<button type="button" class="button button--quiet" id="o-work">Work on it</button>'}
        <button type="button" class="button" id="o-deliver" ${ready ? '' : 'disabled'}>Hand it over</button>
      </p>
      ${ready ? '' : '<p class="small pencil">Hand it over once every line says Done.</p>'}
      <p><button type="button" class="button button--quiet" id="o-drop">Drop the order</button></p>
    </section>`;
  }
  const board = orderBoard(career);
  // Each customer comes once a season, so the board can run dry (PPW
  // playtest #57, 1 Dec 2026: a medal brought nobody and nothing said why).
  const allIn = eligibleBriefs(career).length <= board.length;
  const comeIn = allIn
    ? 'That’s every customer with a job for you this season: the next ones come in when a new season starts.'
    : 'New customers come in after each match. Word gets round: a medal brings one more, the best-paying going, and a skipped match one fewer.';
  return `<section class="card" id="s-orders">
      <h2 class="card__heading" tabindex="-1">Custom orders</h2>
      ${lapsed}
      <p class="pencil small">Customers at the counter. Take one at a time, build it on the order bench, prove it, hand it over. You have ${book.delivered} ${book.delivered === 1 ? 'order' : 'orders'} delivered.</p>
      ${reputationHtml()}
      ${
        board.length
          ? `<ol class="upgrades">${board
              .map((b) => {
                const c = getCustomer(b.customer);
                return `<li class="upgrade">
              <p><strong>${escapeHtml(c.name)}</strong> <span class="mono small">${dollars(b.pay)}</span></p>
              <p class="pencil small">${escapeHtml(c.blurb)}</p>
              <figure class="quote"><blockquote>“${escapeHtml(b.ask)}”</blockquote></figure>
              <p class="small">${BORE_NAMES[b.bore] ?? ''}: ${escapeHtml(briefLine(b))}.</p>
              <p><button type="button" class="button button--quiet" data-take="${b.id}">Take ${escapeHtml(firstName(b.customer))}’s order</button></p>
            </li>`;
              })
              .join('')}</ol>
             <p class="small pencil">${comeIn}</p>`
          : `<p class="pencil">Nobody at the counter right now. ${allIn ? comeIn : 'New customers come in after each match.'}</p>`
      }
    </section>`;
}

/** Redraws the orders card in place and wires it again. */
function redraw(root: HTMLElement): void {
  const card = root.querySelector('#s-orders');
  if (card) card.outerHTML = ordersHtml();
  wireOrders(root);
  root.querySelector<HTMLElement>('#s-orders .card__heading')?.focus();
}

/** The orders card's buttons. */
export function wireOrders(root: HTMLElement): void {
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-take]')) {
    button.addEventListener('click', () => {
      const next = takeOrder(getCareer(), button.dataset.take ?? '');
      if (!next) return;
      setCareer(next);
      setBench('order');
      location.hash = '#build';
    });
  }
  root.querySelector('#o-work')?.addEventListener('click', () => {
    setBench('order');
    location.hash = '#build';
  });
  root.querySelector('#o-deliver')?.addEventListener('click', () => {
    const taken = getCareer().orders.taken;
    const brief = taken ? getBrief(taken.briefId) : undefined;
    if (!taken || !brief) return;
    const leaving = partsLeaving(taken.build);
    const own = loadDraft();
    const ownIds = new Set([own.layout, ...Object.values(own.parts)]);
    const shared = leaving.filter((id) => ownIds.has(id)).map((id) => (LAYOUTS.some((l) => l.id === id) ? getLayout(id).name : getPart(id).name).toLowerCase());
    const bonus = bonusFor(brief, taken);
    void askConfirm({
      title: `Hand it to ${getCustomer(brief.customer).name}?`,
      text: `They pay ${dollars(brief.pay)}${bonus ? `, plus ${dollars(bonus)} for beating the brief,` : ''} and the rifle leaves with its parts.${
        shared.length ? ` Your match rifle uses the ${shared.join(', ')} too, so you’ll need to buy ${shared.length === 1 ? 'it' : 'them'} again.` : ''
      }`,
      yes: 'Hand it over',
      no: 'Not yet',
    }).then((yes) => {
      if (!yes) return;
      const next = deliverOrder(getCareer(), orderStamped());
      if (!next) return;
      setCareer(next);
      setBench('own');
      play('whistle');
      buzz(30);
      // A hand-over changes the bank, the board, your parts and what the
      // workshop can afford, so the whole Shop draws again, as if you'd left
      // and come back (PPW playtest #41, 1 Dec 2026: the workshop and saves
      // cards kept old figures).
      document.dispatchEvent(new Event(RELOAD_EVENT));
      root.querySelector<HTMLElement>('#s-orders .card__heading')?.focus();
    });
  });
  root.querySelector('#o-drop')?.addEventListener('click', () => {
    const taken = getCareer().orders.taken;
    const brief = taken ? getBrief(taken.briefId) : undefined;
    if (!brief) return;
    void askConfirm({
      title: 'Drop the order?',
      text: `${getCustomer(brief.customer).name} goes elsewhere, and word gets round: a point off your reputation. Parts you bought for it stay in your stock.`,
      yes: 'Drop it',
      no: 'Keep it',
      danger: true,
    }).then((yes) => {
      if (!yes) return;
      setCareer(dropOrder(getCareer()));
      setBench('own');
      redraw(root);
    });
  });
}

// ---------- The bench switch and the brief on Build and Range ----------

/**
 * The bench switch (only with an order taken) and, on the order bench, the
 * brief as a checklist. Empty with no order.
 */
export function benchHtml(): string {
  const taken = getCareer().orders.taken;
  const brief = taken ? getBrief(taken.briefId) : undefined;
  if (!taken || !brief) return '';
  const onOrder = getBench() === 'order';
  const name = firstName(brief.customer);
  const needs = onOrder ? orderNeeds(brief, taken, orderStamped(), wearShare(wearBook(getCareer(), 'order'), taken.build.parts.barrel), getCareer().owned.includes(taken.build.parts.barrel)) : [];
  const ready = needs.length > 0 && needs.every((n) => n.met);
  return `<section class="card bench-card${onOrder ? ' bench-card--order' : ''}" id="bench-card">
      <fieldset class="field segmented" id="bench-switch">
        <legend class="field__label">Bench</legend>
        <label class="segmented__option"><input type="radio" name="bench" value="own" ${onOrder ? '' : 'checked'}><span>Your match rifle</span></label>
        <label class="segmented__option"><input type="radio" name="bench" value="order" ${onOrder ? 'checked' : ''}><span>${escapeHtml(name)}’s order</span></label>
      </fieldset>
      ${
        onOrder
          ? `<details class="lesson" ${ready ? '' : 'open'}><summary>${escapeHtml(getCustomer(brief.customer).name)}’s brief: ${needs.filter((n) => n.met).length} of ${needs.length} done</summary>
              ${needsHtml(needs)}
              <p class="small pencil">Pays ${dollars(brief.pay)}, due before ${escapeHtml(dueLabel(taken))}. Matches always use your match rifle.</p>
            </details>
            ${ready ? '<p><a class="button" href="#shop">Hand it over on the Shop screen</a></p>' : ''}`
          : `<p class="small pencil">${escapeHtml(name)}’s order is on the other bench.</p>`
      }
    </section>`;
}

/** The bench switch: change benches and redraw the screen. */
export function wireBench(root: HTMLElement): void {
  for (const input of root.querySelectorAll<HTMLInputElement>('#bench-switch input')) {
    input.addEventListener('change', () => {
      if (!input.checked) return;
      setBench(input.value === 'order' ? 'order' : 'own');
      document.dispatchEvent(new Event(RELOAD_EVENT));
    });
  }
}
