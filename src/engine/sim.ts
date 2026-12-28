import type RAPIER from '@dimforge/rapier3d-compat';
import { Camouflage, type CamouflageEvent } from './camouflage';
import { Disguise, type DisguiseEvent } from './disguise';
import { Guard, type GuardEvent } from './guards/guard';
import { standingOrders, type Orders } from './guards/orders';
import type { Target } from './guards/sight';
import { GUARD_TUNING } from './guards/tuning';
import type { ItemKind } from './items';
import { RunLog } from './learning';
import { angleDelta, dist2d, yawOf, type Vec3 } from './math';
import { noiseOf, type Noise } from './noise';
import type { Command, Hands } from './player/command';
import type { PlayerEvent } from './player/events';
import { Player } from './player/player';
import { Throwing, type ThrowEvent } from './throwing';
import type { Level } from './world/level';
import { NavGrid } from './world/nav';
import { loadPhysics, Physics } from './world/physics';

export const TICK = 1 / 60;

type Phase = 'playing' | 'caught' | 'reached';
export type SimEvent =
  | PlayerEvent
  | GuardEvent
  | ThrowEvent
  | DisguiseEvent
  | CamouflageEvent
  | { type: 'caught'; guard: number }
  | { type: 'reached' };

const VIEW = { behind: 2.8, reach: 65, halfAngle: 0.75, face: 1.55 };

export class Sim {
  readonly level: Level;
  readonly physics: Physics;
  readonly nav: NavGrid;
  readonly player: Player;
  readonly guards: readonly Guard[];
  readonly throwing: Throwing;
  readonly disguise: Disguise;
  readonly camouflage: Camouflage;
  readonly log = new RunLog();
  readonly events: SimEvent[] = [];
  phase: Phase = 'playing';
  time = 0;
  timesSpotted = 0;
  orders: Orders;
  private readonly guardBodies: readonly RAPIER.Collider[];
  private readonly noises: Noise[] = [];
  private delivered = 0;

  static async create(level: Level, orders?: Orders) {
    await loadPhysics();
    return new Sim(level, orders ?? standingOrders(level.patrols));
  }

  private constructor(level: Level, orders: Orders) {
    this.level = level;
    this.orders = orders;
    this.physics = new Physics(level, TICK);
    this.nav = new NavGrid(level);
    const announce = (event: SimEvent) => void this.events.push(event);
    this.player = new Player(this.physics, announce);
    this.throwing = new Throwing(this.physics, this.player, announce);
    this.disguise = new Disguise(this.player, announce);
    this.camouflage = new Camouflage(level, this.physics, this.player, this.disguise, announce);
    this.guards = orders.guards.map((o, i) => new Guard(i, o, this.physics, this.nav, announce));
    this.guardBodies = this.guards.map(() => this.physics.createBody('actor', GUARD_TUNING.height, GUARD_TUNING.radius));
    this.reset();
  }

  reset(orders: Orders = this.orders) {
    const { spawn, carrying, pickups } = this.level;
    this.orders = orders;
    this.player.place(spawn.x, spawn.z, spawn.yaw);
    this.throwing.reset(carrying, pickups);
    this.disguise.reset();
    this.guards.forEach((g, i) => g.reset(orders.guards[i]));
    this.placeGuardBodies();
    this.log.reset();
    this.phase = 'playing';
    this.time = this.timesSpotted = 0;
    this.forgetDelivered();
    this.camouflage.reset();
  }

  hold(item: ItemKind) {
    this.throwing.select(item);
  }

  get hunted() {
    return this.guards.some((g) => g.state === 'alert');
  }

  get closeCall(): Guard | null {
    let closest: Guard | null = null;
    for (const g of this.guards) {
      if (g.state === 'alert') return null;
      if (g.state === 'doubletake' && (!closest || g.doubleTakeLeft < closest.doubleTakeLeft)) closest = g;
    }
    return closest;
  }

  step(cmd: Command) {
    this.forgetDelivered();
    if (this.phase !== 'caught') this.advance(cmd);
    this.delivered = this.events.length;
  }

  private forgetDelivered() {
    this.events.splice(0, this.delivered);
    this.delivered = 0;
  }

  private advance(cmd: Command) {
    this.time += TICK;
    this.stepPlayer(cmd);
    this.stepThrown();
    this.recogniseGuards(cmd.yaw);
    this.camouflage.step({ onEdge: this.guards.some((g) => g.onEdge), sheepDoubt: this.orders.sheepDoubt }, TICK);
    this.log.observe(this.player.pos, this.player.stance === 'prone', this.disguise.worn, TICK);
    this.stepGuards();
    this.placeGuardBodies();
    this.physics.step();
    if (this.phase === 'playing') this.judge();
  }

