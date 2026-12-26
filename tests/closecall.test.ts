import { describe, expect, it } from 'vitest';
import { GUARD_TUNING } from '../src/engine/guards/tuning';
import type { SimEvent } from '../src/engine/sim';
import { Sim } from '../src/engine/sim';
import { block, field, hold } from './helpers';

const watcher = (z: number, over = {}) =>
  Sim.create(field({ patrols: [[{ x: 0, z, wait: 999 }, { x: 0, z: z - 0.1, wait: 999 }]], ...over }));

function untilDoubleTake(sim: Sim, over = {}) {
  for (let i = 0; i < 1200 && !sim.closeCall; i++) hold(sim, over, 1 / 60);
  expect(sim.closeCall).toBe(sim.guards[0]);
}

function record(sim: Sim) {
  const types: SimEvent['type'][] = [];
  return { types, add: () => void types.push(...sim.events.map((e) => e.type)) };
}

describe('nearly caught', () => {
  it('opens a window before a guard is certain, and doing nothing ends in an alert', async () => {
    const sim = await watcher(16);
    untilDoubleTake(sim);
    expect(sim.timesSpotted).toBe(0);
    const log = record(sim);
    hold(sim, {}, GUARD_TUNING.doubleTake + 0.1, log.add);
    expect(log.types).toContain('alert');
    expect(sim.guards[0].state).toBe('alert');
    expect(sim.timesSpotted).toBe(1);
    expect(sim.closeCall).toBeNull();
  });

  it('diving behind a wall within the window slips away, and the guard comes to look', async () => {
    const sim = await watcher(14, { solids: [block(4.5, 2, 5, 1.2, 0.5)] });
    untilDoubleTake(sim);
    const log = record(sim);
    hold(sim, { moveX: -1, action: true }, GUARD_TUNING.doubleTake + 0.2, log.add);
    expect(log.types).toContain('dive');
    expect(log.types).toContain('slipped');
    expect(log.types).not.toContain('alert');
    expect(sim.guards[0].state).toBe('curious');
    expect(sim.timesSpotted).toBe(0);
  });

  it('diving into tall grass in matching clothes also works', async () => {
    const sim = await watcher(17, { foliage: (x: number) => (x > 2.5 ? 1 : 0) });
    sim.wear('strawgrass');
    untilDoubleTake(sim);
    const log = record(sim);
    hold(sim, { moveX: -1, action: true }, GUARD_TUNING.doubleTake + 0.1, log.add);
    expect(sim.player.stance).toBe('prone');
    expect(log.types).toContain('slipped');
  });

  it('is given once until that guard has calmed down', async () => {
    const sim = await watcher(12, { solids: [block(4.5, 2, 5, 1.2, 0.5)] });
    untilDoubleTake(sim);
    hold(sim, { moveX: -1, action: true }, 1.5);
    expect(sim.guards[0].state).toBe('curious');
    sim.player.place(0, 0, 0);
    const log = record(sim);
    hold(sim, {}, 3, log.add);
    expect(log.types).not.toContain('doubletake');
    expect(log.types).toContain('alert');
  });

  it('a standing dive goes the way you push', async () => {
    const sim = await Sim.create(field());
    hold(sim, { moveX: 1, action: true }, 1.2);
    expect(sim.player.stance).toBe('prone');
    expect(sim.player.pos.x).toBeLessThan(-2.5);
    expect(Math.abs(sim.player.pos.z)).toBeLessThan(0.3);
  });
});
