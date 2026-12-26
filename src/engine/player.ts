import type RAPIER from '@dimforge/rapier3d-compat';
import { byLowness, type Surface } from './concealment';
import {
  angleDelta,
  approach,
  clamp,
  clamp01,
  damp,
  dist2d,
  lerp,
  smoothstep,
  turnToward,
  vec3,
  wrapAngle,
  yawOf,
  type Vec3,
} from './math';
import type { Physics } from './physics';

export type Stance = 'stand' | 'crouch' | 'prone';
export type Mode = 'ground' | 'air' | 'cover' | 'vault' | 'dive' | 'roll';

/** One simulation tick of player intent. Devices, replays and test bots all produce this. */
export interface Command {
  /** Stick or keys, -1..1. x is right, y is forward, relative to `yaw`. */
  moveX: number;
  moveY: number;
  /** Camera heading. */
  yaw: number;
  /** Camera tilt, positive looking down. */
  pitch: number;
  /** Held to line up a throw; letting go throws. */
  aim: boolean;
  sprint: boolean;
  slow: boolean;
  /** One-tick presses. */
  crouch: boolean;
  prone: boolean;
  action: boolean;
  /** Pick up what is in reach. */
  interact: boolean;
  /** Back out of a throw. */
  cancel: boolean;
}

export const idleCommand = (yaw = 0): Command => ({
  moveX: 0,
  moveY: 0,
  yaw,
  pitch: 0,
  aim: false,
  sprint: false,
  slow: false,
  crouch: false,
  prone: false,
  action: false,
  interact: false,
  cancel: false,
});

/** Every number that shapes how movement feels lives here. Metres, seconds, radians. */
export const TUNING = {
  radius: 0.3,
  height: { stand: 1.78, crouch: 1.18, prone: 0.6 } satisfies Record<Stance, number>,
  /** [standing, crouched, prone] */
  slowSpeed: [1.5, 0.9, 0.35] as const,
  normalSpeed: [3.7, 1.9, 0.8] as const,
  fastSpeed: [6.2, 3.3, 1.25] as const,
  accel: [15, 13, 5] as const,
  brake: [19, 17, 9] as const,
  /** Heading change per second at rest, and at full sprint. */
  turnRate: [13, 11, 2.1] as const,
  turnRateSprint: 5.5,
  stepHeight: 0.35,
  gravity: 19,
  maxFall: 30,
  hardLanding: 7,
  /** Seconds to go one stance lower or higher. */
  standCrouchTime: 0.26,
  crouchProneTime: 0.5,
  /** Distance from body centre to the head and feet when lying down. */
  proneReach: 0.62,
  proneProbe: 0.19,
  coverEnterTime: 0.16,
  coverSpeed: 0.6,
  /** Half a step out from cover to get the throwing arm clear, and how fast. */
  coverStepOut: 0.55,
  coverStepBack: 0.45,
  coverStepSpeed: 2.6,
  diveSpeed: 7,
  /** Upward push of the leap. */
  diveLift: 4.1,
  diveTime: 0.95,
  /** Speed lost per second once sliding on the ground. */
  diveDrag: 15,
  /** Fraction of normal speed while lining up a throw. */
  aimSpeed: 0.55,
  rollSpeed: 2.7,
  rollTime: 0.62,
  vaultMin: 0.42,
  vaultMax: 1.35,
  climbMax: 1.95,
};

export interface Traverse {
  from: Vec3;
  /** Where the hands go: the front edge of the obstacle's top. */
  lip: Vec3;
  to: Vec3;
  top: number;
  duration: number;
  kind: 'vault' | 'mantle' | 'climb';
  exitSpeed: number;
  endStance: Stance;
}

export type PlayerEvent =
  | { type: 'step'; loudness: number; surface: Surface; foot: 0 | 1 }
  | { type: 'land'; speed: number }
  | { type: 'traverse'; kind: Traverse['kind'] }
  | { type: 'dive' }
  | { type: 'roll' }
  | { type: 'blocked'; reason: 'no-headroom' | 'no-floor-room' };

const STANCE_LOWNESS: Record<Stance, number> = { stand: 0, crouch: 1, prone: 2 };

export class Player {
  /** Feet, on the ground. */
  readonly pos: Vec3 = vec3();
  readonly vel: Vec3 = vec3();
  facing = 0;
  stance: Stance = 'stand';
  mode: Mode = 'ground';
  /** 0 standing, 1 crouched, 2 prone, moving smoothly between them. */
  lowness = 0;
  surface: Surface = 'grass';
  /** Walk cycle, 0..1. Advances with distance covered so feet never skate. */
  gait = 0;
  /** Seconds since last movement. */
  stillFor = 0;
  /** Seconds spent in the current mode. */
  modeTime = 0;
  /** Points away from the wall while in cover. */
  readonly coverNormal: Vec3 = vec3();
  coverSurface: Surface = 'concrete';
  coverLow = false;
  /** Height of the top of a low wall. */
  coverTop = 0;
  /** -1, 0 or 1: at an open edge of the wall, on that side of the body. Stays set until you move off it. */
  coverEdge = 0;
  rollSide = 0;
  traverse: Traverse | null = null;
  /** 1 just after a heavy landing, fading to 0. */
  landing = 0;
  /** Crawling feet-first. */
  reversing = false;
  /** Set by the simulation while lining up a throw: face where the camera faces and move with care. */
  aiming = false;
  /** Set on the first ground contact of a dive. */
  diveLanded = false;
  events: PlayerEvent[] = [];

