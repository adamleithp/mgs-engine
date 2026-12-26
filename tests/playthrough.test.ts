import { expect, it } from 'vitest';
import { UNIFORM_IDS } from '../src/engine/concealment';
import { brief, learn, NO_EXPERIENCE } from '../src/engine/learning';
import { yawOf } from '../src/engine/math';
import { Sim } from '../src/engine/sim';
import { valley } from '../src/game/valley/valley';
import { cmd } from './helpers';

interface Leg {
  x: number;
  z: number;
  crawl?: boolean;
  whenClear?: number;
}

const QUIET_ROUTE: readonly Leg[] = [
  { x: -14, z: 21 },
  { x: -14, z: 9 },
  { x: -24, z: -6 },
  { x: -23, z: -37.3 },
  { x: -17.6, z: -37.3, crawl: true },
  { x: -17, z: -49.5 },
  { x: -6, z: -51, whenClear: 15 },
  { ...valley.goal, crawl: true },
];

const WESTERN_ROUTE: readonly Leg[] = [{ x: -28, z: 22 }, { x: -30, z: 5 }, { x: -28, z: -10 }, ...QUIET_ROUTE.slice(3)];

function play(sim: Sim, opts: { careful: boolean; route: readonly Leg[] }) {
  const p = sim.player;
  const legs = opts.route.map((leg) => ({ ...leg }));
  let path: { x: number; z: number }[] = [];
  let last = { x: 0, z: 0 };
  let stuck = 0;
  for (let t = 0; t < 60 * 60 * 9 && sim.phase === 'playing'; t++) {
    if (!legs.length) break;
    if (!path.length || t % 240 === 0) path = legs[0].crawl ? [legs[0]] : (sim.nav.path(p.pos, legs[0]) ?? [legs[0]]);
    while (path.length > 1 && p.distanceTo(path[0]) < 0.6) path.shift();
    if (p.distanceTo(legs[0]) < 1.2) {
      legs.shift();
      path = [];
      continue;
    }
    if (opts.careful && t % 10 === 0) {
      const hidden = sim.camouflage.previews();
      sim.camouflage.wear([...UNIFORM_IDS].sort((a, b) => hidden[b] - hidden[a])[0]);
    }
    const worry = Math.max(...sim.guards.map((g) => (p.distanceTo(g.pos) < 26 ? g.notice : 0)));
    const near = Math.min(...sim.guards.map((g) => p.distanceTo(g.pos)));
    const want = !opts.careful ? 'stand' : legs[0].crawl || worry > 0.05 || near < 13 ? 'prone' : 'crouch';
    const wait = legs[0].whenClear;
    if (wait && sim.guards.every((g) => p.distanceTo(g.pos) > wait)) delete legs[0].whenClear;
    const freeze = opts.careful && (!!legs[0].whenClear || worry > 0.03 || (near < 7 && !legs[0].crawl));
    const press = want === p.stance ? {} : want === 'prone' ? { prone: true } : { crouch: true };
    const to = path[0] ?? legs[0];
    if (t % 120 === 0) {
      stuck = Math.hypot(last.x - p.pos.x, last.z - p.pos.z) < 0.1 && !freeze ? stuck + 1 : 0;
      last = { x: p.pos.x, z: p.pos.z };
    }
    sim.step(cmd({ ...(t % 20 === 0 ? press : {}), moveY: freeze ? 0 : 1, yaw: yawOf(to.x - p.pos.x, to.z - p.pos.z) + (stuck ? 0.9 : 0), sprint: !opts.careful }));
  }
  return sim;
}

it('a careful player can reach the mast without being caught', async () => {
  const sim = play(await Sim.create(valley), { careful: true, route: QUIET_ROUTE });
  expect([sim.phase, sim.timesSpotted]).toEqual(['reached', 0]);
});

it('taking the same way every time gets you caught in the end, and going round another way still works', async () => {
  const sim = await Sim.create(valley);
  let known = NO_EXPERIENCE;
  for (let run = 0; run < 2; run++) {
    sim.reset(brief(valley, sim.nav, known));
    play(sim, { careful: true, route: QUIET_ROUTE });
    expect(sim.phase).toBe('reached');
    known = learn(known, sim.log.report());
  }
  const orders = brief(valley, sim.nav, known);
  sim.reset(orders);
  play(sim, { careful: true, route: QUIET_ROUTE });
  expect(sim.phase).toBe('caught');
  sim.reset(orders);
  play(sim, { careful: true, route: WESTERN_ROUTE });
  expect([sim.phase, sim.timesSpotted]).toEqual(['reached', 0]);
});

it('running straight at it gets you spotted', async () => {
  const sim = play(await Sim.create(valley), { careful: false, route: [valley.goal] });
  expect(sim.timesSpotted).toBeGreaterThan(0);
});
