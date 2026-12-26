import RAPIER from '@dimforge/rapier3d-compat';
import type { Surface } from './concealment';
import type { Level, Solid } from './level';
import type { Vec3 } from './math';

const STATIC = 0x0001;
const ACTOR = 0x0002;
const PLAYER = 0x0004;
/** Trunks and posts are left out of this one, so the camera glides past them. */
const BULKY = 0x0008;
const groups = (member: number, filter: number) => ((member << 16) | filter) >>> 0;
const HIT_STATIC = groups(0xffff, STATIC);
const HIT_BULKY = groups(0xffff, BULKY);
const HIT_SOLID = groups(0xffff, STATIC | ACTOR);
const NO_ROT = { x: 0, y: 0, z: 0, w: 1 };
const DOWN = { x: 0, y: -1, z: 0 };
/** Terrain sample spacing in metres. */
const TERRAIN_CELL = 1;
/** How far down a walking body is pulled to stay on slopes and steps. */
const SNAP = 0.35;

export interface RayHit {
  distance: number;
  point: Vec3;
  normal: Vec3;
  surface: Surface | null;
}

let ready: Promise<void> | null = null;
export const loadPhysics = () => (ready ??= RAPIER.init());

/** The only file that talks to Rapier. Everything else asks questions through this class. */
export class Physics {
  readonly world: RAPIER.World;
  readonly controller: RAPIER.KinematicCharacterController;
  private readonly surfaces = new Map<number, Surface>();
  private readonly shapes = new Map<string, RAPIER.Shape>();
  private readonly level: Level;

  constructor(level: Level, dt: number) {
    this.level = level;
    this.world = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    this.world.timestep = dt;
    this.addTerrain(level);
    for (const s of level.solids) this.addSolid(s);
    this.addBounds(level.halfSize);

    const c = this.world.createCharacterController(0.02);
    c.setSlideEnabled(true);
    c.enableAutostep(0.2, 0.15, false);
    c.setMaxSlopeClimbAngle((47 * Math.PI) / 180);
    c.setMinSlopeSlideAngle((52 * Math.PI) / 180);
    c.setApplyImpulsesToDynamicBodies(false);
    this.controller = c;
    this.world.step();
  }

  private addTerrain(level: Level) {
    const n = Math.round((level.halfSize * 2) / TERRAIN_CELL);
    const heights = new Float32Array((n + 1) * (n + 1));
    // Rapier stores heights column-major: columns run along x, rows along z.
    for (let ix = 0; ix <= n; ix++) {
      for (let iz = 0; iz <= n; iz++) {
        heights[ix * (n + 1) + iz] = level.height(ix * TERRAIN_CELL - level.halfSize, iz * TERRAIN_CELL - level.halfSize);
      }
    }
    const size = level.halfSize * 2;
    this.world.createCollider(
      RAPIER.ColliderDesc.heightfield(n, n, heights, { x: size, y: 1, z: size }).setCollisionGroups(groups(STATIC | BULKY, 0xffff)),
    );
  }

  private addSolid(s: Solid) {
    const sh = s.shape;
    if (sh.type === 'pipe') return this.addPipe(s, sh);
    const desc =
      sh.type === 'box'
        ? RAPIER.ColliderDesc.cuboid(sh.hx, sh.hy, sh.hz)
        : sh.type === 'cylinder'
          ? RAPIER.ColliderDesc.cylinder(sh.halfHeight, sh.radius)
          : RAPIER.ColliderDesc.convexHull(sh.points);
    if (!desc) throw new Error(`Solid "${s.look}" has a degenerate hull`);
    const cy = Math.cos(s.yaw / 2);
    const sy = Math.sin(s.yaw / 2);
    // yaw, then for lying cylinders a quarter turn so their axis runs along local x
    const k = Math.SQRT1_2;
    const rot =
      sh.type === 'cylinder' && sh.axis === 'x'
        ? { x: sy * k, y: sy * k, z: cy * k, w: cy * k }
        : { x: 0, y: sy, z: 0, w: cy };
    const thin = sh.type === 'cylinder' && sh.axis === 'y' && sh.radius < 0.5 && sh.halfHeight > 1;
    desc.setTranslation(s.pos.x, s.pos.y, s.pos.z).setRotation(rot).setCollisionGroups(groups(thin ? STATIC : STATIC | BULKY, 0xffff));
    this.surfaces.set(this.world.createCollider(desc).handle, s.surface);
  }

