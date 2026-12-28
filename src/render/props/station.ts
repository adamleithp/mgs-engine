import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { box, corrugated, EACH_WAY, lathe, merge, type PropKit } from './kit';

export function wall(kit: PropKit) {
  const { w, h, d } = kit.size();
  const r = kit.random;
  const alongX = w > d;
  const long = Math.max(w, d);
  kit.add('concrete', box(w, h, d));
  if (h > 1.4) kit.add('darkConcrete', alongX ? box(w, 0.12, d + 0.12) : box(w + 0.12, 0.12, d), 0, h / 2 - 0.05);
  if (h > 1.4 && h < 3.2) {
    for (let a = -long / 2 + 1.8; a < long / 2 - 0.5; a += 3.6) {
      if (alongX) kit.add('concrete', box(0.3, h - 0.05, d + 0.14), a, -0.03, 0);
      else kit.add('concrete', box(w + 0.14, h - 0.05, 0.3), 0, -0.03, a);
    }
  }
  if (h >= 1.7) return;
  for (let i = 0; i < 5; i++) {
    const size = 0.12 + r() * 0.13;
    kit.add('concrete', new THREE.DodecahedronGeometry(size), (r() - 0.5) * long, -h / 2 + 0.68, 0.35 + r() * 0.5);
  }
}

export function bunker(kit: PropKit) {
  const { w, h, d } = kit.size();
  const front = d / 2;
  kit.add('concrete', box(w, h, d));
  kit.add('darkConcrete', box(w + 0.7, 0.28, d + 0.7), 0, h / 2 + 0.02);
  kit.add('steel', box(1.5, 2.2, 0.12), 0, -h / 2 + 1.4, front + 0.03);
  kit.add('darkConcrete', box(1.9, 0.18, 0.5), 0, -h / 2 + 2.65, front + 0.2);
  for (const x of [-3.3, 3.3]) kit.add('black', box(1.9, 0.34, 0.08), x, 0.45, front + 0.01);
  kit.add('lamp', box(0.12, 0.12, 0.12), 1.15, -h / 2 + 2.3, front + 0.08);
  kit.add('pale', box(1.6, 0.7, 1.2), 2.4, h / 2 + 0.5, -1);
  kit.add('steel', lathe(0.22, 0.22, 1.1, 12), -2.6, h / 2 + 0.65, 0.6);
}

export function hut(kit: PropKit) {
  const { w, h, d } = kit.size();
  const front = d / 2;
  kit.add('green', corrugated(w, h - 0.12, d), 0, 0.06);
  kit.add('steel', box(w + 0.1, 0.14, d + 0.1), 0, -h / 2 + 0.07);
  kit.add('pale', box(w + 0.7, 0.1, d + 0.8).rotateX(0.05), 0, h / 2 + 0.08);
  for (const x of [-1.9, 1.9]) {
    kit.add('steel', box(1.15, 0.75, 0.06), x, 0.3, front + 0.02);
    kit.add('black', box(1, 0.6, 0.07), x, 0.3, front + 0.03);
  }
  kit.add('pale', box(0.95, 1.95, 0.06), 0, -0.18, front + 0.02);
}

function posts(kit: PropKit, thickness: number, taller: number) {
  const { w, h, d } = kit.size();
  for (const x of EACH_WAY) {
    for (const z of EACH_WAY) kit.add('steel', box(thickness, h + taller, thickness), (x * (w - 0.1)) / 2, 0, (z * (d - 0.1)) / 2);
  }
}

export function container(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add(kit.random() > 0.5 ? 'ochre' : 'green', corrugated(w, h, d));
  posts(kit, 0.14, 0.04);
  for (const y of EACH_WAY) for (const z of EACH_WAY) kit.add('steel', box(w, 0.12, 0.1), 0, (y * (h - 0.1)) / 2, (z * (d - 0.06)) / 2);
}

