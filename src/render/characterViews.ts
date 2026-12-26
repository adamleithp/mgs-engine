import { angleDelta, clamp, yawOf, type Vec3 } from '../engine/math';
import type { Guard } from '../engine/guards/guard';
import type { Player } from '../engine/player/player';
import type { Sim } from '../engine/sim';
import type { CharacterView } from './character/character';

const NEVER = 99;
const NECK = 1.2;
const LOOKING_BACK = 1.7;
const INTERESTED = 0.2;

const AT_EASE = {
  lowness: 0,
  reversing: false,
  lookPitch: 0,
  landing: 0,
  airborne: false,
  pressed: false,
  dive: null,
  aiming: false,
  peering: false,
  sinceThrow: NEVER,
  sincePickup: NEVER,
  roll: null,
  vault: null,
};

export function scoutView(sim: Sim, pos: Vec3, yaw: number, pitch: number): CharacterView {
  const p: Player = sim.player;
  const { cover, dive, roll, traverse } = p;
  const look = angleDelta(p.facing, yaw);
  return {
    pos,
    facing: p.facing,
    vel: p.vel,
    lowness: p.lowness,
    gait: p.gait,
    reversing: p.reversing,
    lookYaw: roll || Math.abs(look) > LOOKING_BACK ? 0 : clamp(look, -NECK, NECK),
    lookPitch: clamp(pitch * 0.7 - 0.05, -0.5, 0.45),
    landing: p.landing,
    airborne: p.mode === 'air',
    pressed: cover?.pressed ?? false,
    dive: dive && dive.time,
    aiming: sim.throwing.busy,
    peering: false,
    sinceThrow: sim.throwing.sinceThrow,
    sincePickup: sim.throwing.sincePickup,
    roll,
    vault: traverse && { progress: traverse.progress, lip: traverse.plan.lip, climbing: traverse.plan.kind === 'climb' },
  };
}

export function guardView(g: Guard, pos: Vec3, target: Vec3): CharacterView {
  const watching = g.seeing && g.notice > INTERESTED;
  const toward = angleDelta(g.facing, yawOf(target.x - g.pos.x, target.z - g.pos.z));
  return {
    ...AT_EASE,
    pos,
    facing: g.facing,
    vel: g.vel,
    gait: g.gait,
    lookYaw: watching ? clamp(toward, -NECK, NECK) : g.look,
    peering: g.state === 'doubletake',
  };
}
