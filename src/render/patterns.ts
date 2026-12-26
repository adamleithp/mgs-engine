import * as THREE from 'three';
import type { UniformId } from '../engine/concealment';
import { clamp01, createRng, lerp, smoothstep } from '../engine/math';

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

/** Value noise that repeats every `period` cells, so textures tile. */
function tileNoise(seed: number) {
  const r = createRng(seed);
  const table = Float32Array.from({ length: 4096 }, r);
  const at = (x: number, y: number, p: number) => table[((((y % p) + p) % p) * 67 + (((x % p) + p) % p) * 131 + p * 7) & 4095];
  const one = (u: number, v: number, p: number) => {
    const x = u * p;
    const y = v * p;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = smoothstep(0, 1, x - ix);
    const fy = smoothstep(0, 1, y - iy);
    return lerp(lerp(at(ix, iy, p), at(ix + 1, iy, p), fx), lerp(at(ix, iy + 1, p), at(ix + 1, iy + 1, p), fx), fy);
  };
  return (u: number, v: number, p: number, octaves = 1) => {
    let s = 0;
    let a = 1;
    let n = 0;
    for (let i = 0; i < octaves; i++) {
      s += one(u + i * 0.137, v + i * 0.291, p) * a;
      n += a;
      a *= 0.5;
      p *= 2;
    }
    return s / n;
  };
}

/** Distance to the nearest and second-nearest of `count` wrapped random points, plus the nearest one's id. */
function tileCells(seed: number, count: number, stretchY = 1) {
  const r = createRng(seed);
  // Bucket the points so each pixel only checks its neighbourhood.
  const grid = Math.max(3, Math.floor(Math.sqrt(count / 2)));
  const buckets: { x: number; y: number; id: number }[][] = Array.from({ length: grid * grid }, () => []);
  for (let id = 0; id < count; id++) {
    const x = r();
    const y = r();
    buckets[Math.floor(y * grid) * grid + Math.floor(x * grid)].push({ x, y, id });
  }
  return (u: number, v: number) => {
    let d1 = 9;
    let d2 = 9;
    let id = 0;
    const gx = Math.floor(u * grid);
    const gy = Math.floor(v * grid);
    for (let j = gy - 1; j <= gy + 1; j++) {
      for (let i = gx - 1; i <= gx + 1; i++) {
        for (const p of buckets[((j + grid) % grid) * grid + ((i + grid) % grid)]) {
          let dx = Math.abs(u - p.x);
          let dy = Math.abs(v - p.y);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const d = Math.hypot(dx, dy * stretchY);
          if (d < d1) [d2, d1, id] = [d1, d, p.id];
          else if (d < d2) d2 = d;
        }
      }
    }
    return { d1, d2, id };
  };
}

type Painter = (u: number, v: number) => RGB;

function paint(size: number, f: Painter) {
  const px = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const c = f(x / size, y / size);
      const i = (y * size + x) * 4;
      px[i] = c[0];
      px[i + 1] = c[1];
      px[i + 2] = c[2];
      px[i + 3] = 255;
    }
  }
  return px;
}

const steps = (v: number, colors: RGB[], cuts: number[]) => {
  let i = 0;
  while (i < cuts.length && v > cuts[i]) i++;
  return colors[i];
};