export function crate(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add('green', box(w - 0.08, h - 0.08, d - 0.08));
  posts(kit, 0.1, 0);
  for (const y of EACH_WAY) {
    for (const end of EACH_WAY) {
      kit.add('steel', box(w, 0.09, 0.1), 0, (y * (h - 0.09)) / 2, (end * (d - 0.1)) / 2);
      kit.add('steel', box(0.1, 0.09, d), (end * (w - 0.1)) / 2, (y * (h - 0.09)) / 2);
    }
  }
}

export function barrier(kit: PropKit) {
  const { w, h, d } = kit.size();
  const half: [number, number][] = [[d / 2, -h / 2], [d / 2, -h / 2 + 0.25], [0.13, 0.02], [0.1, h / 2]];
  const profile = [...half, ...half.map(([x, y]): [number, number] => [-x, y]).reverse()].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.ExtrudeGeometry(new THREE.Shape(profile), { depth: w, bevelEnabled: false });
  kit.add('concrete', body.translate(0, 0, -w / 2).rotateY(Math.PI / 2));
  for (const x of [-0.7, 0.7]) kit.add('ochre', box(0.34, 0.1, 0.27), x, h / 2 - 0.14);
}

export function truck(kit: PropKit) {
  const { w, h, d } = kit.size();
  const base = -h / 2;
  kit.add('black', box(w, 0.16, 0.9), 0, base + 0.08);
  truckCab(kit, base, w, d);
  truckBed(kit, base, w, d);
  for (const x of [w / 2 - 0.85, -w / 2 + 0.75, -w / 2 + 1.75]) {
    for (const z of EACH_WAY) {
      kit.add('rubber', lathe(0.47, 0.47, 0.28, 22).rotateX(Math.PI / 2), x, base - 0.3, z * (d / 2 - 0.16));
      kit.add('steel', lathe(0.2, 0.2, 0.3, 14).rotateX(Math.PI / 2), x, base - 0.3, z * (d / 2 - 0.15));
    }
  }
}

const CAB = 1.75;

function truckCab(kit: PropKit, base: number, w: number, d: number) {
  const x = w / 2 - CAB / 2;
  kit.add('green', new RoundedBoxGeometry(CAB, 0.8, d, 3, 0.09), x, base + 0.52);
  kit.add('green', new RoundedBoxGeometry(CAB * 0.72, 0.72, d * 0.94, 3, 0.1), x - 0.2, base + 1.18);
  kit.add('black', box(0.03, 0.46, d * 0.8), x - 0.197 + CAB * 0.36, base + 1.2);
  for (const z of EACH_WAY) {
    kit.add('black', box(0.8, 0.42, 0.02), x - 0.2, base + 1.22, z * (d * 0.47 + 0.004));
    kit.add('pale', new THREE.SphereGeometry(0.11, 12, 8), w / 2 - 0.01, base + 0.5, z * 0.8);
  }
}

function truckBed(kit: PropKit, base: number, w: number, d: number) {
  const bed = w - CAB - 0.12;
  const x = -w / 2 + bed / 2;
  kit.add('timber', box(bed, 0.1, d), x, base + 0.25);
  for (const z of EACH_WAY) for (const y of [0.45, 0.72]) kit.add('green', box(bed, 0.2, 0.05), x, base + y, (z * (d - 0.05)) / 2);
  for (const end of EACH_WAY) kit.add('green', box(0.05, 0.55, d), x + (end * (bed - 0.05)) / 2, base + 0.55);
  const cover = new THREE.CylinderGeometry(d / 2, d / 2, bed, 20, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.62, 1);
  cover.computeVertexNormals();
  kit.add('canvas', cover, x, base + 0.8);
}

export function generator(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add('ochre', box(w, h - 0.2, d), 0, 0.1);
  kit.add('steel', box(w + 0.08, 0.14, d + 0.08), 0, -h / 2 + 0.07);
  for (let i = 0; i < 7; i++) kit.add('black', box(0.03, 0.045, d * 0.6), w / 2 + 0.004, -0.15 + i * 0.085);
  kit.add('rust', lathe(0.05, 0.05, 0.5, 10), -0.25, h / 2 + 0.2, 0.5);
}

