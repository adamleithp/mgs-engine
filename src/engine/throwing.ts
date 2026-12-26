import { byLowness } from './concealment';
import { CARRY_LIMIT, ITEM_KINDS, ITEMS, type ItemKind } from './items';
import { clamp, dist2d, type Vec3 } from './math';
import type { Physics } from './physics';
import type { Command, Player } from './player';

const GRAVITY = 9.81;
const RADIUS = 0.06;
const REACH = 1.5;
/** The arm needs this long to draw back, so a quick click still winds up. */
const WIND_UP = 0.22;
/** From letting go of the button to the object leaving the hand. */
const RELEASE_DELAY = 0.1;
const LONGEST_FLIGHT = 6;

export interface Flying {
  kind: ItemKind;
  pos: Vec3;
  vel: Vec3;
  age: number;
  bounces: number;
  /** Where it was thrown from: what a guard looks at when it hits them. */
  from: Vec3;
}

export interface Pickup {
  kind: ItemKind;
  pos: Vec3;
}

export interface Arc {
  points: Vec3[];
  /** Where it first touches something, or null if it is still in the air at the end. */
  impact: { pos: Vec3; normal: Vec3 } | null;
}

export type ThrowEvent =
  | { type: 'pickup'; kind: ItemKind }
  | { type: 'full'; kind: ItemKind }
  | { type: 'empty'; kind: ItemKind }
  | { type: 'aim' }
  | { type: 'cancel' }
  | { type: 'throw'; kind: ItemKind }
  | { type: 'impact'; kind: ItemKind; pos: Vec3; speed: number; broke: boolean };

/** Advance one tick of flight. The preview and the real thing both use this, so the arc never lies. */
function fly(f: { pos: Vec3; vel: Vec3 }, dt: number, physics: Physics): Vec3 | null {
  f.vel.y -= GRAVITY * dt;
  const d = { x: f.vel.x * dt, y: f.vel.y * dt, z: f.vel.z * dt };
  const hit = physics.sweepSphere(f.pos, RADIUS, d);
  const t = hit ? Math.max(0, hit.t - 0.01) : 1;
  f.pos.x += d.x * t;
  f.pos.y += d.y * t;
  f.pos.z += d.z * t;
  return hit ? hit.normal : null;
}

/** Carrying, aiming and throwing, and everything thrown until it comes to rest. */
export class Throwing {
  readonly carried = Object.fromEntries(ITEM_KINDS.map((k) => [k, 0])) as Record<ItemKind, number>;
  selected: ItemKind = 'rock';
  aiming = false;
  /** Seconds since aiming began, and since the last throw left the hand. */
  aimTime = 0;
  sinceThrow = 99;
  sincePickup = 99;
  pickups: Pickup[] = [];
  flying: Flying[] = [];
  events: ThrowEvent[] = [];

  private readonly physics: Physics;
  private readonly player: Player;
  /** False after a throw or cancel until the button has been let go. */
  private armed = true;
  private letGo = false;
  private leaving: { kind: ItemKind; yaw: number; pitch: number; in: number } | null = null;

  constructor(physics: Physics, player: Player) {
    this.physics = physics;
    this.player = player;
  }

  reset(start: Partial<Record<ItemKind, number>>, placed: { kind: ItemKind; x: number; z: number }[]) {
    for (const k of ITEM_KINDS) this.carried[k] = start[k] ?? 0;
    this.selected = ITEM_KINDS.find((k) => this.carried[k] > 0) ?? 'rock';
    this.pickups = placed.map((p) => ({
      kind: p.kind,
      pos: { x: p.x, y: (this.physics.ground(p.x, 50, p.z)?.y ?? 0) + RADIUS, z: p.z },
    }));
    this.flying = [];
    this.aiming = this.letGo = false;
    this.armed = true;
    this.leaving = null;
    this.sinceThrow = this.sincePickup = 99;
    this.events.length = 0;
  }

  /** Mid-throw the hand is busy, whatever the buttons say. */
  get busy() {
    return this.aiming || this.leaving !== null;
  }

  /** What the throwing hand holds while busy. */
  get inHand() {
    return this.leaving?.kind ?? this.selected;
  }

  select(kind: ItemKind) {
    if (kind === this.selected) return;
    this.selected = kind;
    if (this.aiming && !this.carried[kind]) this.cancel();
  }

  /** The nearest thing within arm's reach. */
  nearest(): Pickup | null {
    const p = this.player.pos;
    let best: Pickup | null = null;
    let bestD = REACH;
    for (const it of this.pickups) {
      const d = dist2d(it.pos, p);
      if (d >= bestD || it.pos.y < p.y - 0.8 || it.pos.y > p.y + 1.5) continue;
      if (this.physics.blocked({ x: p.x, y: p.y + this.player.height * 0.8, z: p.z }, { x: it.pos.x, y: it.pos.y + 0.12, z: it.pos.z })) continue;
      [best, bestD] = [it, d];
    }
    return best;
  }

  private take() {
    const it = this.nearest();
    if (!it) return;
    if (this.carried[it.kind] >= CARRY_LIMIT) return void this.events.push({ type: 'full', kind: it.kind });
    this.pickups.splice(this.pickups.indexOf(it), 1);
    this.carried[it.kind]++;
    if (!this.carried[this.selected]) this.selected = it.kind;
    this.sincePickup = 0;
    this.events.push({ type: 'pickup', kind: it.kind });
  }

  cancel() {
    if (!this.aiming) return;
    this.aiming = this.letGo = false;
    this.armed = false;
    this.events.push({ type: 'cancel' });
  }

  private get handsFree() {
    const m = this.player.mode;
    return m === 'ground' || m === 'cover';
  }

