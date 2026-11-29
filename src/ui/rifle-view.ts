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
import { escapeHtml, openDialog } from './sheet';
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

/**
 * The "Look closer" button on the turntable: opens the rifle full size in a
 * photo studio, to turn and zoom right in on (src/three/inspect.ts).
 */
function closerButton(current: () => Build): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button--quiet stage-closer';
  button.textContent = 'Look closer';
  button.addEventListener('click', () => {
    const build = current();
    const dialog = openDialog(
      'sheet--inspect',
      `<div class="sheet__top">
        <h2 class="card__heading">Your rifle up close</h2>
        <button type="button" class="button button--quiet" id="inspect-done">Done</button>
      </div>
      <div class="inspect-stage" id="inspect-stage" tabindex="0" role="img"
        aria-label="${escapeHtml(describeBuild(build))} In a photo studio, to turn and zoom."></div>
      <p class="inspect-help">Drag to turn it. Pinch to zoom in where you point, and slide it with two fingers. Arrow keys turn it; + and − zoom.</p>`,
      'Your rifle up close',
    );
    dialog.querySelector('#inspect-done')?.addEventListener('click', () => dialog.close());
    const box = dialog.querySelector<HTMLElement>('#inspect-stage')!;
    import('../three/inspect')
      .then((mod) => {
        if (!dialog.open) return;
        const view = mod.mountInspect(box, build);
        dialog.addEventListener('close', () => view.dispose());
      })
      .catch(() => {
        box.textContent = 'The close-up view could not load. Try again with a signal.';
      });
  });
  return button;
}

/**
 * The "X-ray" button on the turntable: the rifle as a glowing outline with
 * its parts inside in colour, each one labelled and tappable
 * (src/ui/xray-sheet.ts, src/three/xray.ts).
 */
function xrayButton(current: () => Build): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'button button--quiet stage-xray';
  button.textContent = 'X-ray';
  button.addEventListener('click', () => {
    const build = current();
    import('./xray-sheet')
      .then((mod) => mod.openXray(build))
      .catch(() => {
        button.textContent = 'X-ray (no signal)';
      });
  });
  return button;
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
        if (kind === 'turntable') container.append(xrayButton(() => build), closerButton(() => build));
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
