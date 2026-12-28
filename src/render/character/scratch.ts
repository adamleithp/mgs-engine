import * as THREE from 'three';

const SIZE = 64;
const pool = Array.from({ length: SIZE }, () => new THREE.Vector3());
let next = 0;

export function temp(x = 0, y = 0, z = 0) {
  next = (next + 1) % SIZE;
  return pool[next].set(x, y, z);
}
