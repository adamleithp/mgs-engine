import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp01, createRng, lerp } from '../../engine/math';

type Shade = (x: number, y: number, z: number, color: THREE.Color, normal: THREE.Vector3) => void;

function shaded(cards: THREE.BufferGeometry[], shade: Shade) {
  const g = BufferGeometryUtils.mergeGeometries(cards);
  const p = g.attributes.position;
  const color = new Float32Array(p.count * 3);
  const normal = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const n = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    shade(p.getX(i), p.getY(i), p.getZ(i), c, n);
    c.toArray(color, i * 3);
    n.toArray(normal, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  return g;
}

export function bushGeometry(seed: number, height: number, width: number, cards: number, tint: string) {
  const r = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < cards; i++) {
    const angle = (i / cards) * Math.PI * 6 + r();
    const out = Math.sqrt(r()) * width * 0.62;
    const w = width * (0.75 + r() * 0.4);
    const h = height * (0.6 + r() * 0.42) * (1 - (out / width) * 0.4);
    parts.push(
      new THREE.PlaneGeometry(w, h, 1, 2)
        .translate(0, h * 0.48, 0)
        .rotateX((out / width) * 0.75)
        .rotateY(angle + (r() - 0.5))
        .translate(Math.sin(angle) * out, 0, Math.cos(angle) * out),
    );
  }
  const high = new THREE.Color(tint);
  const low = high.clone().multiplyScalar(0.5);
  return shaded(parts, (x, y, z, color, normal) => {
    const t = clamp01(y / height);
    color.lerpColors(low, high, t);
    normal.set(x / width, 0.5 + t * 0.8, z / width).normalize();
  });
}

export function fernGeometry(seed: number) {
  const FRONDS = 9;
  const r = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < FRONDS; i++) {
    const length = 0.75 + r() * 0.3;
    const g = new THREE.PlaneGeometry(0.42, length, 1, 5);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const t = p.getY(k) / length + 0.5;
      p.setXYZ(k, p.getX(k), Math.sin(t * 2.1) * 0.5 * length, t * length * 0.85);
    }
    parts.push(g.rotateY((i / FRONDS) * Math.PI * 2 + r() * 0.4));
  }
  return shaded(parts, (x, _, z, color, normal) => {
    const t = Math.min(1, Math.hypot(x, z));
    color.setRGB(0.75 + t * 0.6, 0.78 + t * 0.5, 0.6 + t * 0.2);
    normal.set(0, 1, 0);
  });
}

const TIERS = 13;

export function crownGeometry(seed: number) {
  const r = createRng(seed);
  const cards: THREE.BufferGeometry[] = [];
  for (let tier = 0; tier < TIERS; tier++) {
    const t = tier / (TIERS - 1);
    const reach = lerp(2.45, 0.5, Math.pow(t, 0.85)) * (0.9 + r() * 0.2);
    const branches = Math.round(lerp(9, 4, t));
    for (let i = 0; i < branches; i++) {
      const g = new THREE.PlaneGeometry(reach * 0.95, reach, 1, 2);
      const p = g.attributes.position;
      for (let k = 0; k < p.count; k++) {
        const along = 0.5 - p.getY(k) / reach;
        p.setXYZ(k, p.getX(k), -along * along * reach * 0.42 - Math.abs(p.getX(k)) * 0.22, along * reach + 0.05);
      }
      cards.push(
        g
          .rotateX(0.12 - t * 0.35 + (r() - 0.5) * 0.3)
          .rotateZ((r() - 0.5) * 0.5)
          .rotateY(((i + r() * 0.7) / branches) * 6.28 + tier * 1.9)
          .translate(0, lerp(3.1, 9.2, t) + (r() - 0.5) * 0.25, 0),
      );
    }
  }
  return shaded(cards, (x, y, z, color, normal) => {
    const light = lerp(0.42, 1.15, Math.min(1, Math.hypot(x, z) / 2)) * (0.85 + r() * 0.3);
    color.setRGB(light, light, light * 0.92);
    normal.set(x, (y - 5) * 0.35 + 1.1, z).normalize();
  });
}

export function trunkGeometry() {
  const g = new THREE.CylinderGeometry(0.05, 0.27, 9.6, 8, 4).translate(0, 4.4, 0);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const flare = 1 + Math.max(0, 0.7 - p.getY(i)) * 0.35;
    p.setXYZ(i, p.getX(i) * flare, p.getY(i), p.getZ(i) * flare);
  }
  return g;
}
