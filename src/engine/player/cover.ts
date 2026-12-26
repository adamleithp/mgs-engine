import { approach, clamp, turnToward, yawOf, type Vec3 } from '../math';
import { byLowness } from '../stance';
import type { Surface } from '../surface';
import type { Activity } from './activity';
import type { Body, WallHit } from './body';
import { wishOf, type Command, type Hands } from './command';
import { TUNING } from './tuning';

export type Side = -1 | 0 | 1;

export class Cover implements Activity {
  readonly mode = 'cover';
  readonly takesPresses = true;
  readonly normal: Readonly<{ x: number; z: number }>;
  readonly surface: Surface;
  readonly low: boolean;
  readonly top: number;
  edge: Side = 0;
  private readonly body: Body;
  private edgePush = 0;
  private edgeArmed = false;
  private aiming = false;
  private home: { at: Vec3; back: number } | null = null;

  constructor(body: Body, hit: WallHit) {
    this.body = body;
    const flat = Math.hypot(hit.normal.x, hit.normal.z);
    const n = (this.normal = { x: hit.normal.x / flat, z: hit.normal.z / flat });
    this.surface = hit.surface;
    this.low = !body.feelWall(-n.x, -n.z, 1.45, 0.5);
    if (this.low && body.stance === 'stand') body.stance = 'crouch';
    const reach = TUNING.radius + 0.3;
    const { pos } = body;
    this.top = body.physics.ground(pos.x - n.x * reach, pos.y + 1.6, pos.z - n.z * reach, 1.6)?.y ?? pos.y;
    body.stop();
  }

  get pressed() {
    return !this.aiming && !this.home;
  }

  get edgeDirection() {
    return this.edge ? { x: -this.normal.z * this.edge, z: this.normal.x * this.edge } : null;
  }

  get throwsOver() {
    const { body } = this;
    return this.aiming && this.low && body.stance === 'crouch' && this.intoWall(body.facing) > 0.1 && body.fits('stand');
  }

  releasedBy(cmd: Command) {
    const w = wishOf(cmd);
    if (w.mag === 0) return false;
    return w.x * this.normal.x + w.z * this.normal.z > 0.45 || (cmd.sprint && w.mag > 0.6);
  }

  step(cmd: Command, hands: Hands, dt: number): Activity | null {
    this.aiming = hands === 'aiming';
    if (this.aiming) this.lineUpThrow(cmd, dt);
    else {
      this.body.facing = turnToward(this.body.facing, yawOf(this.normal.x, this.normal.z), 11 * dt);
      if (this.returningHome(dt)) return this.body.airborne ? null : this;
      if (!this.sidle(cmd, dt)) return null;
    }
    return this.body.airborne ? null : this;
  }

  private returningHome(dt: number) {
    if (!this.home) return false;
    this.home.back += dt;
    if (this.home.back < 0.7 && !this.glideTo(this.home.at, dt)) return true;
    this.home = null;
    return false;
  }

  private sidle(cmd: Command, dt: number): boolean {
    const { body, normal: n } = this;
    const wish = wishOf(cmd);
    const tx = -n.z;
    const tz = n.x;
    const along = wish.x * tx + wish.z * tz;
    const side = Math.abs(along) < 0.3 ? 0 : (Math.sign(along) as Side);
    this.feelEdge(side);
    const pushing = side !== 0 && this.edge === side && this.edgeArmed;
    this.edgePush = pushing ? this.edgePush + dt : 0;
    if (this.edgePush > TUNING.coverPeekLeave) return false;

    const base = cmd.slow ? TUNING.slowSpeed : TUNING.normalSpeed;
    const pace = Math.min(TUNING.coverTopSpeed, byLowness(body.lowness, base) * TUNING.coverSpeed);
    const speed = side === 0 || this.edge === side ? 0 : pace * along;
    const rate = TUNING.accel[0] * dt;
    body.vel.x = approach(body.vel.x, tx * speed, rate);
    body.vel.z = approach(body.vel.z, tz * speed, rate);
    body.travel(dt);
    return body.airborne || body.feelWall(-n.x, -n.z, this.probeHeight, 0.35) !== null;
  }

  private feelEdge(side: Side) {
    if (side !== 0) {
      if (this.edge !== side) this.edgeArmed = false;
      this.edge = this.wallBeside(side) ? 0 : side;
    } else if (this.edge) {
      this.edgeArmed = true;
      if (this.wallBeside(this.edge)) this.edge = 0;
    }
  }

  private get probeHeight() {
    return this.low ? clamp(this.top - this.body.pos.y - 0.12, 0.4, 0.75) : 0.75;
  }

  private wallBeside(side: Side) {
    const { pos, physics } = this.body;
    const n = this.normal;
    const o = 0.34 * side;
    return physics.ray(
      { x: pos.x - n.z * o, y: pos.y + this.probeHeight, z: pos.z + n.x * o },
      { x: -n.x, y: 0, z: -n.z },
      TUNING.radius + 0.4,
    );
  }

  private intoWall(yaw: number) {
    return -(Math.sin(yaw) * this.normal.x + Math.cos(yaw) * this.normal.z);
  }

  private lineUpThrow(cmd: Command, dt: number) {
    const { body, normal: n } = this;
    this.home ??= { at: { ...body.pos }, back: 0 };
    this.home.back = 0;
    body.facing = turnToward(body.facing, cmd.yaw, 13 * dt);
    const { out, off } = this.throwingStance(cmd.yaw);
    const { at } = this.home;
    const sideways = this.edge * out;
    this.glideTo({ x: at.x - n.z * sideways + n.x * off, y: at.y, z: at.z + n.x * sideways + n.z * off }, dt);
  }

  private throwingStance(yaw: number) {
    if (this.low || this.intoWall(yaw) <= 0.1) return { out: 0, off: 0 };
    const edge = this.edgeDirection;
    if (!edge) return { out: 0, off: TUNING.coverStepBack };
    const throwingArmOutside = edge.x * -Math.cos(yaw) + edge.z * Math.sin(yaw) > 0;
    return { out: TUNING.coverStepOut + (throwingArmOutside ? 0 : TUNING.coverStepOutFarArm), off: 0 };
  }

  private glideTo(to: Vec3, dt: number) {
    const { body } = this;
    const dx = to.x - body.pos.x;
    const dz = to.z - body.pos.z;
    const d = Math.hypot(dx, dz);
    const speed = d < 0.015 ? 0 : Math.min(TUNING.coverStepSpeed, d / dt, 0.4 + d * 9);
    body.vel.x = d > 0 ? (dx / d) * speed : 0;
    body.vel.z = d > 0 ? (dz / d) * speed : 0;
    body.travel(dt);
    return d < 0.04;
  }
}