export function awning(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add('rust', corrugated(w, h, d));
}

export function terminal(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add('pale', box(w, h, d));
  kit.add('black', box(w - 0.2, 0.5, 0.04), 0, 0.32, -d / 2 - 0.01);
  kit.add('screen', box(w - 0.32, 0.38, 0.04), 0, 0.32, -d / 2 - 0.02);
  kit.add('steel', box(w - 0.2, 0.06, 0.28), 0, -0.02, -d / 2 - 0.12);
}

export function barrel(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  const paint = (['green', 'ochre', 'rust'] as const)[Math.floor(kit.random() * 3)];
  kit.add(paint, lathe(radius, radius, halfHeight * 2, 18));
  for (const y of [-0.98, -0.33, 0.33, 0.98]) kit.add(paint, lathe(radius + 0.014, radius + 0.014, 0.035, 18), 0, y * halfHeight);
  kit.add('steel', lathe(radius - 0.03, radius - 0.03, 0.01, 18), 0, halfHeight + 0.003);
}

export function lamppost(kit: PropKit) {
  const { radius, halfHeight } = kit.shape('cylinder');
  kit.add('pole', lathe(radius * 0.7, radius, halfHeight * 2, 10));
  kit.add('steel', box(0.9, 0.06, 0.08), 0.4, halfHeight);
  kit.add('pale', box(0.42, 0.08, 0.2), 0.75, halfHeight - 0.04);
}

export function block(kit: PropKit) {
  const { w, h, d } = kit.size();
  kit.add(kit.solid.surface === 'concrete' ? 'darkConcrete' : 'steel', box(w, h, d));
}

const MAST = { height: 25, storeys: 11, foot: 2.4, wide: 2.1, narrow: 0.28 };

export function platform(kit: PropKit) {
  block(kit);
  relayMast(kit);
}

function relayMast(kit: PropKit) {
  const struts: THREE.BufferGeometry[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const strut = (a: THREE.Vector3, b: THREE.Vector3, radius: number) => {
    const lean = new THREE.Quaternion().setFromUnitVectors(up, b.clone().sub(a).normalize());
    struts.push(lathe(radius, radius, a.distanceTo(b), 6).applyQuaternion(lean).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
  };
  const corner = (storey: number, c: number) => {
    const t = storey / MAST.storeys;
    const half = MAST.wide * (1 - t) + MAST.narrow * t;
    const y = storey === 0 ? 0 : MAST.foot + (storey - 1) * ((MAST.height - MAST.foot) / (MAST.storeys - 1));
    return new THREE.Vector3([1, 1, -1, -1][c % 4] * half, y, [1, -1, -1, 1][c % 4] * half);
  };
  for (let storey = 0; storey < MAST.storeys; storey++) {
    for (let c = 0; c < 4; c++) {
      strut(corner(storey, c), corner(storey + 1, c), 0.065);
      strut(corner(storey + 1, c), corner(storey + 1, c + 1), 0.035);
      if (storey > 0) strut(corner(storey, c), corner(storey + 1, c + 1), 0.028);
    }
  }
  strut(new THREE.Vector3(0, MAST.height, 0), new THREE.Vector3(0, MAST.height + 4, 0), 0.04);
  kit.add('steel', merge(struts));
  for (const [y, yaw] of [[15, 0.6], [18.5, 3.3]]) {
    const dish = new THREE.SphereGeometry(0.95, 20, 10, 0, 6.3, 0, 0.95).rotateZ(-yaw).rotateX(-Math.PI / 2);
    kit.add('dish', dish, Math.sin(yaw) * 0.9, y, Math.cos(yaw) * 0.9);
  }
  kit.add('lamp', new THREE.SphereGeometry(0.16, 12, 8), 0, MAST.height + 4);
}
