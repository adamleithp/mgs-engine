import * as THREE from 'three';
import { noise2 } from '../../engine/math';
import { bounds, distance, type Part, type Shape } from './shapes';
import { BIND, BONES, type P3 } from './skeleton';

const LOW: P3 = [-0.68, -0.03, -0.33];
const SPAN: P3 = [1.375, 1.8875, 0.6];
const REACH = 0.045;
const EMPTY = 0.2;
const LOOSE_CLOTH = 0.03;
const SOLE = 0.004;
const MELT = 0.01;

const CORNERS = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1, (i >> 1) & 1, i >> 2] as const);
const EDGES = CORNERS.flatMap((_, i) => [1, 2, 4].filter((bit) => !(i & bit)).map((bit) => [i, i | bit] as const));

class Clay {
  readonly cell: number;
  readonly size: P3;
  readonly field: Float32Array;

  constructor(cell: number) {
    this.cell = cell;
    this.size = SPAN.map((s) => Math.ceil(s / cell)) as P3;
    this.field = new Float32Array(this.size[0] * this.size[1] * this.size[2]).fill(EMPTY);
  }

  index(i: number, j: number, k: number) {
    return (k * this.size[1] + j) * this.size[0] + i;
  }

  at(axis: 0 | 1 | 2, step: number) {
    return LOW[axis] + step * this.cell;
  }

  add(part: Part) {
    const { field, cell, size } = this;
    const [low, high] = bounds(part);
    const melt = part.k ?? MELT;
    const pad = Math.max(REACH, cell * 2);
    const from = low.map((v, a) => Math.max(0, Math.floor((v - pad - LOW[a]) / cell)));
    const to = high.map((v, a) => Math.min(size[a] - 1, Math.ceil((v + pad - LOW[a]) / cell)));
    for (let k = from[2]; k <= to[2]; k++) {
      const z = this.at(2, k);
      for (let j = from[1]; j <= to[1]; j++) {
        const y = this.at(1, j);
        for (let i = from[0]; i <= to[0]; i++) {
          const x = this.at(0, i);
          const q = this.index(i, j, k);
          let d = distance(part, x, y, z);
          if (part.cut) {
            field[q] = Math.max(field[q], -d);
            continue;
          }
          if (melt > LOOSE_CLOTH) d += 0.0028 * Math.sin(y * 38 + (x + z) * 25 + noise2(x * 16 + 9, z * 16 + y * 9) * 9);
          const blend = Math.max(melt - Math.abs(field[q] - d), 0) / melt;
          field[q] = Math.min(field[q], d) - blend * blend * melt * 0.25;
        }
      }
    }
  }

  flattenSoles() {
    const [nx, ny, nz] = this.size;
    for (let j = 0; j < ny && this.at(1, j) < 0.02; j++) {
      const floor = SOLE - this.at(1, j);
      for (let k = 0; k < nz; k++) {
        for (let i = 0; i < nx; i++) {
          const q = this.index(i, j, k);
          this.field[q] = Math.max(this.field[q], floor);
        }
      }
    }
  }

  skin() {
    const { cell, field } = this;
    const [nx, ny, nz] = this.size;
    const vertexAt = new Int32Array(field.length).fill(-1);
    const position: number[] = [];
    const value = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          let inside = 0;
          for (let c = 0; c < 8; c++) {
            const [dx, dy, dz] = CORNERS[c];
            value[c] = field[this.index(i + dx, j + dy, k + dz)];
            if (value[c] < 0) inside++;
          }
          if (inside === 0 || inside === 8) continue;
          let x = 0;
          let y = 0;
          let z = 0;
          let crossings = 0;
          for (const [a, b] of EDGES) {
            if (value[a] < 0 === value[b] < 0) continue;
            const t = value[a] / (value[a] - value[b]);
            x += CORNERS[a][0] + (CORNERS[b][0] - CORNERS[a][0]) * t;
            y += CORNERS[a][1] + (CORNERS[b][1] - CORNERS[a][1]) * t;
            z += CORNERS[a][2] + (CORNERS[b][2] - CORNERS[a][2]) * t;
            crossings++;
          }
          vertexAt[this.index(i, j, k)] = position.length / 3;
          position.push(LOW[0] + (i + x / crossings) * cell, LOW[1] + (j + y / crossings) * cell, LOW[2] + (k + z / crossings) * cell);
        }
      }
    }
    return { position, index: this.faces(vertexAt) };
  }

  private faces(vertexAt: Int32Array) {
    const { field } = this;
    const [nx, ny, nz] = this.size;
    const index: number[] = [];
    const quad = (a: number, b: number, c: number, d: number, outward: boolean) => {
      if (outward) index.push(a, b, c, a, c, d);
      else index.push(a, c, b, a, d, c);
    };
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const here = field[this.index(i, j, k)] < 0;
          const v = (di: number, dj: number, dk: number) => vertexAt[this.index(i - di, j - dj, k - dk)];
          if (here !== field[this.index(i + 1, j, k)] < 0) quad(v(0, 1, 1), v(0, 0, 1), v(0, 0, 0), v(0, 1, 0), here);
          if (here !== field[this.index(i, j + 1, k)] < 0) quad(v(1, 0, 1), v(1, 0, 0), v(0, 0, 0), v(0, 0, 1), here);
          if (here !== field[this.index(i, j, k + 1)] < 0) quad(v(1, 1, 0), v(0, 1, 0), v(0, 0, 0), v(1, 0, 0), here);
        }
      }
    }
    return index;
  }
}

