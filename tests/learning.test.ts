import { describe, expect, it } from 'vitest';
import { standingOrders } from '../src/engine/guards/orders';
import { brief, learn, LEARNING, NO_EXPERIENCE, type Experience, type RunReport } from '../src/engine/learning';
import { dist2d } from '../src/engine/math';
import { Sim, TICK } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';
import { field, hold, standingGuard } from './helpers';

const run = (over: Partial<RunReport> = {}): RunReport => ({ seconds: 100, trail: [], spottedAt: [], lured: 0, crawled: 0, disguised: 0, ...over });
const after = (n: number, r: RunReport, from: Experience = NO_EXPERIENCE) => {
  let known = from;
  for (let i = 0; i < n; i++) known = learn(known, r);
  return known;
};

describe('what guards take from one run to the next', () => {
  it('is nothing at first', async () => {
    const sim = await Sim.create(valley);
    expect(brief(valley, sim.nav, NO_EXPERIENCE)).toEqual(standingOrders(valley.patrols));
  });

  it('a patrol starts stopping where you were spotted, by a way it can walk', async () => {
    const sim = await Sim.create(valley);
    const known = after(1, run({ spottedAt: [{ x: -14, z: 10 }] }));
    const orders = brief(valley, sim.nav, known);
    const changed = orders.guards.filter((g, i) => g.route.length !== valley.patrols[i].length);
    expect(changed).toHaveLength(1);
    const extra = changed[0].route.find((s) => !valley.patrols.some((r) => r.includes(s)))!;
    expect(dist2d(extra, { x: -14, z: 10 })).toBeLessThan(LEARNING.cell);
    changed[0].route.forEach((s, i) => expect(sim.nav.path(s, changed[0].route[(i + 1) % changed[0].route.length])).not.toBeNull());
    expect(orders.lessons).toEqual([{ kind: 'watch', place: expect.any(String) }]);
  });

  it('never crowds the start, the goal, or one guard, however often you are seen', async () => {
    const sim = await Sim.create(valley);
    const everywhere = [];
    for (let x = -50; x <= 50; x += 8) for (let z = -52; z <= 52; z += 8) everywhere.push({ x, z });
    const orders = brief(valley, sim.nav, after(6, run({ spottedAt: [...everywhere, valley.spawn, valley.goal] })));
    let extra = 0;
    orders.guards.forEach((g, i) => {
      const added = g.route.filter((s) => !valley.patrols[i].includes(s));
      extra += added.length;
      expect(added.length).toBeLessThanOrEqual(1);
      for (const s of added) {
        expect(dist2d(s, valley.spawn)).toBeGreaterThan(LEARNING.keepClearOfSpawn - 4);
        expect(dist2d(s, valley.goal)).toBeGreaterThan(LEARNING.keepClearOfGoal - 4);
      }
    });
    expect(extra).toBeLessThanOrEqual(LEARNING.watchedSpots);
  });

  it.each([
    ['noise', { lured: 3 }],
    ['low', { crawled: 80, trail: [{ x: 0, z: 4, heat: 30 }] }],
    ['sheep', { disguised: 40 }],
  ] as const)('leaning on one trick teaches them about it, and dropping it makes them forget: %s', async (kind, habit) => {
    const sim = await Sim.create(valley);
    const kinds = (e: Experience) => brief(valley, sim.nav, e).lessons.map((l) => l.kind);
    const taught = after(3, run(habit));
    expect(kinds(taught)).toContain(kind);
    expect(kinds(after(5, run(), taught))).toEqual([]);
  });

  it('survives being saved as text', () => {
    const known = after(3, run({ lured: 2, crawled: 50, trail: [{ x: 3, z: 4, heat: 9 }] }));
    expect(JSON.parse(JSON.stringify(known))).toEqual(known);
  });

  it('ignores a run too short to learn from', () => {
    expect(learn(NO_EXPERIENCE, run({ seconds: 3, lured: 9 }))).toBe(NO_EXPERIENCE);
  });
});

describe('within one run', () => {
  const script = (sim: Sim) => {
    const trace: unknown[] = [];
    const keep = () => trace.push(sim.snapshot());
    hold(sim, { moveY: 1, yaw: 2.9 }, 6, keep);
    hold(sim, { aim: true, yaw: 2.9 }, 0.6, keep);
    hold(sim, { yaw: 2.9 }, 3, keep);
    hold(sim, { moveY: 1, yaw: 3.3, sprint: true }, 8, keep);
    return trace;
  };

  it('the same orders and the same buttons always give the same run, first time or after any other run', async () => {
    const known = after(2, run({ spottedAt: [{ x: 10, z: 9 }], lured: 4, crawled: 70 }));
    const fresh = await Sim.create(valley);
    const orders = brief(valley, fresh.nav, known);
    fresh.reset(orders);
    const first = script(fresh);
    hold(fresh, { moveY: 1, sprint: true, yaw: 3 }, 20);
    fresh.reset(orders);
    expect(script(fresh)).toEqual(first);
    const other = await Sim.create(valley, orders);
    expect(script(other)).toEqual(first);
  });

  it('nothing you do changes a route until the next one', async () => {
    const sim = await Sim.create(field({ patrols: [[{ x: 0, z: 45 }, { x: 4, z: 45 }]], carrying: { rock: 5 } }));
    const { orders } = sim;
    const before = JSON.stringify(orders);
    hold(sim, { moveY: 1, sprint: true }, 1);
    hold(sim, { aim: true }, 0.5);
    hold(sim, {}, 8);
    expect(sim.log.report().seconds).toBeGreaterThan(5);
    expect(sim.orders).toBe(orders);
    expect(JSON.stringify(orders)).toBe(before);
  });

  it('a wary guard ignores a far-off landing that an ordinary one checks', async () => {
    const carrying = { brick: 1 };
    const { pos, heard } = (await Sim.create(field({ carrying }))).throwing.predict(0, 0, TICK).impact!;
    const patrols = [standingGuard(pos.x + heard * 0.75, pos.z)];
    for (const [earshot, state] of [[1, 'curious'], [0.5, 'patrol']] as const) {
      const sim = await Sim.create(field({ patrols, carrying }), { ...standingOrders(patrols), guards: [{ route: patrols[0], earshot, combing: 0 }] });
      hold(sim, { aim: true }, 0.5);
      hold(sim, {}, 2);
      expect(sim.guards[0].state).toBe(state);
    }
  });
});
