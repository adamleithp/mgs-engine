import { describe, expect, it } from 'vitest';
import { CARRY_LIMIT, ITEM_KINDS } from '../src/engine/items';
import type { SimEvent } from '../src/engine/sim';
import { Sim, TICK } from '../src/engine/sim';
import { valley } from '../src/game/valley';
import { block, field, hold } from './helpers';

const make = (over = {}) => Sim.create(field({ carrying: { rock: 3 }, ...over }));
const guardAt = (x: number, z: number) => ({ points: [{ x, z, wait: 999 }, { x, z: z + 0.1, wait: 999 }] });

function collect(sim: Sim) {
  const all: SimEvent[] = [];
  return { all, add: () => void all.push(...sim.events) };
}

describe('throwing', () => {
  it('lands exactly where the arc said, for every item, stance and angle', async () => {
    const sim = await Sim.create({ ...valley, patrols: [], carrying: { rock: 5, brick: 5, bottle: 5, tin: 5 } });
    let checked = 0;
    for (const stance of ['stand', 'crouch', 'prone'] as const)
      for (const kind of ITEM_KINDS)
        for (const [x, z, yaw, pitch] of [[2, 47, 3, 0], [0, 12, 2, -0.5], [1, -24, 3.1, 0.3], [-22, -30, 1.5, -0.7]]) {
          sim.reset();
          sim.player.place(x, z, yaw);
          sim.player.setStance(stance);
          sim.hold(kind);
          hold(sim, { yaw, pitch, aim: true }, 1.4);
          expect(sim.throwing.aiming).toBe(true);
          const arc = sim.throwing.predict(yaw, pitch, TICK);
          const log = collect(sim);
          hold(sim, { yaw, pitch }, 5, log.add);
          const hit = log.all.find((e) => e.type === 'impact');
          if (!arc.impact || hit?.type !== 'impact') continue;
          expect(Math.hypot(hit.pos.x - arc.impact.pos.x, hit.pos.y - arc.impact.pos.y, hit.pos.z - arc.impact.pos.z)).toBeLessThan(0.05);
          checked++;
        }
    expect(checked).toBeGreaterThan(40);
  });

  it('throws on release, uses one up, and a quick click still throws', async () => {
    const sim = await make();
    hold(sim, { aim: true }, 1);
    expect(sim.throwing.carried.rock).toBe(3);
    hold(sim, {}, 0.3);
    expect([sim.throwing.carried.rock, sim.throwing.flying.length]).toEqual([2, 1]);
    hold(sim, { aim: true }, 0.03);
    hold(sim, {}, 0.5);
    expect(sim.throwing.carried.rock).toBe(1);
  });

  it.each(['cancel', 'crouch', 'prone', 'action', 'interact'] as const)('%s backs out, does nothing else, and needs a fresh press', async (button) => {
    const sim = await make();
    hold(sim, { aim: true }, 0.6);
    hold(sim, { aim: true, [button]: true }, 1);
    expect([sim.throwing.aiming, sim.throwing.carried.rock, sim.player.stance]).toEqual([false, 3, 'stand']);
    hold(sim, {}, 0.5);
    expect(sim.throwing.carried.rock).toBe(3);
    hold(sim, { aim: true }, 0.5);
    expect(sim.throwing.aiming).toBe(true);
  });

  it('says so when there is nothing to throw', async () => {
    const sim = await make({ carrying: {} });
    const log = collect(sim);
    hold(sim, { aim: true }, 1, log.add);
    expect(log.all.filter((e) => e.type === 'empty')).toHaveLength(1);
    expect(sim.throwing.aiming).toBe(false);
  });

  it('faces the throw and lets you sidestep while aiming', async () => {
    const sim = await make();
    hold(sim, { aim: true, yaw: 1.5, moveX: 1 }, 1.5);
    expect(sim.player.facing).toBeCloseTo(1.5, 1);
    expect(sim.player.speed).toBeGreaterThan(1);
    expect(sim.player.speed).toBeLessThan(2.5);
  });

  it('works from behind a low wall without hitting it', async () => {
    const sim = await make({ solids: [block(0, 2, 8, 0.95, 0.4)] });
    hold(sim, { moveY: 1 }, 1.5);
    expect(sim.player.mode).toBe('cover');
    hold(sim, { aim: true }, 0.8);
    expect(sim.throwing.predict(0, 0, TICK).impact!.pos.z).toBeGreaterThan(8);
  });
});

