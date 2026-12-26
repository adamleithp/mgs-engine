import { wrapAngle, type Vec3 } from '../math';
import type { Physics } from '../world/physics';
import { TUNING } from './tuning';

const FEELERS = [0, TUNING.proneProbe + 0.06, -TUNING.proneProbe - 0.06];
const HEADINGS_EACH_WAY = 8;

export class LyingSpace {
  private readonly physics: Physics;

  constructor(physics: Physics) {
    this.physics = physics;
  }

  private end(at: Vec3, facing: number, sign: 1 | -1, rise: number): Vec3 {
    const s = Math.sin(facing);
    const c = Math.cos(facing);
    const x = at.x + s * TUNING.proneReach * sign;
    const z = at.z + c * TUNING.proneReach * sign;
    let floor = -Infinity;
    for (const extra of FEELERS) {
      const level = at.y + rise * sign * (TUNING.proneReach + extra);
      const g = this.physics.ground(x + s * sign * extra, level + 0.5, z + c * sign * extra, 1.3);
      if (g && g.y < level + 0.42) floor = Math.max(floor, g.y);
    }
    if (floor === -Infinity) floor = at.y + rise * sign * TUNING.proneReach;
    return { x, y: floor + TUNING.proneProbe * 1.5, z };
  }

  private slopeAlong(at: Vec3, facing: number) {
    const under = this.physics.ground(at.x, at.y + 0.4, at.z, 1.2)?.normal;
    if (!under || under.y <= 0.6) return 0;
    return -(under.x * Math.sin(facing) + under.z * Math.cos(facing)) / under.y;
  }

  fits(at: Vec3, facing: number) {
    const rise = this.slopeAlong(at, facing);
    return (
      this.physics.sphereClear(this.end(at, facing, 1, rise), TUNING.proneProbe) &&
      this.physics.sphereClear(this.end(at, facing, -1, rise), TUNING.proneProbe)
    );
  }

  headingNear(at: Vec3, want: number): number | null {
    for (let i = 0; i <= HEADINGS_EACH_WAY; i++) {
      for (const side of i === 0 ? [1] : [1, -1]) {
        const yaw = wrapAngle(want + (side * i * Math.PI) / HEADINGS_EACH_WAY);
        if (this.fits(at, yaw)) return yaw;
      }
    }
    return null;
  }

  clampMove(at: Vec3, facing: number, want: Vec3) {
    if (want.x === 0 && want.z === 0) return;
    const rise = this.slopeAlong(at, facing);
    for (const sign of [1, -1] as const) {
      const end = this.end(at, facing, sign, rise);
      const hit = this.physics.sweepSphere(end, TUNING.proneProbe, { x: want.x * 1.5, y: 0, z: want.z * 1.5 });
      if (!hit || Math.abs(hit.normal.y) > 0.6) continue;
      const l = Math.hypot(hit.normal.x, hit.normal.z) || 1;
      const nx = hit.normal.x / l;
      const nz = hit.normal.z / l;
      const into = want.x * nx + want.z * nz;
      if (into < 0) {
        want.x -= nx * into;
        want.z -= nz * into;
      }
    }
  }
}
