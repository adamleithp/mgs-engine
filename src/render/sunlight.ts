import * as THREE from 'three';
import type { Vec3 } from '../engine/math';

const REACH = 26;
const RESOLUTION = 2048;
const TEXEL = (REACH * 2) / RESOLUTION;
const ALTITUDE = 60;
const UP = new THREE.Vector3(0, 1, 0);

export class Sunlight {
  readonly light = new THREE.DirectionalLight('#ffd7a0', 5);
  private readonly toSun: THREE.Vector3;
  private readonly right: THREE.Vector3;
  private readonly up: THREE.Vector3;
  private readonly focus = new THREE.Vector3();

  constructor(toSun: THREE.Vector3) {
    this.toSun = toSun;
    this.right = new THREE.Vector3().crossVectors(UP, toSun).normalize();
    this.up = new THREE.Vector3().crossVectors(toSun, this.right);
    const { shadow } = this.light;
    this.light.castShadow = true;
    shadow.mapSize.set(RESOLUTION, RESOLUTION);
    shadow.bias = -0.0004;
    shadow.normalBias = 0.035;
    Object.assign(shadow.camera, { left: -REACH, right: REACH, bottom: -REACH, top: REACH, near: 1, far: 130 });
  }

  follow({ x, y, z }: Vec3) {
    const { light, focus, right, up, toSun } = this;
    focus.set(x, y, z);
    const across = Math.round(focus.dot(right) / TEXEL) * TEXEL;
    const along = Math.round(focus.dot(up) / TEXEL) * TEXEL;
    const depth = focus.dot(toSun);
    light.target.position.copy(right).multiplyScalar(across).addScaledVector(up, along).addScaledVector(toSun, depth);
    light.position.copy(light.target.position).addScaledVector(toSun, ALTITUDE);
  }
}
