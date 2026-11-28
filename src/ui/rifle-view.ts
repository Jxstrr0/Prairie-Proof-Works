// Shows the rifle either in 3D or as the flat drawing.
//
// The flat drawing goes in straight away. Unless Lite mode is on (or the
// phone can't draw 3D), the 3D code then loads in the background (it's a
// separate download, so Lite mode never fetches it) and takes over the
// same box. If anything goes wrong loading it, the flat drawing stays.
//
//   'turntable': the Build screen's slowly turning rifle.
//   'range':     the Range screen's rifle on the bench, targets downrange.

import type { Build } from '../sim/rifle';
import { describeBuild, drawRifle } from './rifle-drawing';
import { canUse3d, isLite } from './settings';

export type ViewKind = 'turntable' | 'range';

export interface RifleView {
  show(build: Build): void;
}

function label(kind: ViewKind, build: Build): string {
  return kind === 'turntable'
    ? `${describeBuild(build)} Drag sideways or use the arrow keys to turn it.`
    : `The range: ${describeBuild(build).replace(/^Side view of a/, 'a').replace(/\.$/, '')} on the shooting bench, paper targets at 50 m and steel plates beyond.`;
}

export function mountRifleView(container: HTMLElement, first: Build, kind: ViewKind): RifleView {
  let build = first;
  let view3d: { show(build: Build): void } | null = null;
  let host: HTMLElement | null = null;

  const flat = (): void => {
    container.innerHTML = drawRifle(build);
  };
  flat();

  if (!isLite() && canUse3d()) {
    const load = kind === 'turntable' ? import('../three/turntable') : import('../three/range-scene');
    load
      .then((mod) => {
        if (!container.isConnected) return; // the screen changed while it loaded
        host = document.createElement('div');
        host.className = kind === 'turntable' ? 'stage stage--turntable' : 'stage stage--range';
        host.setAttribute('role', 'img');
        host.setAttribute('aria-label', label(kind, build));
        if (kind === 'turntable') host.tabIndex = 0;
        container.replaceChildren(host);
        view3d = 'mountTurntable' in mod ? mod.mountTurntable(host, build) : mod.mountRangeScene(host, build);
      })
      .catch(() => {
        // No 3D after all (an old phone, or the download failed): keep the drawing.
        view3d = null;
        flat();
      });
  }

  // A theme switch changes the rifle's colours: repaint while this view is on screen.
  const onTheme = (): void => {
    if (!container.isConnected) {
      document.removeEventListener('ppw:theme', onTheme);
      return;
    }
    view3d?.show(build);
  };
  document.addEventListener('ppw:theme', onTheme);

  return {
    show: (next: Build) => {
      // Same rifle as before (the Range screen asks after every test): nothing to redraw.
      if (JSON.stringify(next) === JSON.stringify(build)) return;
      build = next;
      if (view3d && host) {
        host.setAttribute('aria-label', label(kind, build));
        view3d.show(build);
      } else {
        flat();
      }
    },
  };
}
