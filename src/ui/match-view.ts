// Match day in 3D, for the match screen (match.ts).
//
// Like the rifle views (rifle-view.ts), the 3D only loads when it's used:
// with Lite mode on, or on a phone that can't draw 3D, nothing loads and
// the slot stays hidden. The paper card or row of plates under it, and the
// range officer's words, always show, so nothing depends on the 3D.
//
// One 3D view lasts the whole match: each new stage moves the same view
// into the new screen, so the phone isn't starting a fresh 3D canvas for
// every stage.

import type { PlateShape, Posture } from '../data/matches';
import { SHOOTERS } from '../data/matches';
import { WINTER_VENUE } from '../data/season';
import { clubFor } from '../data/clubs';
import type { MatchState } from '../sim/match';
import type { Build } from '../sim/rifle';
import type { MatchScene, RangeCall, ShotView, StageView } from '../three/match-scene';
import { canUse3d, isLite } from './settings';

export type { RangeCall, ShotView, StageView };

/** What the match screen can ask of the 3D. Every call is safe when there's no 3D. */
export interface MatchView {
  /** True when the 3D is in use (Lite mode off, and the phone can draw it). */
  shown: boolean;
  /** The flags follow a new wind (it drops for a lull). */
  wind(kmh: number): void;
  fire(index: number, shot: ShotView): void;
  settle(shots: readonly ShotView[]): void;
  call(kind: RangeCall): void;
  cheer(): void;
}

const NONE: MatchView = { shown: false, wind: () => undefined, fire: () => undefined, settle: () => undefined, call: () => undefined, cheer: () => undefined };

const POSTURE: Record<Posture, string> = { bench: 'at the shooting bench', prone: 'lying prone on a mat', standing: 'standing' };
const SHAPES: Record<PlateShape, string> = { circle: 'circle', square: 'square', diamond: 'diamond' };

/** Words for the 3D picture, for screen readers. */
export function describeStage(view: StageView, shooterName: string, range?: string): string {
  const targets =
    view.scoring === 'rings'
      ? `a paper card at ${view.distanceM} m, shown close up in the spotting scope`
      : `${view.shots} ${SHAPES[view.plateShape]} steel plates at ${view.distanceM} m, shown close up in the spotting scope`;
  return `Match day in 3D: ${shooterName} ${POSTURE[view.posture]} on the firing line, ${targets}. Wind ${Math.round(view.windKmh)} km/h on the flags. Marg the range officer stands behind the line and the crowd watches from behind the rope.${
    range && range !== WINTER_VENUE ? ` ${clubFor(range).range}: ${clubFor(range).describe}.` : ''
  }`;
}

interface Live {
  seed: string;
  host: HTMLElement;
  scene: MatchScene | null;
  view: StageView;
  /** Shots fired this stage so far, so a view that loads late can catch up. */
  shots: ShotView[];
}

let live: Live | null = null;

/**
 * Puts the 3D view in `slot` for this stage. Reuses the match's view if it
 * is still going; otherwise loads a new one in the background.
 */
export function mountMatchView(slot: HTMLElement, state: MatchState, view: StageView, venue?: string): MatchView {
  const build: Build = state.rifle.build;
  if (isLite() || !canUse3d()) {
    slot.hidden = true;
    return NONE;
  }
  const name = SHOOTERS.find((s) => s.id === state.shooterId)?.name.split(' ')[0] ?? 'Your shooter';
  slot.hidden = false;

  let entry = live;
  if (entry && entry.seed === state.seed && entry.scene?.alive()) {
    // Same match, next stage: move the view across and set up the stage.
    slot.append(entry.host);
    entry.view = view;
    entry.shots = [];
    entry.scene.setStage(view);
  } else {
    const host = document.createElement('div');
    host.className = 'stage stage--match';
    host.setAttribute('role', 'img');
    slot.append(host);
    const fresh: Live = { seed: state.seed, host, scene: null, view, shots: [] };
    entry = fresh;
    live = fresh;
    // A theme switch repaints the rifle, while this match's view is up.
    const onTheme = (): void => {
      if (!host.isConnected || live !== fresh) {
        document.removeEventListener('ppw:theme', onTheme);
        return;
      }
      fresh.scene?.setRifle(build);
    };
    document.addEventListener('ppw:theme', onTheme);
    // The Snowfence Nordic Centre has its own snowy scenery; the summer
    // clubs share the range, each with its own landmarks (src/data/clubs.ts).
    const winter = venue === WINTER_VENUE;
    const club = clubFor(venue).id;
    Promise.all([import('../three/match-scene'), winter ? import('../three/winter-scene') : null])
      .then(([mod, snow]) => {
        if (live !== fresh || !host.isConnected) return; // moved on while it loaded
        const place = snow ? { backdrop: snow.addWinterBackdrop, winter: true } : mod.clubVenue(club);
        fresh.scene = mod.mountMatchScene(host, build, fresh.view, place, state.shooterId);
        if (fresh.shots.length) fresh.scene.settle(fresh.shots);
      })
      .catch(() => {
        // No 3D after all: the card or plates below still tell the story.
        host.remove();
        slot.hidden = true;
        if (live === fresh) live = null;
      });
  }
  entry.host.setAttribute('aria-label', describeStage(view, name, venue));

  const current = entry;
  return {
    shown: true,
    wind: (kmh) => current.scene?.setWind(kmh),
    fire(index, shot) {
      current.shots.push(shot);
      current.scene?.fire(index, shot);
    },
    settle(shots) {
      current.shots = [...shots];
      current.scene?.settle(shots);
    },
    call: (kind) => current.scene?.call(kind),
    cheer: () => current.scene?.cheer(),
  };
}
