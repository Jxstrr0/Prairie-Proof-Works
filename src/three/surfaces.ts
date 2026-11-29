// The pictures painted on the rifle's surfaces, so it looks like the real
// thing up close:
//
// - Wood grain: two photos of wood veneer (Poly Haven, CC0; see CREDITS.md),
//   a plain straight grain for the hardwood stocks and a figured one for
//   walnut. They're stored "evened out" (an average grey with the grain's
//   light and dark in it), so the theme's wood colour still decides the
//   colour: the game multiplies the two.
// - Checkering: the diamond grip pattern cut into a wooden stock's grip
//   and fore-end. Drawn here in code as a bump picture, one per stock,
//   from the panel outlines in PANELS.
// - Stippling: the fine pebbly grip on synthetic stocks, also drawn here.
//
// Everything here waits for a page (the tests run in Node without one) and
// is made once, then shared by every rifle (so disposeModel leaves it be).

import * as THREE from 'three';

/** Which wood photo a stock uses. */
export type Wood = 'hardwood' | 'walnut';

/**
 * How big the wood photos are, in drawing units (about 0.0035 m each): the
 * walnut photo shows about 1 m of veneer, the hardwood about 0.9 m.
 */
export const WOOD_TILE: Record<Wood, number> = { hardwood: 260, walnut: 286 };

const woods = new Map<Wood, THREE.Texture>();
let loading: Promise<void> | null = null;

/** Loads the wood photos once. Never fails: without them the wood is plain. */
export function loadSurfaces(): Promise<void> {
  if (loading) return loading;
  if (typeof document === 'undefined') return (loading = Promise.resolve());
  const loader = new THREE.TextureLoader();
  const one = (kind: Wood): Promise<void> =>
    loader
      .loadAsync(`./assets/textures/wood-${kind}.jpg`)
      .then((tex) => {
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 4;
        tex.userData.shared = true;
        woods.set(kind, tex);
      })
      .catch(() => undefined);
  loading = Promise.all([one('hardwood'), one('walnut')]).then(() => undefined);
  return loading;
}

/** The wood photo, once it has loaded (null before, or in the tests). */
export function woodMap(kind: Wood): THREE.Texture | null {
  return woods.get(kind) ?? null;
}

// ---------------------------------------------------------------- bump pictures

/**
 * The bump pictures cover the side of a stock, as the kit models it (before
 * any stretching): x from 0 to 256 along, y from -40 to 24 up, at 8 pixels
 * to a unit. Their texture positions come from detailUVs below.
 */
const MAP = { x0: 0, x1: 256, y0: -40, y1: 24, px: 8 };

/** Texture positions for the bump picture: the side view, before stretching. */
export function detailUV(x: number, y: number): [number, number] {
  return [(x - MAP.x0) / (MAP.x1 - MAP.x0), (y - MAP.y0) / (MAP.y1 - MAP.y0)];
}

/**
 * The checkered panels on each wooden stock, as outlines in the kit's side
 * view (x along, y up, drawing units, as in tools/blender/rifle_parts.py).
 * Stocks not listed have none.
 */
export const PANELS: Record<string, [number, number][][]> = {
  // The sporter shape: a panel wrapping the grip, a long one on the fore-end.
  'stock-hardwood': [
    [[96, -4.5], [107, -4.5], [111, -10], [106.5, -18], [97.5, -20], [92.5, -13]],
    [[180, -2.8], [206, -2.8], [211, -5.8], [206, -8.8], [180, -8.8], [175, -5.8]],
  ],
  'stock-thumbhole': [
    [[100, -6], [109, -5.5], [111.5, -10.5], [107, -18], [99.5, -20.5], [97.5, -14]],
    [[180, -2.8], [206, -2.8], [211, -5.8], [206, -8.8], [180, -8.8], [175, -5.8]],
  ],
  // Walnut: a straight wrist, with a point at each end of its panel.
  'stock-walnut': [
    [[88, -2.6], [104, -2.6], [109, -5], [100, -8.6], [84, -11.6], [80, -8]],
    [[176, -1.8], [196, -1.8], [200, -4.6], [196, -7.4], [176, -7.4], [172, -4.6]],
  ],
  'stock-benchrest': [[[95, -4.5], [106, -4.5], [109, -10], [104.5, -18.5], [96, -21], [91, -12]]],
  'stock-adjustable': [
    [[98, -5], [108, -4.5], [111.5, -11], [108, -22], [100, -25], [96, -15]],
    [[182, -1.6], [206, -1.6], [210, -4.4], [206, -7.6], [182, -7.6], [178, -4.4]],
  ],
  'stock-biathlon': [[[97, -6], [108, -5], [111, -12], [107, -22], [99, -25], [95, -15]]],
};

