import { damp } from '../engine/math';

const SPEEDS = { dressing: 0.15, closeCall: 0.35, normal: 1 };
const SLOWING = 22;
const RECOVERING = 7;

export class Pace {
  speed = SPEEDS.normal;

  update(dressing: boolean, closeCall: boolean, dt: number) {
    const target = dressing ? SPEEDS.dressing : closeCall ? SPEEDS.closeCall : SPEEDS.normal;
    this.speed = damp(this.speed, target, target < this.speed ? SLOWING : RECOVERING, dt);
    return this.speed;
  }

  reset() {
    this.speed = SPEEDS.normal;
  }
}
