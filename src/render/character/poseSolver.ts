import { clamp, clamp01, damp, lerp, smoothstep } from '../../engine/math';
import { airborne, diving, followThrough, pickingUp, shadingEyes, throwingArms, throwTwist, vaulting } from './actions';
import { addKeys, bothSides, clearKeys, createKeys } from './keys';
import type { PoseInput } from './poseInput';
import { SIDES } from './skeleton';
import { SkeletonPose } from './skeletonIk';
import { crouch, prone, stand, wallCrouch, wallStand } from './stances';

const TURNOUT = 0.12;
const FURTHEST_STEP = 0.4;

export class PoseSolver extends SkeletonPose {
  private readonly stance = createKeys();
  private readonly mix = createKeys();
  private readonly footLift: [number, number] = [0, 0];
  private pelvisDrop = 0;

  solve(i: PoseInput, dt: number) {
    const lying = smoothstep(1, 2, i.lowness);
    this.blendStances(i, lying);
    const { mix } = this;
    if (i.lowness > 1) mix.pelvis.y += Math.sin(Math.PI * clamp01(i.lowness - 1)) * 0.07;
    mix.pelvis.y -= i.landing * 0.26;
    mix.chest += i.landing * 0.35;

    this.groundFeet(i, (1 - lying) * (1 - i.air) * (i.vault ? 0 : 1), dt);
    if (i.air > 0) airborne(mix, i.air);
    pickingUp(mix, i.sincePickup, i.lowness);
    if (i.dive !== null) diving(mix, i.dive);
    if (i.vault) vaulting(mix, i.vault);
    const armed = Math.max(i.aim, followThrough(i.sinceThrow));
    mix.chest = lerp(mix.chest, mix.chest * 0.55, armed);
    mix.head = lerp(mix.head, 0.05, armed * lying);
    this.placeTrunk(i, lying);
    this.placeLimbs(i);
  }

  private blendStances(i: PoseInput, lying: number) {
    const crouched = smoothstep(0, 1, i.lowness) * (1 - lying);
    const standing = 1 - crouched - lying;
    clearKeys(this.mix);
    this.add(stand, i, standing * (1 - i.cover));
    this.add(crouch, i, crouched * (1 - i.cover));
    this.add(prone, i, lying);
    this.add(wallStand, i, standing * i.cover);
    this.add(wallCrouch, i, crouched * i.cover);
  }

  private add(stance: typeof stand, i: PoseInput, weight: number) {
    if (weight === 0) return;
    stance(this.stance, i);
    addKeys(this.mix, this.stance, weight);
  }

  private groundFeet(i: PoseInput, weight: number, dt: number) {
    const { mix, footLift } = this;
    let lowest = 0;
    for (let n = 0; n < 2; n++) {
      const { target } = mix.feet[n];
      const rise = weight > 0.01 ? clamp(i.floor(target.x, target.z), -FURTHEST_STEP, FURTHEST_STEP) * weight : 0;
      footLift[n] = damp(footLift[n], rise, 18, dt);
      target.y += footLift[n];
      lowest = Math.min(lowest, footLift[n]);
    }
    this.pelvisDrop = damp(this.pelvisDrop, lowest * 0.85, 12, dt);
    mix.pelvis.y += this.pelvisDrop;
  }

  private placeTrunk(i: PoseInput, lying: number) {
    const { mix } = this;
    const upright = 1 - lying;
    const lean = i.lean * upright;
    this.turn('hips', mix.hips, mix.sway * 0.55 * upright, lean * 0.5 + mix.sway * 0.5 * lying);
    this.turn('spine', lerp(mix.hips, mix.chest, 0.5), 0, lean);
    this.turn('chest', mix.chest, -mix.sway * upright + throwTwist(i) * lerp(1, 0.45, lying), lean - mix.sway * 0.35 * lying);
    const lookYaw = clamp(i.lookYaw, -1.25, 1.25);
    const headPitch = mix.head + clamp(i.lookPitch, -0.6, 0.5);
    this.turn('neck', lerp(mix.chest, headPitch, 0.55), lookYaw * 0.45, 0);
    this.turn('head', headPitch, lookYaw, i.lean * 0.3);

    this.pos.hips.copy(mix.pelvis);
    this.carry('spine', 'hips');
    this.carry('chest', 'spine');
    this.carry('neck', 'chest');
    this.carry('head', 'neck');
  }

  private placeLimbs(i: PoseInput) {
    const { mix } = this;
    shadingEyes(mix, i.peer, this.pos.head);
    bothSides((side, n) => {
      const s = SIDES[n];
      this.carry(`thigh${s}`, 'hips');
      this.reach(`thigh${s}`, `shin${s}`, `foot${s}`, mix.feet[n]);
      this.turn(`foot${s}`, mix.feet[n].pitch, side * TURNOUT, 0);

      this.carry(`upperArm${s}`, 'chest');
      throwingArms(mix, i, n, this.pos[`upperArm${s}`]);
      this.reach(`upperArm${s}`, `foreArm${s}`, `hand${s}`, mix.hands[n]);
      this.rot[`hand${s}`].copy(this.rot[`foreArm${s}`]);
    });
  }
}
