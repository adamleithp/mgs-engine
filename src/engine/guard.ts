import { sightDistance } from './concealment';
import type { PatrolRoute } from './level';
import { angleDelta, approach, clamp01, createRng, dist2d, lerp, turnToward, vec3, yawOf, type Vec3 } from './math';
import type { NavGrid, Point } from './nav';
import type { Physics } from './physics';

export type GuardState = 'patrol' | 'curious' | 'search' | 'alert';

export const GUARD_TUNING = {
  height: 1.8,
  radius: 0.32,
  eye: 1.66,
  /** Half-angles of the sharp and the peripheral field of view. */
  focus: 0.9,
  periphery: 1.5,
  peripheralSight: 0.35,
  alertSight: 1.35,
  speed: { patrol: 1.25, curious: 1.6, search: 2.1, alert: 4.5 } satisfies Record<GuardState, number>,
  curiousAt: 0.35,
  loseAfter: 2.6,
  searchFor: 20,
  catchRange: 1.25,
  callRange: 32,
};

/** Something heard: a footstep, a landing, a thrown object. */
export interface Noise {
  pos: Vec3;
  radius: number;
  source: 'player' | 'object';
}

export interface Target {
  pos: Vec3;
  height: number;
  /** 0..100. */
  hidden: number;
  /** Points that can give the target away: head, chest, low body. */
  points: Vec3[];
}

export type GuardEvent = { type: 'curious' | 'alert' | 'lost' | 'calm' | 'catch'; guard: number };

export class Guard {
  readonly pos: Vec3 = vec3();
  readonly vel: Vec3 = vec3();
  facing = 0;
  /** Extra head turn relative to the body. */
  look = 0;
  state: GuardState = 'patrol';
  /** 0..1. Curious at 0.35, alert at 1. */
  notice = 0;
  /** Whether the player is in view this tick. */
  seeing = false;
  gait = 0;
  /** The player has laid eyes on this guard at least once. */
  known = false;
  readonly lastKnown: Point = { x: 0, z: 0 };
  readonly id: number;

  private readonly route: PatrolRoute;
  private readonly rng: () => number;
  private leg = 0;
  private wait = 0;
  private path: Point[] = [];
  private repath = 0;
  private timer = 0;
  private unseen = 0;
  private lookClock: number;
  private stuckFor = 0;

  constructor(id: number, route: PatrolRoute) {
    this.id = id;
    this.route = route;
    this.rng = createRng(1000 + id * 77);
    this.lookClock = this.rng() * 10;
  }

  reset(physics: Physics) {
    const p = this.route.points[0];
    const next = this.route.points[1 % this.route.points.length];
    Object.assign(this.pos, { x: p.x, z: p.z, y: physics.ground(p.x, 50, p.z)?.y ?? 0 });
    Object.assign(this.vel, vec3());
    this.facing = yawOf(next.x - p.x, next.z - p.z);
    this.state = 'patrol';
    this.notice = 0;
    this.seeing = false;
    this.known = false;
    this.leg = 1 % this.route.points.length;
    this.wait = 0;
    this.path = [];
    this.timer = this.unseen = this.repath = this.stuckFor = 0;
  }

  /** 0..1: how strongly this guard sees the target right now. */
  private perceive(t: Target, physics: Physics): number {
    const d = dist2d(this.pos, t.pos);
    if (d > 62) return 0;
    const off = Math.abs(angleDelta(this.facing + this.look, yawOf(t.pos.x - this.pos.x, t.pos.z - this.pos.z)));
    let range = sightDistance(t.hidden) * (this.state === 'alert' ? GUARD_TUNING.alertSight : 1);
    if (off > GUARD_TUNING.periphery) range = 0;
    else if (off > GUARD_TUNING.focus) range *= GUARD_TUNING.peripheralSight;
    range = Math.max(range, 0.9); // nobody fails to notice a collision
    if (d > range) return 0;
    const eye = { x: this.pos.x, y: this.pos.y + GUARD_TUNING.eye, z: this.pos.z };
    let visible = 0;
    for (const p of t.points) if (!physics.blocked(eye, p)) visible++;
    if (!visible) return 0;
    return lerp(0.3, 1, clamp01(1 - d / range)) * lerp(0.45, 1, (visible - 1) / Math.max(1, t.points.length - 1));
  }

  hear(n: Noise, events: GuardEvent[]) {
    const d = dist2d(this.pos, n.pos);
    if (d > n.radius || this.state === 'alert') return;
    Object.assign(this.lastKnown, { x: n.pos.x, z: n.pos.z });
    this.notice = Math.max(this.notice, 0.36 + 0.2 * (1 - d / n.radius));
    if (this.state === 'patrol') this.become('curious', events);
    else {
      this.timer = 0;
      this.path = [];
    }
  }

  /** Another guard shouted. */
  call(at: Point, events: GuardEvent[]) {
    if (this.state === 'alert') return;
    Object.assign(this.lastKnown, at);
    this.become('search', events);
  }

  private become(state: GuardState, events: GuardEvent[]) {
    if (state === this.state) return;
    const from = this.state;
    this.state = state;
    this.timer = 0;
    this.path = [];
    this.repath = 0;
    this.unseen = 0;
    if (state === 'alert') {
      this.notice = 1;
      events.push({ type: 'alert', guard: this.id });
    } else if (state === 'curious') events.push({ type: 'curious', guard: this.id });
    else if (state === 'search' && from === 'alert') events.push({ type: 'lost', guard: this.id });
    else if (state === 'patrol') events.push({ type: 'calm', guard: this.id });
  }