export function sculpt(parts: readonly Part[], cell: number): THREE.BufferGeometry {
  const clay = new Clay(cell);
  for (const p of parts) clay.add(p);
  clay.flattenSoles();
  const { position, index } = clay.skin();
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  dress(g, position, parts.filter((p) => !p.cut));
  g.computeVertexNormals();
  return g;
}

function dress(g: THREE.BufferGeometry, position: readonly number[], parts: readonly Part[]) {
  const count = position.length / 3;
  const color = new Float32Array(count * 3);
  const camo = new Float32Array(count);
  const skinIndex = new Uint8Array(count * 4);
  const skinWeight = new Float32Array(count * 4);
  const boxes = parts.map(bounds);
  const colors = parts.map((p) => new THREE.Color(p.color));
  for (let v = 0; v < count; v++) {
    const x = position[v * 3];
    const y = position[v * 3 + 1];
    const z = position[v * 3 + 2];
    const worn = outermost(parts, boxes, x, y, z);
    const part = parts[worn];
    colors[worn].toArray(color, v * 3);
    camo[v] = part.camo ?? 0;
    const weights: Weight[] = part.bone ? [[BONES.indexOf(part.bone), 1]] : boneWeights(x, y, z);
    weights.forEach(([bone, weight], i) => {
      skinIndex[v * 4 + i] = bone;
      skinWeight[v * 4 + i] = weight;
    });
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('camo', new THREE.BufferAttribute(camo, 1));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
}

const LAYERING = 1e-5;

function outermost(parts: readonly Part[], boxes: readonly [P3, P3][], x: number, y: number, z: number) {
  let best = 0;
  let nearest = Infinity;
  for (let i = parts.length - 1; i >= 0; i--) {
    const [low, high] = boxes[i];
    const outside = Math.max(low[0] - x, x - high[0], low[1] - y, y - high[1], low[2] - z, z - high[2]);
    if (outside - i * LAYERING > nearest) continue;
    const d = distance(parts[i], x, y, z) - i * LAYERING;
    if (d < nearest) [best, nearest] = [i, d];
  }
  return best;
}

type Weight = [bone: number, weight: number];

const BONE_SHAPES = BONES.map((name): Shape => ({ cone: [...BIND[name]], r: [0, 0] }));
const SOFTNESS = 0.02;

function boneWeights(x: number, y: number, z: number): Weight[] {
  const near: Weight[] = [];
  BONES.forEach((name, i) => {
    if ((name.endsWith('L') && x < -0.005) || (name.endsWith('R') && x > 0.005)) return;
    let d = distance(BONE_SHAPES[i], x, y, z);
    if (name.startsWith('upperArm') && Math.abs(x) < 0.17) d += (0.17 - Math.abs(x)) * 1.2;
    if (name.startsWith('thigh') && y > 0.92) d += (y - 0.92) * 0.8;
    near.push([i, d]);
  });
  near.sort((a, b) => a[1] - b[1]);
  const closest = near[0][1];
  const held = near.slice(0, 4).map(([bone, d]): Weight => [bone, Math.exp((closest - d) / SOFTNESS)]);
  const sum = held.reduce((s, [, w]) => s + w, 0);
  return held.map(([bone, w]) => [bone, w / sum]);
}
