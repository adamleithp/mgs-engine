import { clamp01, lerp, smoothstep } from '../../engine/math';
import { bothSides, type Keys } from './keys';
import type { DivePhase, PoseInput } from './poseInput';
import { temp } from './scratch';

export function airborne(k: Keys, weight: number) {
  k.feet[0].target.lerp(temp(0.13, 0.2, 0.16), weight);
  k.feet[1].target.lerp(temp(-0.13, 0.34, -0.2), weight);
  bothSides((side, n) => {
    k.feet[n].pitch = lerp(k.feet[n].pitch, 0.4, weight);
    k.hands[n].target.lerp(temp(side * 0.45, 1.2, 0.12), weight);
  });
}

const IMPACT_TIME = 0.11;
const FLOP_TIME = 0.3;

export function diving(k: Keys, { time: t, progress, sinceLanding }: DivePhase) {
  const landed = sinceLanding ?? 0;
  const w = smoothstep(0, 0.08, t) * (1 - smoothstep(0.76, 1, progress));
  const stretch = smoothstep(0.02, 0.22, t);
  const tip = smoothstep(0.2, 0.44, t);
  const land = smoothstep(0, IMPACT_TIME, landed);
  const flop = Math.sin(Math.PI * clamp01(landed / FLOP_TIME));
  k.pelvis.lerp(temp(0, lerp(lerp(lerp(0.82, 0.56, stretch), 0.44, tip), 0.16, land) + flop * 0.05, lerp(0, -0.06, land)), w);
  k.hips = lerp(k.hips, lerp(lerp(0.75, 1.32, stretch), 1.72, tip) - land * 0.2, w);
  k.chest = lerp(k.chest, lerp(lerp(0.85, 1.12, stretch), 1.62, tip) - land * 0.36, w);
  k.head = lerp(k.head, lerp(lerp(0.4, 0.35, stretch), 0.8, tip) - land * 0.45, w);
  const { y } = k.pelvis;
  bothSides((side, n) => {
    const left = n === 0;
    const push = left ? temp(0.12, y - 0.45, 0.1) : temp(-0.1, 0.12, -0.42);
    const trail = temp(side * 0.15, y + (left ? 0.2 : 0.02) + tip * 0.14, left ? -0.66 : -0.8);
    const down = temp(side * 0.19, 0.08 + flop * (left ? 0.34 : 0.22), -0.84 + flop * 0.14);
    const foot = k.feet[n];
    foot.target.lerp(push.lerp(trail, stretch).lerp(down, land), w);
    foot.pitch = lerp(foot.pitch, 1.3, w * stretch);
    foot.pole.lerp(temp(side * 0.35, -1, 0.3), w * (1 - land));

    const swing = temp(side * 0.28, y + 0.5, 0.35);
    const reach = temp(side * 0.16, y + lerp(0.34, -0.1, tip), 1.08);
    const brace = temp(side * 0.27, 0.05, 0.62);
    const hand = k.hands[n];
    hand.target.lerp(swing.lerp(reach, stretch).lerp(brace, land), w);
    hand.pole.lerp(temp(side, -0.4, -0.3), w);
  });
}

export function vaulting(k: Keys, { t, lip, climbing }: NonNullable<PoseInput['vault']>) {
  const letGo = climbing ? smoothstep(0.72, 0.92, t) : smoothstep(0.6, 0.82, t);
  const grab = smoothstep(0, 0.14, t) * (1 - letGo);
  if (climbing) climb(k, t, grab);
  else vault(k, t);
  bothSides((side, n) => {
    const hand = k.hands[n];
    hand.target.lerp(temp(lip.x + side * 0.2, lip.y + 0.05, lip.z), grab);
    if (climbing) hand.pole.lerp(temp(side * 0.7, -0.6, -0.4), grab);
  });
}

function climb(k: Keys, t: number, grab: number) {
  const hang = grab * (1 - smoothstep(0.35, 0.65, t));
  k.pelvis.lerp(temp(0, 0.86, -0.16), hang);
  k.chest = lerp(k.chest, 0.2, hang);
  const over = Math.sin(Math.PI * smoothstep(0.4, 1, t));
  k.pelvis.lerp(temp(0, 0.6, -0.12), over);
  k.hips = lerp(k.hips, 0.7, over);
  k.chest = lerp(k.chest, 1, over);
  k.feet[0].target.lerp(temp(0.14, 0.28, 0.12), over);
  k.feet[1].target.lerp(temp(-0.12, 0.1, -0.3), over);
}

function vault(k: Keys, t: number) {
  const tuck = Math.sin(Math.PI * smoothstep(0.1, 0.95, t));
  k.pelvis.lerp(temp(0, 0.66, -0.02), tuck);
  k.hips = lerp(k.hips, 0.62, tuck);
  k.chest = lerp(k.chest, 0.8, tuck);
  k.feet[0].target.lerp(temp(0.2, 0.3, 0.38), tuck);
  k.feet[1].target.lerp(temp(-0.02, 0.24, -0.24), tuck);
  k.feet[1].pitch = lerp(k.feet[1].pitch, 0.8, tuck);
}

const PICKUP_TIME = 0.5;

export function pickingUp(k: Keys, sincePickup: number, lowness: number) {
  if (sincePickup >= PICKUP_TIME) return;
  const w = Math.sin(Math.PI * clamp01(sincePickup / PICKUP_TIME));
  const upright = 1 - smoothstep(1, 2, lowness);
  k.pelvis.y = lerp(k.pelvis.y, Math.min(k.pelvis.y, 0.55), w * upright);
  k.chest += w * 0.55 * upright;
  k.hands[1].target.lerp(temp(-0.12, 0.08, lerp(0.7, 0.46, upright)), w);
}

export const followThrough = (sinceThrow: number) => 1 - smoothstep(0.3, 0.6, sinceThrow);

export function throwTwist(i: PoseInput) {
  const thrown = followThrough(i.sinceThrow);
  return -0.6 * i.aim * (1 - thrown) + lerp(-0.6, 0.5, smoothstep(0, 0.16, i.sinceThrow)) * thrown;
}

export function throwingArms(k: Keys, i: PoseInput, n: 0 | 1, shoulder: Readonly<{ x: number; y: number; z: number }>) {
  const thrown = followThrough(i.sinceThrow);
  const w = Math.max(i.aim, thrown);
  if (w < 0.01) return;
  const left = n === 0;
  const target = left ? temp(-0.02, 0, 0.46) : temp(-0.17, 0.2, -0.2);
  if (thrown > 0) {
    const t = i.sinceThrow;
    const through = left ? temp(0.12, -0.32, 0.12) : temp(0.02, 0.2, 0.5).lerp(temp(0.24, -0.34, 0.34), smoothstep(0.14, 0.34, t));
    target.lerp(through, smoothstep(0.02, left ? 0.3 : 0.13, t));
  }
  target.add(shoulder);
  target.y = Math.max(target.y, 0.06);
  const hand = k.hands[n];
  hand.target.lerp(target, w);
  hand.pole.lerp(left ? temp(0.8, -0.6, -0.2) : temp(-0.8, -0.15, -0.6), w);
}

export function shadingEyes(k: Keys, weight: number, head: Readonly<{ x: number; y: number; z: number }>) {
  if (weight < 0.01) return;
  const [, hand] = k.hands;
  hand.target.lerp(temp(head.x - 0.07, head.y + 0.13, head.z + 0.17), weight);
  hand.pole.lerp(temp(-1, -0.25, 0.1), weight);
}
