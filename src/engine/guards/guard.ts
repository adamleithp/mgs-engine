import { approach, createRng, dist2d, yawOf, type Vec3 } from '../math';
import type { Point } from '../world/level';
import type { NavGrid } from '../world/nav';
import type { Physics } from '../world/physics';
import type { GuardOrders } from './orders';
import { perceive, type Target, type Watcher } from './sight';
import { GUARD_TUNING } from './tuning';
import { Walker, type Pace } from './walker';

export type GuardState = 'patrol' | 'curious' | 'doubletake' | 'search' | 'alert';

export interface Noise {
  pos: Vec3;
  radius: number;
  source: 'player' | 'object' | 'bleat';
}

export type GuardEvent = { type: 'curious' | 'doubletake' | 'slipped' | 'alert' | 'lost' | 'calm'; guard: number };

type Duty =
  | { state: 'patrol'; pause: number }
  | { state: 'curious'; time: number; unseen: number }
  | { state: 'doubletake'; time: number; unseen: number }
  | { state: 'alert'; unseen: number }
  | { state: 'search'; time: number; pause: number };

interface Intent {
  goal: Point | null;
  look: number;
}

const STAND: Intent = { goal: null, look: 0 };
const HEAD_TURN = 1.8;
const ARRIVED = { stop: 0.7, noise: 1.6, chase: 0.8, search: 1.4 };
const pace = (state: GuardState): Pace => ({
  speed: GUARD_TUNING.speed[state],
  turnRate: state === 'alert' ? 8 : 4,
  rethinkEvery: state === 'alert' ? 0.3 : 1,
  chasing: state === 'alert',
});
const PACES: Record<GuardState, Pace> = {
  patrol: pace('patrol'),
  curious: pace('curious'),
  doubletake: pace('doubletake'),
  search: pace('search'),
  alert: pace('alert'),
};

export class Guard implements Watcher {
  readonly id: number;
  readonly lastKnown: Point = { x: 0, z: 0 };
  look = 0;
  notice = 0;
  seeing = false;
  known = false;

  private readonly walker: Walker;
  private readonly physics: Physics;
  private readonly nav: NavGrid;
  private orders: GuardOrders;
  private duty: Duty = { state: 'patrol', pause: 0 };
  private leg = 0;
  private convinced = false;
  private rng: () => number;
  private headClock = 0;

  constructor(id: number, orders: GuardOrders, physics: Physics, nav: NavGrid) {
    this.id = id;
    this.orders = orders;
    this.physics = physics;
    this.nav = nav;
    this.walker = new Walker(physics, nav);
    this.rng = createRng(this.seed);
  }

  private get seed() {
    return 1000 + this.id * 77;
  }

  get pos(): Vec3 {
    return this.walker.pos;
  }

  get vel(): Vec3 {
    return this.walker.vel;
  }

  get gait() {
    return this.walker.gait;
  }

  get facing() {
    return this.walker.facing;
  }

  set facing(yaw: number) {
    this.walker.facing = yaw;
  }

  get heading() {
    return this.walker.facing + this.look;
  }

  get state(): GuardState {
    return this.duty.state;
  }

  get keen() {
    return this.state === 'alert';
  }

  get combing() {
    return this.orders.combing;
  }

  get onEdge() {
    return this.state === 'doubletake' || this.state === 'alert' || this.state === 'search';
  }

  get doubleTakeLeft() {
    return this.duty.state === 'doubletake' ? 1 - this.duty.time / GUARD_TUNING.doubleTake : 0;
  }

  reset(orders: GuardOrders) {
    this.orders = orders;
    const { route } = orders;
    const first = route[0];
    this.leg = 1 % route.length;
    const next = route[this.leg];
    this.walker.place(first, yawOf(next.x - first.x, next.z - first.z));
    this.duty = { state: 'patrol', pause: 0 };
    this.look = this.notice = 0;
    this.seeing = this.known = this.convinced = false;
    this.rng = createRng(this.seed);
    this.headClock = this.rng() * 10;
  }

