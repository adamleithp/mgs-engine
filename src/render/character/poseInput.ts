import type * as THREE from 'three';

export interface DivePhase {
  readonly time: number;
  readonly progress: number;
  readonly sinceLanding: number | null;
}

export interface PoseInput {
  lowness: number;
  speed: number;
  travel: { x: number; z: number };
  gait: number;
  time: number;
  lookYaw: number;
  lookPitch: number;
  lean: number;
  landing: number;
  air: number;
  cover: number;
  dive: DivePhase | null;
  aim: number;
  peer: number;
  sinceThrow: number;
  sincePickup: number;
  vault: { t: number; lip: THREE.Vector3; climbing: boolean } | null;
  floor(x: number, z: number): number;
}
