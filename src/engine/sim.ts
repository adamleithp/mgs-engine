import type RAPIER from '@dimforge/rapier3d-compat';
import { computeConcealment, computeSheep, sightDistance, type Concealment, type ConcealmentInput, type UniformId } from './concealment';
import { Disguise, DISGUISE_TUNING, type DisguiseEvent } from './disguise';
import { Guard, type GuardEvent, type Noise } from './guards/guard';
import { standingOrders, type Orders } from './guards/orders';
import type { Target } from './guards/sight';
import { GUARD_TUNING } from './guards/tuning';
import type { ItemKind } from './items';
import { RunLog } from './learning';
import { angleDelta, damp, dist2d, yawOf, type Vec3 } from './math';
import type { Command, Hands } from './player/command';
import type { PlayerEvent } from './player/events';
import { Player } from './player/player';
import { Throwing, type ThrowEvent } from './throwing';
import type { Level } from './world/level';
import { NavGrid } from './world/nav';
import { loadPhysics, Physics } from './world/physics';

export const TICK = 1 / 60;

export type Phase = 'playing' | 'caught' | 'reached';
export type SimEvent =
  | PlayerEvent
  | GuardEvent
  | ThrowEvent
  | DisguiseEvent
  | { type: 'uniform'; uniform: UniformId }
  | { type: 'caught'; guard: number }
  | { type: 'reached' };

const DIVE_LOUDNESS = 7;
const LOUDEST_LANDING = 16;
const SHADE_RAY = 60;
const DIAL_RATE = 7;
const VIEW = { behind: 2.8, reach: 65, halfAngle: 0.75, face: 1.55 };

export class Sim {
  readonly level: Level;
  readonly physics: Physics;
  readonly nav: NavGrid;
  readonly player: Player;
  readonly guards: readonly Guard[];
  readonly throwing: Throwing;
  readonly disguise: Disguise;
  readonly log = new RunLog();
  readonly events: SimEvent[] = [];
  phase: Phase = 'playing';
  uniform: UniformId = 'fieldcoat';
  hidden = 0;
  concealment: Concealment;
  time = 0;
  timesSpotted = 0;
  orders: Orders;
  private readonly guardBodies: readonly RAPIER.Collider[];
  private readonly noises: Noise[] = [];
  private readonly announced: SimEvent[] = [];

  static async create(level: Level, orders?: Orders) {
    await loadPhysics();
    return new Sim(level, orders ?? standingOrders(level.patrols));
  }

  private constructor(level: Level, orders: Orders) {
    this.level = level;
    this.orders = orders;
    this.physics = new Physics(level, TICK);
    this.nav = new NavGrid(level);
    this.player = new Player(this.physics);
    this.throwing = new Throwing(this.physics, this.player);
    this.disguise = new Disguise(this.player);
    this.guards = orders.guards.map((o, i) => new Guard(i, o, this.physics, this.nav));
    this.guardBodies = this.guards.map(() => this.physics.createBody('actor', GUARD_TUNING.height, GUARD_TUNING.radius));
    this.concealment = this.conceal();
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
    this.noises.length = this.events.length = 0;
    this.concealment = this.conceal();
    this.hidden = this.concealment.hidden;
  }

  wear(uniform: UniformId) {
    if (uniform === this.uniform) return;
    this.uniform = uniform;
    this.announced.push({ type: 'uniform', uniform });
  }

  preview(uniform: UniformId) {
    return computeConcealment({ ...this.concealmentInput(), uniform }).hidden;
  }

  hold(item: ItemKind) {
    this.throwing.select(item);
  }

  makeNoise(n: Noise) {
    this.noises.push(n);
  }

