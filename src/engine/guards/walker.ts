import { angleDelta, clamp01, dist2d, turnToward, vec3, yawOf, type Vec3 } from '../math';
import { strideLength } from '../stance';
import type { Point } from '../world/level';
import type { NavGrid } from '../world/nav';
import type { Physics } from '../world/physics';

const ARRIVED = 0.35;
const NO_WAY_AFTER = 1.2;

export interface Pace {
  readonly speed: number;
  readonly turnRate: number;
  readonly rethinkEvery: number;
  readonly chasing: boolean;
}

export class Walker {
  readonly pos: Vec3 = vec3();
  readonly vel: Vec3 = vec3();
  facing = 0;
  gait = 0;
  private path: Point[] = [];
  private rethinkIn = 0;
  private stuckFor = 0;
  private readonly physics: Physics;
  private readonly nav: NavGrid;

  constructor(physics: Physics, nav: NavGrid) {
    this.physics = physics;
    this.nav = nav;
  }

  place(at: Point, facing: number) {
    Object.assign(this.pos, { x: at.x, z: at.z, y: this.physics.ground(at.x, 50, at.z)?.y ?? 0 });
    Object.assign(this.vel, vec3());
    this.facing = facing;
    this.gait = 0;
    this.stuckFor = 0;
    this.forgetPath();
  }

  forgetPath() {
    this.path = [];
    this.rethinkIn = 0;
  }

  distanceTo(p: Point) {
    return dist2d(this.pos, p);
  }

  face(p: Point, step: number) {
    this.facing = turnToward(this.facing, yawOf(p.x - this.pos.x, p.z - this.pos.z), step);
  }

  step(goal: Point | null, pace: Pace, dt: number): 'moving' | 'no-way' {
    this.rethinkIn -= dt;
    const next = goal && this.nextWaypoint(goal, pace);
    const speed = next ? this.stride(next, pace, dt) : 0;
    this.stuckFor = goal && !next ? this.stuckFor + dt : 0;
    const g = this.physics.ground(this.pos.x, this.pos.y + 0.9, this.pos.z, 4);
    if (g) this.pos.y = g.y;
    this.vel.x = Math.sin(this.facing) * speed;
    this.vel.z = Math.cos(this.facing) * speed;
    this.gait = (this.gait + (speed * dt) / strideLength(0, speed)) % 1;
    if (this.stuckFor <= NO_WAY_AFTER) return 'moving';
    this.stuckFor = 0;
    return 'no-way';
  }

  private nextWaypoint(goal: Point, pace: Pace): Point | null {
    if (this.rethinkIn <= 0 && (pace.chasing || !this.path.length)) {
      this.path = this.nav.path(this.pos, goal) ?? this.path;
      this.rethinkIn = pace.rethinkEvery;
    }
    while (this.path.length && this.distanceTo(this.path[0]) < ARRIVED) this.path.shift();
    return this.path[0] ?? null;
  }

  private stride(next: Point, pace: Pace, dt: number) {
    const off = Math.abs(angleDelta(this.facing, yawOf(next.x - this.pos.x, next.z - this.pos.z)));
    this.face(next, pace.turnRate * dt);
    const speed = pace.speed * clamp01(1.4 - off);
    const d = this.distanceTo(next);
    const step = Math.min(speed * dt, d);
    this.pos.x += ((next.x - this.pos.x) / d) * step;
    this.pos.z += ((next.z - this.pos.z) / d) * step;
    return speed;
  }
}
