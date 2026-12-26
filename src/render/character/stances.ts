import { clamp01, lerp, smoothstep, TAU } from '../../engine/math';
import { strideLength } from '../../engine/stance';
import { bothSides, type Keys } from './keys';
import type { PoseInput } from './poseInput';
import { temp } from './scratch';

const ANKLE = 0.09;

function stride(phase: number, duty: number, reach: number, lift: number) {
  const p = ((phase % 1) + 1) % 1;
  if (p < duty) {
    const t = p / duty;
    return { along: lerp(reach, -reach, t), up: 0, toe: smoothstep(0.65, 1, t) * 0.75 - (1 - smoothstep(0, 0.18, t)) * 0.28 };
  }
  const t = (p - duty) / (1 - duty);
  return {
    along: lerp(-reach, reach, smoothstep(0, 1, t)),
    up: Math.sin(Math.PI * Math.pow(t, 0.75)) * lift,
    toe: lerp(0.75, -0.28, smoothstep(0.1, 0.8, t)),
  };
}

const armSwing = (gait: number, n: number) => -Math.cos((gait + n * 0.5) * TAU);

export function stand(k: Keys, i: PoseInput) {
  const run = smoothstep(2, 5.6, i.speed);
  const go = smoothstep(0.05, 0.7, i.speed);
  const cycle = strideLength(0, i.speed);
  const duty = Math.min(lerp(0.6, 0.4, run), 1 / cycle);
  const reach = ((cycle * duty) / 2) * go;
  const wave = i.gait * TAU;
  const breath = Math.sin(i.time * 1.7) * 0.004;
  k.pelvis.set(0, 0.925 - 0.035 * go + breath + Math.cos(wave * 2 + 0.5) * lerp(0.014, 0.036, run) * go, -0.01);
  k.hips = lerp(0.03, 0.06, go) + run * 0.2;
  k.chest = lerp(0.04, 0.1, go) + run * 0.3;
  k.head = lerp(0.02, 0.05, go);
  k.sway = Math.sin(wave) * lerp(0.1, 0.24, run) * go;
  bothSides((side, n) => {
    const s = stride(i.gait + n * 0.5, duty, reach, lerp(0.09, 0.3, run) * go);
    const restZ = n === 0 ? 0.07 : -0.08;
    const foot = k.feet[n];
    foot.target.set(
      side * lerp(0.13, 0.085, go) + i.travel.x * s.along,
      ANKLE + s.up + Math.max(0, s.toe) * 0.1 * go,
      i.travel.z * s.along + restZ * (1 - go),
    );
    foot.pitch = s.toe * go * Math.max(0, i.travel.z);
    foot.pole.set(side * 0.12, 0.1, 1);
    const swing = armSwing(i.gait, n) * go;
    const hand = k.hands[n];
    const pumping = temp(side * lerp(0.27, 0.2, clamp01(swing)), 1.1 + swing * 0.13, 0.17 + swing * 0.29);
    hand.target.set(side * 0.265, 0.84 + breath, 0.05 + swing * 0.2).lerp(pumping, run);
    hand.pole.set(side * 0.35, -0.2, -1);
  });
}

export function crouch(k: Keys, i: PoseInput) {
  const fast = smoothstep(1.9, 3.3, i.speed);
  const go = smoothstep(0.05, 0.6, i.speed);
  const duty = lerp(0.64, 0.46, fast);
  const reach = Math.min(0.46, (strideLength(1, i.speed) * duty) / 2) * go;
  const wave = i.gait * TAU;
  const breath = Math.sin(i.time * 1.5) * 0.005;
  k.pelvis.set(0, lerp(0.44, 0.585, go) + breath + Math.cos(wave * 2 + 0.6) * 0.014 * go, lerp(-0.1, -0.13, go));
  k.hips = lerp(0.32, 0.52, go);
  k.chest = lerp(0.42, 0.78, go);
  k.head = lerp(0.06, 0.02, go);
  k.sway = Math.sin(wave) * 0.12 * go;
  bothSides((side, n) => {
    const s = stride(i.gait + n * 0.5, duty, reach, 0.12 * go);
    const foot = k.feet[n];
    const stepping = temp(side * 0.13 + i.travel.x * s.along, ANKLE + s.up + Math.max(0, s.toe) * 0.08, i.travel.z * s.along);
    if (n === 0) foot.target.set(0.15, ANKLE, 0.2);
    else foot.target.set(-0.12, 0.17, -0.42);
    foot.target.lerp(stepping, go);
    foot.pitch = lerp(n === 0 ? 0 : 1.05, s.toe * Math.max(0, i.travel.z), go);
    foot.pole.set(side * 0.3, 0.1, 1);
    const swing = armSwing(i.gait, n) * go;
    const hand = k.hands[n];
    if (n === 0) hand.target.set(0.17, 0.56, 0.24);
    else hand.target.set(-0.17, 0.42, 0.2);
    hand.target.lerp(temp(side * 0.21, 0.62 + swing * 0.05, 0.36 + swing * 0.14), go);
    hand.pole.set(side * 0.8, -0.35, -0.7);
  });
}

