import * as THREE from 'three';
import type { Level } from '../../engine/world/level';
import { Footprint } from '../../engine/world/solids';
import { SpatialHash } from '../../engine/world/spatialHash';
import type { Field } from './field';
import { growGrass } from './grass';
import { Patches } from './patches';
import { plantTrees } from './trees';
import { plantBushes, scatterLitter } from './undergrowth';
import type { Wind } from './wind';

const MARGIN = 0.08;

export class Flora {
  readonly group = new THREE.Group();
  private readonly fields: Field[];
  private readonly patches = new Patches();

  constructor(level: Level, wind: Wind) {
    const occupied = occupiedGround(level);
    this.fields = [...growGrass(level, wind, occupied), ...scatterLitter(level, occupied)];
    plantBushes(level, wind, this.patches);
    plantTrees(level, wind, this.patches);
    this.group.add(this.patches.group, ...this.fields.map((f) => f.group));
  }

  update(eye: THREE.Vector3) {
    for (const f of this.fields) f.update(eye);
    this.patches.update(eye);
  }
}

function occupiedGround(level: Level) {
  const footprints = new SpatialHash<Footprint>(4);
  for (const s of level.solids) {
    if (s.look === 'tree') continue;
    const f = new Footprint(s);
    footprints.add(f, s.pos.x, s.pos.z, f.reach + MARGIN);
  }
  return (x: number, z: number) => footprints.at(x, z).some((f) => f.covers(x, z, MARGIN));
}
