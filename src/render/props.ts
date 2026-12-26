import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { Level, Solid } from '../engine/level';
import { createRng } from '../engine/math';
import { surfaceMaterial } from './surfaceMaterial';

const seedOf = (s: Solid) => Math.floor(Math.abs(s.pos.x * 91.7 + s.pos.z * 37.3) * 10) + 1;

/** Corrugated sheet box: ridges run vertically around the sides. */
function corrugated(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d, Math.round(w / 0.07), 1, Math.round(d / 0.07));
  const p = g.attributes.position as THREE.BufferAttribute;
  const n = g.attributes.normal as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > 0.5) continue;
    const alongX = Math.abs(n.getZ(i)) > 0.5;
    const a = alongX ? p.getX(i) : p.getZ(i);
    const edge = Math.abs(a) > (alongX ? w : d) / 2 - 0.06;
    const ridge = edge ? 0 : (Math.sin((a / 0.28) * Math.PI * 2) > 0 ? 1 : 0) * 0.045;
    if (alongX) p.setZ(i, p.getZ(i) - Math.sign(n.getZ(i)) * ridge);
    else p.setX(i, p.getX(i) - Math.sign(n.getX(i)) * ridge);
  }
  g.computeVertexNormals();
  return g;
}

export function createProps(level: Level) {
  const group = new THREE.Group();
  const M = {
    concrete: surfaceMaterial('concrete', { size: 3.2, bump: 1.2 }),
    darkConcrete: surfaceMaterial('concrete', { size: 2.2, tint: '#8f8c84', bump: 1.2 }),
    rock: surfaceMaterial('rock', { size: 2.6, bump: 2.2 }),
    stones: surfaceMaterial('rock', { size: 1.1, tint: '#d8d2c4', bump: 2 }),
    bark: surfaceMaterial('bark', { size: 1.2, tint: '#d6c4ae', bump: 2.2 }),
    green: surfaceMaterial('metal', { size: 2.4, tint: '#7f8a72', roughness: 0.62, metalness: 0.25, bump: 0.5 }),
    ochre: surfaceMaterial('metal', { size: 2.4, tint: '#c08a4a', roughness: 0.6, metalness: 0.25, bump: 0.5 }),
    pale: surfaceMaterial('metal', { size: 2.4, tint: '#c9ccc4', roughness: 0.6, metalness: 0.25, bump: 0.5 }),
    steel: surfaceMaterial('metal', { size: 1.4, tint: '#7c8086', roughness: 0.5, metalness: 0.5, bump: 0.5 }),
    canvas: surfaceMaterial('concrete', { size: 0.9, tint: '#c9ae7c', bump: 1.2 }),
    black: new THREE.MeshStandardMaterial({ color: '#141617', roughness: 0.35, metalness: 0.2 }),
    lamp: new THREE.MeshStandardMaterial({ color: '#201208', emissive: '#ff5a2a', emissiveIntensity: 3 }),
    screen: new THREE.MeshStandardMaterial({ color: '#0a1512', emissive: '#7fe0c0', emissiveIntensity: 1.5 }),
  };

  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const o = new THREE.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = o.receiveShadow = true;
    parent.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

  for (const s of level.solids) {
    if (s.look === 'tree') continue;
    const o = new THREE.Group();
    o.position.set(s.pos.x, s.pos.y, s.pos.z);
    o.rotation.y = s.yaw;
    group.add(o);
    const r = createRng(seedOf(s));

    if (s.shape.type === 'hull') {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i < s.shape.points.length; i += 3) pts.push(new THREE.Vector3().fromArray(s.shape.points, i));
      mesh(new ConvexGeometry(pts), M.rock, o);
      continue;
    }
    if (s.shape.type === 'cylinder') {
      const g = new THREE.CylinderGeometry(s.shape.radius * 0.88, s.shape.radius, s.shape.halfHeight * 2, 14, 5);
      g.rotateZ(Math.PI / 2);
      mesh(g, M.bark, o);
      for (let i = 0; i < 3; i++) {
        const stub = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.35, 6), M.bark, o, (r() - 0.5) * s.shape.halfHeight * 1.5, s.shape.radius * 0.9, 0);
        stub.rotation.set((r() - 0.5) * 1.6, 0, (r() - 0.5) * 1.2);
      }
      continue;
    }

    const [w, h, d] = [s.shape.hx * 2, s.shape.hy * 2, s.shape.hz * 2];
    switch (s.look) {
      case 'wall': {
        mesh(box(w, h, d), M.concrete, o);
        if (h > 1.4) mesh(box(w + (w > d ? 0 : 0.12), 0.12, d + (w > d ? 0.12 : 0)), M.darkConcrete, o, 0, h / 2 - 0.05, 0);
        const long = Math.max(w, d);
        for (let a = -long / 2 + 1.8; a < long / 2 - 0.5; a += 3.6) {
          if (h > 1.4 && h < 3.2) mesh(box(w > d ? 0.3 : w + 0.14, h - 0.05, w > d ? d + 0.14 : 0.3), M.concrete, o, w > d ? a : 0, -0.03, w > d ? 0 : a);
        }
        if (h < 1.7) {
          for (let i = 0; i < 5; i++) mesh(new THREE.DodecahedronGeometry(0.12 + r() * 0.13), M.concrete, o, (r() - 0.5) * long, -h / 2 + 0.68, 0.35 + r() * 0.5);
        }
        break;
      }
      case 'bunker': {
        mesh(box(w, h, d), M.concrete, o);
        mesh(box(w + 0.7, 0.28, d + 0.7), M.darkConcrete, o, 0, h / 2 + 0.02, 0);
        mesh(box(1.5, 2.2, 0.12), M.steel, o, 0, -h / 2 + 1.4, d / 2 + 0.03);
        mesh(box(1.9, 0.18, 0.5), M.darkConcrete, o, 0, -h / 2 + 2.65, d / 2 + 0.2);
        for (const x of [-3.3, 3.3]) mesh(box(1.9, 0.34, 0.08), M.black, o, x, 0.45, d / 2 + 0.01);
        mesh(box(0.12, 0.12, 0.12), M.lamp, o, 1.15, -h / 2 + 2.3, d / 2 + 0.08);
        mesh(box(1.6, 0.7, 1.2), M.pale, o, 2.4, h / 2 + 0.5, -1);
        const duct = mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.1, 12), M.steel, o, -2.6, h / 2 + 0.65, 0.6);
        duct.rotation.y = 0.3;
        break;
      }
      case 'hut': {
        mesh(corrugated(w, h - 0.12, d), M.green, o, 0, 0.06, 0);
        mesh(box(w + 0.1, 0.14, d + 0.1), M.steel, o, 0, -h / 2 + 0.07, 0);
        const roof = mesh(box(w + 0.7, 0.1, d + 0.8), M.pale, o, 0, h / 2 + 0.08, 0);
        roof.rotation.x = 0.05;
        for (const x of [-1.9, 1.9]) {
          mesh(box(1.15, 0.75, 0.06), M.steel, o, x, 0.3, d / 2 + 0.02);
          mesh(box(1, 0.6, 0.07), M.black, o, x, 0.3, d / 2 + 0.03);
        }
        mesh(box(0.95, 1.95, 0.06), M.pale, o, 0, -0.18, d / 2 + 0.02);
        break;
      }
      case 'container': {
        mesh(corrugated(w, h, d), r() > 0.5 ? M.ochre : M.green, o);
        for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(box(0.14, h + 0.04, 0.14), M.steel, o, (x * (w - 0.1)) / 2, 0, (z * (d - 0.1)) / 2);
        for (const y of [-1, 1]) for (const z of [-1, 1]) mesh(box(w, 0.12, 0.1), M.steel, o, 0, (y * (h - 0.1)) / 2, (z * (d - 0.06)) / 2);
        break;
      }
      case 'crate': {
        mesh(box(w - 0.08, h - 0.08, d - 0.08), M.green, o);
        for (const x of [-1, 1]) for (const z of [-1, 1]) mesh(box(0.1, h, 0.1), M.steel, o, (x * (w - 0.1)) / 2, 0, (z * (d - 0.1)) / 2);
        for (const y of [-1, 1]) {
          for (const e of [-1, 1]) {
            mesh(box(w, 0.09, 0.1), M.steel, o, 0, (y * (h - 0.09)) / 2, (e * (d - 0.1)) / 2);
            mesh(box(0.1, 0.09, d), M.steel, o, (e * (w - 0.1)) / 2, (y * (h - 0.09)) / 2, 0);
          }
        }
        break;
      }
      case 'fieldwall':
      case 'sandbags': {
        const bags = s.look === 'sandbags';
        const [bw, bh] = bags ? [0.6, 0.2] : [0.46, 0.25];
        const parts: THREE.BufferGeometry[] = [];
        const rows = Math.ceil(h / bh);
        for (let j = 0; j < rows; j++) {
          const n = Math.ceil(w / bw);
          for (let i = 0; i <= n; i++) {
            const x = -w / 2 + (i + (j % 2 ? 0.5 : 0)) * bw;
            if (x > w / 2) continue;
            const g = bags
              ? new RoundedBoxGeometry(bw * 1.04, bh * 1.12, d * 1.02, 3, 0.1)
              : new RoundedBoxGeometry(bw * (0.8 + r() * 0.4), bh * (0.95 + r() * 0.25), d * (0.85 + r() * 0.3), 1, 0.05);
            g.rotateY((r() - 0.5) * (bags ? 0.12 : 0.3));
            g.rotateZ((r() - 0.5) * 0.12);
            g.translate(x, -h / 2 + (j + 0.45) * bh, (r() - 0.5) * 0.05);
            parts.push(g);
          }
        }
        mesh(BufferGeometryUtils.mergeGeometries(parts), bags ? M.canvas : M.stones, o);
        break;
      }
      case 'terminal': {
        mesh(box(w, h, d), M.pale, o);
        mesh(box(w - 0.2, 0.5, 0.04), M.black, o, 0, 0.32, -d / 2 - 0.01);
        mesh(box(w - 0.32, 0.38, 0.04), M.screen, o, 0, 0.32, -d / 2 - 0.02);
        mesh(box(w - 0.2, 0.06, 0.28), M.steel, o, 0, -0.02, -d / 2 - 0.12);
        break;
      }
      default:
        mesh(box(w, h, d), s.surface === 'concrete' ? M.darkConcrete : M.steel, o);
    }
  }

  // The relay mast: the landmark you can see from anywhere.
  const platform = level.solids.find((s) => s.look === 'platform');
  if (platform) {
    const mast = new THREE.Group();
    mast.position.set(platform.pos.x, platform.pos.y, platform.pos.z);
    const parts: THREE.BufferGeometry[] = [];
    const strut = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const g = new THREE.CylinderGeometry(r, r, a.distanceTo(b), 6);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()));
      g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
      parts.push(g);
    };
    const H = 25;
    const LEVELS = 11;
    const corner = (l: number, c: number) => {
      const t = l / LEVELS;
      const half = 2.1 * (1 - t) + 0.28 * t;
      return new THREE.Vector3([1, 1, -1, -1][c % 4] * half, 2.4 * (l > 0 ? 1 : 0) + Math.max(0, l - 1) * ((H - 2.4) / (LEVELS - 1)), [1, -1, -1, 1][c % 4] * half);
    };
    for (let l = 0; l < LEVELS; l++) {
      for (let c = 0; c < 4; c++) {
        strut(corner(l, c), corner(l + 1, c), 0.065);
        strut(corner(l + 1, c), corner(l + 1, c + 1), 0.035);
        if (l > 0) strut(corner(l, c), corner(l + 1, c + 1), 0.028);
      }
    }
    strut(new THREE.Vector3(0, H, 0), new THREE.Vector3(0, H + 4, 0), 0.04);
    mesh(BufferGeometryUtils.mergeGeometries(parts), M.steel, mast);
    for (const [y, a] of [[15, 0.6], [18.5, 3.3]]) {
      const dish = mesh(new THREE.SphereGeometry(0.95, 20, 10, 0, 6.3, 0, 0.95), M.pale, mast, Math.sin(a) * 0.9, y, Math.cos(a) * 0.9);
      dish.rotation.set(-Math.PI / 2, 0, -a, 'YXZ');
      (dish.material as THREE.Material).side = THREE.DoubleSide;
    }
    mesh(new THREE.SphereGeometry(0.16, 12, 8), M.lamp, mast, 0, H + 4, 0);
    group.add(mast);
  }
  group.traverse((o) => {
    o.updateMatrix();
    o.matrixAutoUpdate = false;
  });
  return group;
}
