import * as THREE from 'three';
import { tabulate } from '../../engine/tabulate';
import { GUARD, SCOUT } from './outfits';
import { sculpt } from './sculpt';
import type { Part } from './shapes';
import { BIND, BONES, type Bone } from './skeleton';

export type CharacterKind = 'scout' | 'guard';

interface BodyDetail {
  near: THREE.BufferGeometry;
  far: THREE.BufferGeometry;
}

const OUTFITS: Record<CharacterKind, { parts: readonly Part[]; near: number; far: number }> = {
  scout: { parts: SCOUT, near: 0.0145, far: 0.034 },
  guard: { parts: GUARD, near: 0.0175, far: 0.034 },
};
const FAR_FROM = 15;
const BODY_BOUNDS = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 1.7);

const bodies = new Map<CharacterKind, BodyDetail>();

function bodyOf(kind: CharacterKind): BodyDetail {
  let body = bodies.get(kind);
  if (!body) {
    const { parts, near, far } = OUTFITS[kind];
    body = { near: sculpt(parts, near), far: sculpt(parts, far) };
    bodies.set(kind, body);
  }
  return body;
}

export class CharacterModel {
  readonly mesh: THREE.SkinnedMesh;
  readonly bones: Record<Bone, THREE.Bone>;
  private readonly detail: BodyDetail;

  constructor(kind: CharacterKind, material: THREE.Material) {
    this.detail = bodyOf(kind);
    this.mesh = new THREE.SkinnedMesh(this.detail.near, material);
    this.bones = tabulate(BONES, (name) => {
      const b = new THREE.Bone();
      b.name = name;
      b.position.set(...BIND[name][0]);
      return b;
    });
    const bones = BONES.map((name) => this.bones[name]);
    this.mesh.add(...bones);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(bones));
    this.mesh.boundingSphere = BODY_BOUNDS.clone();
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    addFace(this.bones.head, kind);
  }

  setDistance(distance: number) {
    this.mesh.geometry = distance > FAR_FROM ? this.detail.far : this.detail.near;
  }
}

function addFace(head: THREE.Bone, kind: CharacterKind) {
  const place = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(geometry, material);
    m.position.set(x, y - BIND.head[0][1], z);
    head.add(m);
    return m;
  };
  const eye = new THREE.SphereGeometry(0.0095, 10, 8).scale(1.35, 0.8, 0.7);
  const dark = new THREE.MeshStandardMaterial({ color: '#17130f', roughness: 0.35 });
  for (const side of [-1, 1]) place(eye, dark, side * 0.031, 1.669, 0.105);
  if (kind === 'guard') return;

  const rim = new THREE.TorusGeometry(0.027, 0.007, 8, 20).rotateX(-0.62);
  const lens = new THREE.CircleGeometry(0.026, 20).rotateX(-0.62);
  const brass = new THREE.MeshStandardMaterial({ color: '#4a3b28', roughness: 0.5, metalness: 0.5 });
  const glass = new THREE.MeshStandardMaterial({ color: '#0e1a1c', roughness: 0.08, metalness: 0.4 });
  for (const side of [-1, 1]) {
    place(rim, brass, side * 0.035, 1.753, 0.08);
    place(lens, glass, side * 0.035, 1.754, 0.082);
  }
}
