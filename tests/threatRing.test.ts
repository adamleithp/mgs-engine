import { expect, test } from 'vitest';
import { Sim, TICK } from '../src/engine/sim';
import { Interpolated } from '../src/render/interpolated';
import { ThreatRing } from '../src/render/threatRing';
import { block, cmd, field, hold, standingGuard } from './helpers';

function ringFor(sim: Sim) {
  const ring = new ThreatRing(sim.guards.length);
  const at = sim.guards.map((g) => new Interpolated(g.pos));
  const watch = (seconds: number) => {
    for (let i = 0; i < seconds / TICK; i++) {
      at.forEach((a) => a.at(1));
      ring.update(sim.player.sneaking, sim.player.pos, sim.guards, at, TICK);
    }
  };
  return { ring, watch };
}

test('shows only while crouched, prone or in cover', async () => {
  const sim = await Sim.create(field({ solids: [block(0, 3, 6, 3, 0.4)] }));
  const { ring, watch } = ringFor(sim);
  const shownAfter = () => {
    watch(1);
    return ring.mesh.visible;
  };
  expect(shownAfter()).toBe(false);
  hold(sim, { crouch: true }, 0.5);
  expect(shownAfter()).toBe(true);
  hold(sim, { prone: true }, 1);
  expect(shownAfter()).toBe(true);
  sim.reset();
  expect(shownAfter()).toBe(false);
  hold(sim, { moveY: 1 }, 1.5);
  expect(sim.player.mode).toBe('cover');
  expect(sim.player.stance).toBe('stand');
  expect(shownAfter()).toBe(true);
  sim.dispose();
});

test('swells towards each guard, more for the nearer one, and follows them round', async () => {
  const sim = await Sim.create(field({ patrols: [standingGuard(0, 6), standingGuard(-15, 0)] }));
  const { ring, watch } = ringFor(sim);
  watch(1);
  const [near, far] = ring.stirs;
  expect([near.x, near.y]).toEqual([expect.closeTo(0), expect.closeTo(1)]);
  expect([far.x, far.y]).toEqual([expect.closeTo(-1), expect.closeTo(0)]);
  expect(near.z).toBeGreaterThan(far.z);
  expect(far.z).toBeGreaterThan(0);
  Object.assign(sim.guards[0].pos, { x: 6, z: 0 });
  watch(TICK);
  expect([near.x, near.y]).toEqual([expect.closeTo(1), expect.closeTo(0)]);
  sim.dispose();
});

test('leaves out a calm guard who is far away', async () => {
  const sim = await Sim.create(field({ patrols: [standingGuard(0, 35)] }));
  const { ring, watch } = ringFor(sim);
  watch(1);
  expect(ring.stirs[0].z).toBe(0);
  sim.dispose();
});

test('a walking guard stirs it more than one standing still', async () => {
  const sim = await Sim.create(field({ patrols: [standingGuard(0, 10), [{ x: 0, z: -10 }, { x: 0, z: -30 }]] }));
  const { ring, watch } = ringFor(sim);
  hold(sim, {}, 1, () => watch(TICK));
  let [standing, walking] = [0, 0];
  hold(sim, {}, 1, () => {
    watch(TICK);
    standing += ring.stirs[0].z;
    walking += ring.stirs[1].z;
  });
  expect(sim.guards.map((g) => g.state)).toEqual(['patrol', 'patrol']);
  expect(walking).toBeGreaterThan(standing * 1.2);
  sim.dispose();
});

test('turns yellow with waves for a wary guard and red for one who has spotted you', async () => {
  const sim = await Sim.create(field({ patrols: [standingGuard(0, 8, 'here')] }));
  const { ring, watch } = ringFor(sim);
  const [guard] = sim.guards;
  const [tone] = ring.tones;
  watch(1);
  expect(ring.stirs[0].w).toBe(0);
  guard.hear({ pos: guard.pos, radius: 1, source: 'object' });
  watch(1);
  const wary = ring.stirs[0].w;
  expect(wary).toBeGreaterThan(0);
  expect(Math.min(tone.r, tone.g)).toBeGreaterThan(tone.b * 5);
  for (let i = 0; i < 600 && guard.state !== 'alert'; i++) sim.step(cmd());
  expect(guard.state).toBe('alert');
  watch(1);
  expect(ring.stirs[0].w).toBeGreaterThan(wary);
  expect(tone.r).toBeGreaterThan(tone.g * 5);
  sim.dispose();
});

test('holds still while the game is paused and stays finite on top of a guard', async () => {
  const sim = await Sim.create(field({ patrols: [standingGuard(0, 6)] }));
  const { ring, watch } = ringFor(sim);
  watch(1);
  const before = ring.stirs[0].toArray();
  ring.update(true, sim.player.pos, sim.guards, [new Interpolated(sim.guards[0].pos)], 0);
  expect(ring.stirs[0].toArray()).toEqual(before);
  Object.assign(sim.guards[0].pos, sim.player.pos);
  watch(TICK);
  expect(ring.stirs[0].toArray().every(Number.isFinite)).toBe(true);
  sim.dispose();
});
