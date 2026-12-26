import { describe, expect, it } from 'vitest';
import { UNIFORM_IDS } from '../src/engine/concealment';
import { createRng } from '../src/engine/math';
import type { Command } from '../src/engine/player/command';
import { TUNING } from '../src/engine/player/tuning';
import { Sim } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';
import { hold } from './helpers';

const LONG = !!process.env.SOAK;
const SEEDS = LONG ? Number(process.env.SOAK_RUNS ?? 40) : 6;
const MINUTES = LONG ? 10 : 2;

/** Someone mashing buttons: holds a random intent for a moment, then changes their mind. */
function masher(seed: number) {
  const r = createRng(seed);
  let left = 0;
  let c: Command;
  return (): Command => {
    const fresh = left-- <= 0;
    if (fresh) {
      left = Math.floor(5 + r() * 110);
      const a = r() * Math.PI * 2;
      const m = r() < 0.15 ? 0 : r() < 0.2 ? 0.4 : 1;
      c = { moveX: Math.cos(a) * m, moveY: Math.sin(a) * m, yaw: r() * 6.28, pitch: r() * 1.5 - 0.6, aim: r() < 0.25, sprint: r() < 0.4, slow: r() < 0.15, crouch: false, prone: false, action: false, interact: false, disguise: false, cancel: false };
    }
    // Other buttons cancel a throw, so ease off them while aiming or nothing would ever fly.
    const k = c.aim ? 0.08 : 1;
    return { ...c, yaw: c.yaw + Math.sin(left * 0.05) * 0.4, crouch: r() < 0.008 * k, prone: r() < 0.006 * k, action: r() < 0.02 * k, interact: r() < 0.05 * k, disguise: r() < 0.002 * k, cancel: r() < 0.004 * k };
  };
}

const modes = new Set<string>();
let everThrown = 0;