  private stepPlayer(cmd: Command) {
    const costumed = this.disguise.handle(cmd, this.throwing.busy ? 'aiming' : 'free', TICK);
    const allowed = this.throwing.handle(costumed, TICK);
    this.player.step(allowed, this.hands, TICK);
  }

  private get hands(): Hands {
    if (this.disguise.worn) return 'full';
    return this.throwing.armRaised ? 'aiming' : 'free';
  }

  private stepThrown() {
    this.throwing.step(TICK, this.guards, GUARD_TUNING.radius, GUARD_TUNING.height);
    for (const e of this.events) if (e.type === 'struck') this.guards[e.target].feel(e.from);
  }

  private stepGuards() {
    this.listen();
    const target = this.target();
    for (const g of this.guards) {
      for (const n of this.noises) if (g.hear(n) && n.source === 'object') this.log.lure();
      g.step(TICK, target);
    }
    for (const e of this.events) if (e.type === 'alert') this.raiseAlarm(this.guards[e.guard]);
  }

  private listen() {
    this.noises.length = 0;
    const maker = { pos: this.player.pos, muffled: this.disguise.worn };
    for (const e of this.events) {
      const noise = noiseOf(e, maker);
      if (noise) this.noises.push(noise);
    }
  }

  private raiseAlarm(from: Guard) {
    this.timesSpotted++;
    this.log.spotted(from.lastKnown);
    for (const g of this.guards) {
      if (g !== from && dist2d(g.pos, from.pos) < GUARD_TUNING.callRange) g.call(from.lastKnown);
    }
  }

  private target(): Target {
    const { pos, height: h, lowness, facing } = this.player;
    const at = (y: number, along = 0): Vec3 => ({
      x: pos.x + Math.sin(facing) * along,
      y: pos.y + y,
      z: pos.z + Math.cos(facing) * along,
    });
    const lying = lowness > GUARD_TUNING.lowBelow;
    const outline = lying ? [at(0.36, 0.6), at(0.3), at(0.24, -0.6)] : [at(h - 0.12), at(h * 0.68), at(h * 0.35)];
    return { pos, hidden: this.camouflage.hidden, lowness, outline };
  }

  private placeGuardBodies() {
    this.guards.forEach((g, i) =>
      this.guardBodies[i].setTranslation({ x: g.pos.x, y: g.pos.y + GUARD_TUNING.height / 2, z: g.pos.z }),
    );
  }

  private judge() {
    const { pos } = this.player;
    const captor = this.guards.find(
      (g) =>
        g.state === 'alert' &&
        g.seeing &&
        dist2d(g.pos, pos) < GUARD_TUNING.catchRange &&
        Math.abs(g.pos.y - pos.y) < GUARD_TUNING.catchReach,
    );
    if (captor) {
      this.phase = 'caught';
      this.events.push({ type: 'caught', guard: captor.id });
    } else if (dist2d(pos, this.level.goal) < this.level.goal.radius) {
      this.phase = 'reached';
      this.events.push({ type: 'reached' });
    }
  }

  private recogniseGuards(yaw: number) {
    const { pos, height } = this.player;
    const eye = { x: pos.x, y: pos.y + height, z: pos.z };
    const x = pos.x - Math.sin(yaw) * VIEW.behind;
    const z = pos.z - Math.cos(yaw) * VIEW.behind;
    for (const g of this.guards) {
      if (g.known || dist2d(g.pos, pos) > VIEW.reach) continue;
      if (Math.abs(angleDelta(yaw, yawOf(g.pos.x - x, g.pos.z - z))) > VIEW.halfAngle) continue;
      g.known = !this.physics.blocked(eye, { x: g.pos.x, y: g.pos.y + VIEW.face, z: g.pos.z });
    }
  }

  snapshot() {
    const p = this.player;
    return {
      pos: { ...p.pos },
      facing: p.facing,
      stance: p.stance,
      mode: p.mode,
      disguised: this.disguise.worn,
      hidden: this.camouflage.hidden,
      phase: this.phase,
      carried: { ...this.throwing.carried },
      lying: this.throwing.pickups.length,
      guards: this.guards.map((g) => [g.pos.x, g.pos.z, g.notice, g.state] as const),
    };
  }

  dispose() {
    this.physics.dispose();
  }
}
