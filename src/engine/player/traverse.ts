import { clamp01, lerp, smoothstep, yawOf, type Vec3 } from '../math';
import type { Stance } from '../stance';
import type { Activity } from './activity';
import type { Body, WallHit } from './body';
import type { Command, Hands } from './command';
import type { TraverseKind } from './events';
import { TUNING } from './tuning';

export interface TraversePlan {
  kind: TraverseKind;
  from: Vec3;
  lip: Vec3;
  to: Vec3;
  duration: number;
  exitSpeed: number;
  endStance: Stance;
}

const SHIN_TO_CHEST = [0.38, 0.7, 1.05];
const PASSING_HEIGHT = 0.42;
const PASSING_RADIUS = 0.24;

interface Obstacle {
  at(depth: number, y: number): Vec3;
  lipY: number;
  rise: number;
  over: number;
}

export function planTraverse(body: Body, dx: number, dz: number): TraversePlan | null {
  const obstacle = readObstacle(body, dx, dz);
  if (!obstacle) return null;
  return (obstacle.rise <= TUNING.vaultMax && planVault(body, obstacle)) || planClimb(body, obstacle);
}

function nearestWall(body: Body, dx: number, dz: number): WallHit | null {
  const reach = 0.75 + body.speed * 0.13;
  let wall: WallHit | null = null;
  for (const h of SHIN_TO_CHEST) {
    const hit = body.feelWall(dx, dz, h, reach);
    if (hit && (!wall || hit.distance < wall.distance)) wall = hit;
  }
  return wall;
}

function readObstacle(body: Body, dx: number, dz: number): Obstacle | null {
  const { physics, pos } = body;
  const wall = nearestWall(body, dx, dz);
  if (!wall) return null;
  const l = Math.hypot(wall.normal.x, wall.normal.z);
  const nx = -wall.normal.x / l;
  const nz = -wall.normal.z / l;
  if (nx * dx + nz * dz < 0.6) return null;

  const at = (d: number, y: number): Vec3 => ({ x: wall.point.x + nx * d, y, z: wall.point.z + nz * d });
  const probe = at(0.12, pos.y + TUNING.climbMax + 0.15);
  if (!physics.sphereClear(probe, 0.05)) return null;
  const lip = physics.ground(probe.x, probe.y, probe.z, 2.4);
  if (!lip || lip.normal.y < 0.7) return null;
  const rise = lip.y - pos.y;
  if (rise < TUNING.vaultMin || rise > TUNING.climbMax) return null;

  const over = lip.y + PASSING_HEIGHT;
  if (!physics.sphereClear({ x: pos.x, y: over, z: pos.z }, PASSING_RADIUS)) return null;
  if (!physics.sphereClear(at(0.1, over), PASSING_RADIUS)) return null;
  return { at, lipY: lip.y, rise, over };
}

function planVault(body: Body, { at, lipY, rise, over }: Obstacle): TraversePlan | null {
  const { physics, pos } = body;
  const endStance = body.stance === 'stand' ? 'stand' : 'crouch';
  for (let d = 0.25; d <= 1.3; d += 0.15) {
    const beyond = at(d, lipY + 0.3);
    const g = physics.ground(beyond.x, beyond.y, beyond.z, 4);
    if (g && g.y > lipY - 0.35) continue;
    if (!g || g.y < pos.y - 1.8) return null;
    const land = at(d + TUNING.radius + 0.12, 0);
    const floor = physics.ground(land.x, lipY + 0.3, land.z, 4);
    if (!floor || floor.y > lipY - 0.3) return null;
    land.y = floor.y + 0.02;
    const clear =
      body.fits(endStance, land) &&
      physics.sphereClear(at(d, over), PASSING_RADIUS) &&
      !physics.blocked(at(0.1, over), at(d + 0.3, over));
    if (!clear) return null;
    return { kind: 'vault', from: { ...pos }, lip: at(0.06, lipY), to: land, duration: 0.62 + rise * 0.18, exitSpeed: 2.6, endStance };
  }
  return null;
}

function planClimb(body: Body, { at, lipY, rise }: Obstacle): TraversePlan | null {
  const stand = at(TUNING.radius + 0.1, 0);
  const top = body.physics.ground(stand.x, lipY + 0.4, stand.z, 0.8);
  if (!top) return null;
  stand.y = top.y + 0.02;
  const endStance = body.stance === 'stand' && body.fits('stand', stand) ? 'stand' : body.fits('crouch', stand) ? 'crouch' : null;
  if (!endStance) return null;
  const climb = rise > TUNING.vaultMax;
  return {
    kind: climb ? 'climb' : 'mantle',
    from: { ...body.pos },
    lip: at(0.06, lipY),
    to: stand,
    duration: climb ? 1.25 : 0.7 + rise * 0.15,
    exitSpeed: 0.6,
    endStance,
  };
}

export class Traverse implements Activity {
  readonly mode = 'vault';
  readonly takesPresses = false;
  readonly plan: TraversePlan;
  time = 0;
  private readonly body: Body;

  constructor(body: Body, plan: TraversePlan) {
    this.body = body;
    this.plan = plan;
    body.facing = yawOf(plan.to.x - plan.from.x, plan.to.z - plan.from.z);
    body.stop();
    body.events.push({ type: 'traverse', kind: plan.kind });
  }

  get progress() {
    return clamp01(this.time / this.plan.duration);
  }

  step(_cmd: Command, _hands: Hands, dt: number): Activity | null {
    const { body, plan } = this;
    this.time += dt;
    const u = this.progress;
    const { x, z } = body.pos;
    this.follow(u);
    body.vel.x = (body.pos.x - x) / dt;
    body.vel.z = (body.pos.z - z) / dt;
    if (u < 1) return this;
    Object.assign(body.pos, plan.to);
    body.stance = plan.endStance;
    body.drive(plan.exitSpeed);
    body.vel.y = 0;
    return null;
  }

  private follow(u: number) {
    const { pos } = this.body;
    const { from, to, lip, kind } = this.plan;
    const over = kind === 'vault';
    const rise = over ? 0.42 : 0.62;
    const across = over ? smoothstep(0.12, 0.95, u) : smoothstep(0.4, 1, u);
    const crest = lip.y + (over ? 0.06 : 0.03);
    pos.x = lerp(from.x, to.x, across);
    pos.z = lerp(from.z, to.z, across);
    pos.y = u < rise ? lerp(from.y, crest, smoothstep(0, rise, u)) : lerp(crest, to.y, smoothstep(over ? 0.55 : rise, 1, u));
  }
}
