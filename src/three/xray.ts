// The X-ray view (the button on the Build screen's turntable): the rifle
// full size on a plum screen, its outside a glowing outline and its parts
// inside drawn solid (xray-model.ts). Labels stand off the rifle on thin
// lines; tap a label or a part to light it up and read what's fitted.
//
// Drag to turn it, pinch to zoom where you point, two fingers to slide it.
// Arrow keys turn it, + and - zoom. Like "Look closer", it only draws when
// something moves.

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { SlotId } from '../data';
import type { Build } from '../sim/rifle';
import { loadKit, RIFLE_PARTS, type Kit } from './kit';
import { createStage, reducedMotion } from './stage';
import { buildXrayModel, DEFAULT_XRAY_LOOK, type XrayLook, type XrayModel } from './xray-model';

export interface Xray {
  /** Lights up a slot (or none), as if it had been tapped. */
  select(slot: SlotId | null): void;
  dispose(): void;
}

export interface XrayOptions {
  /** The labels' text for each slot. */
  labels: Record<SlotId, string>;
  /** Called when a tap picks a slot (or empty space: null). */
  onPick(slot: SlotId | null): void;
}

/** Labels that sit above the rifle's line on screen; the rest hang below. */
const ABOVE = new Set<SlotId>(['muzzle', 'barrel', 'sights', 'action', 'finish']);

/** Reads the x-ray's colours from the theme's CSS variables. */
function readLook(): XrayLook {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  const d = DEFAULT_XRAY_LOOK;
  return {
    ghostMetal: v('--xray-ghost-metal', d.ghostMetal),
    ghostWood: v('--xray-ghost-wood', d.ghostWood),
    hi: v('--hi', d.hi),
    slots: {
      barrel: v('--xray-barrel', d.slots.barrel),
      action: v('--xray-action', d.slots.action),
      trigger: v('--xray-trigger', d.slots.trigger),
      stock: v('--xray-ghost-wood', d.slots.stock),
      bedding: v('--xray-bedding', d.slots.bedding),
      sights: v('--xray-sights', d.slots.sights),
      muzzle: v('--xray-muzzle', d.slots.muzzle),
      finish: v('--xray-ghost-metal', d.slots.finish),
      support: v('--xray-support', d.slots.support),
    },
  };
}

