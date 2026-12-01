// The Calendar tab: the Grid Road Series, one dated match after another.
//
//  1. Hire a shooter (once, and again at the start of each season).
//  2. The next match: date, fee, what each medal pays, and whether the
//     rifle on the bench can enter. Matches at the Snowfence Nordic Centre
//     show the venue in 3D (venue-view.ts). Enter (pay the fee) or skip it. Later
//     in a career a second shooter can be hired here; with two, you pick
//     who goes on the line for each match.
//  3. Match day itself (match.ts), then the results card with the purse.
//  4. Last of all, the Hoarfrost Championship (by invitation: the top
//     three shops in the points race). No points, just trophies. If you're
//     not invited, you watch it from the stand.
//  5. When the season is done, a review and "Start the next season".
//
// After each match the shooter who shot it grows (sim/growth.ts): the
// results card says when they level up or pick up a trait, and the
// "Your shooters" card (shooters.ts) shows their stars and traits.
//
// The career lives in state.ts, which the save system writes to the current slot.

import { buzz, play } from '../audio/sound';
import { SECOND_SHOOTER, SHOOTERS, getMatchType } from '../data/matches';
import { MONTHS, SEASON, SHOP, TROPHIES, type SeasonMatch } from '../data/season';
import { getSponsor } from '../data/sponsors';
import {
  hireShooter,
  hireSecondShooter,
  secondShooterOpen,
  yourShooters,
  bestShooterFor,
  bestAtLabel,
  medalsThisSeason,
  nextMatch,
  payEntry,
  purseFor,
  seasonOver,
  shopTimeLabel,
  skipMatch,
  startNextSeason,
  finishMatch,
  seasonStandings,
  costToBuy,
  sponsorPayFor,
  championshipField,
  invited,
  trophiesIn,
  type Career,
} from '../sim/career';
import { cleanSki, matchProblems, matchResult, startMatch, type MatchState } from '../sim/match';
import { formFor } from '../sim/form';
import { growCareer, type GrowthNews } from '../sim/growth';
import { growthNewsHtml, historyLine, yourShootersHtml } from './shooters';
import { banterAfterMatch, banterSeasonEnd, storyBeats } from '../sim/story';
import { banterHtml, beatsHtml } from './story';
import { proofKey } from '../sim/proof';
import { assembleRifle, buildProblems, dollars } from '../sim/rifle';
import { MEDAL_WORD, resultsHtml, showStage } from './match';
import { placingsTable, pointsTable } from './standings';
import { ordinal, pointsLabel, shopName, type Placing } from '../sim/rivals';
import { PLAYER_ID } from '../data/rivals';
import { recordDesignMatch } from '../sim/design';
import { matchShots, wearFromMatch, wornRifle } from '../sim/wear';
import { logMatch, medalLine, rifleFor } from '../sim/logbook';
import { askConfirm, escapeHtml } from './sheet';
import { getCareer, getLive, getWorkshop, loadDraft, setCareer, setLive, stampFor } from './state';
import { hasVenueView, mountVenueView } from './venue-view';
import { trophyListHtml } from './trophies';


/** A finished match whose results card hasn't been dismissed yet. */
let finished: Finished | null = null;

interface Finished {
  match: SeasonMatch;
  state: MatchState;
  purse: number;
  /** Levels and traits the shooter picked up at this match. */
  news: GrowthNews[];
}

/** "17 April", or "17 Apr" when short. */
export function dateLabel(m: SeasonMatch, short = false): string {
  const month = MONTHS[m.month - 1] ?? '';
  return `${m.day} ${short ? month.slice(0, 3) : month}`;
}

export function mountCalendar(root: HTMLElement): void {
  const holder = document.createElement('div');
  root.append(holder);
  render(holder);
}

