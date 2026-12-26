import { describe, expect, it } from 'vitest';
import type { Level } from '../src/engine/world/level';
import { Sim, TICK } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';
import { block, field, hold } from './helpers';

const fwd = { moveY: 1 };
const make = (over: Partial<Level>) => Sim.create(field({ carrying: { rock: 5 }, ...over }));
const HIGH = { solids: [block(0, 2, 6, 2.5, 0.4)] };
const LOW = { solids: [block(0, 2, 6, 1, 0.4)] };
const spread = (sim: Sim, to: { x: number; z: number }) => Math.hypot(sim.player.pos.x - to.x, sim.player.pos.z - to.z);

describe('the end of a wall', () => {
  it.each([['high', HIGH], ['low', LOW]] as const)('%s: holding on stays at the edge, looking round it', async (_n, over) => {
    for (const way of [1, -1]) {
      const sim = await make(over);
      hold(sim, fwd, 1.3);
      hold(sim, { moveX: way }, 6);
      expect(sim.player.mode).toBe('cover');
      // Screen right is -x when looking along +z.
      expect(Math.sign(sim.player.cover!.edgeDirection!.x)).toBe(-way);
      hold(sim, {}, 2);
      expect(sim.player.cover?.edgeDirection, 'still looking after letting go').not.toBeNull();
      expect(Math.abs(sim.player.pos.x)).toBeLessThan(3);
      hold(sim, { moveX: -way }, 0.6);
      expect(sim.player.cover?.edgeDirection).toBeNull();
    }
  });

  it('letting go and pushing again steps out', async () => {
    const sim = await make(HIGH);
    hold(sim, fwd, 1.3);
    hold(sim, { moveX: 1 }, 6);
    hold(sim, {}, 0.3);
    hold(sim, { moveX: 1 }, 1);
    expect(sim.player.mode).toBe('ground');
    expect(sim.player.pos.x).toBeLessThan(-3);
  });
});

describe('throwing from cover', () => {
  const aimAndThrow = (sim: Sim, yaw: number, pitch = 0) => {
    const from = { ...sim.player.pos };
    const modes = new Set<string>();
    let furthest = 0;
    let lowest = 9;
    const watch = () => {
      modes.add(`${sim.player.mode}/${sim.player.stance}`);
      furthest = Math.max(furthest, spread(sim, from));
      lowest = Math.min(lowest, sim.player.lowness);
    };
    hold(sim, { aim: true, yaw, pitch }, 1, watch);
    const mark = sim.throwing.predict(yaw, pitch, TICK).impact!.pos;
    let landed: { x: number; z: number } | null = null;
    hold(sim, { yaw, pitch }, 4, () => {
      watch();
      for (const e of sim.events) if (e.type === 'impact') landed ??= e.pos;
    });
    return { from, modes: [...modes], furthest, lowest, mark, landed: landed! as { x: number; z: number } };
  };

  it('low wall: stays put and crouched, comes up a little, and clears the top', async () => {
    const sim = await make(LOW);
    hold(sim, fwd, 1.5);
    const r = aimAndThrow(sim, 0);
    expect(r.modes).toEqual(['cover/crouch']);
    expect(r.furthest).toBeLessThan(0.1);
    expect(r.lowest).toBeCloseTo(0.6, 1);
    expect(sim.player.lowness).toBeCloseTo(1);
    expect(r.landed.z).toBeGreaterThan(8);
    expect(spread(sim, r.from)).toBeLessThan(0.1);
  });

  it.each([1, -1])('high wall: steps out round the corner on side %i, throws past it, and steps back', async (way) => {
    const sim = await make(HIGH);
    hold(sim, fwd, 1.3);
    hold(sim, { moveX: way }, 6);
    const r = aimAndThrow(sim, 0);
    expect(r.modes).toEqual(['cover/stand']);
    expect(r.furthest).toBeGreaterThan(0.4);
    expect(r.landed.z).toBeGreaterThan(8);
    expect(Math.hypot(r.landed.x - r.mark.x, r.landed.z - r.mark.z)).toBeLessThan(0.15);
    expect(spread(sim, r.from)).toBeLessThan(0.1);
    expect(sim.player.cover?.edgeDirection).not.toBeNull();
  });

  it('high wall, no corner: half a pace back is enough to lob over it', async () => {
    const sim = await make(HIGH);
    hold(sim, fwd, 1.3);
    const r = aimAndThrow(sim, 0, -0.75);
    expect(r.modes).toEqual(['cover/stand']);
    expect(r.landed.z).toBeGreaterThan(3);
    expect(spread(sim, r.from)).toBeLessThan(0.1);
  });

  it('cancelling also goes back to the wall', async () => {
    const sim = await make(HIGH);
    hold(sim, fwd, 1.3);
    hold(sim, { moveX: 1 }, 6);
    const from = { ...sim.player.pos };
    hold(sim, { aim: true }, 0.8);
    hold(sim, { cancel: true, aim: true }, 1.2);
    expect(sim.throwing.carried.rock).toBe(5);
    expect([sim.player.mode, sim.player.cover?.pressed]).toEqual(['cover', true]);
    expect(spread(sim, from)).toBeLessThan(0.1);
  });
});

it('works along the real field walls, which sit on slopes', async () => {
  const sim = await Sim.create(valley);
  sim.player.place(3, 17, Math.PI);
  hold(sim, { ...fwd, yaw: Math.PI }, 1.2);
  hold(sim, { moveX: 1, yaw: Math.PI }, 5);
  expect(sim.player.cover?.edgeDirection).not.toBeNull();
});