  hear(n: Noise, events: GuardEvent[]): boolean {
    if (this.state === 'alert' || this.state === 'doubletake') return false;
    const radius = n.source === 'object' ? n.radius * this.orders.earshot : n.radius;
    const d = dist2d(this.pos, n.pos);
    if (d > radius) return false;
    this.remember(n.pos);
    this.notice = Math.max(this.notice, GUARD_TUNING.curiousAt + 0.01 + 0.2 * (1 - d / radius));
    if (this.state === 'patrol') this.become({ state: 'curious', time: 0, unseen: 0 }, events);
    else {
      if (this.duty.state === 'curious' || this.duty.state === 'search') this.duty.time = 0;
      this.walker.forgetPath();
    }
    return true;
  }

  feel(blowFrom: Vec3, events: GuardEvent[]) {
    this.hear({ pos: blowFrom, radius: Infinity, source: 'player' }, events);
  }

  call(at: Point, events: GuardEvent[]) {
    if (this.state === 'alert') return;
    this.remember(at);
    this.become({ state: 'search', time: 0, pause: 0 }, events);
  }

  private remember(p: Point) {
    this.lastKnown.x = p.x;
    this.lastKnown.z = p.z;
  }

  private become(duty: Duty, events: GuardEvent[]) {
    const from = this.state;
    if (duty.state === from) return;
    this.duty = duty;
    this.walker.forgetPath();
    if (duty.state === 'patrol') this.convinced = false;
    if (duty.state === 'alert') this.notice = 1;
    const type = this.announcement(from, duty.state);
    if (type) events.push({ type, guard: this.id });
  }

  private announcement(from: GuardState, to: GuardState): GuardEvent['type'] | null {
    if (from === 'doubletake' && to === 'curious') return 'slipped';
    if (to === 'patrol') return 'calm';
    if (to === 'search') return from === 'alert' ? 'lost' : null;
    return to;
  }

  step(dt: number, target: Target, events: GuardEvent[]) {
    const seen = perceive(this, target, this.physics);
    this.seeing = seen > 0;
    this.weigh(seen, target, dt);
    this.react(events);
    this.headClock += dt;
    const { goal, look } = this.act(dt, events);
    this.look = approach(this.look, look, HEAD_TURN * dt);
    if (this.walker.step(goal, PACES[this.state], dt) === 'no-way') this.giveUpOnGoal();
  }

  private weigh(seen: number, target: Target, dt: number) {
    const { state } = this;
    if (seen > 0) {
      const keenness = state === 'patrol' ? 1 : GUARD_TUNING.keenness;
      this.notice = Math.min(1, this.notice + seen * GUARD_TUNING.noticeRate * keenness * dt);
      if (this.notice >= GUARD_TUNING.curiousAt) this.remember(target.pos);
      return;
    }
    if (state === 'doubletake') return;
    if (state === 'patrol' || state === 'curious') this.notice = Math.max(0, this.notice - GUARD_TUNING.calming * dt);
    else this.notice = Math.max(state === 'search' ? 0.3 : 0.6, this.notice - GUARD_TUNING.cooling * dt);
  }

  private react(events: GuardEvent[]) {
    const { state } = this;
    if (state === 'alert' || state === 'doubletake') return;
    if (this.notice >= 1) {
      const doubting = state !== 'search' && !this.convinced;
      this.convinced = true;
      this.become(doubting ? { state: 'doubletake', time: 0, unseen: 0 } : { state: 'alert', unseen: 0 }, events);
    } else if (state === 'patrol' && this.notice >= GUARD_TUNING.curiousAt) {
      this.become({ state: 'curious', time: 0, unseen: 0 }, events);
    }
  }

  private act(dt: number, events: GuardEvent[]): Intent {
    const { duty } = this;
    switch (duty.state) {
      case 'patrol':
        return this.patrol(duty, dt);
      case 'curious':
        return this.investigate(duty, dt, events);
      case 'doubletake':
        return this.lookTwice(duty, dt, events);
      case 'alert':
        return this.chase(duty, dt, events);
      case 'search':
        return this.search(duty, dt, events);
    }
  }

