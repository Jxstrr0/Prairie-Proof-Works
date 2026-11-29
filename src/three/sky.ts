// The open prairie sky over the ranges, made in code: a dome shaded from
// the haze at the horizon up to deep blue overhead, the sun with its glow,
// soft fair-weather clouds, and the same sky turned into reflections, so
// the rifle's steel, the shelter roof and the grain bins pick it up.
//
// Each look (a summer day, a summer evening) is a handful of colours; the
// Snowfence Nordic Centre has its own (winter-scene.ts).

import * as THREE from 'three';

export interface SkyLook {
  /** Overhead, part way up, and at the horizon. */
  top: string;
  middle: string;
  horizon: string;
  /** Where the sun is (a direction, it needn't be length 1) and its glow's colour. */
  sun: readonly [number, number, number];
  glow: string;
  /** Clouds: lit tops and shaded bottoms. */
  cloudLight: string;
  cloudShade: string;
}

/** The dome: three colour stops by height, the sun's glow, and a soft sun disc. */
export function skyDome(look: SkyLook): THREE.Mesh {
  const geo = new THREE.SphereGeometry(900, 48, 24);
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(look.top) },
      middle: { value: new THREE.Color(look.middle) },
      horizon: { value: new THREE.Color(look.horizon) },
      glow: { value: new THREE.Color(look.glow) },
      sunDir: { value: new THREE.Vector3(...look.sun).normalize() },
    },
    vertexShader: `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 middle;
      uniform vec3 horizon;
      uniform vec3 glow;
      uniform vec3 sunDir;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = clamp(d.y, 0.0, 1.0);
        // Haze hugs the horizon, then blue deepens quickly overhead.
        vec3 c = mix(horizon, middle, smoothstep(0.0, 0.3, pow(h, 0.8)));
        c = mix(c, top, smoothstep(0.2, 1.0, h));
        float s = max(dot(d, sunDir), 0.0);
        // A wide warm glow round the sun, brightest near the horizon, and the sun itself.
        c += glow * (pow(s, 6.0) * 0.45 + pow(s, 60.0) * 0.6) * (1.0 - h * 0.5);
        c += vec3(1.0, 0.97, 0.9) * smoothstep(0.9993, 0.9997, s) * 2.0;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const dome = new THREE.Mesh(geo, material);
  dome.name = 'sky';
  // Always drawn behind everything, wherever the camera goes.
  dome.renderOrder = -1;
  dome.frustumCulled = false;
  return dome;
}

const cloudPictures = new Map<string, THREE.CanvasTexture[]>();

/**
 * Four fair-weather clouds drawn on canvases: heaps of soft round puffs on a
 * flat base, lit from above (the bright colour) and shaded underneath.
 */
function cloudTextures(look: SkyLook): THREE.CanvasTexture[] {
  const key = `${look.cloudLight}|${look.cloudShade}`;
  const cached = cloudPictures.get(key);
  if (cached) return cached;
  let seed = 7;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const out: THREE.CanvasTexture[] = [];
  for (let n = 0; n < 4; n++) {
    const w = 512;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const base = h * 0.8;
    const puffs: [number, number, number][] = [];
    // A long base of small puffs, then bigger ones heaped up in the middle,
    // and a scatter of tiny ones round the edges for soft, torn edges.
    const across = 0.45 + rand() * 0.4;
    const heap = 0.6 + rand() * 0.7;
    for (let i = 0; i < 90; i++) {
      const t = rand();
      const x = w * (0.5 + (t - 0.5) * across);
      const mid = Math.max(0, 1 - Math.abs(t - 0.5) * 2);
      const r = h * (0.04 + 0.13 * mid * heap * rand() + 0.04 * rand());
      const y = base - r * 0.6 - h * mid * heap * 0.42 * rand();
      puffs.push([x, y, r]);
    }
    // Each puff is a soft white ball (no edge), so they melt together.
    ctx.fillStyle = look.cloudLight;
    for (const [x, y, r] of puffs) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.55, 'rgba(255,255,255,0.4)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
    // Colour it: lit on top, shaded towards the flat base (only where there's cloud).
    ctx.globalCompositeOperation = 'source-atop';
    const tint = ctx.createLinearGradient(0, h * 0.15, 0, base);
    tint.addColorStop(0, look.cloudLight);
    tint.addColorStop(0.55, look.cloudLight);
    tint.addColorStop(1, look.cloudShade);
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, w, h);
    // A flat, soft bottom: fade out below the base line.
    ctx.globalCompositeOperation = 'destination-out';
    const fade = ctx.createLinearGradient(0, base - h * 0.05, 0, base + h * 0.03);
    fade.addColorStop(0, 'rgba(0,0,0,0)');
    fade.addColorStop(1, 'rgba(0,0,0,1)');
    ctx.fillStyle = fade;
    ctx.fillRect(0, base - h * 0.05, w, h);
    ctx.globalCompositeOperation = 'source-over';
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.userData.shared = true;
    out.push(tex);
  }
  cloudPictures.set(key, out);
  return out;
}

/**
 * The clouds: flat pictures standing round the horizon, always facing the
 * middle of the range, so they look the same from the bench and from the
 * crowd. [angle round from downrange (degrees, + to the right), distance, height, width, which picture].
 */
const CLOUDS: readonly (readonly [number, number, number, number, number])[] = [
  [-62, 560, 70, 230, 0],
  [-34, 650, 120, 300, 1],
  [-8, 700, 85, 260, 2],
  [16, 620, 140, 220, 3],
  [38, 560, 95, 280, 0],
  [64, 600, 60, 240, 2],
  [92, 640, 110, 260, 1],
  [130, 600, 80, 240, 3],
  [170, 650, 100, 280, 0],
  [-150, 600, 90, 250, 2],
  [-110, 620, 130, 290, 3],
  [-86, 540, 55, 200, 1],
];

export function cloudLayer(look: SkyLook): THREE.Group {
  const group = new THREE.Group();
  group.name = 'clouds';
  if (typeof document === 'undefined') return group;
  const pics = cloudTextures(look);
  const mats = pics.map(
    (map) => new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, fog: false, toneMapped: true }),
  );
  const plane = new THREE.PlaneGeometry(1, 0.5);
  for (const [angle, dist, height, width, pic] of CLOUDS) {
    const a = THREE.MathUtils.degToRad(angle);
    const cloud = new THREE.Mesh(plane, mats[pic]!);
    cloud.position.set(Math.sin(a) * dist, height, -Math.cos(a) * dist);
    cloud.scale.set(width, width, 1);
    cloud.lookAt(0, height, 0);
    cloud.renderOrder = -1;
    group.add(cloud);
  }
  return group;
}

/**
 * The sky as soft reflections: the dome (and plain ground below it) turned
 * into an environment map once, so shiny things outside reflect the sky
 * instead of a grey room. Returns the map; the caller frees it.
 */
export function skyEnvironment(renderer: THREE.WebGLRenderer, look: SkyLook, ground: string): THREE.Texture {
  const room = new THREE.Scene();
  const dome = skyDome(look);
  room.add(dome);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(800, 32), new THREE.MeshBasicMaterial({ color: new THREE.Color(ground) }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -2;
  room.add(floor);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.02).texture;
  pmrem.dispose();
  dome.geometry.dispose();
  (dome.material as THREE.Material).dispose();
  floor.geometry.dispose();
  (floor.material as THREE.Material).dispose();
  return env;
}
