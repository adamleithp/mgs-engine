import * as THREE from 'three';

export interface Limb {
  target: THREE.Vector3;
  pole: THREE.Vector3;
  pitch: number;
}

export interface Keys {
  pelvis: THREE.Vector3;
  hips: number;
  chest: number;
  head: number;
  sway: number;
  feet: [Limb, Limb];
  hands: [Limb, Limb];
}

const limb = (): Limb => ({ target: new THREE.Vector3(), pole: new THREE.Vector3(), pitch: 0 });

export const createKeys = (): Keys => ({
  pelvis: new THREE.Vector3(),
  hips: 0,
  chest: 0,
  head: 0,
  sway: 0,
  feet: [limb(), limb()],
  hands: [limb(), limb()],
});

export function clearKeys(k: Keys) {
  k.pelvis.set(0, 0, 0);
  k.hips = k.chest = k.head = k.sway = 0;
  for (const limbs of [k.feet, k.hands]) {
    for (const l of limbs) {
      l.target.set(0, 0, 0);
      l.pole.set(0, 0, 0);
      l.pitch = 0;
    }
  }
}

export function addKeys(to: Keys, from: Keys, weight: number) {
  to.pelvis.addScaledVector(from.pelvis, weight);
  to.hips += from.hips * weight;
  to.chest += from.chest * weight;
  to.head += from.head * weight;
  to.sway += from.sway * weight;
  for (let n = 0; n < 2; n++) {
    addLimb(to.feet[n], from.feet[n], weight);
    addLimb(to.hands[n], from.hands[n], weight);
  }
}

function addLimb(to: Limb, from: Limb, weight: number) {
  to.target.addScaledVector(from.target, weight);
  to.pole.addScaledVector(from.pole, weight);
  to.pitch += from.pitch * weight;
}

export function bothSides(each: (side: 1 | -1, n: 0 | 1) => void) {
  each(1, 0);
  each(-1, 1);
}