const FABRIC: Record<UniformId, () => Painter> = {
  fieldcoat: () => {
    const n = tileNoise(1);
    const [a, b] = ['#5b5d3c', '#686a47'].map(hex);
    return (u, v) => mix(a, b, n(u, v, 6, 3));
  },
  strawgrass: () => {
    const n = tileNoise(2);
    const c = ['#6d5c2f', '#a38b4c', '#c4ad69', '#87743c', '#d8c78a'].map(hex);
    return (u, v) => {
      const lean = u + 0.05 * Math.sin(v * Math.PI * 2);
      const stems = n(lean, v * 0.12 + n(u, v, 4) * 0.02, 40) * 0.65 + n(lean, v, 14) * 0.35;
      return steps(stems, c, [0.32, 0.48, 0.6, 0.72]);
    };
  },
  dapplewood: () => {
    const n = tileNoise(3);
    const c = ['#2e2618', '#574226', '#7b5b31', '#4b4d2a', '#a5834c'].map(hex);
    return (u, v) => {
      const a = n(u, v, 7, 3);
      const spot = n(u + 0.3, v + 0.6, 22, 2);
      if (spot > 0.7) return c[4];
      return steps(a, c, [0.4, 0.51, 0.6]);
    };
  },
  siltwash: () => {
    const n = tileNoise(4);
    const c = ['#3a2e24', '#574636', '#6e5a45', '#85705a'].map(hex);
    return (u, v) => {
      const w = n(u * 1, v + 0.06 * Math.sin((u + n(u, v, 3)) * Math.PI * 2), 5, 2) * 0.4 + n(u, v * 3 + n(u, v, 4) * 0.35, 6, 2) * 0.6;
      return steps(w, c, [0.4, 0.53, 0.66]);
    };
  },
  scree: () => {
    const cell = tileCells(5, 60, 1.6);
    const n = tileNoise(5);
    const c = ['#6b6a66', '#8d8b84', '#55544f', '#a5a297', '#7b8062'].map(hex);
    return (u, v) => {
      const wob = (n(u, v, 24) - 0.5) * 0.012;
      const { d1, d2, id } = cell((u + wob + 1) % 1, (v + wob + 1) % 1);
      return d2 - d1 < 0.009 ? hex('#3d3c38') : c[(id * 7) % 5];
    };
  },
  slab: () => {
    const r = createRng(6);
    const G = 32;
    const big = Array.from({ length: 64 }, r);
    const small = Array.from({ length: G * G }, r);
    const c = ['#4c4f52', '#6d7073', '#8c8f90', '#a7a9a8'].map(hex);
    return (u, v) => {
      const b = big[Math.floor(v * 8) * 8 + Math.floor(u * 8)];
      const s = small[Math.floor(v * G) * G + Math.floor(u * G)];
      return steps(b * 0.6 + s * 0.4, c, [0.34, 0.5, 0.68]);
    };
  },
  dusk: () => {
    const n = tileNoise(7);
    const c = ['#14181f', '#1e242e', '#2a323d'].map(hex);
    return (u, v) => steps(n(u, v, 6, 3), c, [0.45, 0.6]);
  },
};

const FABRIC_SIZE = 256;
const fabricPixels = new Map<UniformId, Uint8ClampedArray>();
function pixels(id: UniformId) {
  let p = fabricPixels.get(id);
  if (!p) fabricPixels.set(id, (p = paint(FABRIC_SIZE, FABRIC[id]())));
  return p;
}

export function fabricTexture(id: UniformId) {
  const t = new THREE.DataTexture(pixels(id), FABRIC_SIZE, FABRIC_SIZE);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

/** The same cloth, drawn into a canvas for the wardrobe. */
export function fabricSwatch(id: UniformId) {
  const c = document.createElement('canvas');
  c.width = c.height = FABRIC_SIZE;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels(id)), FABRIC_SIZE, FABRIC_SIZE), 0, 0);
  return c;
}

/** Order of layers in the shared ground/prop texture array. */
export const LAYERS = ['grass', 'leaves', 'mud', 'gravel', 'rock', 'concrete', 'metal', 'bark'] as const;
export type Layer = (typeof LAYERS)[number];