export function prone(k: Keys, i: PoseInput) {
  const go = smoothstep(0.03, 0.3, i.speed);
  const wave = i.gait * TAU;
  const breath = Math.sin(i.time * 1.4) * 0.004;
  k.pelvis.set(Math.sin(wave) * 0.025 * go, 0.155 + breath, -0.06);
  k.hips = 1.54;
  k.chest = 1.3;
  k.head = 0.42;
  k.sway = Math.sin(wave) * 0.2 * go;
  bothSides((side, n) => {
    const kneeUp = Math.cos((i.gait + n * 0.5) * TAU);
    const drawn = (0.5 + 0.5 * kneeUp) * go;
    const foot = k.feet[n];
    foot.target.set(side * (0.15 + 0.12 * drawn), 0.075, -0.88 + 0.36 * drawn);
    foot.pitch = 1.35 - 0.3 * drawn;
    foot.pole.set(side, 0.12, 0.25);
    const pull = -kneeUp * go;
    const lift = Math.max(0, Math.sin((i.gait + (1 - n) * 0.5) * TAU)) * 0.05 * go;
    const hand = k.hands[n];
    hand.target.set(side * (0.17 + 0.03 * pull), 0.045 + lift, 0.66 + 0.16 * pull);
    hand.pole.set(side, -0.15, -0.5);
  });
}

interface WallPose {
  hipHeight: number;
  hipDepth: number;
  hips: number;
  chest: number;
  head: number;
  lift: number;
  spread: number;
  feetForward: readonly [number, number];
  knees: readonly [number, number];
}

const WALL_STAND: WallPose = { hipHeight: 0.87, hipDepth: -0.1, hips: -0.03, chest: -0.02, head: 0.03, lift: 0.09, spread: 0.17, feetForward: [0.13, 0.06], knees: [0.25, 0.1] };
const WALL_CROUCH: WallPose = { hipHeight: 0.4, hipDepth: -0.07, hips: 0.02, chest: 0.12, head: 0.06, lift: 0.07, spread: 0.2, feetForward: [0.3, 0.2], knees: [0.5, 0.7] };

function againstWall(k: Keys, i: PoseInput, w: WallPose, go: number) {
  const way = Math.sign(i.travel.x) || 1;
  const breath = Math.sin(i.time * 1.5) * 0.005;
  const bob = Math.sin(i.gait * TAU * 2) * 0.012 * go;
  k.pelvis.set(way * 0.02 * go, w.hipHeight + breath + bob, w.hipDepth);
  k.hips = w.hips;
  k.chest = w.chest;
  k.head = w.head;
  k.sway = 0;
  bothSides((side, n) => {
    const s = stride(i.gait + n * 0.5, 0.6, 1, w.lift);
    const foot = k.feet[n];
    foot.target.set(side * w.spread + way * s.along * 0.13 * go, ANKLE + s.up * go, w.feetForward[n]);
    foot.pitch = 0;
    foot.pole.set(side * w.knees[0], w.knees[1], 1);
  });
}

const sideStepping = (i: PoseInput) => smoothstep(0.05, 0.5, i.speed);

export function wallStand(k: Keys, i: PoseInput) {
  againstWall(k, i, WALL_STAND, sideStepping(i));
  bothSides((side, n) => {
    k.hands[n].target.set(side * 0.34, 0.88 + side * 0.02, -0.12);
    k.hands[n].pole.set(side * 0.8, -0.2, -0.5);
  });
}

export function wallCrouch(k: Keys, i: PoseInput) {
  const go = sideStepping(i);
  againstWall(k, i, WALL_CROUCH, go);
  const [onKnee, onWall] = k.hands;
  onKnee.target.set(0.24, 0.6, 0.3);
  onKnee.pole.set(1, -0.4, -0.4);
  onWall.target.set(-0.36, 0.42, -0.12 + 0.03 * go);
  onWall.pole.set(-1, -0.4, 0.3);
}
