import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, EACH_WAY, lathe, merge, type PropKit } from './kit';

export function bale(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const across = (r: number, width: number) => lathe(r, r, width, 26).rotateZ(Math.PI / 2);
  kit.add('straw', across(radius, halfHeight * 2));
  for (const end of EACH_WAY) {
    for (const k of [0.75, 0.5, 0.25]) kit.add('straw', across(radius * k, 0.02), end * (halfHeight + 0.024 * (1.2 - k)));
  }
  for (const x of [-0.5, 0, 0.5]) kit.add('cutWood', across(radius + 0.006, 0.02), x * halfHeight);
}

export function reel(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const across = (r: number, width: number) => lathe(r, r, width, 26).rotateZ(Math.PI / 2);
  for (const end of EACH_WAY) kit.add('timber', across(radius, 0.07), end * (halfHeight - 0.035));
  kit.add('rubber', across(radius * 0.62, halfHeight * 2 - 0.1));
  kit.add('steel', across(0.09, halfHeight * 2 + 0.03));
}

export function pallets(kit: PropKit) {
  const { w, h, d } = kit.size();
  const LAYER = 0.145;
  for (let layer = 0; layer < Math.round(h / LAYER); layer++) {
    const y = -h / 2 + 0.07 + layer * LAYER;
    for (let i = 0; i < 6; i++) kit.add('timber', box(0.13, 0.025, d), -w / 2 + 0.08 + (i * (w - 0.16)) / 5, y + 0.055);
    for (const z of [-1, 0, 1]) kit.add('timber', box(w, 0.09, 0.09), 0, y, (z * (d - 0.1)) / 2);
  }
}

export function woodpile(kit: PropKit) {
  const { w, h, d } = kit.size();
  const r = kit.random;
  const LOG = 0.125;
  const logs: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  for (let row = 0, y = -h / 2 + LOG; y < h / 2 - LOG * 0.4; row++, y += LOG * 1.72) {
    for (let x = -w / 2 + LOG + (row % 2) * LOG; x < w / 2 - LOG * 0.6; x += LOG * 2.02) {
      const k = LOG * (0.86 + r() * 0.16);
      const lay = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2).translate(x, y, (r() - 0.5) * 0.02);
      logs.push(lay(lathe(k, k, d * 0.97, 9, 1, true)));
      ends.push(lay(lathe(k * 0.98, k * 0.98, d * 0.96, 9)));
    }
  }
  kit.add('bark', merge(logs));
  kit.add('cutWood', merge(ends));
  for (const end of EACH_WAY) kit.add('bark', lathe(0.05, 0.05, h + 0.25, 7), end * (w / 2 + 0.03), 0.1);
}

const lengthways = ({ w, d }: { w: number; d: number }) => ({ long: Math.max(w, d), thick: Math.min(w, d), turn: w > d ? 0 : Math.PI / 2 });

export function logWall(kit: PropKit) {
  const size = kit.size();
  const { long, turn } = lengthways(size);
  const r = kit.random;
  const logs: THREE.BufferGeometry[] = [];
  for (let y = -size.h / 2 + 0.13; y < size.h / 2; y += 0.245) {
    logs.push(lathe(0.13, 0.13, long + 0.3 * r(), 8).rotateZ(Math.PI / 2).translate((r() - 0.5) * 0.15, y, 0));
  }
  kit.add('bark', merge(logs).rotateY(turn));
}

export function wattle(kit: PropKit) {
  const size = kit.size();
  const { long, thick, turn } = lengthways(size);
  const r = kit.random;
  const { h } = size;
  const parts: THREE.BufferGeometry[] = [];
  const stakes = Math.round(long / 0.5);
  for (let i = 0; i <= stakes; i++) parts.push(lathe(0.035, 0.045, h + 0.2 + r() * 0.12, 6).translate(-long / 2 + (i * long) / stakes, 0.06, 0));
  for (let row = 0, y = -h / 2 + 0.05; y < h / 2; row++, y += 0.052) {
    const g = new THREE.BoxGeometry(long + r() * 0.2, 0.045, 0.03, Math.round(long * 4), 1, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * Math.PI * 2 + (row % 2) * Math.PI) * thick * 0.34);
    g.computeVertexNormals();
    parts.push(g.translate(0, y, 0));
  }
  kit.add('timber', merge(parts).rotateY(turn));
}

