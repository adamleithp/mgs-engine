import type RAPIER from '@dimforge/rapier3d-compat';
import {
  computeConcealment,
  sightDistance,
  type Concealment,
  type ConcealmentInput,
  type UniformId,
} from './concealment';
import { Guard, GUARD_TUNING, type GuardEvent, type Noise, type Target } from './guard';
import type { Level } from './level';
import { ITEMS, type ItemKind } from './items';
import { angleDelta, damp, dist2d, vec3, yawOf, type Vec3 } from './math';
import { NavGrid } from './nav';
import { loadPhysics, Physics } from './physics';
import { Throwing, type ThrowEvent } from './throwing';
import { Player, type Command, type PlayerEvent } from './player';

/** The simulation always advances in steps of this length, whatever the display does. */
export const TICK = 1 / 60;

export type Phase = 'playing' | 'caught' | 'reached';
export type SimEvent =
  | PlayerEvent
  | GuardEvent
  | ThrowEvent
  | { type: 'uniform'; uniform: UniformId }
  | { type: 'reached' };

/**
 * The whole game without a screen: feed it commands, read its state.
 * It never looks at the clock or at Math.random, so a recorded list of commands always replays the same way.
 */
export class Sim {
  readonly level: Level;
  readonly physics: Physics;
  readonly nav: NavGrid;
  readonly player: Player;
  readonly guards: Guard[];
  readonly throwing: Throwing;
  phase: Phase = 'playing';
  uniform: UniformId = 'fieldcoat';
  /** 0..100, eased slightly so it reads as a dial rather than a flicker. */
  hidden = 0;
  concealment: Concealment;
  /** Seconds of play since the last reset. */
  time = 0;
  timesSpotted = 0;
  events: SimEvent[] = [];
  private readonly guardBodies: RAPIER.Collider[];
  private readonly noises: Noise[] = [];

  static async create(level: Level) {
    await loadPhysics();
    return new Sim(level);
  }

  private constructor(level: Level) {
    this.level = level;
    this.physics = new Physics(level, TICK);
    this.nav = new NavGrid(level);
    this.player = new Player(this.physics);
    this.throwing = new Throwing(this.physics, this.player);
    this.guards = level.patrols.map((r, i) => new Guard(i, r));
    this.guardBodies = this.guards.map(() =>
      this.physics.createBody('actor', GUARD_TUNING.height, GUARD_TUNING.radius),
    );
    this.concealment = computeConcealment(this.concealmentInput());
    this.reset();
  }

  reset() {
    const s = this.level.spawn;
    this.player.place(s.x, s.z, s.yaw);
    this.throwing.reset(this.level.carrying, this.level.pickups);
    for (const g of this.guards) g.reset(this.physics);
    this.syncGuards();
    this.phase = 'playing';
    this.time = 0;
    this.timesSpotted = 0;
    this.noises.length = 0;
    this.concealment = computeConcealment(this.concealmentInput());
    this.hidden = this.concealment.hidden;
  }

  /** Change clothes. Allowed at any moment, in any stance. */
  wear(uniform: UniformId) {
    if (uniform === this.uniform) return;
    this.uniform = uniform;
    this.events.push({ type: 'uniform', uniform });
  }

  /** What the hidden percentage would settle at in another uniform, right here, right now. */
  preview(uniform: UniformId) {
    return computeConcealment({ ...this.concealmentInput(), uniform }).hidden;
  }

  hold(item: ItemKind) {
    this.throwing.select(item);
  }

  /** Make a sound in the world. Guards in earshot go and look. */
  makeNoise(n: Noise) {
    this.noises.push(n);
  }

  concealmentInput(): ConcealmentInput {
    const p = this.player;
    const inCover = p.pressed;
    return {
      uniform: this.uniform,
      surface: inCover ? p.coverSurface : p.surface,
      lowness: p.lowness,
      speed: p.speed,
      stillFor: p.stillFor,
      foliage: this.level.foliage(p.pos.x, p.pos.z),
      inShade: this.inShade(),
      againstWall: inCover,
    };
  }

  private inShade() {
    const p = this.player.pos;
    const o = { x: p.x, y: p.y + Math.max(0.3, this.player.height * 0.6), z: p.z };
    const s = this.level.sun;
    for (const c of this.level.canopies) {
      const dx = c.pos.x - o.x;
      const dy = c.pos.y - o.y;
      const dz = c.pos.z - o.z;
      const t = dx * s.x + dy * s.y + dz * s.z;
      if (t > 0 && dx * dx + dy * dy + dz * dz - t * t < c.radius * c.radius) return true;
    }
    return this.physics.ray(o, s, 60) !== null;
  }

  /** How far away a calm guard could currently spot the player. */
  get spottedFrom() {
    return sightDistance(this.hidden);
  }