function render(holder: HTMLElement): void {
  const career = getCareer();
  const upcoming = nextMatch(career);
  // A match in progress (kept in state.ts, so a save keeps it too).
  const live = getLive();
  if (finished) {
    showFinished(holder, finished);
  } else if (live && upcoming && live.matchId === upcoming.id) {
    playLive(holder, upcoming, live.state);
  } else if (!career.shooterId) {
    showHire(holder, career);
  } else if (seasonOver(career) || !upcoming) {
    showReview(holder, career);
  } else {
    showNext(holder, career, upcoming);
  }
}

/** "2nd of 5" for your shop at a match. */
function placeOf(placings: readonly Placing[]): string {
  const mine = placings.find((p) => p.builderId === PLAYER_ID);
  return mine ? `${ordinal(mine.place)} of ${placings.length}` : '';
}

/** The whole season as a list: date, match, type and your result. */
function seasonList(career: Career): string {
  const rows = SEASON.map((m, i) => {
    const result = career.results.find((r) => r.matchId === m.id);
    const status = result
      ? result.skipped
        ? `${escapeHtml(result.display) || 'Skipped'}${result.jobPay ? `, repair jobs ${dollars(result.jobPay)}` : ''}${result.royalties ? `, royalties ${dollars(result.royalties)}` : ''}`
        : `${placeOf(result.placings)}${result.medal ? `, ${MEDAL_WORD[result.medal].toLowerCase()}` : ''}${result.purse ? `, ${dollars(result.purse)}` : ''}${
            result.royalties ? `, royalties ${dollars(result.royalties)}` : ''
          }`
      : i === career.next
        ? 'Next'
        : '';
    return `<li class="season__row${i === career.next ? ' season__row--next' : ''}">
      <span class="mono small">${dateLabel(m, true)}</span>
      <span><strong>${m.name}</strong><br><span class="pencil small"><span class="type-chip">${getMatchType(m.type).name}</span> ${m.range}</span></span>
      <span class="small">${status}</span>
    </li>`;
  }).join('');
  return `<section class="card">
    <h2 class="card__heading">Grid Road Series, season ${career.season}</h2>
    <ol class="season">${rows}</ol>
  </section>`;
}

/** Radio buttons for picking a shooter. `name` groups them; `except` leaves one out. Shooters who've shot for you show their record. */
function shooterOptions(career: Career, selected: string | null, name = 'c-shooter', except: string | null = null): string {
  const list = SHOOTERS.filter((s) => s.id !== except);
  return list
    .map((s, i) => {
      const history = historyLine(career, s.id);
      return `<label class="call"><input type="radio" name="${name}" value="${s.id}" ${(selected ? s.id === selected : i === 0) ? 'checked' : ''}><span><strong>${s.name}</strong>, ${bestAtLabel(s)}<br><span class="pencil small">${s.line}</span>${history ? `<br><span class="small">${history}</span>` : ''}</span></label>`;
    })
    .join('');
}

/** Who shoots this match: a fact line with one shooter, a choice with two. */
function lineupHtml(career: Career, m: SeasonMatch): string {
  const team = yourShooters(career);
  if (team.length < 2) {
    const shooter = team[0];
    return `<dl class="facts"><div><dt>Shooter</dt><dd>${shooter?.name ?? '—'}${shooter?.bestAt === m.type ? ' (this is their match)' : ''}</dd></div></dl>`;
  }
  const pick = bestShooterFor(career, m.type);
  return `<fieldset class="field calls">
      <legend class="field__label">On the line</legend>
      ${team
        .map(
          (s) =>
            `<label class="call"><input type="radio" name="c-line" value="${s.id}" ${s.id === pick ? 'checked' : ''}><span><strong>${s.name}</strong>, ${bestAtLabel(s)}${s.bestAt === m.type ? ' <span class="paster">Their match</span>' : ''}</span></label>`,
        )
        .join('')}
    </fieldset>`;
}

