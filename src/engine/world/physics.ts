import RAPIER from '@dimforge/rapier3d-compat';
import type { Vec3 } from '../math';
import { dominantSurface, type Surface } from '../surface';
import type { Level, Solid, SolidShape } from './level';

const STATIC = 0x0001;
const ACTOR = 0x0002;
const PLAYER = 0x0004;
const BULKY = 0x0008;
const FENCE = 0x0010;
const EVERYTHING = 0xffff;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
const GROUND_GROUP = groups(STATIC | BULKY, EVERYTHING);
const SLENDER_GROUP = groups(STATIC, EVERYTHING);
const FENCE_GROUP = groups(FENCE, EVERYTHING);
const HIT = {
  scenery: groups(EVERYTHING, STATIC),
  solid: groups(EVERYTHING, STATIC | FENCE),
  bulky: groups(EVERYTHING, BULKY | FENCE),
  solidOrActor: groups(EVERYTHING, STATIC | FENCE | ACTOR),
};

const UNTURNED = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
const TERRAIN_CELL = 1;
const GROUND_SNAP = 0.35;
const SKIN = 0.02;
const PIPE_STAVES = 12;
const SHADE_REACH = 60;
const BOUNDS_INSET = 2;
const radians = (degrees: number) => (degrees * Math.PI) / 180;

export interface RayHit {
  distance: number;
  point: Vec3;
  normal: Vec3;
  surface: Surface | null;
}

export interface SweepHit {
  t: number;
  normal: Vec3;
}

let ready: Promise<void> | null = null;
export const loadPhysics = () => (ready ??= RAPIER.init());

