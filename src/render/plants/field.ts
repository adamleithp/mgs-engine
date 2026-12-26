import * as THREE from 'three';
import { createRng, lerp } from '../../engine/math';
import type { Level } from '../../engine/world/level';
import { thinnedTo } from './wind';

const CHUNK = 14;
const EDGE = 3;
const UP = new THREE.Vector3(0, 1, 0);

export interface Growth {
  near: THREE.BufferGeometry;
  far?: THREE.BufferGeometry;
  farFrom?: number;
  material: THREE.Material;
  spacing: number;
  seed: number;
  reach: number;
  sunk: number;
  thinned?: boolean;
  density(x: number, z: number): number;
}

class Chunk {
  readonly mesh: THREE.InstancedMesh;
  private readonly near: THREE.BufferGeometry;
  private readonly far: THREE.BufferGeometry;
  private readonly total: number;
  private readonly centre: THREE.Vector3;
  private readonly radius: number;
  private readonly growth: Growth;

  constructor(growth: Growth, matrices: Float32Array) {
    this.growth = growth;
    this.total = matrices.length / 16;
    const ranks = growth.thinned ? new THREE.InstancedBufferAttribute(rankOf(this.total), 1) : null;
    this.near = ranked(growth.near, ranks);
    this.far = growth.far ? ranked(growth.far, ranks) : this.near;
    this.mesh = new THREE.InstancedMesh(this.near, growth.material, this.total);
    this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(matrices, 16);
    this.mesh.receiveShadow = true;
    this.mesh.matrixAutoUpdate = false;
    this.mesh.computeBoundingSphere();
    this.centre = this.mesh.boundingSphere!.center;
    this.radius = this.mesh.boundingSphere!.radius;
  }

  update(eye: THREE.Vector3) {
    const { mesh, growth } = this;
    const distance = Math.max(0, Math.hypot(this.centre.x - eye.x, this.centre.z - eye.z) - this.radius);
    mesh.visible = distance < growth.reach;
    if (!mesh.visible) return;
    mesh.geometry = distance > (growth.farFrom ?? Infinity) ? this.far : this.near;
    if (growth.thinned) mesh.count = Math.max(1, Math.ceil(this.total * Math.min(1, thinnedTo(distance, growth.reach))));
  }
}

const rankOf = (count: number) => Float32Array.from({ length: count }, (_, i) => (i + 0.5) / count);

function ranked(base: THREE.BufferGeometry, ranks: THREE.InstancedBufferAttribute | null) {
  if (!ranks) return base;
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
  g.setIndex(base.index);
  g.setAttribute('rank', ranks);
  return g;
}

function shuffle<T>(list: T[], random: () => number) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}

export class Field {
  readonly group = new THREE.Group();
  private readonly chunks: Chunk[] = [];

  constructor(level: Level, growth: Growth) {
    const r = createRng(growth.seed);
    const half = level.halfSize - EDGE;
    for (let x = -half; x < half; x += CHUNK) {
      for (let z = -half; z < half; z += CHUNK) this.sow(level, growth, r, x, z, half);
    }
  }

  private sow(level: Level, growth: Growth, r: () => number, x0: number, z0: number, half: number) {
    const { spacing, sunk, density } = growth;
    const clumps: THREE.Matrix4[] = [];
    const at = new THREE.Vector3();
    const turn = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    for (let x = x0; x < Math.min(half, x0 + CHUNK); x += spacing) {
      for (let z = z0; z < Math.min(half, z0 + CHUNK); z += spacing) {
        const px = x + r() * spacing;
        const pz = z + r() * spacing;
        const chance = r();
        const yaw = r() * 6.28;
        const size = 0.8 + r() * 0.45;
        const thick = density(px, pz);
        if (chance > thick) continue;
        at.set(px, level.height(px, pz) - sunk, pz);
        scale.set(size, size * lerp(0.6, 1, thick), size);
        clumps.push(new THREE.Matrix4().compose(at, turn.setFromAxisAngle(UP, yaw), scale));
      }
    }
    if (!clumps.length) return;
    shuffle(clumps, r);
    const matrices = new Float32Array(clumps.length * 16);
    clumps.forEach((m, i) => m.toArray(matrices, i * 16));
    const chunk = new Chunk(growth, matrices);
    this.chunks.push(chunk);
    this.group.add(chunk.mesh);
  }

  update(eye: THREE.Vector3) {
    for (const c of this.chunks) c.update(eye);
  }
}
