import { angleDelta, yawOf } from '../math';
import { LOWNESS, type Stance } from '../stance';
import type { Surface } from '../surface';
import type { Physics } from '../world/physics';
import type { Activity, Mode } from './activity';
import { Body } from './body';
import { wishOf, type Command, type Hands } from './command';
import { Cover } from './cover';
import { Dive } from './dive';
import { Locomotion } from './locomotion';
import { Roll } from './roll';
import { planTraverse, Traverse } from './traverse';
import { TUNING } from './tuning';

export class Player extends Body {
  private readonly locomotion = new Locomotion(this);
  private activity: Activity = this.locomotion;

  constructor(physics: Physics) {
    super(physics);
  }

  get mode(): Mode {
    return this.activity.mode;
  }

  get cover() {
    return this.activity instanceof Cover ? this.activity : null;
  }

  get traverse() {
    return this.activity instanceof Traverse ? this.activity : null;
  }

  get dive() {
    return this.activity instanceof Dive ? this.activity : null;
  }

  get roll() {
    return this.activity instanceof Roll ? this.activity : null;
  }

  get handsFree() {
    return this.mode === 'ground' || this.mode === 'cover';
  }

  get backdrop(): Surface {
    const { cover } = this;
    return cover?.pressed ? cover.surface : this.surface;
  }

  place(x: number, z: number, facing: number) {
    this.putAt(x, z, facing);
    this.locomotion.reset();
    this.activity = this.locomotion;
  }

  step(cmd: Command, hands: Hands, dt: number) {
    this.events.length = 0;
    this.landing = Math.max(0, this.landing - dt * 2.2);
    this.locomotion.rest(dt);

    const started = this.activity.takesPresses ? this.press(cmd) : null;
    if (started) this.activity = started;
    else this.advance(cmd, hands, dt);
    this.settle(LOWNESS[this.stance] - (this.cover?.throwsOver ? TUNING.throwOverRise : 0), dt);
  }

  private advance(cmd: Command, hands: Hands, dt: number) {
    if (hands !== 'aiming' && this.cover?.releasedBy(cmd)) this.leaveCover();
    const next = this.activity.step(cmd, hands, dt);
    if (next) this.activity = next;
    else if (this.cover) this.leaveCover();
    else this.activity = this.locomotion;
  }

  private leaveCover() {
    this.locomotion.delayCover();
    this.activity = this.locomotion;
  }

  setStance(next: Stance): boolean {
    if (next === this.stance) return true;
    if (!this.takeStance(next)) return false;
    if (this.cover && (next === 'prone' || (next === 'stand' && this.cover.low))) this.leaveCover();
    return true;
  }

  private press(cmd: Command): Activity | null {
    if (cmd.crouch) this.setStance(this.stance === 'crouch' ? 'stand' : 'crouch');
    else if (cmd.prone) this.setStance(this.stance === 'prone' ? 'crouch' : 'prone');
    else if (cmd.action) return this.act(cmd);
    return null;
  }

  private act(cmd: Command): Activity | null {
    const wish = wishOf(cmd);
    if (this.stance === 'prone') {
      const side = angleDelta(this.facing, yawOf(wish.x, wish.z));
      const sideways = wish.mag > 0 && Math.abs(side) > 0.6 && Math.abs(side) < 2.5;
      return sideways ? new Roll(this, Math.sign(side)) : null;
    }
    if (this.airborne) return null;
    const { cover } = this;
    const ahead = cover
      ? { x: -cover.normal.x, z: -cover.normal.z }
      : wish.mag > 0
        ? wish
        : { x: Math.sin(this.facing), z: Math.cos(this.facing) };
    const plan = planTraverse(this, ahead.x, ahead.z);
    if (plan) return new Traverse(this, plan);
    if (this.speed <= TUNING.diveFrom) {
      if (cover || wish.mag < TUNING.diveIntent) return null;
      this.facing = yawOf(wish.x, wish.z);
    }
    return new Dive(this);
  }
}