/** The second shooter: how to unlock one, or who to hire. Empty once you have two. */
function secondShooterHtml(career: Career): string {
  if (career.secondShooterId || !career.shooterId) return '';
  const fee = dollars(SECOND_SHOOTER.signingFee);
  if (!secondShooterOpen(career)) {
    const medals = medalsThisSeason(career);
    return `<section class="card">
        <h2 class="card__heading">A second shooter</h2>
        <p class="pencil">Hire a second shooter from season ${SECOND_SHOOTER.fromSeason}, or sooner once you win ${SECOND_SHOOTER.medals} medals this season (${medals} so far). Then you pick who shoots each match.</p>
      </section>`;
  }
  const short = SECOND_SHOOTER.signingFee > career.money;
  return `<section class="card" id="c-second">
      <h2 class="card__heading">A second shooter</h2>
      <p class="pencil">Hire a second shooter for a ${fee} signing fee. Then you pick who goes on the line for each match, so the right one shoots it. Both stay on from season to season.</p>
      <fieldset class="field calls">
        <legend class="field__label">Second shooter</legend>
        ${shooterOptions(career, null, 'c-second-pick', career.shooterId)}
      </fieldset>
      ${short ? `<p class="small">The fee is ${fee} and there’s ${dollars(career.money)} in the bank.</p>` : ''}
      <p><button type="button" class="button" id="c-hire-second" ${short ? 'disabled' : ''}>Hire (${fee})</button></p>
    </section>`;
}

/** Step 1: pick the shooter who'll carry your rifles this season. */
function showHire(holder: HTMLElement, career: Career): void {
  holder.innerHTML = `
    <section class="card">
      <h2 class="card__heading">Hire your shooter</h2>
      <p class="pencil">Your shooter shoots every match this season. Each is best at one kind of match and fine at the rest. You can change at the start of each season, and hire a second shooter later on.</p>
      <fieldset class="field calls">
        <legend class="field__label">Shooter</legend>
        ${shooterOptions(career, career.shooterId)}
      </fieldset>
      <p><button type="button" class="button button--wide" id="c-hire">Hire</button></p>
    </section>
    ${seasonList(career)}`;
  holder.querySelector('#c-hire')?.addEventListener('click', () => {
    const picked = holder.querySelector<HTMLInputElement>('input[name=c-shooter]:checked')?.value;
    if (!picked) return;
    setCareer(hireShooter(getCareer(), picked));
    render(holder);
    holder.querySelector<HTMLElement>('.card__heading')?.focus();
  });
}

