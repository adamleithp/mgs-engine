import { describe, expect, it } from 'vitest';
import { TUNING } from '../src/engine/player/tuning';
import { Sim } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';
import { hold } from './helpers';

const pipes = valley.solids.filter((s) => s.shape.type === 'pipe');

describe('things to crawl through', () => {
  it.each(pipes.map((s) => [`${s.look} at ${s.pos.x}, ${s.pos.z.toFixed(1)}`, s] as const))('%s, both ways', async (_n, s) => {
    const sim = await Sim.create({ ...valley, patrols: [] });
    if (s.shape.type !== 'pipe') return;
    const p = sim.player;
    for (const way of [1, -1]) {
      // Local x in world space.
      const ax = Math.cos(s.yaw) * way;
      const az = -Math.sin(s.yaw) * way;
      const reach = s.shape.halfLength + 1.3;
      const yaw = Math.atan2(ax, az);
      p.place(s.pos.x - ax * reach, s.pos.z - az * reach, yaw);
      hold(sim, { prone: true, yaw }, 1.2);
      let covered = 0;
      hold(sim, { moveY: 1, yaw }, (reach * 2) / TUNING.normalSpeed[2] + 3, () => {
        if (Math.hypot(p.pos.x - s.pos.x, p.pos.z - s.pos.z) < 0.4) covered = sim.concealment.parts.shade ?? 0;
      });
      const along = (p.pos.x - s.pos.x) * ax + (p.pos.z - s.pos.z) * az;
      expect(along, `way ${way}`).toBeGreaterThan(s.shape.halfLength);
      expect(covered, 'dark inside').toBeGreaterThan(0);
    }
  });
});

it('leaves every loose item somewhere a hand can get to', async () => {
  const sim = await Sim.create(valley);
  for (const it of sim.throwing.pickups) {
    const reachable = [0, 1, 2, 3, 4, 5, 6, 7].some((k) => {
      const x = it.pos.x + Math.sin(k * 0.785) * 0.8;
      const z = it.pos.z + Math.cos(k * 0.785) * 0.8;
      const g = sim.physics.ground(x, it.pos.y + 1.5, z);
      if (!g || !sim.physics.bodyClear({ x, y: g.y + 0.03, z }, TUNING.height.stand, TUNING.radius)) return false;
      sim.player.place(x, z, 0);
      return sim.throwing.nearest() !== null;
    });
    expect(reachable, `${it.kind} at ${it.pos.x}, ${it.pos.z}`).toBe(true);
    expect(Math.abs(it.pos.y - valley.height(it.pos.x, it.pos.z)), `${it.kind} at ${it.pos.x}, ${it.pos.z} on the ground`).toBeLessThan(0.25);
  }
});

it('lets you hide under the bridge, the trucks and the hut', async () => {
  const sim = await Sim.create({ ...valley, patrols: [] });
  for (const look of ['bridge', 'truck', 'hut']) {
    for (const s of valley.solids.filter((o) => o.look === look)) {
      const y = valley.height(s.pos.x, s.pos.z);
      expect(sim.physics.sphereClear({ x: s.pos.x, y: y + 0.4, z: s.pos.z }, 0.3), `${look} ${s.pos.x}, ${s.pos.z}`).toBe(true);
    }
  }
});
