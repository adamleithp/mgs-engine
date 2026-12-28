import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { createRng } from '../../engine/math';
import type { Solid, SolidShape } from '../../engine/world/level';
import type { MaterialName } from './materials';

type ShapeOf<T extends SolidShape['type']> = Extract<SolidShape, { type: T }>;

export interface PropPart {
  geometry: THREE.BufferGeometry;
  material: MaterialName;
}

export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const lathe = (top: number, bottom: number, height: number, sides: number, rings = 1, open = false) =>
  new THREE.CylinderGeometry(top, bottom, height, sides, rings, open);
export const merge = (parts: THREE.BufferGeometry[]) => BufferGeometryUtils.mergeGeometries(parts);

export class PropKit {
  readonly solid: Solid;
  readonly random: () => number;
  readonly parts: PropPart[] = [];

  constructor(solid: Solid) {
    this.solid = solid;
    this.random = createRng(Math.floor(Math.abs(solid.pos.x * 91.7 + solid.pos.z * 37.3) * 10) + 1);
  }

  shape<T extends SolidShape['type']>(type: T): ShapeOf<T> {
    const { shape, look } = this.solid;
    if (shape.type !== type) throw new Error(`A ${look} should be a ${type}, not a ${shape.type}`);
    return shape as ShapeOf<T>;
  }

  size() {
    const { hx, hy, hz } = this.shape('box');
    return { w: hx * 2, h: hy * 2, d: hz * 2 };
  }

  add(material: MaterialName, geometry: THREE.BufferGeometry, x = 0, y = 0, z = 0) {
    this.parts.push({ material, geometry: geometry.translate(x, y, z) });
  }
}

export type PropBuilder = (kit: PropKit) => void;

const RIDGE = { pitch: 0.28, depth: 0.045, resolution: 0.07, flatEdge: 0.06 };

export function corrugated(w: number, h: number, d: number) {
  const g = new THREE.BoxGeometry(w, h, d, Math.round(w / RIDGE.resolution), 1, Math.round(d / RIDGE.resolution));
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const ridge = (along: number, length: number) =>
    Math.abs(along) <= length / 2 - RIDGE.flatEdge && Math.sin((along / RIDGE.pitch) * Math.PI * 2) > 0 ? RIDGE.depth : 0;
  for (let i = 0; i < p.count; i++) {
    if (Math.abs(n.getY(i)) > 0.5) continue;
    if (Math.abs(n.getZ(i)) > 0.5) p.setZ(i, p.getZ(i) - Math.sign(n.getZ(i)) * ridge(p.getX(i), w));
    else p.setX(i, p.getX(i) - Math.sign(n.getX(i)) * ridge(p.getZ(i), d));
  }
  g.computeVertexNormals();
  return g;
}

export const EACH_WAY = [-1, 1] as const;
