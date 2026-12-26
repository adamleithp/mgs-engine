import { byLowness } from './stance';
import { CARRY_LIMIT, ITEM_KINDS, ITEMS, type ItemKind } from './items';
import { clamp, dist2d, LONG_AGO, type Vec3 } from './math';
import { tabulate } from './tabulate';
import type { Physics } from './world/physics';
import type { PlacedItem } from './world/level';
import type { Command } from './player/command';
import type { Player } from './player/player';

const GRAVITY = 9.81;
const RADIUS = 0.06;
const REACH = 1.5;
const WIND_UP = 0.22;
const RELEASE_DELAY = 0.1;
const LONGEST_FLIGHT = 6;
const LIFETIME = 12;
const GRIP = 0.72;
const SHATTERS_AT = 2.5;
const AUDIBLE_AT = 1.2;
const AT_REST = 0.7;
const SWING_TIME = 0.32;

export interface Flying {
  kind: ItemKind;
  pos: Vec3;
  vel: Vec3;
  age: number;
  bounces: number;
  from: Vec3;
}

export interface Pickup {
  kind: ItemKind;
  pos: Vec3;
}

export interface Arc {
  points: Vec3[];
  impact: { pos: Vec3; normal: Vec3 } | null;
}

export type ThrowEvent =
  | { type: 'pickup'; kind: ItemKind }
  | { type: 'full'; kind: ItemKind }
  | { type: 'empty'; kind: ItemKind }
  | { type: 'aim' }
  | { type: 'cancel' }
  | { type: 'throw'; kind: ItemKind }
  | { type: 'impact'; kind: ItemKind; pos: Vec3; speed: number; broke: boolean; heard: number }
  | { type: 'struck'; target: number; from: Vec3 };

interface Strikable {
  readonly pos: Vec3;
}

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

const speedOf = (f: Flying) => Math.hypot(f.vel.x, f.vel.y, f.vel.z);
const within = (p: Vec3, feet: Vec3, girth: number, tall: number) => dist2d(p, feet) < girth && p.y > feet.y && p.y < feet.y + tall;

type Arm =
  | { phase: 'idle' }
  | { phase: 'aiming'; time: number; letGo: boolean }
  | { phase: 'releasing'; in: number; kind: ItemKind; yaw: number; pitch: number };

const IDLE: Arm = { phase: 'idle' };

export class Throwing {
  readonly carried = tabulate(ITEM_KINDS, () => 0);
  selected: ItemKind = 'rock';
  sinceThrow = LONG_AGO;
  sincePickup = LONG_AGO;
  pickups: Pickup[] = [];
  flying: Flying[] = [];
  readonly events: ThrowEvent[] = [];

  private readonly physics: Physics;
  private readonly player: Player;
  private arm: Arm = IDLE;
  private triggerReleased = true;

  constructor(physics: Physics, player: Player) {
    this.physics = physics;
    this.player = player;
  }

  reset(start: Partial<Record<ItemKind, number>>, placed: readonly PlacedItem[]) {
    for (const k of ITEM_KINDS) this.carried[k] = start[k] ?? 0;
    this.selected = this.anythingCarried() ?? 'rock';
    this.pickups = placed.map((p) => ({
      kind: p.kind,
      pos: { x: p.x, y: (this.physics.ground(p.x, 50, p.z)?.y ?? 0) + RADIUS, z: p.z },
    }));
    this.flying = [];
    this.arm = IDLE;
    this.triggerReleased = true;
    this.sinceThrow = this.sincePickup = LONG_AGO;
    this.events.length = 0;
  }

  get aiming() {
    return this.arm.phase === 'aiming';
  }

  get drawn() {
    return this.arm.phase === 'aiming' ? Math.min(1, this.arm.time / WIND_UP) : 0;
  }

  get busy() {
    return this.arm.phase !== 'idle';
  }

  get armRaised() {
    return this.busy || this.sinceThrow < SWING_TIME;
  }

  get inHand(): ItemKind | null {
    if (this.arm.phase === 'releasing') return this.arm.kind;
    return this.arm.phase === 'aiming' ? this.selected : null;
  }

  private anythingCarried() {
    return ITEM_KINDS.find((k) => this.carried[k] > 0);
  }

  select(kind: ItemKind) {
    if (kind === this.selected) return;
    this.selected = kind;
    if (!this.carried[kind]) this.cancel();
  }

  nearest(): Pickup | null {
    const p = this.player.pos;
    const shoulder = { x: p.x, y: p.y + this.player.height * 0.8, z: p.z };
    let best: Pickup | null = null;
    let bestD = REACH;
    for (const it of this.pickups) {
      const d = dist2d(it.pos, p);
      if (d >= bestD || it.pos.y < p.y - 0.8 || it.pos.y > p.y + 1.5) continue;
      if (this.physics.blocked(shoulder, { x: it.pos.x, y: it.pos.y + 0.12, z: it.pos.z })) continue;
      [best, bestD] = [it, d];
    }
    return best;
  }

  private take() {
    const it = this.nearest();
    if (!it) return;
    if (this.carried[it.kind] >= CARRY_LIMIT) {
      this.events.push({ type: 'full', kind: it.kind });
      return;
    }
    this.pickups.splice(this.pickups.indexOf(it), 1);
    this.carried[it.kind]++;
    if (!this.carried[this.selected]) this.selected = it.kind;
    this.sincePickup = 0;
    this.events.push({ type: 'pickup', kind: it.kind });
  }

  cancel() {
    if (this.arm.phase !== 'aiming') return;
    this.arm = IDLE;
    this.triggerReleased = false;
    this.events.push({ type: 'cancel' });
  }