/** The screen behind the rifle: a plum glow with a faint grid, drawn at the box's own shape so the squares stay square. */
function backdrop(aspect: number): THREE.Texture | null {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string): string => css.getPropertyValue(name).trim() || fallback;
  const canvas = document.createElement('canvas');
  canvas.height = 512;
  canvas.width = Math.round(512 * aspect);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const { width: w, height: h } = canvas;
  const g = ctx.createRadialGradient(w / 2, h * 0.48, 0, w / 2, h * 0.48, Math.max(w, h) * 0.7);
  g.addColorStop(0, v('--xray-glow', '#3a1d48'));
  g.addColorStop(1, v('--xray-bg', '#140a19'));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = v('--xray-grid', '#ffffff14');
  ctx.lineWidth = 1;
  const step = h / 14;
  ctx.beginPath();
  for (let x = (w / 2) % step; x < w; x += step) {
    ctx.moveTo(Math.round(x) + 0.5, 0);
    ctx.lineTo(Math.round(x) + 0.5, h);
  }
  for (let y = (h / 2) % step; y < h; y += step) {
    ctx.moveTo(0, Math.round(y) + 0.5);
    ctx.lineTo(w, Math.round(y) + 0.5);
  }
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountXray(container: HTMLElement, build: Build, options: XrayOptions): Xray {
  const aspect = Math.max(0.5, Math.min(2.4, container.clientWidth / Math.max(1, container.clientHeight)));
  const stage = createStage(container, { aspect, fov: 30, alpha: false });
  const { scene, camera, canvas } = stage;
  const sky = backdrop(aspect);
  if (sky) scene.background = sky;
  scene.add(new THREE.HemisphereLight(0xfff3df, 0x2d1638, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 0.9);
  key.position.set(0.5, 2, 1.5);
  scene.add(key);

  // ---- The labels: buttons on top of the picture, with lines to the parts ----
  const layer = document.createElement('div');
  layer.className = 'xray-layer';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.classList.add('xray-lines');
  svg.setAttribute('aria-hidden', 'true');
  layer.append(svg);
  container.append(layer);
  const tags = new Map<SlotId, { tag: HTMLButtonElement; line: SVGLineElement; dot: SVGCircleElement }>();

  const look = readLook();
  let model: XrayModel | null = null;
  let picked: SlotId | null = null;

  const makeTags = (): void => {
    for (const { tag, line, dot } of tags.values()) {
      tag.remove();
      line.remove();
      dot.remove();
    }
    tags.clear();
    if (!model) return;
    for (const slot of Object.keys(model.anchors) as SlotId[]) {
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'xray-tag';
      tag.textContent = options.labels[slot];
      // The chips under the picture are the way in for keyboards and screen readers; these are for fingers.
      tag.tabIndex = -1;
      tag.setAttribute('aria-hidden', 'true');
      tag.addEventListener('click', () => options.onPick(slot));
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '3.5');
      svg.append(line, dot);
      layer.append(tag);
      tags.set(slot, { tag, line, dot });
    }
  };

  /** Puts each label beside its part, spread along the rifle so none overlap. */
  const placeTags = (): void => {
    if (!model) return;
    const w = container.clientWidth;
    const h = container.clientHeight;
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    model.root.updateMatrixWorld(true);
    const toScreen = (local: THREE.Vector3): { x: number; y: number; ok: boolean } => {
      const p = model!.inner.localToWorld(local.clone()).project(camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h, ok: p.z > -1 && p.z < 1 };
    };
    // The rifle's line on screen, and "up" from it.
    const butt = toScreen(model.ends[0]);
    const muzzle = toScreen(model.ends[1]);
    let dx = muzzle.x - butt.x;
    let dy = muzzle.y - butt.y;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    let nx = dy;
    let ny = -dx;
    if (ny > 0) {
      nx = -nx;
      ny = -ny;
    }
    interface Item {
      slot: SlotId;
      ax: number;
      ay: number;
      cx: number;
      cy: number;
      w: number;
      h: number;
      side: number;
      shown: boolean;
    }
    const items: Item[] = [];
    for (const [slot, anchor] of Object.entries(model.anchors) as [SlotId, THREE.Vector3][]) {
      const t = tags.get(slot);
      if (!t) continue;
      const s = toScreen(anchor);
      const shown = s.ok && s.x > -20 && s.x < w + 20 && s.y > -20 && s.y < h + 20;
      const tw = t.tag.offsetWidth || 60;
      const th = t.tag.offsetHeight || 28;
      const side = ABOVE.has(slot) ? 1 : -1;
      const off = 30 + (Math.abs(nx) * tw + Math.abs(ny) * th) / 2;
      items.push({ slot, ax: s.x, ay: s.y, cx: s.x + nx * side * off, cy: s.y + ny * side * off, w: tw, h: th, side, shown });
    }
    // Push overlapping labels apart along the rifle's line, a few rounds.
    const live = items.filter((i) => i.shown);
    for (let round = 0; round < 40; round++) {
      let moved = false;
      for (let i = 0; i < live.length; i++) {
        for (let j = i + 1; j < live.length; j++) {
          const a = live[i]!;
          const b = live[j]!;
          const ox = (a.w + b.w) / 2 + 6 - Math.abs(a.cx - b.cx);
          const oy = (a.h + b.h) / 2 + 4 - Math.abs(a.cy - b.cy);
          if (ox <= 0 || oy <= 0) continue;
          // Which way along the line does b sit from a?
          const along = (b.cx - a.cx) * dx + (b.cy - a.cy) * dy;
          const dir = along === 0 ? (i < j ? 1 : -1) : Math.sign(along);
          // Slide each half the overlap, measured along the line.
          const need = Math.min(ox / Math.max(0.3, Math.abs(dx)), oy / Math.max(0.3, Math.abs(dy))) / 2 + 0.5;
          a.cx -= dx * dir * need;
          a.cy -= dy * dir * need;
          b.cx += dx * dir * need;
          b.cy += dy * dir * need;
          moved = true;
        }
      }
      // Keep every label inside the picture.
      for (const it of live) {
        it.cx = Math.min(w - it.w / 2 - 4, Math.max(it.w / 2 + 4, it.cx));
        it.cy = Math.min(h - it.h / 2 - 4, Math.max(it.h / 2 + 4, it.cy));
      }
      if (!moved) break;
    }
    for (const it of items) {
      const { tag, line, dot } = tags.get(it.slot)!;
      tag.hidden = !it.shown;
      line.style.display = it.shown ? '' : 'none';
      dot.style.display = it.shown ? '' : 'none';
      if (!it.shown) continue;
      tag.style.transform = `translate(${Math.round(it.cx - it.w / 2)}px, ${Math.round(it.cy - it.h / 2)}px)`;
      tag.classList.toggle('xray-tag--on', it.slot === picked);
      // The line runs from the part to the nearest edge of its label.
      const ex = Math.min(it.cx + it.w / 2, Math.max(it.cx - it.w / 2, it.ax));
      const ey = Math.min(it.cy + it.h / 2, Math.max(it.cy - it.h / 2, it.ay));
      line.setAttribute('x1', it.ax.toFixed(1));
      line.setAttribute('y1', it.ay.toFixed(1));
      line.setAttribute('x2', ex.toFixed(1));
      line.setAttribute('y2', ey.toFixed(1));
      dot.setAttribute('cx', it.ax.toFixed(1));
      dot.setAttribute('cy', it.ay.toFixed(1));
      const on = it.slot === picked || (picked === 'finish' && ['action', 'barrel', 'muzzle'].includes(it.slot));
      line.classList.toggle('on', on);
      dot.classList.toggle('on', on);
    }
  };

  stage.setDraw(() => {
    stage.renderer.render(scene, camera);
    placeTags();
  });

  // ---- Camera ----
  const still = reducedMotion();
  camera.position.set(0.1, 0.2, 1.4);
  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = !still;
  controls.dampingFactor = 0.12;
  controls.minDistance = 0.08;
  controls.maxDistance = 4;
  controls.zoomToCursor = true;
  controls.update();

  let running = false;
  const frame = (): void => {
    if (!stage.alive()) {
      running = false;
      return;
    }
    const moving = controls.update();
    stage.render();
    if (moving) requestAnimationFrame(frame);
    else running = false;
  };
  const wake = (): void => {
    if (running) return;
    running = true;
    requestAnimationFrame(frame);
  };
  controls.addEventListener('change', wake);

  const onKey = (e: KeyboardEvent): void => {
    const offset = camera.position.clone().sub(controls.target);
    if (e.key === 'ArrowLeft') offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.2);
    else if (e.key === 'ArrowRight') offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.2);
    else if (e.key === '+' || e.key === '=') offset.multiplyScalar(0.85);
    else if (e.key === '-' || e.key === '_') offset.multiplyScalar(1 / 0.85);
    else return;
    e.preventDefault();
    const len = Math.min(controls.maxDistance, Math.max(controls.minDistance, offset.length()));
    camera.position.copy(controls.target).add(offset.setLength(len));
    controls.update();
    wake();
  };
  container.addEventListener('keydown', onKey);

  // ---- Taps: a short press that doesn't drag picks what's under the finger ----
  const ray = new THREE.Raycaster();
  let down: { x: number; y: number; t: number } | null = null;
  const onDown = (e: PointerEvent): void => {
    down = e.isPrimary ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
  };
  const onUp = (e: PointerEvent): void => {
    if (!down || !model || !e.isPrimary) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
    const quick = performance.now() - down.t < 600;
    down = null;
    if (moved > 8 || !quick) return;
    const box = canvas.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - box.left) / box.width) * 2 - 1, -((e.clientY - box.top) / box.height) * 2 + 1), camera);
    const hits = ray.intersectObjects(model.pickable, false);
    // The parts inside win over the outline in front of them: that's what the x-ray is for.
    const hit = hits.find((h) => h.object.userData.solid) ?? hits[0];
    options.onPick((hit?.object.userData.slot as SlotId | undefined) ?? null);
  };
  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointerup', onUp);

  // ---- The rifle ----
  let first = true;
  const show = (kit: Kit | null): void => {
    if (model) {
      scene.remove(model.root);
      model.dispose();
    }
    model = buildXrayModel(build, kit, look);
    model.select(picked);
    // On a tall phone screen the rifle lies corner to corner, muzzle up, like "Look closer".
    if (aspect < 1) model.root.rotation.z = Math.atan(1 / aspect) * 0.62;
    scene.add(model.root);
    makeTags();
    if (first) {
      first = false;
      const bounds = new THREE.Box3().setFromObject(model.root);
      const size = bounds.getSize(new THREE.Vector3());
      const tan = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      // Room round the rifle for the labels.
      const dist = Math.max(size.x / 2 / (tan * camera.aspect), size.y / 2 / tan) * 1.08 + size.z * 0.3;
      camera.position.copy(new THREE.Vector3(0.05, 0.1, 1).setLength(Math.min(controls.maxDistance, dist)));
      controls.update();
    }
    stage.render();
  };
  show(null);
  void loadKit(RIFLE_PARTS).then((kit) => {
    if (kit && stage.alive()) show(kit);
  });

  return {
    select: (slot) => {
      picked = slot;
      model?.select(slot);
      stage.render();
    },
    dispose: () => {
      container.removeEventListener('keydown', onKey);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointerup', onUp);
      controls.dispose();
      if (model) {
        scene.remove(model.root);
        model.dispose();
      }
      stage.dispose();
      sky?.dispose();
      layer.remove();
    },
  };
}
