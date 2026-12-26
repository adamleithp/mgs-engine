import { clamp } from '../math';
import type { Activity } from './activity';
import type { Body } from './body';
import type { Command, Hands } from './command';
import { TUNING } from './tuning';

export class Roll implements Activity {
  readonly mode = 'roll';
  readonly takesPresses = false;
  readonly side: number;
  time = 0;
  private readonly body: Body;

  constructor(body: Body, side: number) {
    this.body = body;
    this.side = side;
    body.events.push({ type: 'roll' });
  }

  get progress() {
    return this.time / TUNING.rollTime;
  }

  step(_cmd: Command, _hands: Hands, dt: number): Activity | null {
    const { body } = this;
    this.time += dt;
    const ease = Math.sin(Math.PI * clamp(this.progress, 0, 1));
    body.drive(TUNING.rollSpeed * (0.35 + 0.65 * ease), body.facing + (this.side * Math.PI) / 2);
    body.travel(dt);
    if (body.airborne) return null;
    if (this.time < TUNING.rollTime) return this;
    body.vel.x *= 0.2;
    body.vel.z *= 0.2;
    return null;
  }
}