  step(dt: number, target: Target, physics: Physics, nav: NavGrid, events: GuardEvent[]) {
    const seen = this.perceive(target, physics);
    this.seeing = seen > 0;
    if (this.seeing) {
      const keen = this.state === 'patrol' ? 1 : 1.6;
      this.notice = Math.min(1, this.notice + seen * 1.7 * keen * dt);
      if (this.notice >= GUARD_TUNING.curiousAt) Object.assign(this.lastKnown, { x: target.pos.x, z: target.pos.z });
    } else if (this.state === 'patrol' || this.state === 'curious') this.notice = Math.max(0, this.notice - 0.16 * dt);
    else this.notice = Math.max(this.state === 'search' ? 0.3 : 0.6, this.notice - 0.1 * dt);

    if (this.notice >= 1 && this.state !== 'alert') this.become('alert', events);
    else if (this.notice >= GUARD_TUNING.curiousAt && this.state === 'patrol') this.become('curious', events);

    this.timer += dt;
    this.repath -= dt;
    this.lookClock += dt;
    let goal: Point | null = null;
    let lookTarget = 0;

    switch (this.state) {
      case 'patrol': {
        const p = this.route.points[this.leg];
        if (this.wait > 0) {
          this.wait -= dt;
          lookTarget = Math.sin(this.lookClock * 0.9) * 0.9;
        } else if (dist2d(this.pos, p) < 0.7) {
          this.wait = p.wait ?? 0;
          this.leg = (this.leg + 1) % this.route.points.length;
          this.path = [];
        } else {
          goal = p;
          lookTarget = Math.sin(this.lookClock * 0.5) * 0.35;
        }
        break;
      }
      case 'curious':
        // Stop and stare first, then go and look.
        if (this.timer < 1.5) this.faceToward(this.lastKnown, 3.2 * dt);
        else if (dist2d(this.pos, this.lastKnown) > 1.6 && this.timer < 22) goal = this.lastKnown;
        else {
          lookTarget = Math.sin(this.lookClock * 1.3) * 1.1;
          if (!this.seeing) this.unseen += dt;
          if (this.unseen > 3.5) this.become('patrol', events);
        }
        break;
      case 'alert':
        this.unseen = this.seeing ? 0 : this.unseen + dt;
        if (this.unseen > GUARD_TUNING.loseAfter) this.become('search', events);
        else if (dist2d(this.pos, this.lastKnown) > 0.8) goal = this.lastKnown;
        if (this.seeing) this.faceToward(this.lastKnown, 6 * dt);
        break;
      case 'search':
        if (this.timer > GUARD_TUNING.searchFor) {
          this.notice = 0;
          this.become('patrol', events);
        } else if (this.wait > 0) {
          this.wait -= dt;
          lookTarget = Math.sin(this.lookClock * 1.6) * 1.2;
        } else if (dist2d(this.pos, this.lastKnown) < 1.4) {
          this.wait = 1.4;
          const a = this.rng() * Math.PI * 2;
          const r = 4 + this.rng() * 8;
          const p = nav.nearest({ x: this.pos.x + Math.cos(a) * r, z: this.pos.z + Math.sin(a) * r });
          if (p) Object.assign(this.lastKnown, p);
          this.path = [];
        } else goal = this.lastKnown;
        break;
    }

    this.look = approach(this.look, lookTarget, 1.8 * dt);
    this.walk(goal, dt, physics, nav);
  }

  private faceToward(p: Point, step: number) {
    this.facing = turnToward(this.facing, yawOf(p.x - this.pos.x, p.z - this.pos.z), step);
  }

  private walk(goal: Point | null, dt: number, physics: Physics, nav: NavGrid) {
    let speed = 0;
    if (goal) {
      if (!this.path.length && this.repath <= 0) {
        this.path = nav.path(this.pos, goal) ?? [];
        this.repath = this.state === 'alert' ? 0.3 : 1;
      } else if (this.state === 'alert' && this.repath <= 0) {
        this.path = nav.path(this.pos, goal) ?? this.path;
        this.repath = 0.3;
      }
      while (this.path.length && dist2d(this.pos, this.path[0]) < 0.35) this.path.shift();
      const next = this.path[0];
      if (next) {
        const off = Math.abs(angleDelta(this.facing, yawOf(next.x - this.pos.x, next.z - this.pos.z)));
        this.faceToward(next, (this.state === 'alert' ? 8 : 4) * dt);
        speed = GUARD_TUNING.speed[this.state] * clamp01(1.4 - off);
        const d = dist2d(this.pos, next);
        const want = Math.min(speed * dt, d);
        const nx = this.pos.x + ((next.x - this.pos.x) / d) * want;
        const nz = this.pos.z + ((next.z - this.pos.z) / d) * want;
        this.pos.x = nx;
        this.pos.z = nz;
        this.stuckFor = 0;
      } else {
        // As close as the ground allows: treat it as arrived.
        this.stuckFor += dt;
        if (this.stuckFor > 1.2 && this.state !== 'patrol') Object.assign(this.lastKnown, { x: this.pos.x, z: this.pos.z });
        else if (this.stuckFor > 1.2) this.leg = (this.leg + 1) % this.route.points.length;
        if (this.stuckFor > 1.2) this.stuckFor = 0;
      }
    }
    const g = physics.ground(this.pos.x, this.pos.y + 0.9, this.pos.z, 4);
    if (g) this.pos.y = g.y;
    this.vel.x = Math.sin(this.facing) * speed;
    this.vel.z = Math.cos(this.facing) * speed;
    this.gait = (this.gait + (speed * dt) / (0.75 + 0.475 * speed)) % 1;
  }
}