const LAYER_PAINT: Record<Layer, () => Painter> = {
  grass: () => {
    const n = tileNoise(11);
    const [a, b, c] = ['#4d4a26', '#7d7440', '#a4925a'].map(hex);
    return (u, v) => {
      const s = n(u, v, 9, 4);
      const f = n(u + n(u, v, 16) * 0.05, v * 0.5, 90, 1);
      return mix(mix(a, b, smoothstep(0.25, 0.7, s)), c, smoothstep(0.55, 0.95, f) * 0.6);
    };
  },
  leaves: () => {
    const cell = tileCells(12, 900, 1.7);
    const n = tileNoise(12);
    const c = ['#6b4c26', '#875f2f', '#a07a40', '#59431f', '#6f5d2f', '#b08548'].map(hex);
    return (u, v) => {
      const wob = (n(u, v, 40) - 0.5) * 0.02;
      const { d1, d2, id } = cell((u + wob + 1) % 1, (v - wob + 1) % 1);
      const edge = smoothstep(0, 0.01, d2 - d1);
      return mix(hex('#2c2011'), c[(id * 5) % 6], edge * (0.65 + 0.35 * n(u, v, 60)));
    };
  },
  mud: () => {
    const n = tileNoise(13);
    const [a, b] = ['#3a2d20', '#5f4c38'].map(hex);
    return (u, v) => mix(a, b, clamp01(n(u, v, 6, 5) * 1.5 - 0.3));
  },
  gravel: () => {
    const cell = tileCells(14, 420);
    const c = ['#7d7565', '#998f7b', '#6a6253', '#8a8272', '#aaa08a'].map(hex);
    return (u, v) => {
      const { d1, d2, id } = cell(u, v);
      return mix(hex('#4c4538'), c[(id * 3) % 5], smoothstep(0, 0.012, d2 - d1));
    };
  },
  rock: () => {
    const n = tileNoise(15);
    const [a, b, c] = ['#5a5852', '#8b887e', '#7a7d58'].map(hex);
    return (u, v) => {
      const s = n(u, v, 5, 5);
      const crack = Math.abs(n(u + 0.4, v + 0.1, 6, 3) - 0.5);
      const col = mix(mix(a, b, smoothstep(0.3, 0.7, s)), c, smoothstep(0.62, 0.72, n(u + 0.7, v, 9, 3)) * 0.7);
      return mix(hex('#3b3a36'), col, smoothstep(0, 0.03, crack));
    };
  },
  concrete: () => {
    const n = tileNoise(16);
    const [a, b] = ['#77766f', '#9a988f'].map(hex);
    return (u, v) => {
      const pit = n(u, v, 110) > 0.93 ? 0.72 : 1;
      const c = mix(a, b, n(u, v, 4, 5));
      return [c[0] * pit, c[1] * pit, c[2] * pit];
    };
  },
  metal: () => {
    const n = tileNoise(17);
    const [paintC, dirt, rust] = ['#a9aca6', '#85877f', '#7a4a2c'].map(hex);
    return (u, v) => mix(mix(paintC, dirt, n(u, v, 5, 4)), rust, smoothstep(0.66, 0.76, n(u + 0.2, v + 0.5, 7, 4)));
  },
  bark: () => {
    const n = tileNoise(18);
    const [a, b] = ['#2c231a', '#69543e'].map(hex);
    return (u, v) => mix(a, b, clamp01(n(u + n(u, v, 6) * 0.04, v * 0.15, 34, 2) * 1.3 - 0.2));
  },
};

/** All surface materials as two texture arrays: colour with height in alpha, and the slope of that height. */
export function surfaceArrays() {
  const S = 256;
  const color = new Uint8Array(S * S * 4 * LAYERS.length);
  const slope = new Uint8Array(S * S * 4 * LAYERS.length);
  LAYERS.forEach((name, i) => {
    const px = paint(S, LAYER_PAINT[name]());
    for (let k = 0; k < px.length; k += 4) px[k + 3] = px[k] * 0.4 + px[k + 1] * 0.4 + px[k + 2] * 0.2;
    color.set(px, i * S * S * 4);
    const h = (x: number, y: number) => px[(((y + S) % S) * S + ((x + S) % S)) * 4 + 3];
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const o = (i * S * S + y * S + x) * 4;
        slope[o] = clamp01(0.5 + (h(x + 1, y) - h(x - 1, y)) / 255) * 255;
        slope[o + 1] = clamp01(0.5 + (h(x, y + 1) - h(x, y - 1)) / 255) * 255;
      }
    }
  });
  return { color: arrayTexture(color, S, THREE.SRGBColorSpace), slope: arrayTexture(slope, S, THREE.NoColorSpace) };
}

