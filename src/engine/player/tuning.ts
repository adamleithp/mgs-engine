import type { ByStance, Stance } from '../stance';

export const TUNING = {
  radius: 0.3,
  height: { stand: 1.78, crouch: 1.18, prone: 0.6 } satisfies Record<Stance, number>,
  silhouette: [1.78, 1.18, 0.42] as ByStance,

  slowSpeed: [1.5, 0.9, 0.35] as ByStance,
  normalSpeed: [3.7, 1.9, 0.8] as ByStance,
  fastSpeed: [6.2, 3.3, 1.25] as ByStance,
  accel: [15, 13, 5] as ByStance,
  brake: [19, 17, 9] as ByStance,
  airControl: 2.5,
  turnRate: [13, 11, 2.1] as ByStance,
  turnRateSprint: 5.5,
  aimSpeed: 0.55,

  stepHeight: 0.35,
  gravity: 19,
  maxFall: 30,
  hardLanding: 7,

  standCrouchTime: 0.26,
  crouchProneTime: 0.5,

  proneReach: 0.62,
  proneProbe: 0.19,

  coverEnterTime: 0.16,
  coverRetryDelay: 0.35,
  coverSpeed: 0.6,
  coverTopSpeed: 1.7,
  coverStepOut: 0.55,
  coverStepOutFarArm: 0.3,
  coverStepBack: 0.45,
  coverStepSpeed: 2.6,
  coverPeekLeave: 0.3,
  throwOverRise: 0.4,

  diveFrom: 2.4,
  diveIntent: 0.4,
  diveSpeed: 7,
  diveLift: 4.1,
  diveTime: 0.95,
  diveDrag: 15,
  diveAirDrag: 0.5,

  rollSpeed: 2.7,
  rollTime: 0.62,

  vaultMin: 0.42,
  vaultMax: 1.35,
  climbMax: 1.95,
};
