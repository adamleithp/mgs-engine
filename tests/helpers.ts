import type { Level, PatrolRoute, Solid } from '../src/engine/world/level';
import { idleCommand, withoutPresses, type Command } from '../src/engine/player/command';
import { pureGround } from '../src/engine/surface';
import { Sim } from '../src/engine/sim';

export const block = (x: number, z: number, w: number, h: number, d: number, raise = 0): Solid => ({
  look: 'block',
  surface: 'concrete',
  pos: { x, y: raise + h / 2, z },
  yaw: 0,
  shape: { type: 'box', hx: w / 2, hy: h / 2, hz: d / 2 },
});

export const field = (over: Partial<Level> = {}): Level => ({
  halfSize: 40,
  height: () => 0,
  name: 'Field',
  ground: () => pureGround('grass'),
  tallGrass: () => 0,
  reeds: () => 0,
  places: [],
  foliage: () => 0,
  solids: [],
  canopies: [],
  plants: [],
  sun: { x: 0.6, y: 0.8, z: 0 },
  spawn: { x: 0, z: 0, yaw: 0 },
  goal: { x: 30, z: 30, radius: 1 },
  patrols: [],
  pickups: [],
  carrying: {},
  ...over,
});

export const standingGuard = (x: number, z: number, looks: 'away' | 'here' = 'away'): PatrolRoute => [
  { x, z, wait: 999 },
  { x, z: z + (looks === 'away' ? 0.1 : -0.1), wait: 999 },
];

export const cmd = (over: Partial<Command> = {}): Command => ({ ...idleCommand(), ...over });

export function hold(sim: Sim, over: Partial<Command>, seconds: number, each?: () => void) {
  const n = Math.round(seconds * 60);
  for (let i = 0; i < n; i++) {
    sim.step(i === 0 ? cmd(over) : withoutPresses(cmd(over)));
    each?.();
  }
}