  get spottedFrom() {
    return sightDistance(this.hidden);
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

  concealmentInput(): ConcealmentInput {
    const p = this.player;
    return {
      uniform: this.uniform,
      surface: p.backdrop,
      lowness: p.lowness,
      speed: p.speed,
      stillFor: p.stillFor,
      foliage: this.level.foliage(p.pos.x, p.pos.z),
      inShade: this.inShade(),
      againstWall: p.cover?.pressed ?? false,
    };
  }

  private conceal(): Concealment {
    if (!this.disguise.convincing) return computeConcealment(this.concealmentInput());
    return computeSheep({
      surface: this.player.surface,
      speed: this.player.speed,
      alarmed: this.guards.some((g) => g.onEdge),
      doubt: this.orders.sheepDoubt,
    });
  }

  private inShade() {
    const { pos, height } = this.player;
    const { sun, canopies } = this.level;
    const chest = { x: pos.x, y: pos.y + Math.max(0.3, height * 0.6), z: pos.z };
    for (const c of canopies) {
      const dx = c.pos.x - chest.x;
      const dy = c.pos.y - chest.y;
      const dz = c.pos.z - chest.z;
      const along = dx * sun.x + dy * sun.y + dz * sun.z;
      if (along > 0 && dx * dx + dy * dy + dz * dz - along * along < c.radius * c.radius) return true;
    }
    return this.physics.ray(chest, sun, SHADE_RAY) !== null;
  }

  step(cmd: Command) {
    this.events.length = 0;
    this.events.push(...this.announced.splice(0));
    if (this.phase === 'caught') return;
    this.time += TICK;
    this.stepPlayer(cmd);
    this.stepThrown();
    this.recogniseGuards(cmd.yaw);
    this.concealment = this.conceal();
    this.hidden = damp(this.hidden, this.concealment.hidden, DIAL_RATE, TICK);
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
    this.events.push(...this.disguise.events, ...this.throwing.events, ...this.player.events);
    for (const e of this.disguise.events) {
      if (e.type === 'bleat') this.makeNoise({ pos: { ...this.player.pos }, radius: DISGUISE_TUNING.bleatHeard, source: 'bleat' });
    }
    if (this.disguise.worn) return;
    for (const e of this.player.events) {
      const radius = loudness(e);
      if (radius > 0) this.makeNoise({ pos: { ...this.player.pos }, radius, source: 'player' });
    }
  }

  private get hands(): Hands {
    if (this.disguise.worn) return 'full';
    return this.throwing.armRaised ? 'aiming' : 'free';
  }

  private stepThrown() {
    const said: GuardEvent[] = [];
    this.throwing.events.length = 0;
    this.throwing.step(TICK, this.guards, GUARD_TUNING.radius, GUARD_TUNING.height);
    for (const e of this.throwing.events) {
      if (e.type === 'struck') this.guards[e.target].feel(e.from, said);
      else if (e.type === 'impact') this.makeNoise({ pos: e.pos, radius: e.heard, source: 'object' });
    }
    this.events.push(...this.throwing.events, ...said);
  }

  private stepGuards() {
    const heard = this.noises.splice(0);
    const target = this.target();
    const said: GuardEvent[] = [];
    for (const g of this.guards) {
      for (const n of heard) if (g.hear(n, said) && n.source === 'object') this.log.lure();
      g.step(TICK, target, said);
    }
    for (const e of said) if (e.type === 'alert') this.raiseAlarm(this.guards[e.guard], said);
    this.events.push(...said);
  }

  private raiseAlarm(from: Guard, said: GuardEvent[]) {
    this.timesSpotted++;
    this.log.spotted(from.lastKnown);
    for (const g of this.guards) {
      if (g !== from && dist2d(g.pos, from.pos) < GUARD_TUNING.callRange) g.call(from.lastKnown, said);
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
    return { pos, hidden: this.hidden, lowness, outline };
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
      hidden: this.hidden,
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

function loudness(e: PlayerEvent) {
  switch (e.type) {
    case 'step':
      return e.loudness;
    case 'land':
      return Math.min(LOUDEST_LANDING, 2 + e.speed);
    case 'dive':
      return DIVE_LOUDNESS;
    default:
      return 0;
  }
}
