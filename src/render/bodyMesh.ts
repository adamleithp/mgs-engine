import * as THREE from 'three';
import { clamp01, noise2 } from '../engine/math';

/**
 * Bodies are modelled in code as rounded shapes melted together, then turned into one skinned mesh.
 * No imported models, so every character is original and a new outfit is a list of shapes.
 */
export const BONES = [
  'hips', 'spine', 'chest', 'neck', 'head',
  'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR',
  'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR',
] as const;
export type Bone = (typeof BONES)[number];
type P3 = [number, number, number];

const L: Record<string, P3> = {
  shoulder: [0.18, 1.43, -0.01], elbow: [0.363, 1.212, -0.012], wrist: [0.53, 1.013, 0], fingers: [0.592, 0.938, 0.004],
  hip: [0.095, 0.93, 0], knee: [0.105, 0.5, 0.012], ankle: [0.11, 0.09, -0.015], toe: [0.12, 0.035, 0.15],
};
const flip = (p: P3): P3 => [-p[0], p[1], p[2]];

/** Start and end of each bone in the bind pose. The character faces +z, its left is +x. */
export const BIND: Record<Bone, [P3, P3]> = {
  hips: [[0, 0.95, 0], [0, 1.08, 0]],
  spine: [[0, 1.08, 0], [0, 1.25, -0.01]],
  chest: [[0, 1.25, -0.01], [0, 1.45, -0.015]],
  neck: [[0, 1.47, -0.015], [0, 1.56, 0]],
  head: [[0, 1.56, 0], [0, 1.78, 0]],
  upperArmL: [L.shoulder, L.elbow], foreArmL: [L.elbow, L.wrist], handL: [L.wrist, L.fingers],
  upperArmR: [flip(L.shoulder), flip(L.elbow)], foreArmR: [flip(L.elbow), flip(L.wrist)], handR: [flip(L.wrist), flip(L.fingers)],
  thighL: [L.hip, L.knee], shinL: [L.knee, L.ankle], footL: [L.ankle, L.toe],
  thighR: [flip(L.hip), flip(L.knee)], shinR: [flip(L.knee), flip(L.ankle)], footR: [flip(L.ankle), flip(L.toe)],
};

type Shape =
  | { cone: [P3, P3]; r: [number, number] }
  | { ball: P3; r: P3 }
  | { box: P3; r: P3; round: number };
type Part = Shape & {
  color: string;
  /** 1 means the uniform pattern shows here. */
  camo?: number;
  /** Melt distance into what is already there. */
  k?: number;
  /** Carve instead of add. */
  cut?: boolean;
  /** Rigid gear follows exactly one bone. */
  bone?: Bone;
};