describe('picking up', () => {
  it('takes what is in reach, up to the limit, and what you threw can be taken again', async () => {
    const sim = await make({ carrying: {}, pickups: Array.from({ length: 7 }, (_, i) => ({ kind: 'brick' as const, x: 0.3 + i * 0.05, z: 0.5 })) });
    for (let i = 0; i < 7; i++) hold(sim, { interact: true }, 0.1);
    expect([sim.throwing.carried.brick, sim.throwing.pickups.length, sim.throwing.selected]).toEqual([CARRY_LIMIT, 2, 'brick']);
    hold(sim, { aim: true, pitch: 0.5 }, 0.5);
    hold(sim, { pitch: 0.5 }, 5);
    expect([sim.throwing.carried.brick, sim.throwing.pickups.length]).toEqual([CARRY_LIMIT - 1, 3]);
  });

  it('cannot reach through a wall', async () => {
    const sim = await make({ carrying: {}, solids: [block(0, 0.6, 6, 3, 0.2)], pickups: [{ kind: 'rock', x: 0, z: 1 }] });
    expect(sim.throwing.nearest()).toBeNull();
  });

  it('can reach everything placed in the valley', async () => {
    const sim = await Sim.create({ ...valley, patrols: [] });
    for (const it of valley.pickups) {
      const spot = sim.nav.nearest(it)!;
      sim.player.place(spot.x, spot.z, 0);
      expect(sim.throwing.nearest(), `${it.kind} at ${it.x},${it.z}`).not.toBeNull();
    }
  });
});

describe('distraction', () => {
  it('draws a guard to where it lands, away from you', async () => {
    const sim = await Sim.create(field({ carrying: { brick: 1 }, patrols: [guardAt(14, 18)], solids: [block(8, 8, 26, 1.1, 0.4)] }));
    sim.player.setStance('prone');
    hold(sim, { aim: true, yaw: 0 }, 1.2);
    const goal = sim.throwing.predict(0, 0, TICK).impact!.pos;
    hold(sim, { yaw: 0 }, 1.6);
    expect(sim.guards[0].state).toBe('curious');
    hold(sim, {}, 14);
    expect(Math.hypot(sim.guards[0].pos.x - goal.x, sim.guards[0].pos.z - goal.z)).toBeLessThan(3.5);
    expect(sim.timesSpotted).toBe(0);
  });

  it('a direct hit makes them look for whoever threw it', async () => {
    const sim = await Sim.create(field({ carrying: { rock: 5 }, patrols: [guardAt(0, 9)], foliage: () => 1 }));
    sim.wear('strawgrass');
    sim.guards[0].facing = 0;
    // Find the angle whose arc passes through the guard's chest.
    let pitch = 0;
    for (let p = -0.4; p < 0.6; p += 0.01) {
      const near = sim.throwing.predict(0, p, TICK).points.find((q) => q.z > 9);
      if (near && Math.abs(near.y - 1.2) < 0.15) pitch = p;
    }
    // The hand is to the right of the body, so step left to line up.
    sim.player.place(0.24, 0, 0);
    hold(sim, { aim: true, pitch }, 0.6);
    hold(sim, { pitch }, 1.5);
    expect(sim.guards[0].state).not.toBe('patrol');
    expect(Math.hypot(sim.guards[0].lastKnown.x - sim.player.pos.x, sim.guards[0].lastKnown.z)).toBeLessThan(1);
  });
});

describe('soldiers you have seen', () => {
  it('are remembered once in view, not before, and forgotten on a restart', async () => {
    const sim = await Sim.create(field({ patrols: [guardAt(0, 20), guardAt(0, -20), guardAt(25, 20)], solids: [block(16, 13, 8, 4, 0.4)] }));
    hold(sim, {}, 0.2);
    expect(sim.guards.map((g) => g.known)).toEqual([true, false, false]);
    hold(sim, { yaw: Math.PI }, 0.2);
    expect(sim.guards.map((g) => g.known)).toEqual([true, true, false]);
    sim.reset();
    expect(sim.guards.some((g) => g.known)).toBe(false);
  });
});