  /**
   * Read the buttons before the player moves. Any action button backs out of a throw instead of doing its
   * usual job, so the returned command has those presses removed.
   */
  handle(cmd: Command, dt: number): Command {
    this.events.length = 0;
    this.sinceThrow += dt;
    this.sincePickup += dt;
    if (!cmd.aim) this.armed = true;

    if (this.aiming && (cmd.cancel || cmd.crouch || cmd.prone || cmd.action || cmd.interact)) {
      this.cancel();
      cmd = { ...cmd, crouch: false, prone: false, action: false, interact: false };
    }
    if (this.aiming && !this.handsFree) this.cancel();

    if (this.leaving) {
      this.leaving.in -= dt;
      if (this.leaving.in <= 0) this.launch();
    } else if (!this.aiming && cmd.aim && this.armed && this.handsFree) {
      if (this.carried[this.selected]) {
        this.aiming = true;
        this.letGo = false;
        this.aimTime = 0;
        this.events.push({ type: 'aim' });
      } else {
        this.armed = false;
        this.events.push({ type: 'empty', kind: this.selected });
      }
    } else if (this.aiming) {
      this.aimTime += dt;
      if (!cmd.aim) this.letGo = true;
      if (this.letGo && this.aimTime >= WIND_UP) {
        this.aiming = this.letGo = false;
        this.armed = !cmd.aim;
        this.carried[this.selected]--;
        this.leaving = { kind: this.selected, yaw: cmd.yaw, pitch: cmd.pitch, in: RELEASE_DELAY };
        this.sinceThrow = 0;
      }
    }
    if (cmd.interact && !this.busy && this.handsFree) this.take();
    return cmd;
  }

  private launch() {
    const l = this.leaving!;
    this.leaving = null;
    const f = this.launchState(l.kind, l.yaw, l.pitch);
    this.flying.push({ kind: l.kind, ...f, age: 0, bounces: 0, from: { ...this.player.pos } });
    this.events.push({ type: 'throw', kind: l.kind });
    if (!this.carried[l.kind] && l.kind === this.selected) this.selected = ITEM_KINDS.find((k) => this.carried[k] > 0) ?? l.kind;
  }

  private launchState(kind: ItemKind, yaw: number, pitch: number) {
    const p = this.player.pos;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const y = p.y + byLowness(this.player.lowness, [1.72, 1.28, 0.62]);
    let pos: Vec3 = { x: p.x - c * 0.24 + s * 0.22, y, z: p.z + s * 0.24 + c * 0.22 };
    // Pressed right up to something: throw from over the shoulder's centre instead of from inside it.
    if (this.physics.blocked({ x: p.x, y, z: p.z }, pos) || !this.physics.sphereClear(pos, RADIUS + 0.02)) pos = { x: p.x, y, z: p.z };
    // Looking level already throws a useful lob; looking up goes higher, looking down drops it close.
    const rise = clamp(0.38 - pitch * 1.1, -0.6, 1.15);
    const speed = ITEMS[kind].speed;
    return { pos, vel: { x: s * Math.cos(rise) * speed, y: Math.sin(rise) * speed, z: c * Math.cos(rise) * speed } };
  }

  /** Where the selected item would go if let go now. */
  predict(yaw: number, pitch: number, dt: number): Arc {
    const f = this.launchState(this.selected, yaw, pitch);
    const points = [{ ...f.pos }];
    for (let t = 0; t < LONGEST_FLIGHT; t += dt) {
      const normal = fly(f, dt, this.physics);
      points.push({ ...f.pos });
      if (normal) return { points, impact: { pos: { ...f.pos }, normal } };
    }
    return { points, impact: null };
  }

  /** Move everything in the air. `hitActor` lets the world decide what a direct hit means. */
  step(dt: number, land: (f: Flying, loudness: number) => void, hitActor: (f: Flying) => boolean) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      const spec = ITEMS[f.kind];
      f.age += dt;
      const normal = fly(f, dt, this.physics);
      const speed = Math.hypot(f.vel.x, f.vel.y, f.vel.z);
      let broke = false;
      if (normal) {
        const into = f.vel.x * normal.x + f.vel.y * normal.y + f.vel.z * normal.z;
        const hard = -into;
        broke = spec.breaks && hard > 2.5;
        if (hard > 1.2) {
          this.events.push({ type: 'impact', kind: f.kind, pos: { ...f.pos }, speed: hard, broke });
          // The first landing is what guards hear; later bounces only carry a little.
          land(f, f.bounces === 0 ? spec.noise : Math.min(spec.noise * 0.5, hard * 1.2));
          f.bounces++;
        }
        const grip = 0.72;
        for (const a of ['x', 'y', 'z'] as const) {
          const n = normal[a] * into;
          f.vel[a] = (f.vel[a] - n) * grip - n * spec.bounce;
        }
      } else if (hitActor(f)) {
        this.events.push({ type: 'impact', kind: f.kind, pos: { ...f.pos }, speed, broke: spec.breaks });
        broke = spec.breaks;
        f.vel = { x: f.vel.x * -0.15, y: 1, z: f.vel.z * -0.15 };
        f.bounces++;
      }
      const still = normal && normal.y > 0.5 && Math.hypot(f.vel.x, f.vel.y, f.vel.z) < 0.7;
      if (!broke && !still && f.age < 12) continue;
      this.flying.splice(i, 1);
      if (broke) continue;
      const g = this.physics.ground(f.pos.x, f.pos.y + 0.3, f.pos.z);
      this.pickups.push({ kind: f.kind, pos: { x: f.pos.x, y: g ? g.y + RADIUS : f.pos.y, z: f.pos.z } });
    }
  }
}
