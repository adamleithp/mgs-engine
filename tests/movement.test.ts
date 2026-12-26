import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/engine/player/tuning';
import { planTraverse } from '../src/engine/player/traverse';
import { Sim } from '../src/engine/sim';
import type { Level } from '../src/engine/world/level';
import { block, field, hold } from './helpers';

const make = (over = {}) => Sim.create(field(over));
const fwd = { moveY: 1 };

describe('speeds', () => {
  it.each([
    ['stand', 0],
    ['crouch', 1],
    ['prone', 2],
  ] as const)('%s reaches its slow, normal and fast speed', async (stance, i) => {
    const sim = await make();
    sim.player.setStance(stance);
    hold(sim, {}, 1.5);
    hold(sim, { ...fwd, slow: true }, 1.5);
    expect(sim.player.speed).toBeCloseTo(TUNING.slowSpeed[i], 1);
    hold(sim, fwd, 1.5);
    expect(sim.player.speed).toBeCloseTo(TUNING.normalSpeed[i], 1);
    hold(sim, { ...fwd, sprint: true }, 1.5);
    expect(sim.player.speed).toBeCloseTo(TUNING.fastSpeed[i], 1);
    hold(sim, {}, 1);
    expect(sim.player.speed).toBe(0);
  });

  it('follows the camera heading, and diagonals are not faster', async () => {
    const sim = await make();
    hold(sim, { moveX: 1, moveY: 1, yaw: Math.PI / 2 }, 2);
    expect(sim.player.speed).toBeCloseTo(TUNING.normalSpeed[0], 1);
    expect(sim.player.pos.x).toBeGreaterThan(3);
    expect(sim.player.pos.z).toBeGreaterThan(3);
  });

  it('a half-tilted stick walks', async () => {
    const sim = await make();
    hold(sim, { moveY: 0.5 }, 1.5);
    expect(sim.player.speed).toBeCloseTo(TUNING.slowSpeed[0], 1);
  });
});

describe('stances', () => {
  it('goes stand, crouch, prone and back', async () => {
    const sim = await make();
    const seen: string[] = [];
    for (const press of [{ crouch: true }, { prone: true }, { crouch: true }, { crouch: true }]) {
      hold(sim, press, 1);
      seen.push(`${sim.player.stance}:${sim.player.lowness}`);
    }
    expect(seen).toEqual(['crouch:1', 'prone:2', 'crouch:1', 'stand:0']);
  });

  it('will not stand up under a low ceiling, but can once clear', async () => {
    const sim = await make({ solids: [block(0, 4, 4, 1, 3, 0.8)] });
    hold(sim, { prone: true }, 1);
    hold(sim, fwd, 4.5);
    expect(sim.player.pos.z).toBeGreaterThan(3);
    hold(sim, { crouch: true }, 0.5);
    expect(sim.player.stance).toBe('prone');
    hold(sim, fwd, 5);
    hold(sim, { crouch: true }, 0.5);
    expect(sim.player.stance).toBe('crouch');
  });

  it('crouched does not fit where only crawling does', async () => {
    const sim = await make({ solids: [block(0, 4, 8, 1, 3, 0.8)] });
    hold(sim, { crouch: true }, 0.5);
    hold(sim, { ...fwd, sprint: true }, 4);
    expect(sim.player.pos.z).toBeLessThan(2.4);
  });

  it('keeps head and feet out of walls when prone', async () => {
    const sim = await make({ solids: [block(0, 3, 10, 2.5, 0.4)] });
    hold(sim, { prone: true }, 1);
    hold(sim, fwd, 6);
    const reach = TUNING.proneReach + TUNING.proneProbe;
    expect(sim.player.pos.z + reach).toBeLessThan(2.85);
    hold(sim, { moveX: 1 }, 3, () => {
      const p = sim.player;
      expect(p.pos.z + Math.abs(Math.cos(p.facing)) * TUNING.proneReach).toBeLessThan(2.8);
    });
  });

  it('lying down beside a wall picks a heading that fits', async () => {
    const sim = await make({ solids: [block(0, 0.6, 10, 2.5, 0.4)] });
    hold(sim, { prone: true }, 1);
    expect(sim.player.stance).toBe('prone');
    expect(Math.abs(Math.cos(sim.player.facing))).toBeLessThan(0.6);
  });

  it('refuses to lie down where no heading fits', async () => {
    const solids = [block(0, 0.7, 2, 2, 0.6), block(0, -0.7, 2, 2, 0.6), block(0.7, 0, 0.6, 2, 2), block(-0.7, 0, 0.6, 2, 2)];
    const sim = await make({ solids });
    hold(sim, { prone: true }, 0.2);
    expect(sim.player.stance).toBe('stand');
  });

  it('crawls up onto a low platform and back down', async () => {
    const sim = await make({ solids: [block(0, 4, 8, 0.25, 4)] });
    hold(sim, { prone: true }, 1);
    let top = 0;
    hold(sim, fwd, 10, () => (top = Math.max(top, sim.player.pos.y)));
    expect(top).toBeCloseTo(0.25, 1);
    expect(sim.player.pos.z).toBeGreaterThan(6.5);
    expect(sim.player.stance).toBe('prone');
  });

  it('backs up feet-first instead of spinning round', async () => {
    const sim = await make();
    hold(sim, { prone: true }, 1);
    hold(sim, { moveY: -1 }, 2);
    expect(sim.player.reversing).toBe(true);
    expect(sim.player.pos.z).toBeLessThan(-0.6);
    expect(Math.abs(sim.player.facing)).toBeLessThan(0.1);
  });
});

