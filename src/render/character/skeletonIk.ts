import * as THREE from 'three';
import { clamp } from '../../engine/math';
import { tabulate } from '../../engine/tabulate';
import type { Limb } from './keys';
import { temp } from './scratch';
import { BIND, BONES, SIDES, type Bone } from './skeleton';

const bindPoint = (b: Bone, end: 0 | 1) => new THREE.Vector3(...BIND[b][end]);
const perBone = <T>(make: (b: Bone) => T) => tabulate(BONES, make);
const LENGTH = perBone((b) => bindPoint(b, 0).distanceTo(bindPoint(b, 1)));
const ORIGIN = perBone((b) => bindPoint(b, 0));

const basis = (along: THREE.Vector3, hinge: THREE.Vector3, out: THREE.Matrix4) =>
  out.makeBasis(along, hinge, temp().crossVectors(along, hinge));

function bindBases() {
  const bases = new Map<Bone, THREE.Matrix4>();
  const limb = (upper: Bone, lower: Bone, pole: THREE.Vector3) => {
    const hinge = bindPoint(lower, 1).sub(bindPoint(upper, 0)).cross(pole).normalize();
    for (const b of [upper, lower]) {
      const along = bindPoint(b, 1).sub(bindPoint(b, 0)).normalize();
      const square = hinge.clone().addScaledVector(along, -hinge.dot(along)).normalize();
      bases.set(b, basis(along, square, new THREE.Matrix4()).transpose());
    }
  };
  for (const s of SIDES) {
    limb(`thigh${s}`, `shin${s}`, new THREE.Vector3(0, 0, 1));
    limb(`upperArm${s}`, `foreArm${s}`, new THREE.Vector3(0, 0, -1));
  }
  return bases;
}

const BIND_BASIS = bindBases();

export class SkeletonPose {
  readonly pos = perBone(() => new THREE.Vector3());
  readonly rot = perBone(() => new THREE.Quaternion());
  private readonly euler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly matrix = new THREE.Matrix4();

  turn(b: Bone, pitch: number, yaw: number, roll: number) {
    this.rot[b].setFromEuler(this.euler.set(pitch, yaw, roll));
  }

  carry(b: Bone, parent: Bone) {
    this.pos[b].copy(ORIGIN[b]).sub(ORIGIN[parent]).applyQuaternion(this.rot[parent]).add(this.pos[parent]);
  }

  reach(upper: Bone, lower: Bone, end: Bone, limb: Limb) {
    const l1 = LENGTH[upper];
    const l2 = LENGTH[lower];
    const start = this.pos[upper];
    const toward = temp().subVectors(limb.target, start);
    const d = clamp(toward.length(), Math.abs(l1 - l2) + 0.03, (l1 + l2) * 0.9985);
    toward.normalize();
    const hinge = temp().crossVectors(toward, limb.pole);
    if (hinge.lengthSq() < 1e-6) hinge.set(-1, 0, 0);
    hinge.normalize();
    const bend = temp().crossVectors(hinge, toward).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const along = temp().copy(toward).multiplyScalar(cos).addScaledVector(bend, Math.sqrt(1 - cos * cos));
    this.pos[lower].copy(start).addScaledVector(along, l1);
    this.pos[end].copy(start).addScaledVector(toward, d);
    this.point(upper, along, hinge);
    this.point(lower, along.subVectors(this.pos[end], this.pos[lower]).normalize(), hinge);
  }

  private point(b: Bone, along: THREE.Vector3, hinge: THREE.Vector3) {
    this.rot[b].setFromRotationMatrix(basis(along, hinge, this.matrix).multiply(BIND_BASIS.get(b)!));
  }
}