  private readonly physics: Physics;
  private readonly bodies: Record<Stance, RAPIER.Collider>;
  /** Metres left to travel level after lifting onto a step, until the body is properly over it. */
  private stepCarry = 0;
  private coverPush = 0;
  private coverEdgePush = 0;
  private coverEdgeReady = false;
  /** Where to return to after stepping out of cover to throw. */
  private coverHome: { at: Vec3; back: number } | null = null;
  private coverCooldown = 0;

  constructor(physics: Physics) {
    this.physics = physics;
    const body = (s: Stance) => physics.createBody('player', TUNING.height[s], TUNING.radius);
    this.bodies = { stand: body('stand'), crouch: body('crouch'), prone: body('prone') };
  }

  get speed() {
    return Math.hypot(this.vel.x, this.vel.z);
  }

  /** Height of the body right now, for sight checks and the camera. */
  get height() {
    return byLowness(this.lowness, [TUNING.height.stand, TUNING.height.crouch, 0.42]);
  }

  place(x: number, z: number, facing: number) {
    const g = this.physics.ground(x, 50, z);
    Object.assign(this.pos, { x, y: g ? g.y + 0.02 : 0, z });
    Object.assign(this.vel, vec3());
    this.facing = facing;
    this.stance = 'stand';
    this.lowness = 0;
    this.traverse = null;
    this.landing = 0;
    this.stillFor = 0;
    this.gait = 0;
    this.stepCarry = 0;
    this.coverPush = this.coverCooldown = this.coverEdgePush = 0;
    this.reversing = false;
    this.aiming = false;
    this.coverEdge = 0;
    this.coverHome = null;
    this.setMode('ground');
  }

  step(cmd: Command, dt: number) {
    this.events.length = 0;
    this.modeTime += dt;
    this.landing = Math.max(0, this.landing - dt * 2.2);
    this.coverCooldown = Math.max(0, this.coverCooldown - dt);

    if (this.mode === 'vault') this.stepTraverse(dt);
    else if (this.mode === 'dive') this.stepDive(dt);
    else if (this.mode === 'roll') this.stepRoll(dt);
    else {
      this.handlePresses(cmd);
      if (this.mode === 'cover') this.stepCover(cmd, dt);
      else if (this.mode === 'ground' || this.mode === 'air') this.stepFree(cmd, dt);
    }

    // Behind a low wall, come up just far enough to throw over it.
    const target = STANCE_LOWNESS[this.stance] - (this.throwingOver ? 0.4 : 0);
    const time = this.lowness + Math.sign(target - this.lowness) * 1e-3 > 1 ? TUNING.crouchProneTime : TUNING.standCrouchTime;
    this.lowness = approach(this.lowness, target, dt / time);
    this.stillFor = this.speed < 0.08 && this.mode !== 'air' ? this.stillFor + dt : 0;
  }

  // ---------------------------------------------------------------- stance

  private handlePresses(cmd: Command) {
    if (cmd.crouch) {
      if (this.stance === 'stand') this.setStance('crouch');
      else if (this.stance === 'crouch') this.setStance('stand');
      else this.setStance('crouch');
    } else if (cmd.prone) {
      this.setStance(this.stance === 'prone' ? 'crouch' : 'prone');
    } else if (cmd.action) {
      this.handleAction(cmd);
    }
  }

  setStance(next: Stance): boolean {
    if (next === this.stance) return true;
    if (this.mode === 'air' && next === 'prone') return false;
    if (next === 'prone') {
      const yaw = this.findProneYaw(this.pos, this.facing);
      if (yaw === null) return this.refuse('no-floor-room');
      this.facing = yaw;
      if (this.mode === 'cover') this.leaveCover();
    } else if (STANCE_LOWNESS[next] < STANCE_LOWNESS[this.stance]) {
      if (!this.physics.bodyClear(this.pos, TUNING.height[next], TUNING.radius)) return this.refuse('no-headroom');
      if (next === 'stand' && this.mode === 'cover' && this.coverLow) this.leaveCover();
    }
    this.stance = next;
    this.reversing = false;
    return true;
  }

  private refuse(reason: 'no-headroom' | 'no-floor-room') {
    this.events.push({ type: 'blocked', reason });
    return false;
  }