describe('actions', () => {
  it('vaults a low wall and lands on the far side', async () => {
    const sim = await make({ solids: [block(0, 4, 8, 0.95, 0.5)] });
    hold(sim, fwd, 0.85);
    hold(sim, { ...fwd, action: true }, 0.1);
    expect(sim.player.mode).toBe('vault');
    expect(sim.player.traverse?.plan.kind).toBe('vault');
    hold(sim, fwd, 1);
    expect(sim.player.pos.z).toBeGreaterThan(4.3);
    expect(sim.player.pos.y).toBeLessThan(0.1);
  });

  it('mantles onto a wide ledge and climbs a taller one', async () => {
    for (const [h, kind] of [[1, 'mantle'], [1.8, 'climb']] as const) {
      const sim = await make({ solids: [block(0, 3, 6, h, 4)] });
      hold(sim, { ...fwd, slow: true }, 0.3);
      hold(sim, { action: true }, 0.05);
      expect(sim.player.traverse?.plan.kind).toBe(kind);
      hold(sim, {}, 1.5);
      expect(sim.player.pos.y).toBeCloseTo(h, 1);
    }
  });

  it('will not climb what is too tall or blocked above', async () => {
    const tall = await make({ solids: [block(0, 1.2, 6, 2.6, 1)] });
    expect(planTraverse(tall.player, 0, 1)).toBeNull();
    const lidded = await make({ solids: [block(0, 1.2, 6, 1, 1), block(0, 1.2, 6, 1, 1, 1.3)] });
    expect(planTraverse(lidded.player, 0, 1)).toBeNull();
  });

  it('dives from a run into prone', async () => {
    const sim = await make();
    hold(sim, { ...fwd, sprint: true }, 1);
    hold(sim, { action: true }, 1.2);
    expect(sim.player.stance).toBe('prone');
    expect(sim.player.mode).toBe('ground');
  });

  it('a dive knows when it really lands, on the flat and off a ledge', async () => {
    const landing = async (over: Partial<Level>) => {
      const sim = await Sim.create(field(over));
      hold(sim, { moveY: 1, sprint: true }, 0.8);
      hold(sim, { moveY: 1, action: true }, 1 / 60);
      let landed: number | null = null;
      hold(sim, {}, 0.9, () => {
        const { dive } = sim.player;
        if (dive && dive.sinceLanding !== null) landed ??= dive.time - dive.sinceLanding;
      });
      return landed ?? Infinity;
    };
    const flat = await landing({});
    expect(flat).toBeCloseTo(0.43, 1);
    const ledge = await landing({ solids: [block(0, 1, 6, 1.2, 6)] });
    expect(ledge).toBeGreaterThan(flat + 0.08);
  });

  it('does not dive through a wall', async () => {
    const sim = await make({ solids: [block(0, 8, 10, 3, 0.3)] });
    hold(sim, { ...fwd, sprint: true }, 1.1);
    hold(sim, { action: true }, 1.5, () => expect(sim.player.pos.z).toBeLessThan(7.6));
    expect(['prone', 'crouch']).toContain(sim.player.stance);
  });

  it('rolls sideways while prone', async () => {
    const sim = await make();
    hold(sim, { prone: true }, 1);
    hold(sim, { moveX: 1, action: true }, 0.5);
    expect(sim.player.mode).toBe('roll');
    hold(sim, {}, 0.5);
    expect(sim.player.pos.x).toBeLessThan(-0.8);
  });
});

