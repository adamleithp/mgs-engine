import type RAPIER from '@dimforge/rapier3d-compat';
import { approach, clamp01, damp, dist2d, vec3, type Vec3 } from '../math';
import { byLowness, LOWNESS, strideLength, type Stance } from '../stance';
import type { Surface } from '../surface';
import type { Physics, RayHit } from '../world/physics';
import type { PlayerEvent } from './events';
import { LyingSpace } from './lying';
import { TUNING } from './tuning';

export interface WallHit extends RayHit {
  surface: Surface;
}

const FOOTSTEP_LOUDNESS: Record<Surface, number> = {
  grass: 0.9,
  leaves: 1.25,
  mud: 0.8,
  gravel: 1.3,
  rock: 1,
  concrete: 1.1,
  metal: 1.5,
};
const GROUND_PRESS = 0.0005;
const STEP_CARRY = 0.32;

export class Body {
  readonly pos: Vec3 = vec3();
  readonly vel: Vec3 = vec3();
  facing = 0;
  stance: Stance = 'stand';
  lowness = 0;
  airborne = false;
  surface: Surface = 'grass';
  gait = 0;
  stillFor = 0;
  landing = 0;
  reversing = false;

  readonly physics: Physics;
  readonly lying: LyingSpace;
  readonly announce: (event: PlayerEvent) => void;
  private readonly colliders: Record<Stance, RAPIER.Collider>;
  private stepCarry = 0;

  constructor(physics: Physics, announce: (event: PlayerEvent) => void) {
    this.physics = physics;
    this.announce = announce;
    this.lying = new LyingSpace(physics);
    const collider = (s: Stance) => physics.createBody('player', TUNING.height[s], TUNING.radius);
    this.colliders = { stand: collider('stand'), crouch: collider('crouch'), prone: collider('prone') };
  }

  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  get height() {
    return byLowness(this.lowness, TUNING.silhouette);
  }

  distanceTo(p: { x: number; z: number }) {
    return dist2d(this.pos, p);
  }

  protected putAt(x: number, z: number, facing: number) {
    const g = this.physics.ground(x, 50, z);
    Object.assign(this.pos, { x, y: g ? g.y + 0.02 : 0, z });
    Object.assign(this.vel, vec3());
    this.facing = facing;
    this.stance = 'stand';
    this.airborne = this.reversing = false;
    this.lowness = this.landing = this.stillFor = this.gait = this.stepCarry = 0;
    if (g) this.surface = this.physics.surfaceOf(g);
  }

  protected settle(targetLowness: number, dt: number) {
    const goingBelowCrouch = this.lowness + Math.sign(targetLowness - this.lowness) * 1e-3 > 1;
    const time = goingBelowCrouch ? TUNING.crouchProneTime : TUNING.standCrouchTime;
    this.lowness = approach(this.lowness, targetLowness, dt / time);
    this.stillFor = this.speed < 0.08 && !this.airborne ? this.stillFor + dt : 0;
  }

  protected takeStance(next: Stance): boolean {
    if (next === this.stance) return true;
    if (this.airborne && next === 'prone') return false;
    if (next === 'prone') {
      const yaw = this.lying.headingNear(this.pos, this.facing);
      if (yaw === null) return this.refuse('no-floor-room');
      this.facing = yaw;
    } else if (LOWNESS[next] < LOWNESS[this.stance] && !this.fits(next)) return this.refuse('no-headroom');
    this.stance = next;
    this.reversing = false;
    return true;
  }

  fits(stance: Stance, at: Vec3 = this.pos) {
    return this.physics.bodyClear(at, TUNING.height[stance], TUNING.radius);
  }

  private refuse(reason: 'no-headroom' | 'no-floor-room') {
    this.announce({ type: 'blocked', reason });
    return false;
  }

  turn(next: number) {
    if (this.stance === 'prone' && !this.lying.fits(this.pos, next) && this.lying.fits(this.pos, this.facing)) return;
    this.facing = next;
  }

  stop() {
    this.vel.x = this.vel.z = 0;
  }

  drive(speed: number, yaw = this.facing) {
    this.vel.x = Math.sin(yaw) * speed;
    this.vel.z = Math.cos(yaw) * speed;
  }

  feelWall(dirX: number, dirZ: number, height: number, reach: number): WallHit | null {
    const hit = this.physics.ray(
      { x: this.pos.x, y: this.pos.y + height, z: this.pos.z },
      { x: dirX, y: 0, z: dirZ },
      TUNING.radius + reach,
    );
    if (!hit || hit.surface === null || Math.abs(hit.normal.y) >= 0.25) return null;
    return { ...hit, surface: hit.surface };
  }

  push(want: Vec3, snap = true) {
    const collider = this.colliders[this.stance];
    collider.setTranslation({ x: this.pos.x, y: this.pos.y + TUNING.height[this.stance] / 2 + 0.02, z: this.pos.z });
    return this.physics.move(collider, want, snap);
  }

