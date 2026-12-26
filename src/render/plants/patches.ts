import * as THREE from 'three';

export interface Placement {
  x: number;
  y: number;
  z: number;
  yaw: number;
  size: number;
  tint: readonly [number, number, number];
}

export interface Planting {
  layers: readonly (readonly [THREE.BufferGeometry, THREE.Material])[];
  patch: number;
  reach: number;
  castShadow: boolean;
  sway: number;
}

const UP = new THREE.Vector3(0, 1, 0);

export class Patches {
  readonly group = new THREE.Group();
  private readonly patches: { meshes: THREE.InstancedMesh[]; reach: number }[] = [];

  plant(plants: readonly Placement[], planting: Planting) {
    for (const lot of byPatch(plants, planting.patch).values()) {
      const meshes = planting.layers.map(([geometry, material]) => {
        const mesh = new THREE.InstancedMesh(geometry, material, lot.length);
        mesh.castShadow = planting.castShadow;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        return mesh;
      });
      lot.forEach((p, i) => place(meshes, p, i));
      for (const mesh of meshes) {
        mesh.computeBoundingSphere();
        mesh.boundingSphere!.radius += planting.sway;
      }
      this.group.add(...meshes);
      this.patches.push({ meshes, reach: planting.reach });
    }
  }

  update(eye: THREE.Vector3) {
    for (const { meshes, reach } of this.patches) {
      const { center, radius } = meshes[0].boundingSphere!;
      const visible = Math.hypot(center.x - eye.x, center.z - eye.z) - radius < reach;
      for (const m of meshes) m.visible = visible;
    }
  }
}

const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const turn = new THREE.Quaternion();
const scale = new THREE.Vector3();
const tint = new THREE.Color();

function place(meshes: readonly THREE.InstancedMesh[], p: Placement, i: number) {
  matrix.compose(position.set(p.x, p.y, p.z), turn.setFromAxisAngle(UP, p.yaw), scale.setScalar(p.size));
  tint.setRGB(...p.tint);
  for (const m of meshes) {
    m.setMatrixAt(i, matrix);
    m.setColorAt(i, tint);
  }
}

function byPatch(plants: readonly Placement[], size: number) {
  const lots = new Map<string, Placement[]>();
  for (const p of plants) {
    const key = `${Math.floor(p.x / size)},${Math.floor(p.z / size)}`;
    const lot = lots.get(key);
    if (lot) lot.push(p);
    else lots.set(key, [p]);
  }
  return lots;
}
