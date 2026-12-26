import { lerp, type Vec3 } from '../engine/math';

const TELEPORT = 1;

export class Interpolated {
  private readonly before: Vec3;
  private readonly now: Vec3;
  private readonly shown: Vec3;

  constructor(now: Vec3) {
    this.now = now;
    this.before = { ...now };
    this.shown = { ...now };
  }

  remember() {
    copy(this.before, this.now);
  }

  at(t: number): Vec3 {
    const { before, now, shown } = this;
    const jumped = Math.hypot(before.x - now.x, before.z - now.z) > TELEPORT;
    shown.x = jumped ? now.x : lerp(before.x, now.x, t);
    shown.y = jumped ? now.y : lerp(before.y, now.y, t);
    shown.z = jumped ? now.z : lerp(before.z, now.z, t);
    return shown;
  }
}

function copy(to: Vec3, from: Vec3) {
  to.x = from.x;
  to.y = from.y;
  to.z = from.z;
}