  /** A tube as a ring of planks, so there is a real space inside. The lowest part is left to the ground. */
  private addPipe(s: Solid, sh: Extract<Solid['shape'], { type: 'pipe' }>) {
    const STAVES = 12;
    const cy = Math.cos(s.yaw);
    const sy = Math.sin(s.yaw);
    for (let i = 0; i < STAVES; i++) {
      const pts: number[] = [];
      for (const edge of [i, i + 1.02]) {
        const a = (edge / STAVES) * Math.PI * 2;
        for (const r of [sh.radius, sh.radius - sh.thickness]) {
          for (const x of [-sh.halfLength, sh.halfLength]) {
            const z = Math.cos(a) * r;
            pts.push(x * cy + z * sy, Math.sin(a) * r, -x * sy + z * cy);
          }
        }
      }
      const desc = RAPIER.ColliderDesc.convexHull(new Float32Array(pts));
      if (!desc) throw new Error(`Solid "${s.look}" has a degenerate hull`);
      desc.setTranslation(s.pos.x, s.pos.y, s.pos.z).setCollisionGroups(groups(STATIC | BULKY, 0xffff));
      this.surfaces.set(this.world.createCollider(desc).handle, s.surface);
    }
  }

  private addBounds(h: number) {
    const t = 1;
    for (const [x, z, hx, hz] of [
      [h - 2, 0, t, h],
      [-h + 2, 0, t, h],
      [0, h - 2, h, t],
      [0, -h + 2, h, t],
    ]) {
      this.world.createCollider(
        RAPIER.ColliderDesc.cuboid(hx, 60, hz).setTranslation(x, 0, z).setCollisionGroups(groups(STATIC | BULKY, 0xffff)),
      );
    }
  }

  createBody(kind: 'player' | 'actor', height: number, radius: number) {
    const half = height / 2 - radius;
    const desc = half > 0.001 ? RAPIER.ColliderDesc.capsule(half, radius) : RAPIER.ColliderDesc.ball(radius);
    desc.setCollisionGroups(groups(kind === 'player' ? PLAYER : ACTOR, 0xffff));
    return this.world.createCollider(desc);
  }

  /** Slide a body through the world. Returns the movement that is actually possible. */
  move(body: RAPIER.Collider, delta: Vec3, snap = true): { delta: Vec3; grounded: boolean } {
    if (snap) this.controller.enableSnapToGround(SNAP);
    else this.controller.disableSnapToGround();
    this.controller.computeColliderMovement(body, delta, undefined, HIT_SOLID);
    const m = this.controller.computedMovement();
    return { delta: { x: m.x, y: m.y, z: m.z }, grounded: this.controller.computedGrounded() };
  }

  ray(from: Vec3, dir: Vec3, max: number): RayHit | null {
    const hit = this.world.castRayAndGetNormal(new RAPIER.Ray(from, dir), max, true, undefined, HIT_STATIC);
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
    const d = { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z };
    return this.world.castRay(new RAPIER.Ray(from, d), 1, true, undefined, HIT_STATIC) !== null;
  }

  ground(x: number, fromY: number, z: number, max = 60): { y: number; surface: Surface; normal: Vec3 } | null {
    // A ray that goes exactly through a terrain vertex can slip between triangles, so never settle for one miss.
    const hit =
      this.ray({ x, y: fromY, z }, DOWN, max) ?? this.ray({ x: x + 0.0013, y: fromY, z: z + 0.0007 }, DOWN, max);
    if (!hit) return null;
    return { y: hit.point.y, surface: hit.surface ?? this.level.surface(x, z), normal: hit.normal };
  }

  private ball(r: number) {
    const key = `b${r}`;
    let s = this.shapes.get(key);
    if (!s) this.shapes.set(key, (s = new RAPIER.Ball(r)));
    return s;
  }

  private capsule(half: number, r: number) {
    const key = `c${half},${r}`;
    let s = this.shapes.get(key);
    if (!s) this.shapes.set(key, (s = new RAPIER.Capsule(half, r)));
    return s;
  }

  sphereClear(p: Vec3, r: number) {
    return this.world.intersectionWithShape(p, NO_ROT, this.ball(r), undefined, HIT_STATIC) === null;
  }

  /** Whether an upright body of this height fits with its feet at `feet`. */
  bodyClear(feet: Vec3, height: number, radius: number) {
    // Lift and slim the test a little so resting contact with floor and walls does not count.
    const lift = 0.12;
    const r = radius - 0.04;
    const half = Math.max(0.001, (height - lift) / 2 - r);
    const centre = { x: feet.x, y: feet.y + lift + half + r, z: feet.z };
    return this.world.intersectionWithShape(centre, NO_ROT, this.capsule(half, r), undefined, HIT_STATIC) === null;
  }

  /** Cast a sphere along `delta`; returns the fraction travelled before contact, and the surface normal. */
  sweepSphere(p: Vec3, r: number, delta: Vec3, bulkyOnly = false): { t: number; normal: Vec3 } | null {
    const hit = this.world.castShape(p, NO_ROT, delta, this.ball(r), 0, 1, false, undefined, bulkyOnly ? HIT_BULKY : HIT_STATIC);
    return hit ? { t: hit.time_of_impact, normal: hit.normal1 } : null;
  }

  dispose() {
    this.world.free();
  }
}
