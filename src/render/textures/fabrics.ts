import * as THREE from 'three';
import type { UniformId } from '../../engine/concealment';
import { createRng } from '../../engine/math';
import { hex, mix, steps } from './colour';
import { paint, type Painter } from './painter';
import { tileCells, tileNoise } from './tiling';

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
    const seam = hex('#3d3c38');
    const c = ['#6b6a66', '#8d8b84', '#55544f', '#a5a297', '#7b8062'].map(hex);
    return (u, v) => {
      const wob = (n(u, v, 24) - 0.5) * 0.012;
      const { d1, d2, id } = cell((u + wob + 1) % 1, (v + wob + 1) % 1);
      return d2 - d1 < 0.009 ? seam : c[(id * 7) % 5];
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

export function fabricSwatch(id: UniformId) {
  const c = document.createElement('canvas');
  c.width = c.height = FABRIC_SIZE;
  c.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels(id)), FABRIC_SIZE, FABRIC_SIZE), 0, 0);
  return c;
}
