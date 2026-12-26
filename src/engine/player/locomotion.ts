import { angleDelta, clamp01, lerp, turnToward, wrapAngle, yawOf } from '../math';
import { byLowness } from '../stance';
import type { Activity } from './activity';
import type { Body } from './body';
import { wishOf, type Command, type Hands, type Wish } from './command';
import { Cover } from './cover';
import { TUNING } from './tuning';

export class Locomotion implements Activity {
  readonly takesPresses = true;
  private readonly body: Body;
  private wallPush = 0;
  private coverDelay = 0;

  constructor(body: Body) {
    this.body = body;
  }

  get mode() {
    return this.body.airborne ? 'air' : 'ground';
  }

  reset() {
    this.wallPush = this.coverDelay = 0;
  }

  delayCover() {
    this.coverDelay = TUNING.coverRetryDelay;
  }

  rest(dt: number) {
    this.coverDelay = Math.max(0, this.coverDelay - dt);
  }

  step(cmd: Command, hands: Hands, dt: number): Activity {
    const { body } = this;
    const wish = wishOf(cmd);
    const target = this.targetSpeed(cmd, wish.mag, hands) * (1 - body.landing * 0.7) * this.steer(cmd, wish, hands, dt);
    this.accelerate(wish, target, hands, dt);
    body.travel(dt);
    const mayPress = hands === 'free' && !cmd.sprint && body.stance !== 'prone' && !body.airborne;
    return (mayPress ? this.pressWall(wish, dt) : this.releaseWall()) ?? this;
  }

  private targetSpeed(cmd: Command, mag: number, hands: Hands) {
    if (mag === 0) return 0;
    const { lowness, stance } = this.body;
    const slow = byLowness(lowness, TUNING.slowSpeed);
    const normal = byLowness(lowness, TUNING.normalSpeed);
    if (hands === 'aiming') return stance === 'prone' ? 0 : (cmd.slow ? slow : normal * TUNING.aimSpeed) * mag;
    if (cmd.sprint && mag > 0.6) return byLowness(lowness, TUNING.fastSpeed);
    if (cmd.slow) return slow * mag;
    return mag <= 0.5 ? (slow * mag) / 0.5 : lerp(slow, normal, (mag - 0.5) / 0.5);
  }

  private steer(cmd: Command, wish: Wish, hands: Hands, dt: number): number {
    const { body } = this;
    const turnRate = byLowness(body.lowness, TUNING.turnRate);
    if (hands === 'aiming') {
      body.reversing = false;
      body.turn(turnToward(body.facing, cmd.yaw, turnRate * 0.8 * dt));
      return 1;
    }
    if (wish.mag === 0) return 1;
    return body.stance === 'prone' ? this.steerCrawl(wish, turnRate, dt) : this.steerUpright(wish, turnRate, dt);
  }

  private steerUpright(wish: Wish, turnRate: number, dt: number) {
    const { body } = this;
    const heading = yawOf(wish.x, wish.z);
    const off = Math.abs(angleDelta(body.facing, heading));
    if (!body.airborne) body.turn(turnToward(body.facing, heading, this.turnRateAtSpeed(turnRate) * dt));
    const hardReversal = off > 2.2 && body.speed > 3;
    return hardReversal ? 0 : 1;
  }

  private steerCrawl(wish: Wish, turnRate: number, dt: number) {
    const { body } = this;
    const heading = yawOf(wish.x, wish.z);
    const off = Math.abs(angleDelta(body.facing, heading));
    if (off > 2.1) body.reversing = true;
    else if (off < 1.3) body.reversing = false;
    const face = body.reversing ? wrapAngle(heading + Math.PI) : heading;
    if (!body.airborne) body.turn(turnToward(body.facing, face, this.turnRateAtSpeed(turnRate) * dt));
    return clamp01(1.25 - Math.abs(angleDelta(body.facing, face))) * (body.reversing ? 0.65 : 1);
  }

  private turnRateAtSpeed(rate: number) {
    return lerp(rate, TUNING.turnRateSprint, clamp01((this.body.speed - 3) / 3));
  }

  private accelerate(wish: Wish, target: number, hands: Hands, dt: number) {
    const { body } = this;
    if (body.airborne && wish.mag === 0) return;
    const dir = this.heading(wish, hands);
    const rate = body.airborne ? TUNING.airControl : byLowness(body.lowness, target < body.speed ? TUNING.brake : TUNING.accel);
    const dvx = dir.x * target - body.vel.x;
    const dvz = dir.z * target - body.vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv === 0) return;
    const k = Math.min(1, (rate * dt) / dv);
    body.vel.x += dvx * k;
    body.vel.z += dvz * k;
  }

  private heading(wish: Wish, hands: Hands): { x: number; z: number } {
    const { body } = this;
    if (wish.mag === 0) return wish;
    if (body.stance === 'prone') {
      const sign = body.reversing ? -1 : 1;
      return { x: Math.sin(body.facing) * sign, z: Math.cos(body.facing) * sign };
    }
    if (body.speed <= 1 || hands === 'aiming') return wish;
    const carry = clamp01((body.speed - 1) / 5) * 0.75;
    return { x: lerp(wish.x, Math.sin(body.facing), carry), z: lerp(wish.z, Math.cos(body.facing), carry) };
  }

  private releaseWall() {
    this.wallPush = 0;
    return null;
  }

  private pressWall(wish: Wish, dt: number): Cover | null {
    const { body } = this;
    const hit = wish.mag > 0.4 && this.coverDelay === 0 ? body.feelWall(wish.x, wish.z, 0.75, 0.2) : null;
    if (!hit) return this.releaseWall();
    const flat = Math.hypot(hit.normal.x, hit.normal.z);
    const facing = -(hit.normal.x * wish.x + hit.normal.z * wish.z) / flat;
    if (facing <= 0.8) return this.releaseWall();
    this.wallPush += dt;
    if (this.wallPush < TUNING.coverEnterTime) return null;
    this.wallPush = 0;
    return new Cover(body, hit);
  }
}