const bumps = new Map<string, THREE.CanvasTexture>();

/** Turns a height picture (0..1 per pixel) into a normal map texture. */
function normalMap(height: Float32Array, w: number, h: number, strength: number, key: string): THREE.CanvasTexture | null {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const img = ctx.createImageData(w, h);
  const at = (x: number, y: number): number => height[((y + h) % h) * w + ((x + w) % w)]!;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Slope across and up; the picture's rows run top to bottom, texture v bottom to top.
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y - 1) - at(x, y + 1)) * strength;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      img.data[i] = Math.round((-dx / len) * 127.5 + 127.5);
      img.data[i + 1] = Math.round((-dy / len) * 127.5 + 127.5);
      img.data[i + 2] = Math.round((1 / len) * 127.5 + 127.5);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  bumps.set(key, tex);
  return tex;
}

/** True if a point is inside an outline (any number of corners). */
function inside(x: number, y: number, poly: [number, number][]): boolean {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!;
    const [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
}

/** How far a point is from an outline's edge. */
function edgeDistance(x: number, y: number, poly: [number, number][]): number {
  let best = Infinity;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j]!;
    const [bx, by] = poly[i]!;
    const ex = bx - ax;
    const ey = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey)));
    best = Math.min(best, Math.hypot(x - ax - ex * t, y - ay - ey * t));
  }
  return best;
}

/**
 * The checkering bump picture for a stock: sharp little diamonds inside
 * each panel, with a fine border line cut round it. Null if the stock has
 * no panels (or there's no page).
 */
export function checkering(stockId: string): THREE.Texture | null {
  const panels = PANELS[stockId];
  if (!panels || typeof document === 'undefined') return null;
  const cached = bumps.get(stockId);
  if (cached) return cached;
  const w = (MAP.x1 - MAP.x0) * MAP.px;
  const h = (MAP.y1 - MAP.y0) * MAP.px;
  const height = new Float32Array(w * h).fill(1);
  const pitch = 1.25; // drawing units between the cut lines
  const lean = 0.42; // the diamonds are longer than tall, as on a real stock
  for (const poly of panels) {
    const xs = poly.map((p) => p[0]);
    const ys = poly.map((p) => p[1]);
    const px0 = Math.floor((Math.min(...xs) - 1 - MAP.x0) * MAP.px);
    const px1 = Math.ceil((Math.max(...xs) + 1 - MAP.x0) * MAP.px);
    const py0 = Math.floor((MAP.y1 - Math.max(...ys) - 1) * MAP.px);
    const py1 = Math.ceil((MAP.y1 - Math.min(...ys) + 1) * MAP.px);
    for (let py = py0; py < py1; py++) {
      for (let px = px0; px < px1; px++) {
        const x = MAP.x0 + (px + 0.5) / MAP.px;
        const y = MAP.y1 - (py + 0.5) / MAP.px;
        const d = edgeDistance(x, y, poly);
        const isIn = inside(x, y, poly);
        // The border: a V-groove along the outline.
        let v = d < 0.35 ? 0.15 + (d / 0.35) * 0.85 : 1;
        if (isIn && d >= 0.35) {
          // Two sets of lines crossing: each pixel's height is how far it is from the nearest cut.
          const a = (x + y / lean) / pitch;
          const b = (x - y / lean) / pitch;
          const tri = (t: number): number => 1 - 2 * Math.abs(t - Math.floor(t) - 0.5);
          v = Math.min(v, 0.25 + 0.75 * Math.min(tri(a), tri(b)));
        }
        const i = py * w + px;
        height[i] = Math.min(height[i]!, v);
      }
    }
  }
  return normalMap(height, w, h, 2.2, stockId);
}