  private target(): Target {
    const p = this.player;
    const h = p.height;
    const at = (y: number, along = 0): Vec3 => ({
      x: p.pos.x + Math.sin(p.facing) * along,
      y: p.pos.y + y,
      z: p.pos.z + Math.cos(p.facing) * along,
    });
    const points =
      p.lowness > 1.5 ? [at(0.36, 0.6), at(0.3), at(0.24, -0.6)] : [at(h - 0.12), at(h * 0.68), at(h * 0.35)];
    return { pos: p.pos, height: h, hidden: this.hidden, points };
  }

  private syncGuards() {
    this.guards.forEach((g, i) =>
      this.guardBodies[i].setTranslation({ x: g.pos.x, y: g.pos.y + GUARD_TUNING.height / 2, z: g.pos.z }),
    );
  }

  step(cmd: Command) {
    this.events.length = 0;
    if (this.phase === 'caught') return;
    this.time += TICK;

    cmd = this.throwing.handle(cmd, TICK);
    // Finish the swing before the feet and shoulders go back to what they were doing.
    this.player.aiming = this.throwing.busy || this.throwing.sinceThrow < 0.32;
    this.player.step(cmd, TICK);
    for (const e of this.player.events) {
      this.events.push(e);
      const noise = e.type === 'step' ? e.loudness : e.type === 'land' ? Math.min(16, 2 + e.speed) : e.type === 'dive' ? 7 : 0;
      if (noise > 0) this.makeNoise({ pos: { ...this.player.pos }, radius: noise, source: 'player' });
    }

    this.stepThrown();
    this.watch(cmd.yaw);
    this.concealment = computeConcealment(this.concealmentInput());
    this.hidden = damp(this.hidden, this.concealment.hidden, 7, TICK);

    const heard = this.noises.splice(0);
    const target = this.target();
    const said: GuardEvent[] = [];
    for (const g of this.guards) {
      for (const n of heard) g.hear(n, said);
      g.step(TICK, target, this.physics, this.nav, said);
    }
    for (const e of said) {
      if (e.type !== 'alert') continue;
      this.timesSpotted++;
      const from = this.guards[e.guard];
      for (const g of this.guards) {
        if (g !== from && dist2d(g.pos, from.pos) < GUARD_TUNING.callRange) g.call(from.lastKnown, []);
      }
    }
    this.events.push(...said);
    this.syncGuards();
    this.physics.world.step();

    if (this.phase !== 'playing') return;
    const captor = this.guards.find(
      (g) =>
        g.state === 'alert' &&
        g.seeing &&
        dist2d(g.pos, this.player.pos) < GUARD_TUNING.catchRange &&
        Math.abs(g.pos.y - this.player.pos.y) < 1.2,
    );
    if (captor) {
      this.phase = 'caught';
      this.events.push({ type: 'catch', guard: captor.id });
    } else if (dist2d(this.player.pos, this.level.goal) < this.level.goal.radius) {
      this.phase = 'reached';
      this.events.push({ type: 'reached' });
    }
  }

  private stepThrown() {
    this.throwing.step(
      TICK,
      (f, loudness) => this.makeNoise({ pos: { ...f.pos }, radius: loudness, source: 'object' }),
      (f) => {
        if (f.bounces > 0) return false;
        const hit = this.guards.find(
          (g) => dist2d(g.pos, f.pos) < GUARD_TUNING.radius && f.pos.y > g.pos.y && f.pos.y < g.pos.y + GUARD_TUNING.height,
        );
        if (!hit) return false;
        // Being hit tells them roughly where it came from, which is rarely what you want.
        const said: GuardEvent[] = [];
        hit.hear({ pos: f.from, radius: 60, source: 'object' }, said);
        this.events.push(...said);
        this.makeNoise({ pos: { ...f.pos }, radius: ITEMS[f.kind].noise * 0.5, source: 'object' });
        return true;
      },
    );
    this.events.push(...this.throwing.events);
  }

  /** Remember every guard the player has had a clear view of, for the sense view. */
  private watch(yaw: number) {
    const p = this.player;
    const eye = { x: p.pos.x, y: p.pos.y + p.height, z: p.pos.z };
    // The view is from over the shoulder, so someone right beside the player is in the picture too.
    const x = p.pos.x - Math.sin(yaw) * 2.8;
    const z = p.pos.z - Math.cos(yaw) * 2.8;
    for (const g of this.guards) {
      if (g.known) continue;
      if (dist2d(g.pos, p.pos) > 65 || Math.abs(angleDelta(yaw, yawOf(g.pos.x - x, g.pos.z - z))) > 0.75) continue;
      g.known = !this.physics.blocked(eye, { x: g.pos.x, y: g.pos.y + 1.55, z: g.pos.z });
    }
  }

  /** A compact fingerprint of everything that matters, for replay checks. */
  snapshot() {
    const p = this.player;
    return {
      pos: vec3(p.pos.x, p.pos.y, p.pos.z),
      facing: p.facing,
      stance: p.stance,
      mode: p.mode,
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