export class Physics {
  private readonly world = new RAPIER.World({ x: 0, y: 0, z: 0 });
  private readonly controller: RAPIER.KinematicCharacterController;
  private readonly surfaces = new Map<number, Surface>();
  private readonly balls = new Map<number, RAPIER.Ball>();
  private readonly capsules = new Map<number, RAPIER.Capsule>();
  private readonly level: Level;
  private readonly probe = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, DOWN);

  constructor(level: Level, dt: number) {
    this.level = level;
    this.world.timestep = dt;
    this.addTerrain(level);
    for (const s of level.solids) this.addSolid(s);
    this.addBounds(level.halfSize);
    this.controller = this.createController();
    this.step();
  }

  private createController() {
    const c = this.world.createCharacterController(SKIN);
    c.setSlideEnabled(true);
    c.enableAutostep(0.2, 0.15, false);
    c.setMaxSlopeClimbAngle(radians(47));
    c.setMinSlopeSlideAngle(radians(52));
    c.setApplyImpulsesToDynamicBodies(false);
    return c;
  }

  private addTerrain(level: Level) {
    const size = level.halfSize * 2;
    const n = Math.round(size / TERRAIN_CELL);
    const heights = new Float32Array((n + 1) * (n + 1));
    for (let ix = 0; ix <= n; ix++) {
      for (let iz = 0; iz <= n; iz++) {
        heights[ix * (n + 1) + iz] = level.height(ix * TERRAIN_CELL - level.halfSize, iz * TERRAIN_CELL - level.halfSize);
      }
    }
    this.world.createCollider(RAPIER.ColliderDesc.heightfield(n, n, heights, { x: size, y: 1, z: size }).setCollisionGroups(GROUND_GROUP));
  }

  private addSolid(s: Solid) {
    if (s.shape.type === 'pipe') return this.addPipe(s, s.shape);
    const desc = this.describe(s, s.shape);
    const cos = Math.cos(s.yaw / 2);
    const sin = Math.sin(s.yaw / 2);
    const lying = s.shape.type === 'cylinder' && s.shape.axis === 'x';
    const slender = s.shape.type === 'cylinder' && !lying && s.shape.radius < 0.5 && s.shape.halfHeight > 1;
    const k = Math.SQRT1_2;
    desc.setRotation(lying ? { x: sin * k, y: sin * k, z: cos * k, w: cos * k } : { x: 0, y: sin, z: 0, w: cos });
    this.fix(s, desc, slender ? SLENDER_GROUP : GROUND_GROUP);
  }

  private describe(s: Solid, shape: Exclude<SolidShape, { type: 'pipe' }>) {
    switch (shape.type) {
      case 'box':
        return RAPIER.ColliderDesc.cuboid(shape.hx, shape.hy, shape.hz);
      case 'cylinder':
        return RAPIER.ColliderDesc.cylinder(shape.halfHeight, shape.radius);
      case 'hull':
        return this.hull(s, shape.points);
    }
  }

  private hull(s: Solid, points: Float32Array) {
    const desc = RAPIER.ColliderDesc.convexHull(points);
    if (!desc) throw new Error(`Solid "${s.look}" at ${s.pos.x}, ${s.pos.z} has a degenerate hull`);
    return desc;
  }

  private addPipe(s: Solid, shape: Extract<SolidShape, { type: 'pipe' }>) {
    const cos = Math.cos(s.yaw);
    const sin = Math.sin(s.yaw);
    for (let i = 0; i < PIPE_STAVES; i++) {
      const points: number[] = [];
      for (const edge of [i, i + 1.02]) {
        const a = (edge / PIPE_STAVES) * Math.PI * 2;
        for (const r of [shape.radius, shape.radius - shape.thickness]) {
          for (const x of [-shape.halfLength, shape.halfLength]) {
            const z = Math.cos(a) * r;
            points.push(x * cos + z * sin, Math.sin(a) * r, -x * sin + z * cos);
          }
        }
      }
      this.fix(s, this.hull(s, new Float32Array(points)), GROUND_GROUP);
    }
  }

  private fix(s: Solid, desc: RAPIER.ColliderDesc, group: number) {
    desc.setTranslation(s.pos.x, s.pos.y, s.pos.z).setCollisionGroups(group);
    this.surfaces.set(this.world.createCollider(desc).handle, s.surface);
  }

  private addBounds(half: number) {
    const at = half - BOUNDS_INSET;
    for (const [x, z, hx, hz] of [[at, 0, 1, half], [-at, 0, 1, half], [0, at, half, 1], [0, -at, half, 1]]) {
      this.world.createCollider(RAPIER.ColliderDesc.cuboid(hx, 60, hz).setTranslation(x, 0, z).setCollisionGroups(FENCE_GROUP));
    }
  }

  createBody(kind: 'player' | 'actor', height: number, radius: number) {
    const half = height / 2 - radius;
    const desc = half > 0.001 ? RAPIER.ColliderDesc.capsule(half, radius) : RAPIER.ColliderDesc.ball(radius);
    desc.setCollisionGroups(groups(kind === 'player' ? PLAYER : ACTOR, EVERYTHING));
    return this.world.createCollider(desc);
  }

  step() {
    this.world.step();
  }

  move(body: RAPIER.Collider, delta: Vec3, snap = true): { delta: Vec3; grounded: boolean } {
    const c = this.controller;
    if (snap) c.enableSnapToGround(GROUND_SNAP);
    else c.disableSnapToGround();
    c.computeColliderMovement(body, delta, undefined, HIT.solidOrActor);
    const m = c.computedMovement();
    return { delta: { x: m.x, y: m.y, z: m.z }, grounded: c.computedGrounded() };
  }

  ray(from: Vec3, dir: Vec3, max: number): RayHit | null {
    this.probe.origin = from;
    this.probe.dir = dir;
    const hit = this.world.castRayAndGetNormal(this.probe, max, true, undefined, HIT.solid);
    if (!hit) return null;
    const t = hit.timeOfImpact;
    return {
      distance: t,
      point: { x: from.x + dir.x * t, y: from.y + dir.y * t, z: from.z + dir.z * t },
      normal: hit.normal,
      surface: this.surfaces.get(hit.collider.handle) ?? null,
    };
  }

  blocked(from: Vec3, to: Vec3): boolean {
    this.probe.origin = from;
    this.probe.dir = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return this.world.castRay(this.probe, 1, true, undefined, HIT.solid) !== null;
  }

  shaded(from: Vec3, sun: Vec3): boolean {
    this.probe.origin = from;
    this.probe.dir = sun;
    return this.world.castRay(this.probe, SHADE_REACH, true, undefined, HIT.scenery) !== null;
  }

  ground(x: number, fromY: number, z: number, max = 60): Ground | null {
    const hit = this.ray({ x, y: fromY, z }, DOWN, max) ?? this.ray({ x: x + 0.0013, y: fromY, z: z + 0.0007 }, DOWN, max);
    return hit && { x, y: hit.point.y, z, normal: hit.normal, solid: hit.surface };
  }

  surfaceOf(g: Ground): Surface {
    return g.solid ?? dominantSurface(this.level.ground(g.x, g.z));
  }

  sphereClear(p: Vec3, r: number) {
    return this.world.intersectionWithShape(p, UNTURNED, this.ball(r), undefined, HIT.solid) === null;
  }

  bodyClear(feet: Vec3, height: number, radius: number) {
    const lift = 0.12;
    const r = radius - 0.04;
    const half = Math.max(0.001, (height - lift) / 2 - r);
    const centre = { x: feet.x, y: feet.y + lift + half + r, z: feet.z };
    return this.world.intersectionWithShape(centre, UNTURNED, this.capsule(half, r), undefined, HIT.solid) === null;
  }

  sweepSphere(p: Vec3, r: number, delta: Vec3, against: 'solid' | 'bulky' = 'solid'): SweepHit | null {
    const hit = this.world.castShape(p, UNTURNED, delta, this.ball(r), 0, 1, false, undefined, HIT[against]);
    return hit && { t: hit.time_of_impact, normal: hit.normal1 };
  }

  private ball(r: number) {
    let ball = this.balls.get(r);
    if (!ball) this.balls.set(r, (ball = new RAPIER.Ball(r)));
    return ball;
  }

  private capsule(half: number, r: number) {
    const key = half * 1000 + r;
    let capsule = this.capsules.get(key);
    if (!capsule) this.capsules.set(key, (capsule = new RAPIER.Capsule(half, r)));
    return capsule;
  }

  dispose() {
    this.world.free();
  }
}

interface Ground {
  x: number;
  y: number;
  z: number;
  normal: Vec3;
  solid: Surface | null;
}
