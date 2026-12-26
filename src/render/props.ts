import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import type { Level, Solid } from '../engine/world/level';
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
    dish: Object.assign(surfaceMaterial('metal', { size: 2.4, tint: '#c9ccc4', roughness: 0.6, metalness: 0.25, bump: 0.5 }), { side: THREE.DoubleSide }),
    steel: surfaceMaterial('metal', { size: 1.4, tint: '#7c8086', roughness: 0.5, metalness: 0.5, bump: 0.5 }),
    deadwood: surfaceMaterial('bark', { size: 1.2, tint: '#e2d6c4', bump: 2.2, dissolve: true }),
    pole: surfaceMaterial('metal', { size: 1.4, tint: '#7c8086', roughness: 0.5, metalness: 0.5, bump: 0.5, dissolve: true }),
    canvas: surfaceMaterial('concrete', { size: 0.9, tint: '#c9ae7c', bump: 1.2 }),
    black: new THREE.MeshStandardMaterial({ color: '#141617', roughness: 0.35, metalness: 0.2 }),
    timber: surfaceMaterial('bark', { size: 1.6, tint: '#e6cfa8', bump: 1.4 }),
    cutWood: new THREE.MeshStandardMaterial({ color: '#b08a58', roughness: 0.95 }),
    hollow: surfaceMaterial('bark', { size: 1.9, tint: '#e0c39c', bump: 1.6 }),
    straw: surfaceMaterial('grass', { size: 0.8, tint: '#efdca6', bump: 1.6 }),
    rust: surfaceMaterial('metal', { size: 1.2, tint: '#b0713f', roughness: 0.8, metalness: 0.2, bump: 0.7 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#1b1a18', roughness: 0.9 }),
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
    if (s.shape.type === 'pipe') {
      const { halfLength: l, radius: R, thickness: t } = s.shape;
      const drain = s.look === 'drain';
      const wobble = (x: number, a: number) => (drain ? 0 : Math.sin(a * 3 + x * 0.9) * 0.03 + Math.sin(a * 7 + x * 2.1) * 0.015);
      const tube = (rad: number, rough: number) => {
        const g = new THREE.CylinderGeometry(rad, rad, l * 2, 28, 8, true);
        g.rotateZ(Math.PI / 2);
        const p = g.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getY(i), p.getZ(i));
          const x = p.getX(i);
          // Rotten ends are ragged, sawn or cast ones are not.
          const end = Math.abs(x) > l * 0.99 && !drain ? 1 + Math.sin(a * 5 + s.yaw) * 0.045 + Math.sin(a * 11) * 0.02 : 1;
          const k = 1 + wobble(x, a) * rough;
          p.setXYZ(i, x * end, p.getY(i) * k, p.getZ(i) * k);
        }
        g.computeVertexNormals();
        return g;
      };
      mesh(tube(R, 1), drain ? M.concrete : M.bark, o);
      const inner = tube(R - t, 0.6);
      const idx = inner.index!;
      for (let i = 0; i < idx.count; i += 3) {
        const a = idx.getX(i);
        idx.setX(i, idx.getX(i + 1));
        idx.setX(i + 1, a);
      }
      inner.computeVertexNormals();
      mesh(inner, drain ? M.darkConcrete : M.hollow, o);
      for (const e of [-1, 1]) {
        const ring = new THREE.RingGeometry(R - t, R, 28);
        ring.rotateY((e * Math.PI) / 2);
        const p = ring.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < p.count; i++) {
          const a = Math.atan2(p.getY(i), p.getZ(i));
          const end = drain ? 1 : 1 + Math.sin(a * 5 + s.yaw) * 0.045 + Math.sin(a * 11) * 0.02;
          p.setX(i, e * l * end);
        }
        mesh(ring, drain ? M.concrete : M.cutWood, o);
        if (drain) {
          const collar = new THREE.TorusGeometry(R, 0.045, 8, 28);
          collar.rotateY(Math.PI / 2);
          mesh(collar, M.concrete, o, e * (l - 0.12));
        }
      }
      if (!drain) {
        for (let i = 0; i < 4; i++) {
          const a = 0.5 + r() * 2.1;
          const stub = mesh(new THREE.CylinderGeometry(0.05, 0.11, 0.6, 7), M.bark, o, (r() - 0.5) * l * 1.5, Math.sin(a) * (R + 0.18), Math.cos(a) * (R + 0.18));
          stub.rotation.set(Math.PI / 2 - a, 0, (r() - 0.5) * 0.7);
        }
      }
      continue;
    }
    if (s.shape.type === 'cylinder' && s.look !== 'log') {
      const { radius: R, halfHeight: H } = s.shape;
      const drum = (r0: number, r1: number, h: number, m: THREE.Material, y = 0, sides = 18) => mesh(new THREE.CylinderGeometry(r0, r1, h, sides), m, o, 0, y, 0);
      if (s.look === 'barrel') {
        const m = [M.green, M.ochre, M.rust][Math.floor(r() * 3)];
        drum(R, R, H * 2, m);
        for (const y of [-0.98, -0.33, 0.33, 0.98]) drum(R + 0.014, R + 0.014, 0.035, m, y * H);
        drum(R - 0.03, R - 0.03, 0.01, M.steel, H + 0.003);
      } else if (s.look === 'stump') {
        drum(R, R * 1.35, H * 2, M.bark, 0, 13);
        drum(R * 0.93, R * 0.93, 0.02, M.cutWood, H + 0.005, 13);
      } else if (s.look === 'snag') {
        drum(0.06, R * 1.25, H * 2, M.deadwood, 0, 9);
        for (let i = 0; i < 9; i++) {
          const a = r() * 6.28;
          const len = 0.5 + r() * 1.1;
          const g = new THREE.CylinderGeometry(0.012, 0.045, len, 6);
          g.translate(0, len / 2, 0);
          const b = mesh(g, M.deadwood, o, 0, H * (-0.1 + r() * 1), 0);
          b.rotation.set(0, a, 0.7 + r() * 0.6, 'YXZ');
        }
      } else if (s.look === 'well') {
        const parts: THREE.BufferGeometry[] = [];
        for (let row = 0; row < 6; row++) {
          for (let i = 0; i < 12; i++) {
            const g = new RoundedBoxGeometry(0.42, 0.23, 0.26, 1, 0.04);
            g.translate(0, 0, R - 0.1);
            g.rotateY(((i + (row % 2) / 2) / 12) * 6.283 + (r() - 0.5) * 0.05);
            g.translate(0, H - 0.1 - row * 0.23, 0);
            parts.push(g);
          }
        }
        mesh(BufferGeometryUtils.mergeGeometries(parts), M.stones, o);
        drum(R - 0.2, R - 0.2, 0.02, M.black, H - 0.35);
        drum(R - 0.02, R - 0.02, 0.05, M.timber, H - 0.02, 7).scale.set(0.6, 1, 1.02);
      } else if (s.look === 'bale' || s.look === 'reel') {
        const across = (rad: number, w: number, m: THREE.Material, x = 0) => {
          const g = new THREE.CylinderGeometry(rad, rad, w, 26);
          g.rotateZ(Math.PI / 2);
          return mesh(g, m, o, x);
        };
        if (s.look === 'bale') {
          across(R, H * 2, M.straw);
          for (const e of [-1, 1]) for (const k of [0.75, 0.5, 0.25]) across(R * k, 0.02, M.straw, e * (H + 0.012 * (1.2 - k) * 2));
          for (const x of [-0.5, 0, 0.5]) across(R + 0.006, 0.02, M.cutWood, x * H);
        } else {
          for (const e of [-1, 1]) across(R, 0.07, M.timber, e * (H - 0.035));
          across(R * 0.62, H * 2 - 0.1, M.rubber);
          across(0.09, H * 2 + 0.03, M.steel);
        }
      } else if (s.look === 'lamppost') {
        drum(R * 0.7, R, H * 2, M.pole, 0, 10);
        mesh(box(0.9, 0.06, 0.08), M.steel, o, 0.4, H, 0);
        mesh(box(0.42, 0.08, 0.2), M.pale, o, 0.75, H - 0.04, 0);
      } else drum(R, R, H * 2, M.steel);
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
      case 'barrier': {
        const p = new THREE.Shape([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, -h / 2 + 0.25], [0.13, 0.02], [0.1, h / 2], [-0.1, h / 2], [-0.13, 0.02], [-d / 2, -h / 2 + 0.25]].map(([a, b]) => new THREE.Vector2(a, b)));
        const g = new THREE.ExtrudeGeometry(p, { depth: w, bevelEnabled: false });
        g.translate(0, 0, -w / 2);
        g.rotateY(Math.PI / 2);
        mesh(g, M.concrete, o);
        for (const x of [-0.7, 0.7]) mesh(box(0.34, 0.1, 0.27), M.ochre, o, x, h / 2 - 0.14, 0);
        break;
      }
      case 'pallets': {
        const n = Math.round(h / 0.145);
        for (let j = 0; j < n; j++) {
          const y = -h / 2 + 0.07 + j * 0.145;
          for (let i = 0; i < 6; i++) mesh(box(0.13, 0.025, d), M.timber, o, -w / 2 + 0.08 + (i * (w - 0.16)) / 5, y + 0.055, 0);
          for (const z of [-1, 0, 1]) mesh(box(w, 0.09, 0.09), M.timber, o, 0, y, (z * (d - 0.1)) / 2);
        }
        break;
      }
      case 'woodpile': {
        const parts: THREE.BufferGeometry[] = [];
        const ends: THREE.BufferGeometry[] = [];
        const R = 0.125;
        for (let j = 0, y = -h / 2 + R; y < h / 2 - R * 0.4; j++, y += R * 1.72) {
          for (let x = -w / 2 + R + (j % 2) * R; x < w / 2 - R * 0.6; x += R * 2.02) {
            const k = R * (0.86 + r() * 0.16);
            const at = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2).translate(x, y, (r() - 0.5) * 0.02);
            parts.push(at(new THREE.CylinderGeometry(k, k, d * 0.97, 9, 1, true)));
            ends.push(at(new THREE.CylinderGeometry(k * 0.98, k * 0.98, d * 0.96, 9)));
          }
        }
        mesh(BufferGeometryUtils.mergeGeometries(parts), M.bark, o);
        mesh(BufferGeometryUtils.mergeGeometries(ends), M.cutWood, o);
        for (const e of [-1, 1]) mesh(new THREE.CylinderGeometry(0.05, 0.05, h + 0.25, 7), M.bark, o, e * (w / 2 + 0.03), 0.1, 0);
        break;
      }
      case 'timber':
      case 'wattle': {
        const long = Math.max(w, d);
        const thick = Math.min(w, d);
        const turn = w > d ? 0 : Math.PI / 2;
        const parts: THREE.BufferGeometry[] = [];
        if (s.look === 'timber') {
          for (let y = -h / 2 + 0.13; y < h / 2; y += 0.245) {
            const g = new THREE.CylinderGeometry(0.13, 0.13, long + 0.3 * r(), 8);
            parts.push(g.rotateZ(Math.PI / 2).translate((r() - 0.5) * 0.15, y, 0));
          }
        } else {
          for (let x = -long / 2; x <= long / 2 + 0.01; x += long / Math.round(long / 0.5)) parts.push(new THREE.CylinderGeometry(0.035, 0.045, h + 0.2 + r() * 0.12, 6).translate(x, 0.06, 0));
          for (let y = -h / 2 + 0.05, j = 0; y < h / 2; y += 0.052, j++) {
            const g = new THREE.BoxGeometry(long + r() * 0.2, 0.045, 0.03, Math.round(long * 5), 1, 1);
            const p = g.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sin(p.getX(i) * 6.28 + (j % 2) * Math.PI) * thick * 0.34);
            g.computeVertexNormals();
            parts.push(g.translate(0, y, 0));
          }
        }
        mesh(BufferGeometryUtils.mergeGeometries(parts), s.look === 'timber' ? M.bark : M.timber, o).rotation.y = turn;
        break;
      }
      case 'bridge': {
        for (let z = -d / 2 + 0.12; z < d / 2; z += 0.25) mesh(box(w * (0.96 + r() * 0.06), 0.07, 0.22), M.timber, o, (r() - 0.5) * 0.05, 0.045, z).rotation.y = (r() - 0.5) * 0.04;
        for (const x of [-1, 1]) {
          mesh(box(0.16, 0.16, d), M.bark, o, x * 0.75, -0.06, 0);
          for (const z of [-1.5, 1.5]) mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.4, 8), M.bark, o, x * 0.8, -1.2, z);
        }
        break;
      }
      case 'cart': {
        mesh(box(w, 0.1, d), M.timber, o, 0, -h / 2 + 0.05, 0);
        for (const z of [-1, 1]) for (const y of [0, 0.22]) mesh(box(w, 0.17, 0.05), M.timber, o, 0, -h / 2 + 0.2 + y, (z * (d - 0.05)) / 2);
        for (const x of [-1, 1]) mesh(box(0.05, 0.4, d), M.timber, o, (x * (w - 0.05)) / 2, -h / 2 + 0.3, 0);
        for (const z of [-1, 1]) {
          mesh(new THREE.TorusGeometry(0.44, 0.045, 8, 24), M.timber, o, 0.3, -h / 2 - 0.1, z * (d / 2 + 0.12));
          for (let i = 0; i < 4; i++) mesh(box(0.86, 0.05, 0.04), M.timber, o, 0.3, -h / 2 - 0.1, z * (d / 2 + 0.12)).rotation.z = (i * Math.PI) / 4;
          mesh(box(1.7, 0.07, 0.07), M.timber, o, w / 2 + 0.7, -h / 2 - 0.02, z * 0.4).rotation.z = -0.2;
        }
        break;
      }
      case 'truck': {
        // The solid is the body above the axles, so there is room to lie underneath.
        const y0 = -h / 2;
        mesh(box(w, 0.16, 0.9), M.black, o, 0, y0 + 0.08, 0);
        const cab = 1.75;
        const cx = w / 2 - cab / 2;
        mesh(new RoundedBoxGeometry(cab, 0.8, d, 3, 0.09), M.green, o, cx, y0 + 0.52, 0);
        mesh(new RoundedBoxGeometry(cab * 0.72, 0.72, d * 0.94, 3, 0.1), M.green, o, cx - 0.2, y0 + 1.18, 0);
        mesh(box(0.03, 0.46, d * 0.8), M.black, o, cx - 0.2 + cab * 0.36 + 0.003, y0 + 1.2, 0);
        for (const z of [-1, 1]) {
          mesh(box(0.8, 0.42, 0.02), M.black, o, cx - 0.2, y0 + 1.22, z * (d * 0.47 + 0.004));
          mesh(new THREE.SphereGeometry(0.11, 12, 8), M.pale, o, w / 2 - 0.01, y0 + 0.5, z * 0.8);
        }
        const bed = w - cab - 0.12;
        const bx = -w / 2 + bed / 2;
        mesh(box(bed, 0.1, d), M.timber, o, bx, y0 + 0.25, 0);
        for (const z of [-1, 1]) for (const y of [0.45, 0.72]) mesh(box(bed, 0.2, 0.05), M.green, o, bx, y0 + y, (z * (d - 0.05)) / 2);
        for (const x of [-1, 1]) mesh(box(0.05, 0.55, d), M.green, o, bx + (x * (bed - 0.05)) / 2, y0 + 0.55, 0);
        // Canvas over hoops.
        const cover = new THREE.CylinderGeometry(d / 2, d / 2, bed, 20, 1, false, 0, Math.PI);
        cover.rotateZ(Math.PI / 2).rotateX(0).scale(1, 0.62, 1);
        cover.computeVertexNormals();
        mesh(cover, M.canvas, o, bx, y0 + 0.8, 0);
        for (const x of [w / 2 - 0.85, -w / 2 + 0.75, -w / 2 + 1.75]) {
          for (const z of [-1, 1]) {
            const tyre = new THREE.CylinderGeometry(0.47, 0.47, 0.28, 22);
            tyre.rotateX(Math.PI / 2);
            mesh(tyre, M.rubber, o, x, y0 - 0.3, z * (d / 2 - 0.16));
            const hub = new THREE.CylinderGeometry(0.2, 0.2, 0.3, 14);
            hub.rotateX(Math.PI / 2);
            mesh(hub, M.steel, o, x, y0 - 0.3, z * (d / 2 - 0.15));
          }
        }
        break;
      }
      case 'generator': {
        mesh(box(w, h - 0.2, d), M.ochre, o, 0, 0.1, 0);
        mesh(box(w + 0.08, 0.14, d + 0.08), M.steel, o, 0, -h / 2 + 0.07, 0);
        for (let i = 0; i < 7; i++) mesh(box(0.03, 0.045, d * 0.6), M.black, o, w / 2 + 0.004, -0.15 + i * 0.085, 0);
        mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 10), M.rust, o, -0.25, h / 2 + 0.2, 0.5);
        break;
      }
      case 'awning': {
        mesh(corrugated(w, h, d), M.rust, o);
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
      dish.material = M.dish;
    }
    mesh(new THREE.SphereGeometry(0.16, 12, 8), M.lamp, mast, 0, H + 4, 0);
    group.add(mast);
  }
  return batch(group);
}

/** Bake everything into one mesh per material per patch of ground: hundreds of parts, a few dozen draws. */
function batch(group: THREE.Group) {
  const PATCH = 24;
  group.updateMatrixWorld(true);
  type Lot = { material: THREE.Material; parts: THREE.BufferGeometry[] };
  const lots = new Map<string, Lot>();
  group.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const g: THREE.BufferGeometry = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
    g.clearGroups();
    g.applyMatrix4(o.matrixWorld);
    const at = new THREE.Vector3().setFromMatrixPosition(o.matrixWorld);
    const key = `${o.material.uuid},${Math.floor(at.x / PATCH)},${Math.floor(at.z / PATCH)}`;
    const lot: Lot = lots.get(key) ?? { material: o.material, parts: [] };
    lot.parts.push(g);
    lots.set(key, lot);
  });
  const out = new THREE.Group();
  for (const { material, parts } of lots.values()) {
    const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts), material);
    m.castShadow = m.receiveShadow = true;
    m.matrixAutoUpdate = false;
    out.add(m);
  }
  return out;
}