function arrayTexture(data: Uint8Array<ArrayBuffer>, size: number, space: THREE.ColorSpace) {
  const t = new THREE.DataArrayTexture(data, size, size, LAYERS.length);
  t.format = THREE.RGBAFormat;
  t.colorSpace = space;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 8;
  t.needsUpdate = true;
  return t;
}

/** Sprays of small leaves, or one long fern frond, on transparent ground. */
export function leafTexture(kind: 'spray' | 'frond') {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = createRng(kind === 'spray' ? 61 : 62);
  const leaf = (x: number, y: number, a: number, l: number, w: number, k: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = `rgb(${150 * k},${156 * k},${96 * k})`;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.45, -w, l, 0);
    g.quadraticCurveTo(l * 0.45, w, 0, 0);
    g.fill();
    g.strokeStyle = `rgba(40,36,20,0.45)`;
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l, 0);
    g.stroke();
    g.restore();
  };
  if (kind === 'frond') {
    for (let i = 0; i < 40; i++) {
      const t = i / 40;
      const y = 250 - t * 240;
      const l = 118 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.9)) + 5;
      for (const s of [-1, 1]) leaf(128, y, s < 0 ? Math.PI + 0.42 : -0.42, l * (0.92 + r() * 0.1), 5.2, 0.7 + r() * 0.4);
    }
    g.strokeStyle = 'rgb(96,84,46)';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(128, 256);
    g.lineTo(128, 10);
    g.stroke();
  } else {
    for (let b = 0; b < 9; b++) {
      const a = -Math.PI / 2 + (b - 4) * 0.33 + (r() - 0.5) * 0.2;
      const len = 150 + r() * 80;
      const at = (t: number) => [128 + Math.cos(a) * len * t, 252 + Math.sin(a) * len * t];
      g.strokeStyle = 'rgb(84,66,42)';
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(128, 254);
      g.lineTo(at(1)[0], at(1)[1]);
      g.stroke();
      for (let i = 0; i < 24; i++) {
        const [x, y] = at(0.16 + (i / 24) * 0.86);
        leaf(x, y, a + (i % 2 ? 1 : -1) * (0.5 + r() * 0.7), 19 + r() * 13, 8.5, 0.55 + r() * 0.65);
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A drooping conifer spray on transparent ground. */
export function needleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  const r = createRng(33);
  const twig = (x0: number, y0: number, x1: number, y1: number, len: number) => {
    const n = 70;
    for (let i = 0; i < n; i++) {
      const t = i / n;
      const x = lerp(x0, x1, t);
      const y = lerp(y0, y1, t);
      const a = Math.atan2(y1 - y0, x1 - x0);
      for (const s of [-1, 1]) {
        const b = a + s * (0.45 + r() * 0.75);
        const l = len * (1 - t * 0.6) * (0.45 + r() * 0.75);
        const k = 0.55 + r() * 0.7;
        g.strokeStyle = `rgb(${84 * k},${94 * k},${66 * k})`;
        g.lineWidth = 1.7;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
        g.stroke();
      }
    }
  };
  twig(128, 6, 128, 250, 24);
  for (let i = 0; i < 9; i++) {
    const y = 14 + i * 24 + r() * 8;
    const l = 112 - i * 9 - r() * 14;
    twig(128, y, 128 - l, y + 46, 20);
    twig(128, y + 12, 128 + l, y + 58, 20);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