/** A fine pebbly bump for synthetic stocks and grips (in grain texture positions, repeating). */
export function stippling(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cached = bumps.get('stipple');
  if (cached) return cached;
  const n = 256;
  const height = new Float32Array(n * n);
  // A fixed number stream, so it looks the same every time.
  let seed = 11;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let k = 0; k < 2600; k++) {
    const cx = next() * n;
    const cy = next() * n;
    const r = 1.5 + next() * 2.5;
    for (let y = Math.floor(cy - r); y <= cy + r; y++) {
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d >= 1) continue;
        const i = ((y + n) % n) * n + ((x + n) % n);
        height[i] = Math.max(height[i]!, Math.sqrt(1 - d * d));
      }
    }
  }
  return normalMap(height, n, n, 1.4, 'stipple');
}

// ---------------------------------------------------------------- laminate and carbon

/** How thick each glued-up layer of a laminated stock is, in drawing units (about 4.5 mm). */
export const LAMINATE_LAYER = 1.3;
/** Layers in one laminate picture, top to bottom. */
const LAYERS = 16;

const pictures = new Map<string, THREE.CanvasTexture>();

/**
 * A laminated stock's layers: the stock is glued up from thin sheets of
 * two woods, stacked across its thickness. The flat sides show a single
 * sheet; wherever the shape curves (the edges, the grip) the cut runs
 * through the sheets and shows their stripes. So the picture is one stripe
 * per sheet, looked up by how far across the stock a point is (see
 * rifle-model.ts surfaceUVs), with a little grain along each.
 */
export function laminate(light: string, dark: string): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const key = `laminate ${light} ${dark}`;
  const cached = pictures.get(key);
  if (cached) return cached;
  const w = 512;
  const h = LAYERS * 16;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  let seed = 23;
  const next = (): number => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const a = new THREE.Color(light);
  const b = new THREE.Color(dark);
  for (let layer = 0; layer < LAYERS; layer++) {
    const base = layer % 2 ? b : a;
    for (let y = 0; y < 16; y++) {
      // The glue line: a thin dark seam at the top of each sheet.
      const glue = y === 0 ? 0.45 : 1;
      for (let x = 0; x < w; x += 4) {
        const streak = 0.9 + 0.12 * Math.sin(x * 0.045 + layer * 1.7 + y * 0.3) + (next() - 0.5) * 0.1;
        const c = base.clone().multiplyScalar(streak * glue);
        ctx.fillStyle = `#${c.getHexString()}`;
        ctx.fillRect(x, layer * 16 + y, 4, 1);
      }
    }
  }
  return keep(key, canvas, THREE.SRGBColorSpace);
}

/**
 * Carbon fibre: bundles of black fibres woven over two, under two, so
 * the weave runs in diagonal steps. Bundles running one way catch the
 * light more than the other, which is what gives carbon its shimmer.
 */
export function carbonWeave(): THREE.Texture | null {
  if (typeof document === 'undefined') return null;
  const cached = pictures.get('carbon');
  if (cached) return cached;
  const n = 256;
  const cells = 8;
  const size = n / cells;
  const canvas = document.createElement('canvas');
  canvas.width = n;
  canvas.height = n;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  for (let i = 0; i < cells; i++) {
    for (let j = 0; j < cells; j++) {
      const along = Math.floor((i + j) / 2) % 2 === 0;
      for (let k = 0; k < size; k++) {
        // Bright in the middle of a bundle, darker where it dips under its neighbour.
        const t = k / size;
        const shade = (along ? 150 : 92) + Math.round(Math.sin(t * Math.PI) * (along ? 60 : 30));
        // Fine fibre lines along the bundle.
        for (let m = 0; m < size; m += 2) {
          const v = shade + ((m / 2) % 2 ? -9 : 7);
          ctx.fillStyle = `rgb(${v},${v},${v + 3})`;
          if (along) ctx.fillRect(i * size + k, j * size + m, 1, 2);
          else ctx.fillRect(i * size + m, j * size + k, 2, 1);
        }
      }
    }
  }
  return keep('carbon', canvas, THREE.SRGBColorSpace);
}

/** Cells of the weave in one picture, and how big each is (drawing units, about 3 mm). */
export const CARBON_CELLS = 8;
export const CARBON_CELL = 0.9;

function keep(key: string, canvas: HTMLCanvasElement, space: THREE.ColorSpace): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = space;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.userData.shared = true;
  pictures.set(key, tex);
  return tex;
}
