import type { Command, Hands } from './command';
import type { Activity } from './activity';
import type { Body } from './body';
import { TUNING } from './tuning';

export class Dive implements Activity {
  readonly mode = 'dive';
  readonly takesPresses = false;
  time = 0;
  private landedAt: number | null = null;
  private readonly body: Body;

  constructor(body: Body) {
    this.body = body;
    body.stance = 'prone';
    body.drive(TUNING.diveSpeed);
    body.vel.y = TUNING.diveLift;
    body.announce({ type: 'dive' });
  }

  get progress() {
    return this.time / TUNING.diveTime;
  }

  get sinceLanding() {
    return this.landedAt === null ? null : this.time - this.landedAt;
  }

  step(_cmd: Command, _hands: Hands, dt: number): Activity | null {
    const { body } = this;
    this.time += dt;
    body.fall(dt);
    const drag = this.landedAt !== null ? TUNING.diveDrag : TUNING.diveAirDrag;
    body.drive(this.wallAhead() ? 0 : Math.max(0, body.speed - drag * dt));

    const { delta, grounded } = body.push({ x: body.vel.x * dt, y: body.vel.y * dt, z: body.vel.z * dt });
    body.pos.x += delta.x;
    body.pos.y += delta.y;
    body.pos.z += delta.z;
    if (grounded && body.vel.y < 0) this.touchDown();
    if (this.time < TUNING.diveTime) return this;
    if (grounded) this.comeToRest();
    else body.dropFrom();
    return null;
  }

  private wallAhead() {
    const { pos, facing, physics } = this.body;
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    const head = { x: pos.x + fx * 0.3, y: pos.y + 0.45, z: pos.z + fz * 0.3 };
    const hit = physics.sweepSphere(head, TUNING.proneProbe, { x: fx * 0.4, y: 0, z: fz * 0.4 });
    return hit !== null && Math.abs(hit.normal.y) < 0.6;
  }

  private touchDown() {
    const { body } = this;
    if (this.landedAt === null) {
      this.landedAt = this.time;
      body.announce({ type: 'land', speed: Math.max(5, -body.vel.y) });
    }
    body.vel.y = 0;
    body.readSurface();
  }

  private comeToRest() {
    const { body } = this;
    const yaw = body.lying.headingNear(body.pos, body.facing);
    if (yaw === null) body.stance = 'crouch';
    else body.facing = yaw;
  }
}
