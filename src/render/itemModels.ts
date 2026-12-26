import * as THREE from 'three';
import type { ItemKind } from '../engine/items';
import { createRng } from '../engine/math';

function stone() {
  const g = new THREE.IcosahedronGeometry(0.075, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  // Faces do not share corners, so key the bumps on position to keep them joined.
  const bump = new Map<string, number>();
  const r = createRng(8);
  for (let i = 0; i < p.count; i++) {
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!bump.has(key)) bump.set(key, 0.8 + r() * 0.4);
    const k = bump.get(key)!;
    p.setXYZ(i, p.getX(i) * k * 1.15, p.getY(i) * k * 0.8, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

const lathe = (outline: [number, number][]) => new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 16);

let shared: Record<ItemKind, { geometry: THREE.BufferGeometry; material: THREE.Material }> | null = null;
function models() {
  return (shared ??= {
    rock: { geometry: stone(), material: new THREE.MeshStandardMaterial({ color: '#8f8b80', roughness: 0.95, flatShading: true }) },
    brick: { geometry: new THREE.BoxGeometry(0.22, 0.075, 0.105), material: new THREE.MeshStandardMaterial({ color: '#7a4334', roughness: 0.95 }) },
    bottle: {
      geometry: lathe([[0, -0.12], [0.036, -0.12], [0.038, -0.11], [0.038, 0.02], [0.03, 0.05], [0.014, 0.075], [0.013, 0.125], [0.016, 0.13], [0, 0.13]]),
      material: new THREE.MeshStandardMaterial({ color: '#3f6a4a', roughness: 0.12, metalness: 0.1, transparent: true, opacity: 0.86 }),
    },
    tin: {
      geometry: lathe([[0, -0.055], [0.038, -0.055], [0.04, -0.05], [0.037, -0.045], [0.037, 0.045], [0.04, 0.05], [0.038, 0.055], [0, 0.05]]),
      material: new THREE.MeshStandardMaterial({ color: '#c3c0b4', roughness: 0.35, metalness: 0.75 }),
    },
  });
}

export function itemMesh(kind: ItemKind) {
  const { geometry, material } = models()[kind];
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** How a kind sits on the ground: bottles and tins lie on their side. */
export const restingTilt = (kind: ItemKind) => (kind === 'bottle' || kind === 'tin' ? Math.PI / 2 : 0);