export function bridge(kit: PropKit) {
  const { w, d } = kit.size();
  const r = kit.random;
  for (let z = -d / 2 + 0.12; z < d / 2; z += 0.25) {
    const width = w * (0.96 + r() * 0.06);
    const x = (r() - 0.5) * 0.05;
    kit.add('timber', box(width, 0.07, 0.22).rotateY((r() - 0.5) * 0.04), x, 0.045, z);
  }
  for (const x of EACH_WAY) {
    kit.add('bark', box(0.16, 0.16, d), x * 0.75, -0.06);
    for (const z of [-1.5, 1.5]) kit.add('bark', lathe(0.09, 0.1, 2.4, 8), x * 0.8, -1.2, z);
  }
}

export function cart(kit: PropKit) {
  const { w, h, d } = kit.size();
  const floor = -h / 2;
  kit.add('timber', box(w, 0.1, d), 0, floor + 0.05);
  for (const z of EACH_WAY) for (const y of [0.2, 0.42]) kit.add('timber', box(w, 0.17, 0.05), 0, floor + y, (z * (d - 0.05)) / 2);
  for (const x of EACH_WAY) kit.add('timber', box(0.05, 0.4, d), (x * (w - 0.05)) / 2, floor + 0.3);
  for (const z of EACH_WAY) {
    const wheel = z * (d / 2 + 0.12);
    kit.add('timber', new THREE.TorusGeometry(0.44, 0.045, 8, 24), 0.3, floor - 0.1, wheel);
    for (let i = 0; i < 4; i++) kit.add('timber', box(0.86, 0.05, 0.04).rotateZ((i * Math.PI) / 4), 0.3, floor - 0.1, wheel);
    kit.add('timber', box(1.7, 0.07, 0.07).rotateZ(-0.2), w / 2 + 0.7, floor - 0.02, z * 0.4);
  }
}

type Laying = { width: number; height: number; block(kit: PropKit, depth: number): THREE.BufferGeometry; tilt: number };

function courses(kit: PropKit, { width, height, block, tilt }: Laying) {
  const { w, h, d } = kit.size();
  const r = kit.random;
  const blocks: THREE.BufferGeometry[] = [];
  for (let row = 0; row < Math.ceil(h / height); row++) {
    for (let i = 0; i <= Math.ceil(w / width); i++) {
      const x = -w / 2 + (i + (row % 2 ? 0.5 : 0)) * width;
      if (x > w / 2) continue;
      blocks.push(
        block(kit, d)
          .rotateY((r() - 0.5) * tilt)
          .rotateZ((r() - 0.5) * 0.12)
          .translate(x, -h / 2 + (row + 0.45) * height, (r() - 0.5) * 0.05),
      );
    }
  }
  return merge(blocks);
}

export const fieldWall = (kit: PropKit) =>
  kit.add(
    'stones',
    courses(kit, {
      width: 0.46,
      height: 0.25,
      tilt: 0.3,
      block: ({ random: r }, d) => new RoundedBoxGeometry(0.46 * (0.8 + r() * 0.4), 0.25 * (0.95 + r() * 0.25), d * (0.85 + r() * 0.3), 1, 0.05),
    }),
  );

export const sandbags = (kit: PropKit) =>
  kit.add('canvas', courses(kit, { width: 0.6, height: 0.2, tilt: 0.12, block: (_, d) => new RoundedBoxGeometry(0.624, 0.224, d * 1.02, 2, 0.1) }));