/** "a, b and c" */
function andList(items: readonly string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

/** The championship's invitation: who's in, and whether you are. Empty for other matches. */
function inviteHtml(career: Career, m: SeasonMatch): string {
  if (!m.invite) return '';
  const field = championshipField(career);
  const yourPlace = seasonStandings(career).find((row) => row.builderId === PLAYER_ID)?.place ?? 5;
  const names = andList(field.map((id) => (id === PLAYER_ID ? 'you' : shopName(id))));
  const trophies = andList(TROPHIES.map((t) => t.name.replace(/^The /, 'the ')));
  return invited(career)
    ? `<p><span class="paster">Invited</span></p>
       <p class="pencil">You finished ${ordinal(yourPlace)} in the Grid Road Series, so you’re in. The top ${m.invite} shops shoot it: ${names}. No points, just trophies: ${trophies} (see Help for what each is for).</p>`
    : `<p><span class="paster paster--alarm">Invitation only</span></p>
       <p class="pencil">Only the top ${m.invite} shops in the Series points race shoot it, and you finished ${ordinal(yourPlace)}. You’ll watch from the stand while ${names} shoot for the Hoarfrost Cup. Next season, finish in the top ${m.invite}.</p>`;
}

/** Why the rifle on the bench can't enter this match (empty if it can). */
function entryProblems(career: Career, m: SeasonMatch): string[] {
  const build = loadDraft();
  const { tier } = getWorkshop();
  const rifle = assembleRifle(build);
  const stamped = stampFor(proofKey(rifle)) !== null;
  const problems = [...buildProblems(build, tier, career.money, career.owned), ...matchProblems(m.type, rifle, stamped)];
  const unpaid = costToBuy(build, career.owned);
  // (When there isn't the money, buildProblems already says "Over budget".)
  if (unpaid > 0 && unpaid <= career.money) problems.unshift(`Some parts on the bench aren’t bought yet (${dollars(unpaid)}): tap “Buy them” on the Build screen.`);
  if (m.fee > career.money) problems.push(`The entry fee is ${dollars(m.fee)} and there’s ${dollars(career.money)} in the bank.`);
  return problems;
}

/** Step 2: the next match, and enter or skip. */
function showNext(holder: HTMLElement, career: Career, m: SeasonMatch): void {
  const type = getMatchType(m.type);
  // Not invited to the championship: nothing to fix, just watch it.
  const watching = !invited(career);
  const problems = watching ? [] : entryProblems(career, m);
  const rifle = assembleRifle(loadDraft());
  const sponsor = getSponsor(career.sponsorId);
  // Sat out the last match? The winner has a word about it.
  const last = career.results[career.results.length - 1];
  const lastName = SEASON.find((x) => x.id === last?.matchId)?.name ?? 'the last match';
  const skippedWord = last?.skipped ? banterHtml(banterAfterMatch(last.placings, `s${career.season}-${last.matchId}`), `After ${lastName}`) : '';
  holder.innerHTML = `
    ${skippedWord ? `<section class="card">${skippedWord}</section>` : ''}
    <section class="card">
      <p class="small mono">Next match · ${dateLabel(m)}</p>
      <h2 class="card__heading" tabindex="-1">${m.name}</h2>
      <p class="pencil">${type.name} at ${m.range}. ${type.blurb}</p>
      ${hasVenueView(m.range) ? '<div class="venue-view" id="c-venue"></div>' : ''}
      ${inviteHtml(career, m)}
      ${
        watching
          ? `<p class="pencil small">The shop takes repair jobs at the counter while you watch: ${dollars(SHOP.repairPay)}.</p>
             <p class="button-row"><button type="button" class="button" id="c-skip">Watch from the stand</button></p>
    </section>
    ${yourShootersHtml(career)}
    ${seasonList(career)}`
          : `
      <dl class="facts">
        <div><dt>Entry fee</dt><dd class="mono">${dollars(m.fee)}</dd></div>
        <div><dt>Gold pays</dt><dd class="mono">${dollars(purseFor(m, 'gold'))}</dd></div>
        <div><dt>Silver pays</dt><dd class="mono">${dollars(purseFor(m, 'silver'))}</dd></div>
        <div><dt>Bronze pays</dt><dd class="mono">${dollars(purseFor(m, 'bronze'))}</dd></div>
        <div><dt>Sponsor pays</dt><dd>${sponsor ? `<span class="mono">${dollars(sponsorPayFor(career, null))}</span> (<span class="mono">${dollars(sponsorPayFor(career, 'gold'))}</span> with a medal)` : 'No sponsor (<a href="#shop">sign one</a>)'}</dd></div>
        <div><dt>Shop time left</dt><dd>${shopTimeLabel(career.shopHours)}</dd></div>
        <div><dt>Bank</dt><dd class="mono">${dollars(career.money)}</dd></div>
      </dl>
      ${lineupHtml(career, m)}
      <p class="pencil small">Rifle on the bench: ${rifle.layout.name}, ${rifle.bore.name}, ${rifle.weightKg} kg.</p>
      ${
        problems.length
          ? `<p><span class="paster paster--alarm">Can’t enter yet</span></p>
             <ul class="problems">${problems.map((p) => `<li>${p}</li>`).join('')}</ul>
             <p class="small"><a href="#build">Change the build</a> · <a href="#range">Go to the range</a></p>`
          : `<p class="pencil">Shop time left over is lost on match day, so finish testing first.</p>`
      }
      <p class="button-row">
        <button type="button" class="button" id="c-enter" ${problems.length ? 'disabled' : ''}>Enter (${dollars(m.fee)})</button>
        <button type="button" class="button button--quiet" id="c-skip">Skip it (repair jobs, +${dollars(SHOP.repairPay)})</button>
      </p>
      <p class="pencil small">Skipping scores no points, and one fewer customer comes in for an order afterwards, but the shop takes repair jobs at the counter instead, so the bank never runs dry for good. A medal brings one more customer, the best-paying going.</p>
    </section>
    ${secondShooterHtml(career)}
    ${yourShootersHtml(career)}
    ${seasonList(career)}`
      }`;

  const venue = holder.querySelector<HTMLElement>('#c-venue');
  if (venue) mountVenueView(venue, m.range, loadDraft());

  holder.querySelector('#c-enter')?.addEventListener('click', () => {
    const paid = payEntry(getCareer());
    if (!paid || !paid.shooterId) return;
    // With two shooters, whoever is picked under "On the line"; otherwise your shooter.
    const picked = holder.querySelector<HTMLInputElement>('input[name=c-line]:checked')?.value;
    const shooterId = picked && yourShooters(paid).some((s) => s.id === picked) ? picked : paid.shooterId;
    setCareer(paid);
    // The shooter brings their levels and traits to the line.
    const form = formFor(paid.growth, shooterId, m.type);
    // The rifle as it really shoots: a worn barrel costs accuracy (sim/wear.ts).
    const state = startMatch(m.type, wornRifle(assembleRifle(loadDraft()), paid), shooterId, `s${paid.season}-${m.id}-${Date.now()}`, form);
    setLive({ matchId: m.id, state });
    playLive(holder, m, state);
  });
  holder.querySelector('#c-hire-second')?.addEventListener('click', () => {
    const picked = holder.querySelector<HTMLInputElement>('input[name=c-second-pick]:checked')?.value;
    const hired = picked ? hireSecondShooter(getCareer(), picked) : null;
    if (!hired) return;
    setCareer(hired);
    render(holder);
    holder.querySelector<HTMLElement>('.card__heading')?.focus();
  });
  holder.querySelector('#c-skip')?.addEventListener('click', () => {
    const skip = (): void => {
      setCareer(skipMatch(getCareer()));
      render(holder);
      holder.querySelector<HTMLElement>('.card__heading')?.focus();
    };
    if (watching || !m.askToSkip) {
      skip();
      return;
    }
    void askConfirm({
      title: `Skip ${m.name}?`,
      text: `Gold pays ${dollars(purseFor(m, 'gold'))} here, and a skipped match scores no points. The shop takes ${dollars(SHOP.repairPay)} of repair jobs instead.`,
      yes: 'Skip it',
      no: 'Keep it',
    }).then((yes) => {
      if (yes) skip();
    });
  });
}

/** Step 3: match day, stage by stage. */
function playLive(holder: HTMLElement, m: SeasonMatch, state: MatchState): void {
  showStage(holder, state, {
    venue: m.range,
    onStage(next) {
      setLive({ matchId: m.id, state: next });
    },
    onFinished(done) {
      const { tier, money } = getWorkshop();
      const result = matchResult(done, tier, money);
      const purse = purseFor(m, result.medal);
      // Pay out and place everyone, then the shooter grows from the match.
      // (At the championship, trophies too: who shot it, and whether the ski stage was clean.)
      const before = getCareer();
      const paid = finishMatch(before, { medal: result.medal, display: result.display, total: result.total }, done.shooterId, cleanSki(done));
      const won = paid.trophies.slice(before.trophies.length).map((t) => t.id);
      const grown = growCareer(paid, done, result.medal);
      // Your own designs on the match rifle add the match to their record,
      // and every shot of the match wears the barrel.
      const worn = wearFromMatch(recordDesignMatch(grown.career, loadDraft(), result.medal), done.rifle, done.typeId);
      // ...and the match goes in the rifle's logbook (its first match starts one).
      setCareer(
        logMatch(worn, done.rifle.build, { matchId: m.id, medal: result.medal, display: result.display, shooterId: done.shooterId, shots: matchShots(done.typeId), trophies: won }),
      );
      setLive(null);
      finished = { match: m, state: done, purse, news: grown.news };
      render(holder);
    },
  });
}

/** The results card, with the purse and the way back to the calendar. */
function showFinished(holder: HTMLElement, f: Finished): void {
  const career = getCareer();
  const following = nextMatch(career);
  const record = career.results.find((r) => r.matchId === f.match.id);
  const mine = record?.placings.find((p) => p.builderId === PLAYER_ID);
  // The championship scores no points: it hands out trophies instead.
  const won = f.match.invite ? trophiesIn(career, career.season) : [];
  const race = record && mine
    ? f.match.invite
      ? `<p class="report__purse"><strong>${ordinal(mine.place)} of ${record.placings.length}</strong> at the championship</p>
         ${won.length ? `<p class="report__headline">${won.some((t) => t.id === 'cup') ? 'Champions! Gord’s voice cracks on the PA.' : 'Silverware for the shop.'}</p>${trophyListHtml(won)}` : ''}
         ${placingsTable(record.placings, 'Finishing order')}`
      : `<p class="report__purse"><strong>${ordinal(mine.place)} of ${record.placings.length}</strong> · +${pointsLabel(mine.points)} in the builders’ race</p>
         ${placingsTable(record.placings, 'Finishing order')}`
    : '';
  const sponsorLine = `${record?.sponsorPay ? ` · ${getSponsor(career.sponsorId)?.name ?? 'Sponsor'}: ${dollars(record.sponsorPay)}` : ''}${
    record?.royalties ? ` · royalties from your parts line: ${dollars(record.royalties)}` : ''
  }`;
  // Your shooter's words at a big moment, and a rival's word in the pits.
  const pits = record ? banterHtml(banterAfterMatch(record.placings, `s${career.season}-${f.match.id}`)) : '';
  // The match went in the rifle's logbook.
  const book = rifleFor(career, f.state.rifle.build);
  const logLine = book ? `<p class="small pencil">Written in ${escapeHtml(book.name)}’s logbook: ${book.matches} ${book.matches === 1 ? 'match' : 'matches'}, ${medalLine(book)}.</p>` : '';
  const extra = `${growthNewsHtml(f.news)}${beatsHtml(storyBeats(f.news))}${race}${pits}<p class="report__purse"><strong>${f.purse ? `Purse: ${dollars(f.purse)}` : 'No purse this time'}</strong>${sponsorLine} · bank ${dollars(career.money)}${
    following ? ` · ${shopTimeLabel(career.shopHours)} in the shop before ${following.name}` : ''
  }</p>`;
  const withLog = extra + logLine;
  // The PA chime, and the crowd for a medal.
  play('chime');
  if (record?.medal) {
    play('crowd', 0.8);
    buzz(record.medal === 'gold' ? [30, 50, 30, 50, 60] : 40);
  }
  holder.innerHTML = resultsHtml(f.state, f.match.name, withLog, `<button type="button" class="button" id="c-back">Back to the calendar</button>`);
  holder.querySelector('#c-back')?.addEventListener('click', () => {
    finished = null;
    render(holder);
    holder.querySelector<HTMLElement>('.card__heading')?.focus();
  });
}

/** How the championship went, for the season review: who won, and your trophies. */
function championshipLine(career: Career): string {
  const result = career.results.find((r) => SEASON.find((m) => m.id === r.matchId)?.invite);
  if (!result) return '';
  const champ = SEASON.find((m) => m.id === result.matchId);
  const winner = result.placings[0];
  const yours = trophiesIn(career, career.season);
  const who = winner ? (winner.builderId === PLAYER_ID ? 'you' : shopName(winner.builderId)) : 'nobody';
  return `<p class="pencil">${champ?.name ?? 'The championship'}: won by ${who}.${yours.length ? ' Your trophies this season:' : ''}</p>${trophyListHtml(yours)}`;
}

/** Step 4: the season is over. Medals, money, and on to the next one. */
function showReview(holder: HTMLElement, career: Career): void {
  const entered = career.results.filter((r) => !r.skipped);
  const count = (medal: 'gold' | 'silver' | 'bronze'): number => career.results.filter((r) => r.medal === medal).length;
  const won = career.results.reduce((a, r) => a + r.purse, 0);
  const sponsored = career.results.reduce((a, r) => a + r.sponsorPay, 0);
  const fees = career.results.reduce((a, r) => a + r.fee, 0);
  const jobs = career.results.reduce((a, r) => a + (r.jobPay ?? 0), 0);
  const royalties = career.results.reduce((a, r) => a + (r.royalties ?? 0), 0);
  const winner = seasonStandings(career)[0];
  const winnerLine = winner
    ? winner.builderId === PLAYER_ID
      ? '<p class="report__headline">Builder of the Year: you! Gord’s already ordering the plaque.</p>'
      : `<p class="report__headline">Builder of the Year: ${shopName(winner.builderId)}, with ${pointsLabel(winner.points)}.</p>`
    : '';
  holder.innerHTML = `
    <section class="card">
      <h2 class="card__heading" tabindex="-1">Season ${career.season} is over</h2>
      ${winnerLine}
      ${championshipLine(career)}
      ${banterHtml(banterSeasonEnd(seasonStandings(career), `s${career.season}-end`), 'At the season dinner')}
      <p class="pencil">Entered ${entered.length} of ${SEASON.length} matches: ${count('gold')} gold, ${count('silver')} silver, ${count('bronze')} bronze.</p>
      ${pointsTable(career)}
      <dl class="facts">
        <div><dt>Purses won</dt><dd class="mono">${dollars(won)}</dd></div>
        ${sponsored ? `<div><dt>Sponsor paid</dt><dd class="mono">${dollars(sponsored)}</dd></div>` : ''}
        ${jobs ? `<div><dt>Repair jobs</dt><dd class="mono">${dollars(jobs)}</dd></div>` : ''}
        ${royalties ? `<div><dt>Royalties</dt><dd class="mono">${dollars(royalties)}</dd></div>` : ''}
        <div><dt>Entry fees</dt><dd class="mono">${dollars(fees)}</dd></div>
        <div><dt>Bank</dt><dd class="mono">${dollars(career.money)}</dd></div>
      </dl>
      <fieldset class="field calls">
        <legend class="field__label">${career.secondShooterId ? 'First shooter for next season' : 'Shooter for next season'}</legend>
        ${shooterOptions(career, career.shooterId)}
      </fieldset>
      ${
        career.secondShooterId
          ? `<p class="pencil small">${SHOOTERS.find((s) => s.id === career.secondShooterId)?.name ?? 'Your second shooter'} stays on as your second shooter. Pick them above to swap the two.</p>`
          : ''
      }
      <p><button type="button" class="button button--wide" id="c-new">Start season ${career.season + 1}</button></p>
    </section>
    ${yourShootersHtml(career)}
    ${seasonList(career)}`;
  holder.querySelector('#c-new')?.addEventListener('click', () => {
    const picked = holder.querySelector<HTMLInputElement>('input[name=c-shooter]:checked')?.value ?? career.shooterId ?? 'jo';
    setCareer(hireShooter(startNextSeason(getCareer()), picked));
    render(holder);
    holder.querySelector<HTMLElement>('.card__heading')?.focus();
  });
}