describe('cover', () => {
  const wall = { solids: [block(0, 2, 6, 2.5, 0.4)] };
  it('presses against a wall, slides along it, stops at the edge, and leaves', async () => {
    const sim = await make(wall);
    hold(sim, fwd, 1.2);
    expect(sim.player.mode).toBe('cover');
    hold(sim, { moveX: 1 }, 1);
    expect(sim.player.mode).toBe('cover');
    expect(sim.player.pos.x).toBeLessThan(-0.8);
    let edge = false;
    hold(sim, { moveX: 1 }, 1.4, () => (edge ||= sim.player.cover?.edge !== 0));
    expect(edge).toBe(true);
    sim.reset();
    hold(sim, fwd, 1.2);
    hold(sim, { moveY: -1 }, 0.3);
    expect(sim.player.mode).toBe('ground');
  });

  it('ducks behind a low wall', async () => {
    const sim = await make({ solids: [block(0, 2, 6, 1, 0.4)] });
    hold(sim, fwd, 1.5);
    expect([sim.player.mode, sim.player.stance]).toEqual(['cover', 'crouch']);
  });
});

describe('hills', () => {
  const paces = [
    ['slow', { slow: true }, TUNING.slowSpeed],
    ['normal', {}, TUNING.normalSpeed],
    ['fast', { sprint: true }, TUNING.fastSpeed],
  ] as const;
  const stances = ['stand', 'crouch', 'prone'] as const;
  it.each([3, 10, 20, 30, 40])('keep every stance and pace close to its level speed at %i degrees', async (degrees) => {
    const k = Math.tan((degrees * Math.PI) / 180);
    const sim = await make({ height: (_x: number, z: number) => z * k });
    stances.forEach((stance, i) => {
      for (const [pace, held, speeds] of paces) {
        for (const yaw of [0, Math.PI, Math.PI / 2]) {
          sim.player.place(0, 0, yaw);
          sim.player.setStance(stance);
          hold(sim, { yaw }, 1.5);
          hold(sim, { ...fwd, ...held, yaw }, 0.7);
          const { x, z } = sim.player.pos;
          hold(sim, { ...fwd, ...held, yaw }, 1.5);
          const speed = Math.hypot(sim.player.pos.x - x, sim.player.pos.z - z) / 1.5;
          const what = `${stance} ${pace} heading ${yaw.toFixed(1)}`;
          expect(speed / speeds[i], what).toBeGreaterThan(0.85);
          expect(speed / speeds[i], what).toBeLessThan(1.1);
        }
      }
    });
  });

  it('hold a resting body still', async () => {
    const sim = await make({ height: (_x: number, z: number) => z * 0.7 });
    for (const stance of stances) {
      sim.player.place(0, 0, 0);
      sim.player.setStance(stance);
      hold(sim, {}, 1);
      const { x, z } = sim.player.pos;
      hold(sim, {}, 5);
      expect(Math.hypot(sim.player.pos.x - x, sim.player.pos.z - z)).toBeLessThan(0.02);
    }
  });
});

describe('ground', () => {
  it('climbs a step, but not a kerb that is too high', async () => {
    const low = await make({ solids: [block(0, 4, 8, 0.28, 4)] });
    hold(low, fwd, 1.4);
    expect(low.player.pos.y).toBeCloseTo(0.28, 1);
    const high = await make({ solids: [block(0, 4, 8, 0.6, 4)] });
    hold(high, fwd, 2);
    expect(high.player.pos.y).toBeLessThan(0.1);
  });

  it('walks up and down slopes without leaving the ground', async () => {
    const sim = await make({ height: (_x: number, z: number) => Math.sin(z * 0.3) * 2 });
    hold(sim, { ...fwd, sprint: true }, 4, () => {
      expect(sim.player.mode).toBe('ground');
      expect(Math.abs(sim.player.pos.y - Math.sin(sim.player.pos.z * 0.3) * 2)).toBeLessThan(0.25);
    });
  });

  it('falls off a ledge and lands', async () => {
    const sim = await make({ solids: [block(0, 0, 4, 2.5, 4)] });
    expect(sim.player.pos.y).toBeCloseTo(2.5, 1);
    let landed = false;
    let air = false;
    hold(sim, fwd, 2, () => {
      air ||= sim.player.mode === 'air';
      landed ||= sim.events.some((e) => e.type === 'land');
    });
    expect([air, landed]).toEqual([true, true]);
    expect(sim.player.pos.y).toBeLessThan(0.1);
  });
});
