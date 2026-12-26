import { describe, expect, it } from 'vitest';
import { DISGUISE_TUNING } from '../src/engine/disguise';
import { standingOrders } from '../src/engine/guards/orders';
import { Sim } from '../src/engine/sim';
import { pureGround, type Surface } from '../src/engine/surface';
import { block, field, hold, standingGuard } from './helpers';

const on = (surface: Surface) => ({ ground: () => pureGround(surface) });

describe('the sheep', () => {
  it('lets you amble across open grass in front of a guard who would have spotted you', async () => {
    const cross = async (disguise: boolean) => {
      const sim = await Sim.create(field({ patrols: [standingGuard(0, 14, 'here')], spawn: { x: 8, z: 0, yaw: 0 } }));
      hold(sim, { disguise, crouch: !disguise }, 1);
      hold(sim, { moveX: 1 }, 10);
      return sim;
    };
    const sheep = await cross(true);
    expect(sheep.player.pos.x).toBeLessThan(-2);
    expect(sheep.guards[0].state).toBe('patrol');
    expect(sheep.disguise.worn).toBe(true);
    expect((await cross(false)).guards[0].state).not.toBe('patrol');
  });

  it('fools nobody on concrete, or at a trot, or up close', async () => {
    const hiddenOn = async (surface: Surface, over = {}) => {
      const sim = await Sim.create(field(on(surface)));
      hold(sim, { disguise: true }, 1);
      hold(sim, over, 2);
      return sim.camouflage.hidden;
    };
    const grazing = await hiddenOn('grass');
    expect(grazing).toBeGreaterThan(92);
    expect(await hiddenOn('concrete')).toBeLessThan(55);
    expect(await hiddenOn('grass', { moveY: 1, sprint: true })).toBeLessThan(grazing - 15);
    const near = await Sim.create(field({ patrols: [standingGuard(0, 1.6, 'here')] }));
    hold(near, { disguise: true }, 6);
    expect(near.guards[0].state).not.toBe('patrol');
  });

  it('cannot be put on under the nose of someone who is already looking twice', async () => {
    const sim = await Sim.create(field({ patrols: [standingGuard(0, 12, 'here')] }));
    for (let i = 0; i < 1200 && !sim.closeCall; i++) hold(sim, {}, 1 / 60);
    hold(sim, { disguise: true }, 1.6);
    expect(sim.guards[0].state).toBe('alert');
  });

  it.each([['crouch', 'stand'], ['prone', 'prone']] as const)('%s throws it off and does its usual job', async (button, stance) => {
    const sim = await Sim.create(field());
    hold(sim, { disguise: true }, 1);
    hold(sim, { [button]: true }, 0.1);
    expect([sim.disguise.worn, sim.player.stance]).toEqual([false, stance]);
  });

  it('says why when there is no room to put it on', async () => {
    const sim = await Sim.create(field({ solids: [block(0, 0, 4, 0.3, 4, 0.75)], spawn: { x: 0, z: -4, yaw: 0 } }));
    hold(sim, { prone: true }, 0.8);
    hold(sim, { moveY: 1 }, 5);
    expect(sim.player.fits('crouch')).toBe(false);
    const seen: string[] = [];
    hold(sim, { disguise: true }, 0.2, () => seen.push(...sim.events.map((e) => e.type)));
    expect([sim.disguise.worn, sim.player.stance, seen]).toEqual([false, 'prone', ['blocked']]);
  });

  it('comes off in a dive', async () => {
    const sim = await Sim.create(field());
    hold(sim, { disguise: true }, 1);
    hold(sim, { moveY: 1, action: true }, 0.3);
    expect([sim.disguise.worn, sim.player.mode]).toEqual([false, 'dive']);
  });

  it('keeps out of cover and cannot throw, but bleats, and guards come to look', async () => {
    const sim = await Sim.create(field({ carrying: { rock: 2 }, solids: [block(0, 2, 8, 2.5, 0.4)], patrols: [standingGuard(0, 13)] }));
    hold(sim, { disguise: true }, 1);
    hold(sim, { moveY: 1 }, 3);
    expect(sim.player.mode).toBe('ground');
    let bleats = 0;
    hold(sim, { aim: true }, 1, () => (bleats += sim.events.filter((e) => e.type === 'bleat').length));
    expect([bleats, sim.throwing.aiming, sim.throwing.carried.rock]).toEqual([1, false, 2]);
    expect(sim.guards[0].state).toBe('curious');
  });

  it('is believed less once guards have been warned about it', async () => {
    const level = field();
    const wary = await Sim.create(level, { ...standingOrders([]), sheepDoubt: 28 });
    hold(wary, { disguise: true }, DISGUISE_TUNING.settle + 1);
    expect(wary.camouflage.hidden).toBeCloseTo(97 - 28, 0);
  });
});