  private sway(rate: number, width: number) {
    return Math.sin(this.headClock * rate) * width;
  }

  private patrol(duty: Extract<Duty, { state: 'patrol' }>, dt: number): Intent {
    const stop = this.orders.route[this.leg];
    if (duty.pause > 0) {
      duty.pause -= dt;
      return { goal: null, look: this.sway(0.9, 0.9) };
    }
    if (this.walker.distanceTo(stop) >= ARRIVED.stop) return { goal: stop, look: this.sway(0.5, 0.35) };
    duty.pause = stop.wait ?? 0;
    this.nextLeg();
    return STAND;
  }

  private nextLeg() {
    this.leg = (this.leg + 1) % this.orders.route.length;
    this.walker.forgetPath();
  }

  private investigate(duty: Extract<Duty, { state: 'curious' }>, dt: number, events: GuardEvent[]): Intent {
    duty.time += dt;
    if (duty.time < GUARD_TUNING.stareBeforeWalking) {
      this.walker.face(this.lastKnown, 3.2 * dt);
      return STAND;
    }
    const stillGoing = this.walker.distanceTo(this.lastKnown) > ARRIVED.noise && duty.time < GUARD_TUNING.giveUpWalking;
    if (stillGoing) return { goal: this.lastKnown, look: 0 };
    if (!this.seeing) duty.unseen += dt;
    const look = this.sway(1.3, 1.1);
    if (duty.unseen > GUARD_TUNING.calmAfter) this.become({ state: 'patrol', pause: 0 }, events);
    return { goal: null, look };
  }

  private lookTwice(duty: Extract<Duty, { state: 'doubletake' }>, dt: number, events: GuardEvent[]): Intent {
    duty.time += dt;
    duty.unseen = this.seeing ? 0 : duty.unseen + dt;
    this.walker.face(this.lastKnown, 6 * dt);
    const outOfTime = duty.time >= GUARD_TUNING.doubleTake;
    if (outOfTime && this.seeing) this.become({ state: 'alert', unseen: 0 }, events);
    else if (outOfTime || duty.unseen >= GUARD_TUNING.slipAfter) {
      this.notice = GUARD_TUNING.slipNotice;
      this.become({ state: 'curious', time: 0, unseen: 0 }, events);
    }
    return STAND;
  }

  private chase(duty: Extract<Duty, { state: 'alert' }>, dt: number, events: GuardEvent[]): Intent {
    duty.unseen = this.seeing ? 0 : duty.unseen + dt;
    if (duty.unseen > GUARD_TUNING.loseAfter) {
      this.become({ state: 'search', time: 0, pause: 0 }, events);
      return STAND;
    }
    if (this.seeing) this.walker.face(this.lastKnown, 6 * dt);
    return this.walker.distanceTo(this.lastKnown) > ARRIVED.chase ? { goal: this.lastKnown, look: 0 } : STAND;
  }

  private search(duty: Extract<Duty, { state: 'search' }>, dt: number, events: GuardEvent[]): Intent {
    duty.time += dt;
    if (duty.time > GUARD_TUNING.searchFor) {
      this.notice = 0;
      this.become({ state: 'patrol', pause: 0 }, events);
      return STAND;
    }
    if (duty.pause > 0) {
      duty.pause -= dt;
      return { goal: null, look: this.sway(1.6, 1.2) };
    }
    if (this.walker.distanceTo(this.lastKnown) >= ARRIVED.search) return { goal: this.lastKnown, look: 0 };
    duty.pause = 1.4;
    this.pickSearchSpot();
    return STAND;
  }

  private pickSearchSpot() {
    const a = this.rng() * Math.PI * 2;
    const r = 4 + this.rng() * 8;
    const spot = this.nav.nearest({ x: this.pos.x + Math.cos(a) * r, z: this.pos.z + Math.sin(a) * r });
    if (spot) this.remember(spot);
    this.walker.forgetPath();
  }

  private giveUpOnGoal() {
    if (this.state === 'patrol') this.nextLeg();
    else this.remember(this.pos);
  }
}