  fall(dt: number) {
    this.vel.y = Math.max(this.vel.y - TUNING.gravity * dt, -TUNING.maxFall);
  }

  travel(dt: number) {
    const wasAir = this.airborne;
    if (wasAir) this.fall(dt);
    else this.vel.y = 0;

    const carried = this.stepCarry > 0 && !wasAir && this.speed > 0.05;
    if (!carried) this.stepCarry = 0;
    const want = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
    if (!wasAir && !carried) want.y = this.followGround(want);
    if (this.stance === 'prone') this.lying.clampMove(this.pos, this.facing, want);

    const free = this.push(want, !carried);
    const { delta, grounded } = this.limbsCatch(free.delta) ? this.push({ x: 0, y: Math.min(0, want.y), z: 0 }, !carried) : free;
    if (!Number.isFinite(delta.x + delta.y + delta.z)) return;
    if (carried) this.stepCarry -= Math.hypot(delta.x, delta.z);
    if (grounded && !wasAir) this.stepUp(want, delta);

    this.pos.x += delta.x;
    this.pos.y += delta.y;
    this.pos.z += delta.z;
    this.loseBlockedSpeed(delta, dt);
    if (grounded) this.touchDown(wasAir);
    else if (!wasAir) this.leaveGroundOverGap();
    this.advanceGait(Math.hypot(delta.x, delta.z));
  }

  private limbsCatch(delta: Vec3) {
    if (this.stance !== 'prone') return false;
    const next = { x: this.pos.x + delta.x, y: this.pos.y + delta.y, z: this.pos.z + delta.z };
    return !this.lying.fits(next, this.facing) && this.lying.fits(this.pos, this.facing);
  }

  private loseBlockedSpeed(delta: Vec3, dt: number) {
    const ax = delta.x / dt;
    const az = delta.z / dt;
    if (Math.hypot(ax, az) >= this.speed) return;
    this.vel.x = damp(this.vel.x, ax, 25, dt);
    this.vel.z = damp(this.vel.z, az, 25, dt);
    if (this.speed < 0.02) this.stop();
  }

  private touchDown(wasAir: boolean) {
    if (wasAir) {
      const impact = -this.vel.y;
      this.announce({ type: 'land', speed: impact });
      if (impact > 4) this.landing = clamp01((impact - 3) / TUNING.hardLanding);
      this.airborne = false;
    }
    this.vel.y = 0;
    this.readSurface();
  }

  readSurface() {
    const g = this.physics.ground(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.2);
    if (g) this.surface = this.physics.surfaceOf(g);
  }

  private leaveGroundOverGap() {
    if (this.physics.ground(this.pos.x, this.pos.y + 0.3, this.pos.z, 0.75)) return;
    this.dropFrom();
    this.vel.y = 0;
  }

  dropFrom() {
    if (this.stance === 'prone') this.stance = 'crouch';
    this.airborne = true;
  }

  private followGround(want: Vec3) {
    const g = this.physics.ground(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.2);
    if (!g || g.normal.y < 0.68) return -GROUND_PRESS;
    return -(g.normal.x * want.x + g.normal.z * want.z) / g.normal.y - GROUND_PRESS;
  }

  private stepUp(want: Vec3, got: Vec3) {
    const wanted = Math.hypot(want.x, want.z);
    if (wanted < 1e-4) return;
    const dx = want.x / wanted;
    const dz = want.z / wanted;
    if (got.x * dx + got.z * dz > wanted * 0.5) return;
    const ahead = TUNING.radius + 0.08;
    const g = this.physics.ground(this.pos.x + dx * ahead, this.pos.y + 0.55, this.pos.z + dz * ahead, 0.55);
    if (!g || g.normal.y < 0.8) return;
    const rise = g.y - this.pos.y;
    if (rise < 0.08 || rise > TUNING.stepHeight) return;
    const next = { x: this.pos.x + dx * 0.12, y: g.y + 0.02, z: this.pos.z + dz * 0.12 };
    if (!this.fits(this.stance, next)) return;
    Object.assign(got, { x: dx * wanted, y: next.y - this.pos.y, z: dz * wanted });
    this.stepCarry = STEP_CARRY;
  }

  private advanceGait(distance: number) {
    if (this.airborne) return;
    const before = Math.floor(this.gait * 2);
    const signed = this.reversing ? -distance : distance;
    this.gait = (((this.gait + signed / strideLength(this.lowness, this.speed)) % 1) + 1) % 1;
    if (before === Math.floor(this.gait * 2) || this.speed <= 0.15) return;
    this.announce({ type: 'step', loudness: this.footstepRadius(), surface: this.surface, foot: before === 0 ? 0 : 1 });
  }

  private footstepRadius() {
    const v = this.speed;
    const upright = 1 + 0.22 * v * v + 1.1 * v;
    const crouched = 0.4 + 0.42 * v * v;
    return byLowness(this.lowness, [upright, crouched, 0.5 * v]) * FOOTSTEP_LOUDNESS[this.surface];
  }
}
