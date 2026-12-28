import * as THREE from 'three';
import type { Vec3 } from '../../engine/math';
import type { PropPart } from './kit';
import { merge } from './kit';
import { createMaterials, type MaterialName } from './materials';

const PATCH = 24;
const KEPT = new Set(['position', 'normal']);

interface Lot {
  material: MaterialName;
  geometries: THREE.BufferGeometry[];
}

export class PropBatch {
  private readonly lots = new Map<string, Lot>();

  add(parts: readonly PropPart[], pos: Vec3, yaw: number) {
    const place = new THREE.Matrix4().makeRotationY(yaw).setPosition(pos.x, pos.y, pos.z);
    const patch = `${Math.floor(pos.x / PATCH)},${Math.floor(pos.z / PATCH)}`;
    for (const { geometry, material } of parts) {
      const key = `${material},${patch}`;
      let lot = this.lots.get(key);
      if (!lot) this.lots.set(key, (lot = { material, geometries: [] }));
      lot.geometries.push(plain(geometry).applyMatrix4(place));
    }
  }

  build() {
    const materials = createMaterials();
    const group = new THREE.Group();
    for (const { material, geometries } of this.lots.values()) {
      const m = new THREE.Mesh(merge(geometries), materials[material]);
      m.castShadow = m.receiveShadow = true;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
    return group;
  }
}

function plain(source: THREE.BufferGeometry) {
  const g = source.index ? source.toNonIndexed() : source;
  for (const name of Object.keys(g.attributes)) if (!KEPT.has(name)) g.deleteAttribute(name);
  g.clearGroups();
  return g;
}
