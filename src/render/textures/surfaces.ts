import * as THREE from 'three';
import { clamp01, smoothstep } from '../../engine/math';
import { hex, mix } from './colour';
import { paint, type Painter } from './painter';
import { tileCells, tileNoise } from './tiling';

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
    const gap = hex('#2c2011');
    const c = ['#6b4c26', '#875f2f', '#a07a40', '#59431f', '#6f5d2f', '#b08548'].map(hex);
    return (u, v) => {
      const wob = (n(u, v, 40) - 0.5) * 0.02;
      const { d1, d2, id } = cell((u + wob + 1) % 1, (v - wob + 1) % 1);
      const edge = smoothstep(0, 0.01, d2 - d1);
      return mix(gap, c[(id * 5) % 6], edge * (0.65 + 0.35 * n(u, v, 60)));
    };
  },
  mud: () => {
    const n = tileNoise(13);
    const [a, b] = ['#3a2d20', '#5f4c38'].map(hex);
    return (u, v) => mix(a, b, clamp01(n(u, v, 6, 5) * 1.5 - 0.3));
  },
  gravel: () => {
    const cell = tileCells(14, 420);
    const gap = hex('#4c4538');
    const c = ['#7d7565', '#998f7b', '#6a6253', '#8a8272', '#aaa08a'].map(hex);
    return (u, v) => {
      const { d1, d2, id } = cell(u, v);
      return mix(gap, c[(id * 3) % 5], smoothstep(0, 0.012, d2 - d1));
    };
  },
  rock: () => {
    const n = tileNoise(15);
    const fissure = hex('#3b3a36');
    const [a, b, c] = ['#5a5852', '#8b887e', '#7a7d58'].map(hex);
    return (u, v) => {
      const s = n(u, v, 5, 5);
      const crack = Math.abs(n(u + 0.4, v + 0.1, 6, 3) - 0.5);
      const col = mix(mix(a, b, smoothstep(0.3, 0.7, s)), c, smoothstep(0.62, 0.72, n(u + 0.7, v, 9, 3)) * 0.7);
      return mix(fissure, col, smoothstep(0, 0.03, crack));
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

let shared: ReturnType<typeof paintSurfaces> | null = null;
export const surfaces = () => (shared ??= paintSurfaces());

function paintSurfaces() {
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