  /** Centres of the head and feet probes for a body lying at `at`. */
  private proneEnds(at: Vec3, facing: number): [Vec3, Vec3] {
    const under = this.physics.ground(at.x, at.y + 0.4, at.z, 1.2)?.normal;
    const rise = under && under.y > 0.6 ? -(under.x * Math.sin(facing) + under.z * Math.cos(facing)) / under.y : 0;
    const end = (sign: number): Vec3 => {
      const x = at.x + Math.sin(facing) * TUNING.proneReach * sign;
      const z = at.z + Math.cos(facing) * TUNING.proneReach * sign;
      // Feel for the floor a little to either side too, so hands and boots lift onto kerbs before touching them.
      let floor = -Infinity;
      for (const extra of [0, TUNING.proneProbe + 0.06, -TUNING.proneProbe - 0.06]) {
        // Judge steps against the slope the body lies on, not against level ground.
        const level = at.y + rise * sign * (TUNING.proneReach + extra);
        const g = this.physics.ground(x + Math.sin(facing) * sign * extra, level + 0.5, z + Math.cos(facing) * sign * extra, 1.3);
        if (g && g.y < level + 0.42) floor = Math.max(floor, g.y);
      }
      if (floor === -Infinity) floor = at.y + rise * sign * TUNING.proneReach;
      // A sphere resting on a slope needs a little more height than its radius.
      return { x, y: floor + TUNING.proneProbe * 1.5, z };
    };
    return [end(1), end(-1)];
  }

  private proneFits(at: Vec3, facing: number) {
    return this.proneEnds(at, facing).every((p) => this.physics.sphereClear(p, TUNING.proneProbe));
  }