  handle(cmd: Command, dt: number): Command {
    this.events.length = 0;
    this.sinceThrow += dt;
    this.sincePickup += dt;
    if (!cmd.aim) this.triggerReleased = true;
    const backingOut = this.aiming && (cmd.cancel || cmd.crouch || cmd.prone || cmd.action || cmd.interact || cmd.disguise);
    if (backingOut || !this.player.handsFree) this.cancel();
    const allowed = backingOut
      ? { ...cmd, crouch: false, prone: false, action: false, interact: false, disguise: false }
      : cmd;
    this.moveArm(allowed, dt);
    if (allowed.interact && !this.busy && this.player.handsFree) this.take();
    return allowed;
  }

  private moveArm(cmd: Command, dt: number) {
    const { arm } = this;
    switch (arm.phase) {
      case 'releasing':
        arm.in -= dt;
        if (arm.in <= 0) this.launch(arm);
        return;
      case 'aiming':
        arm.time += dt;
        arm.letGo ||= !cmd.aim;
        if (arm.letGo && arm.time >= WIND_UP) this.release(cmd);
        return;
      case 'idle':
        if (cmd.aim && this.triggerReleased && this.player.handsFree) this.takeAim();
    }
  }

  private takeAim() {
    if (this.carried[this.selected]) {
      this.arm = { phase: 'aiming', time: 0, letGo: false };
      this.events.push({ type: 'aim' });
    } else {
      this.triggerReleased = false;
      this.events.push({ type: 'empty', kind: this.selected });
    }
  }

  private release(cmd: Command) {
    this.triggerReleased = !cmd.aim;
    this.carried[this.selected]--;
    this.arm = { phase: 'releasing', in: RELEASE_DELAY, kind: this.selected, yaw: cmd.yaw, pitch: cmd.pitch };
    this.sinceThrow = 0;
  }

  private launch({ kind, yaw, pitch }: Extract<Arm, { phase: 'releasing' }>) {
    this.arm = IDLE;
    this.flying.push({ kind, ...this.launchState(kind, yaw, pitch), age: 0, bounces: 0, from: { ...this.player.pos } });
    this.events.push({ type: 'throw', kind });
    if (!this.carried[this.selected]) this.selected = this.anythingCarried() ?? this.selected;
  }

  private launchState(kind: ItemKind, yaw: number, pitch: number) {
    const p = this.player.pos;
    const s = Math.sin(yaw);
    const c = Math.cos(yaw);
    const y = p.y + byLowness(this.player.lowness, [1.72, 1.28, 0.62]);
    let pos: Vec3 = { x: p.x - c * 0.24 + s * 0.22, y, z: p.z + s * 0.24 + c * 0.22 };
    if (this.physics.blocked({ x: p.x, y, z: p.z }, pos) || !this.physics.sphereClear(pos, RADIUS + 0.02)) pos = { x: p.x, y, z: p.z };
    const rise = clamp(0.38 - pitch * 1.1, -0.6, 1.15);
    const speed = ITEMS[kind].speed;
    return { pos, vel: { x: s * Math.cos(rise) * speed, y: Math.sin(rise) * speed, z: c * Math.cos(rise) * speed } };
  }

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

  step(dt: number, targets: readonly Strikable[], girth: number, tall: number) {
    this.events.length = 0;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const f = this.flying[i];
      f.age += dt;
      const normal = fly(f, dt, this.physics);
      const target = normal || f.bounces > 0 ? -1 : targets.findIndex((t) => within(f.pos, t.pos, girth, tall));
      const broke = normal ? this.bounce(f, normal) : target >= 0 && this.strike(f, target);
      if (broke) this.flying.splice(i, 1);
      else if ((normal && normal.y > 0.5 && speedOf(f) < AT_REST) || f.age >= LIFETIME) {
        this.flying.splice(i, 1);
        this.comeToRest(f);
      }
    }
  }

  private bounce(f: Flying, normal: Vec3): boolean {
    const spec = ITEMS[f.kind];
    const into = f.vel.x * normal.x + f.vel.y * normal.y + f.vel.z * normal.z;
    const hard = -into;
    const broke = spec.breaks && hard > SHATTERS_AT;
    if (hard > AUDIBLE_AT) {
      const heard = f.bounces === 0 ? spec.noise : Math.min(spec.noise * 0.5, hard * 1.2);
      this.events.push({ type: 'impact', kind: f.kind, pos: { ...f.pos }, speed: hard, broke, heard });
      f.bounces++;
    }
    for (const a of ['x', 'y', 'z'] as const) {
      const n = normal[a] * into;
      f.vel[a] = (f.vel[a] - n) * GRIP - n * spec.bounce;
    }
    return broke;
  }

  private strike(f: Flying, target: number): boolean {
    const spec = ITEMS[f.kind];
    this.events.push({ type: 'struck', target, from: f.from });
    this.events.push({ type: 'impact', kind: f.kind, pos: { ...f.pos }, speed: speedOf(f), broke: spec.breaks, heard: spec.noise * 0.5 });
    f.vel = { x: f.vel.x * -0.15, y: 1, z: f.vel.z * -0.15 };
    f.bounces++;
    return spec.breaks;
  }

  private comeToRest(f: Flying) {
    const g = this.physics.ground(f.pos.x, f.pos.y + 0.3, f.pos.z);
    this.pickups.push({ kind: f.kind, pos: { x: f.pos.x, y: g ? g.y + RADIUS : f.pos.y, z: f.pos.z } });
  }
}
