import { clamp01, fbm2, lerp, noise2, smoothstep } from '../../engine/math';
import type { GroundWeights } from '../../engine/surface';

export const HALF = 70;
export const YARD = { x0: -20, x1: 20, z0: -54, z1: -20 };
export const BRIDGE_X = -1.5;

export const streamZ = (x: number) => 2 + Math.sin(x * 0.07) * 5 + Math.sin(x * 0.19 + 1) * 1.6;

export const inYard = (x: number, z: number, margin: number) => {
  const dx = Math.max(YARD.x0 - x, 0, x - YARD.x1);
  const dz = Math.max(YARD.z0 - z, 0, z - YARD.z1);
  return 1 - smoothstep(0, margin, Math.hypot(dx, dz));
};

export function height(x: number, z: number) {
  let h = (fbm2(x * 0.035 + 40, z * 0.035 + 12, 4) - 0.5) * 7;
  h += smoothstep(-24, -46, x) * (fbm2(x * 0.11 + 3, z * 0.11 + 8, 3) - 0.2) * 3.4;
  h = lerp(h, 0.4, inYard(x, z, 9));
  const s = (z - streamZ(x)) / 3.4;
  h -= 1.7 * Math.exp(-s * s);
  const edge = Math.max(Math.abs(x), Math.abs(z));
  return h + Math.pow(smoothstep(55, 71, edge), 1.4) * (13 + fbm2(x * 0.06, z * 0.06, 3) * 10);
}

export function ground(x: number, z: number): GroundWeights {
  const wob = (fbm2(x * 0.16 + 7, z * 0.16 + 3, 3) - 0.5) * 9;
  const fine = (fbm2(x * 0.7, z * 0.7, 2) - 0.5) * 1.6;
  const yard = inYard(x, z, 0.01) * smoothstep(0, 2, Math.min(x - YARD.x0, YARD.x1 - x, z - YARD.z0, YARD.z1 - z) + fine);
  const gravel = Math.max(inYard(x, z, 5 + fine), 1 - smoothstep(1.4, 2.4, Math.abs(x + 1 + Math.sin(z * 0.09) * 3 + fine * 0.4) + (z > 14 ? 9 : 0)));
  const mud = 1 - smoothstep(2.2, 3.6, Math.abs(z - streamZ(x)) + fine * 0.6);
  const rock = smoothstep(-25, -29, x + wob);
  const leaves = smoothstep(24, 28, z + wob);
  let rest = 1;
  const take = (v: number) => {
    const t = rest * clamp01(v);
    rest -= t;
    return t;
  };
  return { concrete: take(yard), mud: take(mud), gravel: take(gravel), rock: take(rock), leaves: take(leaves), grass: rest, metal: 0 };
}

const GRASS_STANDS: [number, number, number][] = [
  [6, 21, 6], [-6, 17, 5], [17, 17, 6], [-16, 21, 5], [27, 22, 6], [1, 11, 4.5], [12, 9, 5], [-13, 10, 5.5],
  [28, 10, 5], [38, 16, 6], [-3, -7, 4], [9, -9, 5], [-15, -9, 5.5], [21, -8, 5], [32, -4, 6], [-24, -16, 3.5],
  [27, -19, 4.5], [29, -31, 4.5], [27, -43, 4.5], [40, -14, 5], [42, -36, 6], [-20, 38, 4], [14, 38, 4], [-34, 26, 4],
];

export function tallGrass(x: number, z: number) {
  let d = 0;
  const ragged = (noise2(x * 0.5, z * 0.5) - 0.5) * 3.4;
  for (const [sx, sz, r] of GRASS_STANDS) {
    const q = Math.hypot(x - sx, z - sz) + ragged;
    d = Math.max(d, 1 - smoothstep(r * 0.72, r, q));
    if (d === 1) break;
  }
  if (d === 0) return 0;
  const w = ground(x, z);
  return d * smoothstep(0.35, 0.75, w.grass + w.leaves);
}

export function reeds(x: number, z: number) {
  const off = Math.abs(z - streamZ(x) + (noise2(x * 0.4, z * 0.4) - 0.5));
  const bank = smoothstep(1.7, 2.2, off) * (1 - smoothstep(3.1, 3.7, off));
  return bank * smoothstep(0.5, 0.6, fbm2(x * 0.13 + 20, z * 0.07 + 4, 2)) * smoothstep(1.6, 3, Math.abs(x - BRIDGE_X));
}