describe('the real level survives random play', () => {
  it.each(Array.from({ length: SEEDS }, (_, i) => i + 1 + Number(process.env.SOAK_FROM ?? 0)))('seed %i', async (seed) => {
    const sim = await Sim.create(valley);
    const next = masher(seed);
    const r = createRng(seed + 9000);
    const p = sim.player;
    let px = p.pos.x;
    let pz = p.pos.z;
    let embedded = 0;
    let broken = 0;
    const supply = valley.pickups.length + Object.values(valley.carrying).reduce((a, b) => a + b, 0);
    const problems: string[] = [];
    for (let i = 0; i < MINUTES * 3600; i++) {
      if (i % 1500 === 0) {
        // Drop in somewhere new so the whole map gets walked, not just the start.
        for (let k = 0; k < 50; k++) {
          const x = (r() * 2 - 1) * 54;
          const z = (r() * 2 - 1) * 54;
          if (!sim.nav.walkable(x, z)) continue;
          // The guards' map is coarser than the walls, so also check a person fits here.
          if (!sim.physics.bodyClear({ x, y: (sim.physics.ground(x, 50, z)?.y ?? 0) + 0.03, z }, TUNING.height.stand, TUNING.radius)) continue;
          sim.reset();
          p.place(x, z, r() * 6);
          break;
        }
        [px, pz] = [p.pos.x, p.pos.z];
      }
      if (r() < 0.01) sim.wear(UNIFORM_IDS[Math.floor(r() * UNIFORM_IDS.length)]);
      sim.step(next());
      const { throwing } = sim;
      if (i % 1500 === 0) broken = 0;
      for (const e of sim.events) {
        if (e.type === 'throw') everThrown++;
        if (e.type === 'impact' && e.broke) broken++;
      }
      const held = Object.values(throwing.carried).reduce((a, b) => a + b, 0);
      const all = held + throwing.pickups.length + throwing.flying.length + broken;
      // One item may be between the hand and the air for a moment.
      if (all !== supply && !(all === supply - 1 && throwing.busy)) problems.push(`items ${all} of ${supply} at ${i}`);
      for (const f of [...throwing.flying, ...throwing.pickups])
        if (!(f.pos.y > valley.height(f.pos.x, f.pos.z) - 0.3)) problems.push(`${f.kind} under the ground ${f.pos.x},${f.pos.y},${f.pos.z}`);
      if (sim.phase !== 'playing') {
        sim.phase = 'playing';
        sim.guards.forEach((g, k) => g.reset(sim.orders.guards[k]));
      }
      modes.add(p.mode).add(p.stance);
      const at = `t=${(i / 60).toFixed(1)} ${p.mode}/${p.stance} (${p.pos.x.toFixed(2)}, ${p.pos.y.toFixed(2)}, ${p.pos.z.toFixed(2)})`;
      const nums = [p.pos.x, p.pos.y, p.pos.z, p.vel.x, p.vel.y, p.vel.z, p.facing, p.lowness, sim.hidden];
      if (!nums.every(Number.isFinite)) problems.push(`not a number ${at}`);
      if (p.pos.y < valley.height(p.pos.x, p.pos.z) - 0.35) problems.push(`under the ground ${at}`);
      if (Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > valley.halfSize) problems.push(`outside the map ${at}`);
      if (Math.hypot(p.pos.x - px, p.pos.z - pz) > 0.3) problems.push(`teleported ${at}`);
      if (sim.hidden < 0 || sim.hidden > 100) problems.push(`hidden out of range ${at}`);
      // The whole body must stay out of solid things. Brief grazes while changing stance are fine.
      const inside = p.mode !== 'vault' && !sim.physics.sphereClear({ x: p.pos.x, y: p.pos.y + 0.36, z: p.pos.z }, TUNING.radius - 0.14);
      embedded = inside ? embedded + 1 : 0;
      if (embedded === 30) problems.push(`stuck inside something ${at}`);
      [px, pz] = [p.pos.x, p.pos.z];
      if (problems.length > 5) break;
    }
    sim.dispose();
    expect(problems).toEqual([]);
  });

  // Real falls are rare on this map, so 'air' has its own test in movement.test.ts.
  it('and between them those runs used every kind of movement', () => {
    expect([...modes]).toEqual(expect.arrayContaining(['cover', 'crouch', 'dive', 'ground', 'prone', 'roll', 'stand', 'vault']));
    expect(everThrown).toBeGreaterThan(20);
  });

  it('replays exactly from the same commands', async () => {
    const run = async () => {
      const sim = await Sim.create(valley);
      const next = masher(77);
      for (let i = 0; i < 3600; i++) sim.step(next());
      return sim.snapshot();
    };
    expect(await run()).toEqual(await run());
  });
});

describe('the level itself', () => {
  it('has physics ground that matches the height function', async () => {
    const sim = await Sim.create(valley);
    for (let x = -50; x <= 50; x += 7) {
      for (let z = -50; z <= 50; z += 7) {
        // Whole numbers land exactly on terrain vertices, which is where rays can slip through.
        const g = sim.physics.ground(x, 40, z);
        expect(g, `${x},${z}`).not.toBeNull();
        if (g && g.solid === null && !valley.solids.some((s) => Math.hypot(s.pos.x - x, s.pos.z - z) < 12))
          expect(Math.abs(g.y - valley.height(x, z))).toBeLessThan(0.02);
      }
    }
  });

  it('starts you standing on the ground', async () => {
    const sim = await Sim.create(valley);
    const { x, z } = valley.spawn;
    expect(sim.player.pos.y).toBeCloseTo(valley.height(x, z), 1);
    hold(sim, {}, 0.5);
    expect([sim.player.mode, sim.player.surface]).toEqual(['ground', 'leaves']);
  });

  it('lets guards reach every patrol point, and leaves a way to the goal', async () => {
    const sim = await Sim.create(valley);
    for (const route of valley.patrols) {
      route.forEach((p, i) => {
        expect(sim.nav.walkable(p.x, p.z), `${p.x},${p.z}`).toBe(true);
        expect(sim.nav.path(p, route[(i + 1) % route.length]), `${p.x},${p.z}`).not.toBeNull();
      });
    }
    expect(sim.nav.path(valley.spawn, valley.goal)).not.toBeNull();
  });
});