  /** The heading closest to `want` at which a whole body fits on the floor here. */
  private findProneYaw(at: Vec3, want: number): number | null {
    for (let i = 0; i <= 8; i++) {
      for (const side of i === 0 ? [1] : [1, -1]) {
        const yaw = wrapAngle(want + (side * i * Math.PI) / 8);
        if (this.proneFits(at, yaw)) return yaw;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------- free movement

  private wish(cmd: Command) {
    const mag = Math.min(1, Math.hypot(cmd.moveX, cmd.moveY));
    if (mag < 0.08) return { x: 0, z: 0, mag: 0 };
    const s = Math.sin(cmd.yaw);
    const c = Math.cos(cmd.yaw);
    const x = s * cmd.moveY - c * cmd.moveX;
    const z = c * cmd.moveY + s * cmd.moveX;
    const l = Math.hypot(x, z) || 1;
    return { x: x / l, z: z / l, mag };
  }

  private targetSpeed(cmd: Command, mag: number) {
    if (mag === 0) return 0;
    const slow = byLowness(this.lowness, TUNING.slowSpeed);
    const normal = byLowness(this.lowness, TUNING.normalSpeed);
    if (this.aiming) return this.stance === 'prone' ? 0 : (cmd.slow ? slow : normal * TUNING.aimSpeed) * mag;
    if (cmd.sprint && mag > 0.6) return byLowness(this.lowness, TUNING.fastSpeed);
    if (cmd.slow) return slow * mag;
    return mag <= 0.5 ? (slow * mag) / 0.5 : lerp(slow, normal, (mag - 0.5) / 0.5);
  }

  private stepFree(cmd: Command, dt: number) {
    const w = this.wish(cmd);
    const airborne = this.mode === 'air';
    const prone = this.stance === 'prone';
    let target = this.targetSpeed(cmd, w.mag) * (1 - this.landing * 0.7);

    if (this.aiming) {
      this.reversing = false;
      this.turn(turnToward(this.facing, cmd.yaw, byLowness(this.lowness, TUNING.turnRate) * 0.8 * dt));
    } else if (w.mag > 0) {
      const wishYaw = yawOf(w.x, w.z);
      const off = Math.abs(angleDelta(this.facing, wishYaw));
      if (prone) {
        // Lying down, turning around takes a while, so backing up is its own movement.
        if (off > 2.1) this.reversing = true;
        else if (off < 1.3) this.reversing = false;
      }
      const face = prone && this.reversing ? wrapAngle(wishYaw + Math.PI) : wishYaw;
      const fast = clamp01((this.speed - 3) / 3);
      const rate = lerp(byLowness(this.lowness, TUNING.turnRate), TUNING.turnRateSprint, fast);
      if (!airborne) this.turn(turnToward(this.facing, face, rate * dt));
      if (prone) {
        const left = Math.abs(angleDelta(this.facing, face));
        target *= clamp01(1.25 - left) * (this.reversing ? 0.65 : 1);
      } else if (off > 2.2 && this.speed > 3) {
        // Hard reversal: plant and brake before setting off again.
        target = 0;
      }
    }

    // Upright bodies go where they are pointed; crawling bodies go along their own axis.
    let dirX = w.x;
    let dirZ = w.z;
    if (w.mag > 0 && prone) {
      const sign = this.reversing ? -1 : 1;
      dirX = Math.sin(this.facing) * sign;
      dirZ = Math.cos(this.facing) * sign;
    } else if (w.mag > 0 && this.speed > 1 && !this.aiming) {
      const carry = clamp01((this.speed - 1) / 5) * 0.75;
      dirX = lerp(w.x, Math.sin(this.facing), carry);
      dirZ = lerp(w.z, Math.cos(this.facing), carry);
    }

    const braking = target < this.speed;
    const rate = airborne ? 2.5 : byLowness(this.lowness, braking ? TUNING.brake : TUNING.accel);
    const dvx = dirX * target - this.vel.x;
    const dvz = dirZ * target - this.vel.z;
    const dv = Math.hypot(dvx, dvz);
    if (dv > 0 && !(airborne && w.mag === 0)) {
      const k = Math.min(1, (rate * dt) / dv);
      this.vel.x += dvx * k;
      this.vel.z += dvz * k;
    }

    this.integrate(dt);
    if (!prone && this.mode === 'ground' && !cmd.sprint && !this.aiming) this.tryEnterCover(w, dt);
    else this.coverPush = 0;
  }

  /** Change heading. A prone body may not swing its head or legs through a wall. */
  private turn(next: number) {
    if (this.stance === 'prone' && !this.proneFits(this.pos, next) && this.proneFits(this.pos, this.facing)) return;
    this.facing = next;
  }

  /** Gravity, collision, ground contact, footsteps. */
  private integrate(dt: number) {
    const wasAir = this.mode === 'air';
    this.vel.y = wasAir ? Math.max(this.vel.y - TUNING.gravity * dt, -TUNING.maxFall) : 0;

    const carried = this.stepCarry > 0 && !wasAir && this.speed > 0.05;
    if (!carried) this.stepCarry = 0;
    const want = { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt };
    if (!wasAir && !carried) want.y = this.followGround(want);
    if (this.stance === 'prone') this.limitProneMove(want);

    const body = this.bodies[this.stance];
    const lift = TUNING.height[this.stance] / 2 + 0.02;
    body.setTranslation({ x: this.pos.x, y: this.pos.y + lift, z: this.pos.z });
    const moved = this.physics.move(body, want, !carried);
    if (!Number.isFinite(moved.delta.x + moved.delta.y + moved.delta.z)) return;

    if (this.stance === 'prone' && this.mode !== 'dive') {
      const next = { x: this.pos.x + moved.delta.x, y: this.pos.y + moved.delta.y, z: this.pos.z + moved.delta.z };
      if (!this.proneFits(next, this.facing) && this.proneFits(this.pos, this.facing)) {
        moved.delta.x = moved.delta.z = 0;
        moved.delta.y = Math.min(0, moved.delta.y);
      }
    }

    if (carried) this.stepCarry -= Math.hypot(moved.delta.x, moved.delta.z);
    if (moved.grounded && !wasAir) this.stepUp(want, moved.delta);

    this.pos.x += moved.delta.x;
    this.pos.y += moved.delta.y;
    this.pos.z += moved.delta.z;

    // Velocity follows what actually happened, so running into a wall stops the run animation too.
    const ax = moved.delta.x / dt;
    const az = moved.delta.z / dt;
    if (Math.hypot(ax, az) < this.speed) {
      this.vel.x = damp(this.vel.x, ax, 25, dt);
      this.vel.z = damp(this.vel.z, az, 25, dt);
      if (this.speed < 0.02) this.vel.x = this.vel.z = 0;
    }

    if (moved.grounded) {
      if (wasAir) {
        const impact = -this.vel.y;
        this.events.push({ type: 'land', speed: impact });
        if (impact > 4) this.landing = clamp01((impact - 3) / TUNING.hardLanding);
        this.setMode('ground');
      }
      this.vel.y = 0;
      const g = this.physics.ground(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.2);
      if (g) this.surface = g.surface;
    } else if (!wasAir && this.mode !== 'dive') {
      // Leaving the ground: start from rest vertically, and only after a real gap.
      const g = this.physics.ground(this.pos.x, this.pos.y + 0.3, this.pos.z, 0.75);
      if (!g) {
        if (this.stance === 'prone') this.stance = 'crouch';
        if (this.mode === 'cover') this.leaveCover();
        this.setMode('air');
        this.vel.y = 0;
      }
    }
    this.advanceGait(Math.hypot(moved.delta.x, moved.delta.z));
  }

  /**
   * Vertical part of a move that stays on the slope underfoot. Pressing the body down instead would let
   * slopes steal from slow movement: a crawl stalls uphill and races downhill.
   */
  private followGround(want: Vec3) {
    const g = this.physics.ground(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.2);
    const press = 0.0005;
    if (!g || g.normal.y < 0.68) return -press;
    return -(g.normal.x * want.x + g.normal.z * want.z) / g.normal.y - press;
  }

  /**
   * Walk up kerbs and stairs. Rapier's own autostep gives up well below its configured height with a
   * round-bottomed body, so when a move is blocked, look for a floor just ahead and lift onto it.
   */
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
    if (!this.physics.bodyClear(next, TUNING.height[this.stance], TUNING.radius)) return;
    Object.assign(got, { x: dx * wanted, y: next.y - this.pos.y, z: dz * wanted });
    this.stepCarry = 0.32;
  }

  /** Stop the head or feet of a crawling body at walls the centre has not reached yet. */
  private limitProneMove(want: Vec3) {
    if (want.x === 0 && want.z === 0) return;
    for (const end of this.proneEnds(this.pos, this.facing)) {
      const hit = this.physics.sweepSphere(end, TUNING.proneProbe, { x: want.x * 1.5, y: 0, z: want.z * 1.5 });
      if (!hit || Math.abs(hit.normal.y) > 0.6) continue;
      const l = Math.hypot(hit.normal.x, hit.normal.z) || 1;
      const nx = hit.normal.x / l;
      const nz = hit.normal.z / l;
      const into = want.x * nx + want.z * nz;
      if (into < 0) {
        want.x -= nx * into;
        want.z -= nz * into;
      }
    }
  }

  private advanceGait(distance: number) {
    if (this.mode === 'air') return;
    const cycle = byLowness(this.lowness, [0.75 + 0.475 * this.speed, 0.6 + 0.45 * this.speed, 0.95]);
    const before = this.gait;
    const signed = this.reversing ? -distance : distance;
    this.gait = (((this.gait + signed / cycle) % 1) + 1) % 1;
    const half = Math.floor(before * 2);
    if (half !== Math.floor(this.gait * 2) && this.speed > 0.15) {
      const loudness = this.footstepRadius();
      this.events.push({ type: 'step', loudness, surface: this.surface, foot: half === 0 ? 0 : 1 });
    }
  }

  /** How far away a footstep can be heard, in metres. */
  private footstepRadius() {
    const v = this.speed;
    const upright = 1 + 0.22 * v * v + 1.1 * v; // walk 3, jog 8, sprint 16
    const crouched = 0.4 + 0.42 * v * v; // sneak 1, crouch run 5
    const hard: Record<Surface, number> = {
      grass: 0.9,
      leaves: 1.25,
      mud: 0.8,
      gravel: 1.3,
      rock: 1,
      concrete: 1.1,
      metal: 1.5,
    };
    return byLowness(this.lowness, [upright, crouched, 0.5 * v]) * hard[this.surface];
  }

  private setMode(mode: Mode) {
    this.mode = mode;
    this.modeTime = 0;
  }

  // ---------------------------------------------------------------- cover

  private probeWall(dirX: number, dirZ: number, height: number, reach: number) {
    const hit = this.physics.ray(
      { x: this.pos.x, y: this.pos.y + height, z: this.pos.z },
      { x: dirX, y: 0, z: dirZ },
      TUNING.radius + reach,
    );
    return hit && hit.surface !== null && Math.abs(hit.normal.y) < 0.25 ? hit : null;
  }

  private tryEnterCover(w: { x: number; z: number; mag: number }, dt: number) {
    const hit = w.mag > 0.4 && this.coverCooldown === 0 ? this.probeWall(w.x, w.z, 0.75, 0.2) : null;
    const flat = hit ? Math.hypot(hit.normal.x, hit.normal.z) : 1;
    const facing = hit ? -(hit.normal.x * w.x + hit.normal.z * w.z) / flat : 0;
    this.coverPush = hit && facing > 0.8 ? this.coverPush + dt : 0;
    if (!hit || this.coverPush < TUNING.coverEnterTime) return;

    this.coverPush = 0;
    this.coverEdgePush = 0;
    this.coverEdge = 0;
    this.coverHome = null;
    Object.assign(this.coverNormal, { x: hit.normal.x / flat, y: 0, z: hit.normal.z / flat });
    this.coverSurface = hit.surface ?? this.surface;
    this.coverLow = !this.probeWall(-this.coverNormal.x, -this.coverNormal.z, 1.45, 0.5);
    if (this.coverLow && this.stance === 'stand') this.stance = 'crouch';
    const reach = TUNING.radius + 0.3;
    const top = this.physics.ground(this.pos.x - this.coverNormal.x * reach, this.pos.y + 1.6, this.pos.z - this.coverNormal.z * reach, 1.6);
    this.coverTop = top?.y ?? this.pos.y;
    this.vel.x = this.vel.z = 0;
    this.setMode('cover');
  }

  private leaveCover() {
    this.setMode('ground');
    this.coverCooldown = 0.35;
    this.coverEdge = 0;
    this.coverHome = null;
  }

  /** Pressed to a wall with nothing going on, as opposed to turned away from it to throw. */
  get pressed() {
    return this.mode === 'cover' && !this.aiming && !this.coverHome;
  }

  /** Unit vector along the wall toward the open edge, or null away from one. */
  get edgeDirection() {
    if (this.mode !== 'cover' || !this.coverEdge) return null;
    return { x: -this.coverNormal.z * this.coverEdge, z: this.coverNormal.x * this.coverEdge };
  }

  private get throwingOver() {
    return (
      this.aiming && this.mode === 'cover' && this.coverLow && this.stance === 'crouch' && this.aimIntoWall(this.facing) > 0.1 &&
      this.physics.bodyClear(this.pos, TUNING.height.stand, TUNING.radius)
    );
  }

  private aimIntoWall(yaw: number) {
    return -(Math.sin(yaw) * this.coverNormal.x + Math.cos(yaw) * this.coverNormal.z);
  }

  private stepCover(cmd: Command, dt: number) {
    if (this.aiming) return this.stepCoverThrow(cmd, dt);
    const w = this.wish(cmd);
    const n = this.coverNormal;
    const away = w.x * n.x + w.z * n.z;
    if ((w.mag > 0 && away > 0.45) || (cmd.sprint && w.mag > 0.6)) {
      this.leaveCover();
      return this.stepFree(cmd, dt);
    }
    this.facing = turnToward(this.facing, yawOf(n.x, n.z), 11 * dt);
    if (this.coverHome) {
      this.coverHome.back += dt;
      if (this.coverHome.back < 0.7 && !this.glideTo(this.coverHome.at, dt)) return;
      this.coverHome = null;
    }
    // Body right when its back is against the wall.
    const tx = -n.z;
    const tz = n.x;
    let along = w.mag > 0 ? w.x * tx + w.z * tz : 0;
    if (Math.abs(along) < 0.3) along = 0;

    const side = Math.sign(along);
    if (side !== 0) {
      const wasThere = this.coverEdge === side;
      this.coverEdge = this.wallBeside(side) ? 0 : side;
      if (!wasThere) this.coverEdgeReady = false;
    } else if (this.coverEdge) {
      this.coverEdgeReady = true;
      if (this.wallBeside(this.coverEdge)) this.coverEdge = 0;
    }
    this.coverEdgePush = side !== 0 && this.coverEdge === side && this.coverEdgeReady ? this.coverEdgePush + dt : 0;
    // Holding on at the corner only looks round it. Let go and push again to step out.
    if (this.coverEdgePush > 0.3) return this.leaveCover();
    if (this.coverEdge === side) along = 0;

    const base = cmd.slow ? TUNING.slowSpeed : TUNING.normalSpeed;
    const speed = Math.min(1.7, byLowness(this.lowness, base) * TUNING.coverSpeed) * along;
    const rate = TUNING.accel[0] * dt;
    this.vel.x = approach(this.vel.x, tx * speed, rate);
    this.vel.z = approach(this.vel.z, tz * speed, rate);
    this.integrate(dt);
    if (this.mode === 'cover' && !this.probeWall(-n.x, -n.z, this.coverProbe, 0.35)) this.leaveCover();
  }

  /** Height to feel for the wall at. A level-topped wall on a slope gets shorter as you climb beside it. */
  private get coverProbe() {
    return this.coverLow ? clamp(this.coverTop - this.pos.y - 0.12, 0.4, 0.75) : 0.75;
  }

  /**
   * Throw without leaving the wall: over the top of a low one, round the corner of a tall one, or from half
   * a pace back when there is no corner. The body returns to where it was afterwards.
   */
  private stepCoverThrow(cmd: Command, dt: number) {
    this.coverHome ??= { at: { ...this.pos }, back: 0 };
    this.coverHome.back = 0;
    const n = this.coverNormal;
    const { at } = this.coverHome;
    this.facing = turnToward(this.facing, cmd.yaw, 13 * dt);
    let out = 0;
    let off = 0;
    if (!this.coverLow && this.aimIntoWall(cmd.yaw) > 0.1) {
      const edge = this.edgeDirection;
      // The right arm throws, so a left-hand corner needs a longer step.
      if (edge) out = TUNING.coverStepOut + (edge.x * -Math.cos(cmd.yaw) + edge.z * Math.sin(cmd.yaw) > 0 ? 0 : 0.3);
      else off = TUNING.coverStepBack;
    }
    this.glideTo({ x: at.x - n.z * this.coverEdge * out + n.x * off, y: at.y, z: at.z + n.x * this.coverEdge * out + n.z * off }, dt);
  }

  /** Short controlled steps toward a point. True once there. */
  private glideTo(to: Vec3, dt: number) {
    const dx = to.x - this.pos.x;
    const dz = to.z - this.pos.z;
    const d = Math.hypot(dx, dz);
    const speed = d < 0.015 ? 0 : Math.min(TUNING.coverStepSpeed, d / dt, 0.4 + d * 9);
    this.vel.x = d > 0 ? (dx / d) * speed : 0;
    this.vel.z = d > 0 ? (dz / d) * speed : 0;
    this.integrate(dt);
    return d < 0.04;
  }

  private wallBeside(side: number) {
    const n = this.coverNormal;
    const o = 0.34 * side;
    return this.physics.ray(
      { x: this.pos.x - n.z * o, y: this.pos.y + this.coverProbe, z: this.pos.z + n.x * o },
      { x: -n.x, y: 0, z: -n.z },
      TUNING.radius + 0.4,
    );
  }

  // ---------------------------------------------------------------- actions

  private handleAction(cmd: Command) {
    const w = this.wish(cmd);
    if (this.stance === 'prone') {
      if (w.mag > 0) {
        const side = angleDelta(this.facing, yawOf(w.x, w.z));
        if (Math.abs(side) > 0.6 && Math.abs(side) < 2.5) this.startRoll(Math.sign(side));
      }
      return;
    }
    if (this.mode === 'air') return;
    let dx = w.x;
    let dz = w.z;
    if (this.mode === 'cover') {
      dx = -this.coverNormal.x;
      dz = -this.coverNormal.z;
    } else if (w.mag === 0) {
      dx = Math.sin(this.facing);
      dz = Math.cos(this.facing);
    }
    const t = this.findTraverse(dx, dz);
    if (t) {
      this.traverse = t;
      this.facing = yawOf(t.to.x - t.from.x, t.to.z - t.from.z);
      this.vel.x = this.vel.z = 0;
      this.setMode('vault');
      this.events.push({ type: 'traverse', kind: t.kind });
    } else if (this.speed > 2.4) this.startDive();
  }

  /** Look for something ahead to hop over or climb onto, and make sure the whole path is clear. */
  findTraverse(dx: number, dz: number): Traverse | null {
    const reach = 0.75 + this.speed * 0.13;
    let wall = null;
    for (const h of [0.38, 0.7, 1.05]) {
      const hit = this.probeWall(dx, dz, h, reach);
      if (hit && (!wall || hit.distance < wall.distance)) wall = hit;
    }
    if (!wall) return null;
    const l = Math.hypot(wall.normal.x, wall.normal.z);
    const nx = -wall.normal.x / l;
    const nz = -wall.normal.z / l;
    if (nx * dx + nz * dz < 0.6) return null;

    const at = (d: number, y: number): Vec3 => ({ x: wall.point.x + nx * d, y, z: wall.point.z + nz * d });
    const probeY = this.pos.y + TUNING.climbMax + 0.15;
    if (!this.physics.sphereClear(at(0.12, probeY), 0.05)) return null;
    const lip = this.physics.ground(at(0.12, 0).x, probeY, at(0.12, 0).z, 2.4);
    if (!lip || lip.normal.y < 0.7) return null;
    const rise = lip.y - this.pos.y;
    if (rise < TUNING.vaultMin || rise > TUNING.climbMax) return null;

    // Room to rise in front of the obstacle and to pass over its lip.
    const over = lip.y + 0.42;
    if (!this.physics.sphereClear({ x: this.pos.x, y: over, z: this.pos.z }, 0.24)) return null;
    if (!this.physics.sphereClear(at(0.1, over), 0.24)) return null;

    const from = { ...this.pos };
    const edge = at(0.06, lip.y);
    if (rise <= TUNING.vaultMax) {
      for (let d = 0.25; d <= 1.3; d += 0.15) {
        const g = this.physics.ground(at(d, 0).x, lip.y + 0.3, at(d, 0).z, 4);
        if (g && g.y > lip.y - 0.35) continue;
        if (!g || g.y < this.pos.y - 1.8) break;
        const land = at(d + TUNING.radius + 0.12, 0);
        const floor = this.physics.ground(land.x, lip.y + 0.3, land.z, 4);
        if (!floor || floor.y > lip.y - 0.3) break;
        land.y = floor.y + 0.02;
        const endStance = this.stance === 'stand' ? 'stand' : 'crouch';
        if (!this.physics.bodyClear(land, TUNING.height[endStance], TUNING.radius)) break;
        if (!this.physics.sphereClear(at(d, over), 0.24)) break;
        if (this.physics.blocked(at(0.1, over), at(d + 0.3, over))) break;
        return { from, lip: edge, to: land, top: lip.y, duration: 0.62 + rise * 0.18, kind: 'vault', exitSpeed: 2.6, endStance };
      }
    }
    const stand = at(TUNING.radius + 0.1, 0);
    const top = this.physics.ground(stand.x, lip.y + 0.4, stand.z, 0.8);
    if (!top) return null;
    stand.y = top.y + 0.02;
    const fits = (s: Stance) => this.physics.bodyClear(stand, TUNING.height[s], TUNING.radius);
    const endStance = this.stance === 'stand' && fits('stand') ? 'stand' : fits('crouch') ? 'crouch' : null;
    if (!endStance) return null;
    const climb = rise > TUNING.vaultMax;
    return {
      from,
      lip: edge,
      to: stand,
      top: lip.y,
      duration: climb ? 1.25 : 0.7 + rise * 0.15,
      kind: climb ? 'climb' : 'mantle',
      exitSpeed: 0.6,
      endStance,
    };
  }

  private stepTraverse(dt: number) {
    const t = this.traverse;
    if (!t) return this.setMode('ground');
    const u = clamp01(this.modeTime / t.duration);
    const px = this.pos.x;
    const pz = this.pos.z;
    const over = t.kind === 'vault';
    const rise = over ? 0.42 : 0.62;
    // Up first, then across, so the body clears the lip.
    const across = over ? smoothstep(0.12, 0.95, u) : smoothstep(0.4, 1, u);
    this.pos.x = lerp(t.from.x, t.to.x, across);
    this.pos.z = lerp(t.from.z, t.to.z, across);
    const crest = t.top + (over ? 0.06 : 0.03);
    this.pos.y =
      u < rise ? lerp(t.from.y, crest, smoothstep(0, rise, u)) : lerp(crest, t.to.y, smoothstep(over ? 0.55 : rise, 1, u));
    this.vel.x = (this.pos.x - px) / dt;
    this.vel.z = (this.pos.z - pz) / dt;
    if (u < 1) return;
    Object.assign(this.pos, t.to);
    this.stance = t.endStance;
    this.vel.x = Math.sin(this.facing) * t.exitSpeed;
    this.vel.z = Math.cos(this.facing) * t.exitSpeed;
    this.vel.y = 0;
    this.traverse = null;
    this.setMode('ground');
  }

  private startDive() {
    this.stance = 'prone';
    this.setMode('dive');
    this.vel.x = Math.sin(this.facing) * TUNING.diveSpeed;
    this.vel.z = Math.cos(this.facing) * TUNING.diveSpeed;
    this.vel.y = TUNING.diveLift;
    this.diveLanded = false;
    this.events.push({ type: 'dive' });
  }

  private stepDive(dt: number) {
    this.vel.y = Math.max(this.vel.y - TUNING.gravity * dt, -TUNING.maxFall);
    const drag = this.diveLanded ? TUNING.diveDrag : 0.5;
    const speed = Math.max(0, this.speed - drag * dt);
    const fx = Math.sin(this.facing);
    const fz = Math.cos(this.facing);
    // The outstretched head arrives before the centre does.
    const head = { x: this.pos.x + fx * 0.3, y: this.pos.y + 0.45, z: this.pos.z + fz * 0.3 };
    const hit = this.physics.sweepSphere(head, TUNING.proneProbe, { x: fx * 0.4, y: 0, z: fz * 0.4 });
    const free = hit && Math.abs(hit.normal.y) < 0.6 ? 0 : speed;
    this.vel.x = fx * free;
    this.vel.z = fz * free;

    const body = this.bodies.prone;
    body.setTranslation({ x: this.pos.x, y: this.pos.y + TUNING.height.prone / 2 + 0.02, z: this.pos.z });
    const { delta, grounded } = this.physics.move(body, { x: this.vel.x * dt, y: this.vel.y * dt, z: this.vel.z * dt });
    this.pos.x += delta.x;
    this.pos.y += delta.y;
    this.pos.z += delta.z;
    if (grounded && this.vel.y < 0) {
      if (!this.diveLanded) this.events.push({ type: 'land', speed: Math.max(5, -this.vel.y) });
      this.diveLanded = true;
      this.vel.y = 0;
      const g = this.physics.ground(this.pos.x, this.pos.y + 0.4, this.pos.z, 1.2);
      if (g) this.surface = g.surface;
    }
    if (this.modeTime < TUNING.diveTime) return;
    if (!grounded) {
      this.stance = 'crouch';
      return this.setMode('air');
    }
    const yaw = this.findProneYaw(this.pos, this.facing);
    if (yaw === null) this.stance = 'crouch';
    else this.facing = yaw;
    this.setMode('ground');
  }

  private startRoll(side: number) {
    this.rollSide = side;
    this.setMode('roll');
    this.events.push({ type: 'roll' });
  }

  private stepRoll(dt: number) {
    const ease = Math.sin(Math.PI * clamp(this.modeTime / TUNING.rollTime, 0, 1));
    const yaw = this.facing + (this.rollSide * Math.PI) / 2;
    const speed = TUNING.rollSpeed * (0.35 + 0.65 * ease);
    this.vel.x = Math.sin(yaw) * speed;
    this.vel.z = Math.cos(yaw) * speed;
    this.integrate(dt);
    if (this.mode === 'roll' && this.modeTime >= TUNING.rollTime) {
      this.vel.x *= 0.2;
      this.vel.z *= 0.2;
      this.setMode('ground');
    }
  }

  distanceTo(p: { x: number; z: number }) {
    return dist2d(this.pos, p);
  }
}
