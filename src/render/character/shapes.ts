import { clamp01 } from '../../engine/math';
import { flip, type Bone, type P3 } from './skeleton';

export type Shape =
  | { cone: [P3, P3]; r: [number, number] }
  | { ball: P3; r: P3 }
  | { box: P3; r: P3; round: number };
export type Part = Shape & {
  color: string;
  camo?: number;
  k?: number;
  cut?: boolean;
  bone?: Bone;
};

export function distance(s: Shape, x: number, y: number, z: number): number {
  if ('cone' in s) {
    const [a, b] = s.cone;
    const bx = b[0] - a[0];
    const by = b[1] - a[1];
    const bz = b[2] - a[2];
    const px = x - a[0];
    const py = y - a[1];
    const pz = z - a[2];
    const t = clamp01((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz));
    return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (s.r[0] + (s.r[1] - s.r[0]) * t);
  }
  if ('ball' in s) {
    const px = (x - s.ball[0]) / s.r[0];
    const py = (y - s.ball[1]) / s.r[1];
    const pz = (z - s.ball[2]) / s.r[2];
    const k0 = Math.hypot(px, py, pz);
    const k1 = Math.hypot(px / s.r[0], py / s.r[1], pz / s.r[2]);
    return k1 < 1e-6 ? -Math.min(...s.r) : (k0 * (k0 - 1)) / k1;
  }
  const qx = Math.abs(x - s.box[0]) - s.r[0] + s.round;
  const qy = Math.abs(y - s.box[1]) - s.r[1] + s.round;
  const qz = Math.abs(z - s.box[2]) - s.r[2] + s.round;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - s.round;
}

export function bounds(s: Shape): [P3, P3] {
  if ('cone' in s) {
    const r = Math.max(...s.r);
    const [a, b] = s.cone;
    return [a.map((v, i) => Math.min(v, b[i]) - r) as P3, a.map((v, i) => Math.max(v, b[i]) + r) as P3];
  }
  const c = 'ball' in s ? s.ball : s.box;
  return [c.map((v, i) => v - s.r[i]) as P3, c.map((v, i) => v + s.r[i]) as P3];
}

export const mirrored = (p: Part): Part[] => {
  const bone = p.bone ? (p.bone.replace(/L$/, 'R') as Bone) : undefined;
  if ('cone' in p) return [p, { ...p, bone, cone: [flip(p.cone[0]), flip(p.cone[1])] }];
  if ('ball' in p) return [p, { ...p, bone, ball: flip(p.ball) }];
  return [p, { ...p, bone, box: flip(p.box) }];
};