function distance(s: Shape, x: number, y: number, z: number): number {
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

function bounds(s: Shape): [P3, P3] {
  if ('cone' in s) {
    const r = Math.max(...s.r);
    const [a, b] = s.cone;
    return [a.map((v, i) => Math.min(v, b[i]) - r) as P3, a.map((v, i) => Math.max(v, b[i]) + r) as P3];
  }
  const c = 'ball' in s ? s.ball : s.box;
  return [c.map((v, i) => v - s.r[i]) as P3, c.map((v, i) => v + s.r[i]) as P3];
}

const mirrored = (p: Part): Part[] => {
  const bone = p.bone ? (p.bone.replace(/L$/, 'R') as Bone) : undefined;
  if ('cone' in p) return [p, { ...p, bone, cone: [flip(p.cone[0]), flip(p.cone[1])] }];
  if ('ball' in p) return [p, { ...p, bone, ball: flip(p.ball) }];
  return [p, { ...p, bone, box: flip(p.box) }];
};

const CLOTH = { color: '#6a6a50', camo: 1, k: 0.035 };

const tailoredBody = (o: typeof CLOTH): Part[] => [
  { ball: [0, 0.96, -0.012], r: [0.158, 0.12, 0.122], ...o },
  { ball: [0, 1.11, 0], r: [0.142, 0.17, 0.106], ...o },
  { ball: [0, 1.31, -0.008], r: [0.172, 0.17, 0.118], ...o },
  ...mirrored({ cone: [[0.08, 1.43, -0.012], [0.178, 1.425, -0.012]], r: [0.066, 0.066], ...o }),
  ...mirrored({ cone: [L.shoulder, L.elbow], r: [0.064, 0.05], ...o }),
  ...mirrored({ cone: [L.elbow, L.wrist], r: [0.052, 0.036], ...o }),
  ...mirrored({ cone: [L.hip, L.knee], r: [0.092, 0.066], ...o }),
  ...mirrored({ cone: [L.knee, [0.109, 0.2, -0.01]], r: [0.066, 0.058], ...o }),
];

const limbsGear = (glove: string, boot: string): Part[] => [
  ...mirrored({ cone: [[0.51, 1.037, 0], [0.548, 0.99, 0.002]], r: [0.041, 0.04], color: glove, k: 0.008, bone: 'handL' }),
  ...mirrored({ cone: [[0.55, 0.989, 0.002], [0.596, 0.932, 0.006]], r: [0.04, 0.027], color: glove, k: 0.02, bone: 'handL' }),
  ...mirrored({ cone: [[0.548, 0.985, 0.025], [0.556, 0.948, 0.05]], r: [0.02, 0.014], color: glove, k: 0.015, bone: 'handL' }),
  ...mirrored({ cone: [[0.109, 0.25, -0.012], [0.11, 0.1, -0.015]], r: [0.061, 0.053], color: boot, k: 0.006 }),
  ...mirrored({ cone: [[0.11, 0.052, -0.04], [0.12, 0.044, 0.125]], r: [0.052, 0.046], color: boot, k: 0.03, bone: 'footL' }),
];

const face = (skin: string): Part => ({ ball: [0, 1.652, 0.022], r: [0.08, 0.112, 0.088], color: skin, k: 0.004, bone: 'head' });

/** The scout: hood, wrapped scarf, field pack with a bedroll. */
export const SCOUT: Part[] = [
  ...tailoredBody(CLOTH),
  { ball: [0, 1.66, -0.012], r: [0.108, 0.126, 0.122], ...CLOTH, k: 0.02, bone: 'head' },
  { ball: [0, 1.62, -0.075], r: [0.085, 0.1, 0.085], ...CLOTH, k: 0.03, bone: 'head' },
  { cone: [[0, 1.54, -0.03], [0, 1.45, -0.03]], r: [0.082, 0.122], ...CLOTH, k: 0.03 },
  { ball: [0, 1.662, 0.115], r: [0.074, 0.094, 0.1], color: '#000000', cut: true },
  face('#8a5f45'),
  { ball: [0, 1.598, 0.042], r: [0.078, 0.052, 0.074], color: '#5f3b2b', k: 0.006, bone: 'head' },
  { ball: [0, 1.492, 0.012], r: [0.122, 0.048, 0.112], color: '#5f3b2b', k: 0.012 },
  { cone: [[0.05, 1.47, -0.1], [0.075, 1.3, -0.25]], r: [0.03, 0.022], color: '#5f3b2b', k: 0.01, bone: 'chest' },
  { box: [0, 1.27, -0.172], r: [0.125, 0.155, 0.062], round: 0.035, color: '#3d3a2c', k: 0.006, bone: 'chest' },
  { box: [0, 1.2, -0.235], r: [0.085, 0.07, 0.025], round: 0.018, color: '#4b4735', k: 0.004, bone: 'chest' },
  { cone: [[-0.135, 1.452, -0.165], [0.135, 1.452, -0.165]], r: [0.048, 0.048], color: '#6b6247', k: 0.004, bone: 'chest' },
  ...mirrored({ cone: [[0.095, 1.475, 0.045], [0.112, 1.2, 0.1]], r: [0.017, 0.015], color: '#2f2c22', k: 0.004 }),
  { cone: [[-0.095, 1.31, 0.112], [0.095, 1.31, 0.112]], r: [0.012, 0.012], color: '#2f2c22', k: 0.004 },
  { ball: [0, 1.03, -0.004], r: [0.156, 0.027, 0.121], color: '#2f2c22', k: 0.004 },
  ...mirrored({ box: [0.152, 0.985, 0.03], r: [0.027, 0.05, 0.045], round: 0.015, color: '#46412f', k: 0.004, bone: 'hips' }),
  { box: [0.06, 1.005, 0.118], r: [0.036, 0.036, 0.02], round: 0.012, color: '#46412f', k: 0.004, bone: 'hips' },
  ...mirrored({ ball: [0.106, 0.5, 0.062], r: [0.05, 0.066, 0.03], color: '#35322a', k: 0.006 }),
  ...limbsGear('#35302a', '#2b261f'),
];

/** Station guards: helmet, plate vest, pale shoulder bands. Read clearly at a distance. */
export const GUARD: Part[] = [
  ...tailoredBody({ color: '#3f4a52', camo: 0, k: 0.035 }),
  { cone: [[0, 1.55, -0.012], [0, 1.46, -0.015]], r: [0.056, 0.07], color: '#262b30', k: 0.02 },
  { ball: [0, 1.655, -0.006], r: [0.088, 0.115, 0.1], color: '#262b30', k: 0.006, bone: 'head' },
  face('#a47a5e'),
  { ball: [0, 1.6, 0.045], r: [0.074, 0.05, 0.07], color: '#262b30', k: 0.006, bone: 'head' },
  { ball: [0, 1.715, -0.008], r: [0.123, 0.098, 0.135], color: '#59646b', k: 0.003, bone: 'head' },
  { cone: [[-0.06, 1.71, 0.112], [0.06, 1.71, 0.112]], r: [0.018, 0.018], color: '#23282c', k: 0.003, bone: 'head' },
  { box: [0, 1.27, -0.004], r: [0.162, 0.165, 0.138], round: 0.06, color: '#2e353a', k: 0.004, bone: 'chest' },
  ...mirrored({ box: [0.062, 1.17, 0.14], r: [0.045, 0.05, 0.024], round: 0.012, color: '#394147', k: 0.004, bone: 'chest' }),
  ...mirrored({ cone: [[0.235, 1.365, -0.01], [0.262, 1.332, -0.011]], r: [0.066, 0.064], color: '#d9b26a', k: 0.002, bone: 'upperArmL' }),
  { ball: [0, 1.02, -0.004], r: [0.16, 0.028, 0.125], color: '#1d2023', k: 0.004 },
  { box: [0.16, 0.95, 0.0], r: [0.03, 0.08, 0.035], round: 0.014, color: '#1d2023', k: 0.004, bone: 'hips' },
  { cone: [[-0.165, 1.0, -0.03], [-0.18, 0.76, -0.05]], r: [0.017, 0.017], color: '#15181a', k: 0.003, bone: 'hips' },
  ...mirrored({ ball: [0.106, 0.5, 0.062], r: [0.05, 0.066, 0.03], color: '#23282c', k: 0.006 }),
  ...limbsGear('#1f2326', '#1b1d1f'),
];

const CELL = 0.0125;
const LO: P3 = [-0.68, -0.03, -0.33];
const N: P3 = [110, 151, 48];

export function buildBody(parts: Part[]): THREE.BufferGeometry {
  const [nx, ny, nz] = N;
  const field = new Float32Array(nx * ny * nz).fill(0.2);
  const id = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  for (const p of parts) {
    const [lo, hi] = bounds(p);
    const k = p.k ?? 0.01;
    const pad = 0.045;
    const from = lo.map((v, a) => Math.max(0, Math.floor((v - pad - LO[a]) / CELL)));
    const to = hi.map((v, a) => Math.min(N[a] - 1, Math.ceil((v + pad - LO[a]) / CELL)));
    for (let c = from[2]; c <= to[2]; c++) {
      for (let b = from[1]; b <= to[1]; b++) {
        for (let a = from[0]; a <= to[0]; a++) {
          const x = LO[0] + a * CELL;
          const y = LO[1] + b * CELL;
          const z = LO[2] + c * CELL;
          let d = distance(p, x, y, z);
          const q = id(a, b, c);
          if (p.cut) {
            field[q] = Math.max(field[q], -d);
            continue;
          }
          // Loose cloth hangs in soft folds.
          if (k > 0.03) d += 0.0028 * Math.sin(y * 38 + (x + z) * 25 + noise2(x * 16 + 9, z * 16 + y * 9) * 9);
          const h = Math.max(k - Math.abs(field[q] - d), 0) / k;
          field[q] = Math.min(field[q], d) - h * h * k * 0.25;
        }
      }
    }
  }
  // Flat soles.
  for (let c = 0; c < nz; c++)
    for (let b = 0; b < 4; b++) for (let a = 0; a < nx; a++) field[id(a, b, c)] = Math.max(field[id(a, b, c)], 0.004 - (LO[1] + b * CELL));

  // Surface nets: one vertex per cell the surface passes through, joined into quads.
  const vert = new Int32Array(field.length).fill(-1);
  const pos: number[] = [];
  const corner = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, i >> 2]);
  const edges: [number, number][] = [];
  for (let i = 0; i < 8; i++) for (const bit of [1, 2, 4]) if (!(i & bit)) edges.push([i, i | bit]);
  const v8 = new Float32Array(8);
  for (let c = 0; c < nz - 1; c++) {
    for (let b = 0; b < ny - 1; b++) {
      for (let a = 0; a < nx - 1; a++) {
        let inside = 0;
        for (let i = 0; i < 8; i++) {
          v8[i] = field[id(a + corner[i][0], b + corner[i][1], c + corner[i][2])];
          if (v8[i] < 0) inside++;
        }
        if (inside === 0 || inside === 8) continue;
        let x = 0;
        let y = 0;
        let z = 0;
        let n = 0;
        for (const [e0, e1] of edges) {
          if (v8[e0] < 0 === v8[e1] < 0) continue;
          const t = v8[e0] / (v8[e0] - v8[e1]);
          x += corner[e0][0] + (corner[e1][0] - corner[e0][0]) * t;
          y += corner[e0][1] + (corner[e1][1] - corner[e0][1]) * t;
          z += corner[e0][2] + (corner[e1][2] - corner[e0][2]) * t;
          n++;
        }
        vert[id(a, b, c)] = pos.length / 3;
        pos.push(LO[0] + (a + x / n) * CELL, LO[1] + (b + y / n) * CELL, LO[2] + (c + z / n) * CELL);
      }
    }
  }
  const index: number[] = [];
  const quad = (p: number, q: number, r: number, s: number, turn: boolean) => {
    if (turn) index.push(p, q, r, p, r, s);
    else index.push(p, r, q, p, s, r);
  };
  for (let c = 1; c < nz - 1; c++) {
    for (let b = 1; b < ny - 1; b++) {
      for (let a = 1; a < nx - 1; a++) {
        const here = field[id(a, b, c)] < 0;
        if (here !== field[id(a + 1, b, c)] < 0)
          quad(vert[id(a, b - 1, c - 1)], vert[id(a, b, c - 1)], vert[id(a, b, c)], vert[id(a, b - 1, c)], here);
        if (here !== field[id(a, b + 1, c)] < 0)
          quad(vert[id(a - 1, b, c - 1)], vert[id(a - 1, b, c)], vert[id(a, b, c)], vert[id(a, b, c - 1)], here);
        if (here !== field[id(a, b, c + 1)] < 0)
          quad(vert[id(a - 1, b - 1, c)], vert[id(a, b - 1, c)], vert[id(a, b, c)], vert[id(a - 1, b, c)], here);
      }
    }
  }

  const count = pos.length / 3;
  const color = new Float32Array(count * 3);
  const camo = new Float32Array(count);
  const skinIndex = new Uint16Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const solid = parts.filter((p) => !p.cut);
  const rgb = solid.map((p) => new THREE.Color(p.color));
  for (let v = 0; v < count; v++) {
    const [x, y, z] = [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
    let best = 0;
    let bestD = Infinity;
    solid.forEach((p, i) => {
      // Later parts are worn over earlier ones, so they win near-ties.
      const d = distance(p, x, y, z) - i * 1e-5;
      if (d < bestD) [best, bestD] = [i, d];
    });
    rgb[best].toArray(color, v * 3);
    camo[v] = solid[best].camo ?? 0;
    const w = solid[best].bone ? [[BONES.indexOf(solid[best].bone!), 1]] : boneWeights(x, y, z);
    w.forEach(([b, k], i) => {
      skinIndex[v * 4 + i] = b;
      skinWeight[v * 4 + i] = k;
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('camo', new THREE.BufferAttribute(camo, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function boneWeights(x: number, y: number, z: number): number[][] {
  const d: [number, number][] = [];
  BONES.forEach((name, i) => {
    // Nothing on one side of the body listens to the limbs of the other.
    if ((name.endsWith('L') && x < -0.005) || (name.endsWith('R') && x > 0.005)) return;
    const [a, b] = BIND[name];
    const seg: Shape = { cone: [a, b], r: [0, 0] };
    let v = distance(seg, x, y, z);
    // The arm hangs beside the ribs: only claim what is really arm.
    if (name.startsWith('upperArm') && Math.abs(x) < 0.17) v += (0.17 - Math.abs(x)) * 1.2;
    if (name.startsWith('thigh') && y > 0.92) v += (y - 0.92) * 0.8;
    d.push([i, v]);
  });
  d.sort((p, q) => p[1] - q[1]);
  const near = d[0][1];
  const top = d.slice(0, 4).map(([i, v]) => [i, Math.exp(-(v - near) / 0.02)]);
  const sum = top.reduce((s, t) => s + t[1], 0);
  return top.map(([i, w]) => [i, w / sum]);
}
